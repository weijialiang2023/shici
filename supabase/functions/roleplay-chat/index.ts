/**
 * Supabase Edge Function: roleplay-chat
 *
 * Server-side hosted AI proxy for 拾词 情景口语.
 * - Keeps the owner's API key (GEMINI_API_KEY or optional DASHSCOPE_API_KEY)
 *   strictly in encrypted Supabase Edge Function Secrets — NEVER exposed to clients.
 * - Enforces atomic daily quotas per tier inside Postgres:
 *     - Guest (not signed in): 1 turn/day
 *     - Free member (signed in): 3 turns/day
 *     - Pro member (active subscription / redeemed code): 50 turns/day
 * - Neural TTS (action: 'tts') is gated to active Pro members to control costs;
 *   guests and free users receive { fallback: true, proOnly: true } immediately.
 * - Supports optional non-blocking COST_ALERT_WEBHOOK_URL notifications.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://shici-7ma.pages.dev',
  'https://shici.com',
  'https://www.shici.com',
  'https://weijialiang2023.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4191',
  'capacitor://localhost',
  'tauri://localhost',
  'http://tauri.localhost'
];

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_CHAT_MODEL = (Deno.env.get('HOSTED_CHAT_MODEL') || 'gemini-3.5-flash-lite').trim();
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_TTS_MODEL = (Deno.env.get('HOSTED_TTS_MODEL') || 'gemini-3.8-flash-lite-tts').trim();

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
  const matched =
    origin && (allowed.includes('*') || allowed.includes(origin))
      ? origin
      : allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': matched,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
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

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

interface ChatQuotaResult {
  allowed: boolean;
  reason: string;
  tier: 'guest' | 'free' | 'pro';
  used: number;
  limit: number;
  global_used: number;
  global_limit: number;
  alert_level?: string | null;
  alert_message?: string | null;
}

function getQuotaLimits() {
  const freeLimit = Math.max(1, Number(Deno.env.get('MAX_DAILY_CHAT_FREE') || '3'));
  const proLimit = Math.max(freeLimit, Number(Deno.env.get('MAX_DAILY_CHAT_PRO') || '50'));
  const guestLimit = Math.max(1, Number(Deno.env.get('MAX_DAILY_CHAT_GUEST') || '1'));
  const globalLimit = Math.max(10, Number(Deno.env.get('MAX_GLOBAL_DAILY_CHAT') || '3000'));
  return { freeLimit, proLimit, guestLimit, globalLimit };
}

async function checkUserIsPro(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!supabaseUrl || !serviceKey) return false;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/check_user_is_pro`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_user_id: userId })
    });
    if (!res.ok) return false;
    const result = await res.json();
    return Boolean(result);
  } catch {
    return false;
  }
}

function notifyCostAlertWebhook(quota: ChatQuotaResult): void {
  const webhookUrl = (Deno.env.get('COST_ALERT_WEBHOOK_URL') || '').trim();
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl) || !quota.alert_level) return;
  const text = `[拾词成本告警][${quota.alert_level}] ${quota.alert_message || ''}（全站 ${quota.global_used}/${quota.global_limit}）`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  void fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: controller.signal,
    body: JSON.stringify({
      msg_type: 'text',
      text,
      content: { text },
      alert: quota
    })
  })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

async function consumeChatQuota(
  userId: string | null,
  guestKey: string
): Promise<{ status: 'ok'; quota: ChatQuotaResult } | { status: 'denied'; quota: ChatQuotaResult } | { status: 'unavailable'; message: string }> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  if (!supabaseUrl || !serviceKey) {
    return { status: 'unavailable', message: '服务端配额服务暂未就绪，请稍后重试。' };
  }

  const { freeLimit, proLimit, guestLimit, globalLimit } = getQuotaLimits();

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_roleplay_chat_quota`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        p_user_id: userId,
        p_guest_key: userId ? null : guestKey,
        p_free_limit: freeLimit,
        p_pro_limit: proLimit,
        p_guest_limit: guestLimit,
        p_global_limit: globalLimit
      })
    });
    if (!res.ok) {
      return { status: 'unavailable', message: '配额校验失败，请稍后再试。' };
    }
    const quota = (await res.json()) as ChatQuotaResult;
    if (!quota.allowed) return { status: 'denied', quota };
    return { status: 'ok', quota };
  } catch {
    return { status: 'unavailable', message: '配额服务连接异常，请稍后重试。' };
  }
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

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse(400, { error: '无法解析请求内容' }, corsHeaders);
  }

  const action = String(body.action || 'chat').trim();
  if (!['chat', 'audio_turn', 'tts', 'evaluate'].includes(action)) {
    return jsonResponse(400, { error: '不支持的操作类型' }, corsHeaders);
  }

  const geminiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
  const dashscopeKey = (Deno.env.get('DASHSCOPE_API_KEY') || '').trim();
  const preferBailian = (Deno.env.get('HOSTED_CHAT_PROVIDER') || '').trim().toLowerCase() === 'bailian';

  if (!geminiKey && !dashscopeKey) {
    return jsonResponse(503, { error: '平台口语服务正在维护中，请稍后再试。' }, corsHeaders);
  }

  // Authenticate optional Supabase JWT; fall back to hashed IP guest trial
  const authHeader = req.headers.get('authorization') || '';
  const userId = await verifySupabaseUser(authHeader);
  const ipRaw =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const guestKey = (await sha256Hex(`shici_guest:${ipRaw}`)).slice(0, 32);

  // Charge quota only on core conversation turns ('chat' / 'audio_turn')
  let quotaInfo: ChatQuotaResult | null = null;
  if (action === 'chat' || action === 'audio_turn') {
    const check = await consumeChatQuota(userId, guestKey);
    if (check.status === 'unavailable') {
      return jsonResponse(503, { error: check.message }, corsHeaders);
    }
    if (check.status === 'denied') {
      const q = check.quota;
      const { freeLimit, proLimit } = getQuotaLimits();
      notifyCostAlertWebhook(q);
      const msg =
        q.reason === 'global_limit'
          ? '今日平台口语练习人数已达上限，请明天再来。'
          : q.tier === 'guest'
            ? `今日免登录试练（${q.limit} 轮）已用完，登录账号免费升至每日 ${freeLimit} 轮，或开通 Pro 享每日 ${proLimit} 轮。`
            : q.tier === 'free'
              ? `今日免费版口语额度（${q.limit} 轮）已用完，开通拾词 Pro 立即解锁每日 ${proLimit} 轮与 AI 真人声线。`
              : `今日 Pro 口语额度（${q.limit} 轮）已用完，明天零点自动重置。`;
      return jsonResponse(
        429,
        {
          error: msg,
          code: 'QUOTA_EXCEEDED',
          tier: q.tier,
          used: q.used,
          limit: q.limit
        },
        corsHeaders
      );
    }
    quotaInfo = check.quota;
    notifyCostAlertWebhook(quotaInfo);
  }

  // ── 1) Neural TTS (Pro-only to protect API margins; non-Pro falls back gracefully) ──
  // Supports China-native Aliyun Bailian Qwen-TTS and Gemini multi-model fallback.
  if (action === 'tts') {
    const text = String(body.text || '').trim().slice(0, 500);
    if (!text) return jsonResponse(400, { error: '朗读文本为空' }, corsHeaders);
    const isPro = await checkUserIsPro(userId);
    if (!isPro) {
      return jsonResponse(200, { fallback: true, proOnly: true }, corsHeaders);
    }

    const voiceName = String(body.voiceName || 'Puck').trim();
    const preferBailianTts =
      (Deno.env.get('HOSTED_TTS_PROVIDER') || '').trim().toLowerCase() === 'bailian';

    // 1a) Aliyun Bailian Qwen-TTS (fast direct route for mainland China users)
    if (dashscopeKey && (preferBailianTts || !geminiKey)) {
      const bailianVoiceMap: Record<string, string> = {
        Charon: 'Ethan',
        Fenrir: 'Ethan',
        Puck: 'Ethan',
        Zephyr: 'Ethan',
        Ethan: 'Ethan',
        Kore: 'Serena',
        Serena: 'Serena',
        Aoede: 'Cherry',
        Leda: 'Cherry',
        Cherry: 'Cherry',
        Chelsie: 'Chelsie',
        Tina: 'Cherry'
      };
      const bailianVoice = bailianVoiceMap[voiceName] || 'Cherry';
      const bailianTtsModel = (Deno.env.get('HOSTED_BAILIAN_TTS_MODEL') || 'qwen-tts').trim();
      const bCtrl = new AbortController();
      const bTimer = setTimeout(() => bCtrl.abort(), 8_000);
      try {
        const res = await fetch(
          'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${dashscopeKey}`,
              'Content-Type': 'application/json'
            },
            signal: bCtrl.signal,
            body: JSON.stringify({
              model: bailianTtsModel,
              input: { text, voice: bailianVoice }
            })
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            output?: { audio?: { url?: string; data?: string } };
          };
          const audioUrl = data.output?.audio?.url;
          const inlineData = data.output?.audio?.data;
          if (inlineData) {
            return jsonResponse(
              200,
              { audioBase64: inlineData, mimeType: 'audio/wav', engine: 'bailian' },
              corsHeaders
            );
          }
          if (audioUrl && /^https:\/\//i.test(audioUrl)) {
            const audioRes = await fetch(audioUrl, { signal: bCtrl.signal });
            if (audioRes.ok) {
              const bytes = new Uint8Array(await audioRes.arrayBuffer());
              let binary = '';
              for (let i = 0; i < bytes.length; i += 0x8000) {
                binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
              }
              return jsonResponse(
                200,
                {
                  audioBase64: btoa(binary),
                  mimeType: audioRes.headers.get('content-type') || 'audio/wav',
                  engine: 'bailian'
                },
                corsHeaders
              );
            }
          }
        }
      } catch {
        // Fall through to Gemini fallback if configured
      } finally {
        clearTimeout(bTimer);
      }
    }

    if (!geminiKey) return jsonResponse(200, { fallback: true }, corsHeaders);

    // 1b) Gemini TTS multi-model fallback (8s cap per model)
    const geminiTtsModels = Array.from(
      new Set([GEMINI_TTS_MODEL, 'gemini-2.5-flash-preview-tts'])
    );
    for (const model of geminiTtsModels) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      try {
        const res = await fetch(
          `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text }] }],
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName }
                  }
                }
              }
            })
          }
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
          }>;
        };
        const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
        if (!inline?.data) continue;
        return jsonResponse(
          200,
          {
            audioBase64: inline.data,
            mimeType: inline.mimeType || 'audio/L16;rate=24000',
            engine: 'gemini'
          },
          corsHeaders
        );
      } catch {
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
    return jsonResponse(200, { fallback: true }, corsHeaders);
  }

  // ── 2) Direct Audio Turn (Gemini native multimodal audio -> JSON) ──
  if (action === 'audio_turn') {
    const audioBase64 = String(body.audioBase64 || '').trim();
    const mimeType = String(body.mimeType || 'audio/webm').split(';')[0].trim();
    const systemPrompt = String(body.systemPrompt || '').trim();
    const userInstruction = String(body.userInstruction || '').trim();
    if (!audioBase64 || audioBase64.length > 4_000_000) {
      return jsonResponse(400, { error: '语音数据为空或过大' }, corsHeaders);
    }
    if (!geminiKey) {
      return jsonResponse(503, { error: '当前服务端未开启原声直听，请切换打字模式。' }, corsHeaders);
    }

    const audioModels = Array.from(
      new Set([GEMINI_CHAT_MODEL, GEMINI_FALLBACK_MODEL, 'gemini-2.5-flash'])
    );
    let lastStatus = 0;
    let lastTimedOut = false;

    for (let i = 0; i < audioModels.length; i += 1) {
      const model = audioModels[i];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16_000);
      try {
        const res = await fetch(
          `${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: userInstruction || 'Listen to the user speaking English and respond in JSON.' },
                    { inlineData: { mimeType, data: audioBase64 } }
                  ]
                }
              ],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 900,
                responseMimeType: 'application/json'
              }
            })
          }
        );
        if (!res.ok) {
          lastStatus = res.status;
          lastTimedOut = false;
          if (i + 1 < audioModels.length && (res.status === 404 || res.status === 429 || res.status >= 500)) {
            continue;
          }
          return jsonResponse(502, { error: `语音理解服务暂不可用（HTTP ${res.status}）` }, corsHeaders);
        }
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const content = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!content) {
          if (i + 1 < audioModels.length) continue;
          return jsonResponse(502, { error: '模型返回内容为空，请重试。' }, corsHeaders);
        }
        return jsonResponse(200, { content, quota: quotaInfo }, corsHeaders);
      } catch {
        lastTimedOut = true;
        if (i + 1 < audioModels.length) continue;
      } finally {
        clearTimeout(timer);
      }
    }
    return jsonResponse(
      lastTimedOut ? 504 : 502,
      {
        error: lastTimedOut
          ? '语音识别响应超时，请稍后重试。'
          : `语音理解服务暂不可用（HTTP ${lastStatus || 502}）`
      },
      corsHeaders
    );
  }

  // ── 3) Chat / Evaluation (OpenAI-compatible upstream) ──
  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages || messages.length === 0 || messages.length > 40) {
    return jsonResponse(400, { error: '对话消息格式无效' }, corsHeaders);
  }

  const temperature = typeof body.temperature === 'number' ? Math.max(0, Math.min(1.5, body.temperature)) : 0.7;
  const maxTokens = typeof body.max_tokens === 'number' ? Math.max(32, Math.min(2000, Math.round(body.max_tokens))) : 900;
  const expectJson = Boolean(body.expectJson);

  const useBailian = preferBailian ? Boolean(dashscopeKey) : !geminiKey;
  const upstreamUrl = useBailian
    ? 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'
    : `${GEMINI_API_BASE}/openai/chat/completions`;
  const upstreamKey = useBailian ? dashscopeKey : geminiKey;
  const modelsToTry = useBailian
    ? [String(Deno.env.get('HOSTED_BAILIAN_MODEL') || 'qwen-flash')]
    : Array.from(new Set([GEMINI_CHAT_MODEL, GEMINI_FALLBACK_MODEL, 'gemini-2.5-flash']));

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature,
        max_tokens: useBailian ? maxTokens : Math.max(maxTokens, 1000)
      };
      if (!useBailian) payload.reasoning_effort = 'low';
      if (expectJson) payload.response_format = { type: 'json_object' };

      let res = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${upstreamKey}`
        },
        signal: controller.signal,
        body: JSON.stringify(payload)
      });

      if (!res.ok && res.status === 400 && (payload.response_format || payload.reasoning_effort)) {
        delete payload.response_format;
        delete payload.reasoning_effort;
        res = await fetch(upstreamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${upstreamKey}`
          },
          signal: controller.signal,
          body: JSON.stringify(payload)
        });
      }

      if (!res.ok) {
        if (i + 1 < modelsToTry.length && (res.status === 404 || res.status === 429 || res.status === 503)) {
          continue;
        }
        return jsonResponse(
          res.status === 429 ? 429 : 502,
          { error: res.status === 429 ? '平台口语服务当前繁忙，请稍后再试。' : `模型服务暂不可用（HTTP ${res.status}）` },
          corsHeaders
        );
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content || '';
      if (!content) return jsonResponse(502, { error: '模型返回内容为空，请重试。' }, corsHeaders);
      return jsonResponse(200, { content, quota: quotaInfo }, corsHeaders);
    } catch {
      if (i + 1 < modelsToTry.length) continue;
      return jsonResponse(504, { error: 'AI 响应超时，请稍后重试。' }, corsHeaders);
    } finally {
      clearTimeout(timer);
    }
  }

  return jsonResponse(502, { error: '口语服务暂时不可用，请稍后重试。' }, corsHeaders);
});
