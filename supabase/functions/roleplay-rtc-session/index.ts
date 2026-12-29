/**
 * Supabase Edge Function: roleplay-rtc-session
 *
 * Stateless WebRTC SDP exchange proxy for Aliyun Bailian Qwen-Omni-Realtime
 * (`qwen3-omni-flash-realtime` / `qwen3.8-omni-flash-realtime` / `qwen-omni-turbo-realtime`).
 *
 * Why SDP-only relay?
 * - Runs once per call (~150-300ms HTTP POST), avoiding Supabase's 150s/400s WebSocket timeout.
 * - After SDP negotiation, browser <-> Aliyun Beijing WebRTC edge streams audio directly over UDP.
 * - Supports both:
 *   1) Hosted mode: authenticated Supabase user JWT + server-side DASHSCOPE_API_KEY secret (+ daily limit)
 *   2) BYOK mode: user-supplied `X-User-DashScope-Key` header used strictly in memory for one SDP POST
 *      (never logged, never stored).
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://shici-7ma.pages.dev',
  'https://shici.com',
  'https://www.shici.com',
  'https://weijialiang2023.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'capacitor://localhost',
  'tauri://localhost',
  'http://tauri.localhost'
];

const REALTIME_MODEL_RE = /^qwen[0-9a-z._-]*-omni-[0-9a-z._-]*realtime[0-9a-z._-]*$/i;
const WORKSPACE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/i;

function getAllowedOrigins(): string[] {
  const raw = (Deno.env.get('ALLOWED_ORIGINS') || '').trim();
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = getAllowedOrigins();
  const matchedOrigin =
    origin && (allowed.includes('*') || allowed.includes(origin))
      ? origin
      : allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': matchedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, apikey, content-type, x-user-dashscope-key, x-dashscope-workspace-id, x-realtime-model',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

async function verifySupabaseUser(authHeader: string): Promise<string | null> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const supabaseAnonKey = (Deno.env.get('SUPABASE_ANON_KEY') || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) return null;
  if (!/^Bearer\s+.+/i.test(authHeader)) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        apikey: supabaseAnonKey
      }
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === 'string' && data.id ? data.id : null;
  } catch {
    return null;
  }
}

interface QuotaResult {
  allowed: boolean;
  reason: string;
  user_count: number;
  user_limit: number;
  global_count: number;
  global_limit: number;
  global_cost_cents: number;
  global_budget_cents: number;
  alert_level: 'warn_80' | 'cap_100' | null;
  alert_message: string | null;
}

async function emitBudgetAlertWebhook(result: QuotaResult): Promise<void> {
  const webhookUrl = (Deno.env.get('BUDGET_ALERT_WEBHOOK_URL') || '').trim();
  if (!webhookUrl || !result.alert_level) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'shici-roleplay-rtc-session',
        level: result.alert_level,
        message: result.alert_message,
        globalCount: result.global_count,
        globalLimit: result.global_limit,
        globalCostCents: result.global_cost_cents,
        globalBudgetCents: result.global_budget_cents,
        timestamp: new Date().toISOString()
      }),
      signal: controller.signal
    });
  } catch {
    // Non-blocking alert failure must not break valid quota checks
  } finally {
    clearTimeout(timer);
  }
}

async function consumePersistentHostedQuota(
  userId: string
): Promise<{ status: 'ok' } | { status: 'denied'; message: string } | { status: 'unavailable'; message: string }> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return {
      status: 'unavailable',
      message: '托管语音配额服务未配置（缺少 SUPABASE_SERVICE_ROLE_KEY），已拒绝放行。请在 API 设置中填入个人百炼 Key。'
    };
  }

  const userLimit = Math.max(1, Number(Deno.env.get('MAX_DAILY_SESSIONS_PER_USER') || '2'));
  const globalLimit = Math.max(1, Number(Deno.env.get('MAX_GLOBAL_DAILY_SESSIONS') || '200'));
  const costCents = Math.max(1, Number(Deno.env.get('ESTIMATED_SESSION_COST_CENTS') || '15'));
  const globalBudgetCents = Math.max(costCents, Number(Deno.env.get('MAX_GLOBAL_DAILY_BUDGET_CENTS') || '2000'));

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_voice_session_quota`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_user_id: userId,
        p_user_limit: userLimit,
        p_global_limit: globalLimit,
        p_cost_cents: costCents,
        p_global_budget_cents: globalBudgetCents
      })
    });
    if (!res.ok) {
      return {
        status: 'unavailable',
        message: '配额服务校验失败，请稍后重试或在 API 设置中填入个人百炼 Key。'
      };
    }
    const result = (await res.json()) as QuotaResult;
    if (result.alert_level) {
      void emitBudgetAlertWebhook(result);
    }
    if (!result.allowed) {
      return {
        status: 'denied',
        message:
          result.reason === 'global_budget'
            ? '今日平台实时语音预算已达上限，已触发自动熔断；请明天再来或先使用标准对话模式。'
            : '今日实时语音通话次数已达上限，开通拾词 Pro 可享每日 15 场实时通话。'
      };
    }
    return { status: 'ok' };
  } catch {
    return {
      status: 'unavailable',
      message: '配额服务连接异常，已安全拦截。请稍后重试或改用个人百炼 Key。'
    };
  }
}

function buildBailianWebRtcUrl(model: string, workspaceId: string): string {
  const explicitEndpoint = (Deno.env.get('DASHSCOPE_WEBRTC_ENDPOINT') || '').trim().replace(/\/+$/, '');
  if (explicitEndpoint) {
    const sep = explicitEndpoint.includes('?') ? '&' : '?';
    return `${explicitEndpoint}${sep}model=${encodeURIComponent(model)}`;
  }
  const region = (Deno.env.get('DASHSCOPE_REGION') || 'cn-beijing').trim();
  if (workspaceId && WORKSPACE_ID_RE.test(workspaceId)) {
    return `https://${workspaceId}.${region}.maas.aliyuncs.com/api/v1/webrtc/realtime?model=${encodeURIComponent(model)}`;
  }
  return `https://dashscope.aliyuncs.com/api/v1/webrtc/realtime?model=${encodeURIComponent(model)}`;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  const corsHeaders = buildCorsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method Not Allowed' }, corsHeaders);
  }

  const allowedOrigins = getAllowedOrigins();
  if (origin && !allowedOrigins.includes('*') && !allowedOrigins.includes(origin)) {
    return jsonResponse(403, { error: 'Origin not allowed' }, corsHeaders);
  }

  const reqUrl = new URL(req.url);
  const contentType = (req.headers.get('content-type') || '').toLowerCase();

  let offerSdp = '';
  let requestedModel =
    reqUrl.searchParams.get('model') || req.headers.get('x-realtime-model') || '';
  let requestedWorkspace =
    reqUrl.searchParams.get('workspaceId') || req.headers.get('x-dashscope-workspace-id') || '';

  try {
    if (contentType.includes('application/json')) {
      const parsed = (await req.json()) as {
        sdp?: string;
        model?: string;
        workspaceId?: string;
      };
      offerSdp = typeof parsed.sdp === 'string' ? parsed.sdp : '';
      if (parsed.model) requestedModel = parsed.model;
      if (parsed.workspaceId) requestedWorkspace = parsed.workspaceId;
    } else {
      offerSdp = await req.text();
    }
  } catch {
    return jsonResponse(400, { error: '无法解析 SDP 请求体' }, corsHeaders);
  }

  if (!offerSdp.includes('v=0') || offerSdp.length > 64_000) {
    return jsonResponse(400, { error: '无效的 WebRTC Offer SDP' }, corsHeaders);
  }

  const model = (
    requestedModel.trim() ||
    Deno.env.get('DASHSCOPE_DEFAULT_REALTIME_MODEL') ||
    'qwen3-omni-flash-realtime'
  ).trim();

  if (!REALTIME_MODEL_RE.test(model)) {
    return jsonResponse(400, { error: '不支持的实时语音模型名称' }, corsHeaders);
  }

  // Dual-mode authentication: BYOK key pass-through OR authenticated Supabase hosted quota
  const userByokKey = (req.headers.get('x-user-dashscope-key') || '').trim();
  let dashScopeKey = '';
  let resolvedWorkspace = requestedWorkspace.trim();

  if (userByokKey) {
    if (userByokKey.length < 10 || userByokKey.length > 256) {
      return jsonResponse(400, { error: '自带的百炼 API Key 格式无效' }, corsHeaders);
    }
    dashScopeKey = userByokKey;
  } else {
    const authHeader = req.headers.get('authorization') || '';
    const userId = await verifySupabaseUser(authHeader);
    if (!userId) {
      return jsonResponse(
        401,
        { error: '请先登录拾词账号体验国内实时语音，或在 API 设置中填入你自己的阿里云百炼 Key。' },
        corsHeaders
      );
    }
    const hostedKey = (Deno.env.get('DASHSCOPE_API_KEY') || '').trim();
    if (!hostedKey) {
      return jsonResponse(
        503,
        { error: '服务端暂未配置托管百炼密钥，请在 API 设置中填入你自己的阿里云百炼 API Key。' },
        corsHeaders
      );
    }
    const quota = await consumePersistentHostedQuota(userId);
    if (quota.status === 'unavailable') {
      return jsonResponse(503, { error: quota.message }, corsHeaders);
    }
    if (quota.status === 'denied') {
      return jsonResponse(429, { error: quota.message }, corsHeaders);
    }
    dashScopeKey = hostedKey;
    if (!resolvedWorkspace) {
      resolvedWorkspace = (Deno.env.get('DASHSCOPE_WORKSPACE_ID') || '').trim();
    }
  }

  const upstreamUrl = buildBailianWebRtcUrl(model, resolvedWorkspace);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dashScopeKey}`,
        'Content-Type': 'application/sdp'
      },
      body: offerSdp,
      signal: controller.signal
    });

    const responseText = await upstreamRes.text();
    if (!upstreamRes.ok) {
      return jsonResponse(
        upstreamRes.status === 401 || upstreamRes.status === 403 ? upstreamRes.status : 502,
        {
          error:
            upstreamRes.status === 401 || upstreamRes.status === 403
              ? '阿里云百炼 API Key 无效或未开通实时语音模型权限。'
              : `百炼实时语音建连失败（HTTP ${upstreamRes.status}）`,
          upstreamStatus: upstreamRes.status
        },
        corsHeaders
      );
    }

    return new Response(responseText, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/sdp'
      }
    });
  } catch (err) {
    const isAbort = (err as Error)?.name === 'AbortError';
    return jsonResponse(
      504,
      { error: isAbort ? '连接百炼实时语音节点超时，请重试。' : '连接百炼实时语音服务失败。' },
      corsHeaders
    );
  } finally {
    clearTimeout(timeout);
  }
});
