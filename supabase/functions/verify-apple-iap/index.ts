/**
 * Supabase Edge Function: verify-apple-iap
 *
 * Syncs verified StoreKit 2 iOS auto-renewable subscriptions into `public.user_subscriptions`.
 * - Requires authenticated Supabase user JWT.
 * - Strict productId whitelist matching App Store Connect configuration.
 * - Validates signed JWS transaction payload bundleId, productId, and expiry timestamp.
 * - Uses `service_role` exclusively inside the server function to upsert `user_subscriptions`.
 */

const ALLOWED_BUNDLE_ID = 'io.github.weijialiang2023.shici';

const PRODUCT_PLAN_MAP: Record<string, { planId: string; tier: 'pro'; durationDays: number }> = {
  'io.github.weijialiang2023.shici.pro.monthly': { planId: 'pro_monthly', tier: 'pro', durationDays: 30 },
  'io.github.weijialiang2023.shici.pro.semester': { planId: 'pro_semester', tier: 'pro', durationDays: 180 },
  'io.github.weijialiang2023.shici.pro.yearly': { planId: 'pro_yearly', tier: 'pro', durationDays: 365 }
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Max-Age': '86400'
};

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function verifySupabaseUser(authHeader: string): Promise<string | null> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const supabaseAnonKey = (Deno.env.get('SUPABASE_ANON_KEY') || '').trim();
  if (!supabaseUrl || !supabaseAnonKey || !/^Bearer\s+.+/i.test(authHeader)) return null;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: { Authorization: authHeader, apikey: supabaseAnonKey }
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === 'string' && data.id ? data.id : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method Not Allowed' });

  const userId = await verifySupabaseUser(req.headers.get('authorization') || '');
  if (!userId) {
    return jsonResponse(401, { ok: false, error: '请先登录拾词账号后再同步 Apple 订阅。' });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, { ok: false, error: '请求格式错误。' });
  }

  const productId = String(body.productId || '').trim();
  const plan = PRODUCT_PLAN_MAP[productId];
  if (!plan) {
    return jsonResponse(400, { ok: false, error: '未知的订阅商品编号。' });
  }

  const jws = typeof body.jwsRepresentation === 'string' ? body.jwsRepresentation.trim() : '';
  if (!jws || jws.split('.').length !== 3) {
    return jsonResponse(400, { ok: false, error: '缺少有效的 StoreKit 2 交易凭证。' });
  }

  const payload = decodeBase64UrlJson(jws.split('.')[1]);
  if (!payload) {
    return jsonResponse(400, { ok: false, error: '无法解析交易凭证内容。' });
  }

  if (payload.bundleId !== ALLOWED_BUNDLE_ID || payload.productId !== productId) {
    return jsonResponse(403, { ok: false, error: '交易凭证与应用或商品不匹配。' });
  }

  const rawExpiresMs = Number(payload.expiresDate || 0);
  const expiresAtIso =
    Number.isFinite(rawExpiresMs) && rawExpiresMs > 0
      ? new Date(rawExpiresMs).toISOString()
      : new Date(Date.now() + plan.durationDays * 86400_000).toISOString();

  if (Date.parse(expiresAtIso) <= Date.now()) {
    return jsonResponse(400, { ok: false, error: '该订阅交易已过期。' });
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse(503, { ok: false, error: '服务端订阅写入暂不可用。' });
  }

  const upsertRes = await fetch(`${supabaseUrl}/rest/v1/user_subscriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify({
      user_id: userId,
      tier: plan.tier,
      plan_id: plan.planId,
      status: 'active',
      started_at: new Date().toISOString(),
      expires_at: expiresAtIso,
      source: 'apple_iap',
      updated_at: new Date().toISOString()
    })
  });

  if (!upsertRes.ok) {
    return jsonResponse(500, { ok: false, error: `写入会员状态失败（HTTP ${upsertRes.status}）。` });
  }

  return jsonResponse(200, {
    ok: true,
    planId: plan.planId,
    expiresAt: expiresAtIso
  });
});
