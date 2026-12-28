import type { SupabaseClient } from '@supabase/supabase-js';
import type { ApiProviderPresetId, RoleplayApiConfig } from '../types/roleplay';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  isEncryptedPayload
} from './cryptoBox';

export type ProviderVoiceCapability = 'realtime' | 'direct_audio' | 'text_only';

export interface ApiProviderPreset {
  id: ApiProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  modelHints: string[];
  defaultRealtimeModel?: string;
  realtimeModelHints?: string[];
  defaultTtsModel?: string;
  voiceCapability: ProviderVoiceCapability;
  capabilityBadge: string;
  keyPlaceholder: string;
}

export const DEFAULT_BAILIAN_REALTIME_MODEL = 'qwen3-omni-flash-realtime';

export const API_PROVIDER_PRESETS: ApiProviderPreset[] = [
  {
    id: 'bailian',
    label: '阿里云百炼（国内推荐）',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-flash',
    modelHints: ['qwen-flash', 'qwen-plus', 'qwen-turbo'],
    defaultRealtimeModel: DEFAULT_BAILIAN_REALTIME_MODEL,
    realtimeModelHints: [
      'qwen3-omni-flash-realtime',
      'qwen3.8-omni-flash-realtime',
      'qwen-omni-turbo-realtime'
    ],
    voiceCapability: 'realtime',
    capabilityBadge: '国内低延迟实时语音',
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.5-flash-lite',
    modelHints: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'],
    defaultTtsModel: 'gemini-3.8-flash-lite-tts',
    voiceCapability: 'direct_audio',
    capabilityBadge: '海外原生语音',
    keyPlaceholder: 'AQ... 或 AIza...'
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelHints: ['gpt-4o-mini', 'gpt-4.1-mini'],
    defaultTtsModel: 'tts-1',
    voiceCapability: 'direct_audio',
    capabilityBadge: '海外语音对话',
    keyPlaceholder: 'sk-proj-...'
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    modelHints: ['deepseek-chat'],
    voiceCapability: 'text_only',
    capabilityBadge: '仅打字模式',
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    modelHints: ['Qwen/Qwen2.5-7B-Instruct', 'deepseek-ai/DeepSeek-V3'],
    voiceCapability: 'text_only',
    capabilityBadge: '仅打字模式',
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    modelHints: ['glm-4-flash'],
    voiceCapability: 'text_only',
    capabilityBadge: '仅打字模式',
    keyPlaceholder: '输入智谱 API Key'
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    modelHints: ['moonshot-v1-8k'],
    voiceCapability: 'text_only',
    capabilityBadge: '仅打字模式',
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'custom',
    label: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    modelHints: [],
    voiceCapability: 'text_only',
    capabilityBadge: '自定义',
    keyPlaceholder: 'sk-...（本地 Ollama 可留空）'
  }
];

export const DEFAULT_ROLEPLAY_API_CONFIG: RoleplayApiConfig = {
  providerId: 'bailian',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  apiKey: '',
  model: 'qwen-flash',
  autoSpeak: true,
  realtimeModel: DEFAULT_BAILIAN_REALTIME_MODEL,
  realtimeVoice: 'auto',
  workspaceId: '',
  rtcProxyUrl: '',
  useHostedRealtime: false,
  useApiTts: true,
  ttsModel: '',
  ttsVoice: 'auto',
  handsFree: true
};

export const ROLEPLAY_API_STORAGE_KEY = 'shici_roleplay_api_v1';
export const ROLEPLAY_API_SESSION_KEY = 'shici_roleplay_api_session_v1';
export const ROLEPLAY_CLOUD_SYNC_OPT_IN_KEY = 'shici_roleplay_cloud_sync_opt_in_v1';
export const ROLEPLAY_CONFIG_UPDATED_EVENT = 'shici:roleplay-config-updated';
export type ApiKeyStorageScope = 'session' | 'local';

/** Opt-in cloud sync for API keys defaults strictly to FALSE (local-only by default). */
export function isRoleplayCloudSyncEnabled(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(ROLEPLAY_CLOUD_SYNC_OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setRoleplayCloudSyncEnabled(enabled: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (enabled) window.localStorage.setItem(ROLEPLAY_CLOUD_SYNC_OPT_IN_KEY, '1');
    else window.localStorage.removeItem(ROLEPLAY_CLOUD_SYNC_OPT_IN_KEY);
  } catch {
    // ignore storage errors
  }
}

export const AGENT_CONFIG_PROMPT = `请帮我配置「拾词」英语情景口语的 AI 接口。
国内用户优先推荐阿里云百炼（支持端到端低延迟 WebRTC 真人实时语音，模型 qwen-flash + qwen3-omni-flash-realtime），也支持 Gemini（原生音频直听）、OpenAI、DeepSeek、硅基流动、智谱 GLM、Kimi 或本地 Ollama。只输出一段可直接粘贴的 JSON（不要多余解释）：
{"providerId":"bailian","baseUrl":"https://dashscope.aliyuncs.com/compatible-mode/v1","model":"qwen-flash","realtimeModel":"qwen3-omni-flash-realtime","apiKey":"填入我的API Key"}`;

export function getProviderPreset(id: ApiProviderPresetId): ApiProviderPreset {
  return API_PROVIDER_PRESETS.find((p) => p.id === id) ?? API_PROVIDER_PRESETS[0];
}

export function getDefaultTtsModelForProvider(id: ApiProviderPresetId): string {
  return getProviderPreset(id).defaultTtsModel ?? '';
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
}

export function buildEndpointUrl(baseUrl: string, path: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export function isLocalEndpoint(baseUrl: string): boolean {
  const clean = normalizeBaseUrl(baseUrl);
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(clean);
}

/** Remote endpoints must use HTTPS; plaintext HTTP is only allowed for localhost/loopback. */
export function isSecureEndpointUrl(baseUrl: string): boolean {
  const clean = normalizeBaseUrl(baseUrl);
  if (!clean) return false;
  if (/^https:\/\//i.test(clean)) return true;
  return isLocalEndpoint(clean);
}

/**
 * Default stateless SDP exchange proxy URL (derived from configured Supabase project or explicit env override).
 */
export function getDefaultRtcProxyUrl(): string {
  const explicit = normalizeBaseUrl((import.meta.env.VITE_ROLEPLAY_RTC_PROXY_URL || '').trim());
  if (explicit && isSecureEndpointUrl(explicit)) return explicit;
  const supabaseUrl = normalizeBaseUrl((import.meta.env.VITE_SUPABASE_URL || '').trim());
  if (supabaseUrl && isSecureEndpointUrl(supabaseUrl)) {
    return `${supabaseUrl}/functions/v1/roleplay-rtc-session`;
  }
  return '';
}

export function resolveRtcProxyUrl(config?: RoleplayApiConfig): string {
  const custom = normalizeBaseUrl(config?.rtcProxyUrl || '');
  if (custom && isSecureEndpointUrl(custom)) return custom;
  return getDefaultRtcProxyUrl();
}

export function canUseBailianRealtime(
  config?: RoleplayApiConfig,
  hasSupabaseSession = false
): boolean {
  if (!config || config.providerId !== 'bailian') return false;
  const proxyUrl = resolveRtcProxyUrl(config);
  if (!proxyUrl) return false;
  if (config.apiKey.trim()) return true;
  return Boolean(config.useHostedRealtime) && hasSupabaseSession;
}

export function isApiConfigReady(config: RoleplayApiConfig, hasSupabaseSession = false): boolean {
  if (canUseBailianRealtime(config, hasSupabaseSession)) return true;
  const base = normalizeBaseUrl(config.baseUrl);
  const model = config.model.trim();
  if (!base || !isSecureEndpointUrl(base) || !model) return false;
  return isLocalEndpoint(base) || config.apiKey.trim().length > 0;
}

export function maskApiKey(rawKey: string): string {
  const key = rawKey.trim();
  if (!key) return '（本机免密钥）';
  if (key.length <= 8) return `${key.slice(0, 2)}••••`;
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}

function inferProviderByUrl(baseUrl: string): ApiProviderPresetId | null {
  const lower = baseUrl.toLowerCase();
  if (lower.includes('dashscope.aliyuncs.com') || lower.includes('maas.aliyuncs.com')) return 'bailian';
  if (lower.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (lower.includes('api.deepseek.com')) return 'deepseek';
  if (lower.includes('api.openai.com')) return 'openai';
  if (lower.includes('siliconflow.cn')) return 'siliconflow';
  if (lower.includes('bigmodel.cn')) return 'zhipu';
  if (lower.includes('moonshot.cn')) return 'moonshot';
  return null;
}

function normalizeProviderId(raw: string | undefined, baseUrl: string): ApiProviderPresetId {
  const lower = (raw || '').trim().toLowerCase();
  if (
    lower === 'bailian' ||
    lower === 'dashscope' ||
    lower === 'aliyun' ||
    lower === 'qwen' ||
    lower === '百炼' ||
    lower === '阿里云' ||
    lower === '阿里云百炼'
  ) {
    return 'bailian';
  }
  if (lower === 'google' || lower === 'google-ai' || lower === 'gemini') return 'gemini';
  if (lower === 'deepseek') return 'deepseek';
  if (lower === 'openai' || lower === 'chatgpt') return 'openai';
  if (lower === 'siliconflow' || lower === '硅基流动') return 'siliconflow';
  if (lower === 'zhipu' || lower === 'glm' || lower === '智谱') return 'zhipu';
  if (lower === 'moonshot' || lower === 'kimi') return 'moonshot';
  if (lower === 'custom' || lower === 'ollama') return 'custom';
  const inferred = inferProviderByUrl(baseUrl);
  if (inferred) return inferred;
  return baseUrl ? 'custom' : 'bailian';
}

export type AgentConfigParseResult =
  | { ok: true; config: RoleplayApiConfig; summary: string }
  | { ok: false; error: string };

/**
 * Parse configuration snippets generated by an external AI agent:
 * supports JSON (plain or fenced in markdown), .env / shell export lines,
 * or a bare Google AI Studio key (`AIza...`).
 */
export function parseAgentConfigSnippet(
  rawInput: string,
  fallback: RoleplayApiConfig = DEFAULT_ROLEPLAY_API_CONFIG
): AgentConfigParseResult {
  const raw = rawInput.trim();
  if (!raw) {
    return { ok: false, error: '请先粘贴智能体返回的配置内容。' };
  }

  let providerRaw: string | undefined;
  let baseUrl = '';
  let model = '';
  let realtimeModel = '';
  let workspaceId = '';
  let rtcProxyUrl = '';
  let apiKey = '';
  let autoSpeak = fallback.autoSpeak;

  // 1. Try JSON extraction (plain JSON or fenced ```json ... ``` inside prose)
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
      const pickStr = (...keys: string[]) => {
        for (const k of keys) {
          const v = obj[k];
          if (typeof v === 'string' && v.trim()) return v.trim();
        }
        return '';
      };
      providerRaw = pickStr('providerId', 'provider', 'vendor');
      baseUrl = pickStr('baseUrl', 'base_url', 'endpoint', 'apiBase', 'url');
      model = pickStr('model', 'modelName', 'model_name');
      realtimeModel = pickStr('realtimeModel', 'realtime_model');
      workspaceId = pickStr('workspaceId', 'workspace_id');
      rtcProxyUrl = pickStr('rtcProxyUrl', 'rtc_proxy_url');
      apiKey = pickStr('apiKey', 'api_key', 'key', 'token');
      if (typeof obj.autoSpeak === 'boolean') autoSpeak = obj.autoSpeak;
    } catch {
      // Fall through to .env / key parsing
    }
  }

  // 2. Try .env / shell `export KEY=VALUE` format
  if (!apiKey && !baseUrl) {
    const envMap = new Map<string, string>();
    for (const line of raw.split(/\r?\n/)) {
      const cleaned = line.trim().replace(/^export\s+/i, '');
      const m = cleaned.match(/^([A-Z0-9_]+)\s*=\s*(.+)$/i);
      if (!m) continue;
      const k = m[1].toUpperCase();
      const v = m[2].trim().replace(/^["']|["']$/g, '').trim();
      if (v) envMap.set(k, v);
    }

    const rawOllamaHost = envMap.get('OLLAMA_HOST') || '';
    const ollamaUrl = rawOllamaHost
      ? /\/v1\/?$/i.test(rawOllamaHost)
        ? rawOllamaHost
        : `${normalizeBaseUrl(rawOllamaHost)}/v1`
      : '';
    baseUrl =
      envMap.get('OPENAI_BASE_URL') ||
      envMap.get('API_BASE_URL') ||
      envMap.get('BASE_URL') ||
      ollamaUrl;
    model = envMap.get('OPENAI_MODEL') || envMap.get('MODEL') || envMap.get('GEMINI_MODEL') || '';
    realtimeModel = envMap.get('DASHSCOPE_REALTIME_MODEL') || envMap.get('REALTIME_MODEL') || '';
    workspaceId = envMap.get('DASHSCOPE_WORKSPACE_ID') || envMap.get('WORKSPACE_ID') || '';
    rtcProxyUrl = envMap.get('ROLEPLAY_RTC_PROXY_URL') || envMap.get('RTC_PROXY_URL') || '';

    const envKeyProviders: [string, ApiProviderPresetId][] = [
      ['DASHSCOPE_API_KEY', 'bailian'],
      ['BAILIAN_API_KEY', 'bailian'],
      ['GEMINI_API_KEY', 'gemini'],
      ['GOOGLE_API_KEY', 'gemini'],
      ['DEEPSEEK_API_KEY', 'deepseek'],
      ['OPENAI_API_KEY', 'openai'],
      ['SILICONFLOW_API_KEY', 'siliconflow'],
      ['ZHIPU_API_KEY', 'zhipu'],
      ['MOONSHOT_API_KEY', 'moonshot'],
      ['KIMI_API_KEY', 'moonshot'],
      ['API_KEY', 'custom']
    ];

    for (const [envKey, pid] of envKeyProviders) {
      const val = envMap.get(envKey);
      if (val) {
        apiKey = val;
        const isGenericOpenAiOverride =
          envKey === 'OPENAI_API_KEY' && Boolean(baseUrl) && !baseUrl.toLowerCase().includes('api.openai.com');
        providerRaw = pid === 'custom' || isGenericOpenAiOverride ? undefined : pid;
        break;
      }
    }
  }

  // 3. Fallback: bare Google AI Studio key (`AIza...` or `AQ....`) or bare localhost Ollama URL
  if (!apiKey && !baseUrl) {
    const bareGemini = raw.match(/\b((?:AIza[0-9A-Za-z_-]{20,})|(?:AQ\.[0-9A-Za-z._-]{25,}))\b/);
    if (bareGemini) {
      providerRaw = 'gemini';
      apiKey = bareGemini[1];
    } else {
      const bareLocal = raw.match(/(https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?[^\s"'`]*)/i);
      if (bareLocal) {
        providerRaw = 'custom';
        baseUrl = bareLocal[1];
      }
    }
  }

  // Reject unfilled placeholder strings
  if (
    /^(填入|请填入|你的|<[^>]+>|\[[^\]]+\]|your[_-]?.*key|replace[_-]?.*|xxx+|sk-\.\.\.|aiza\.\.\.|sk-x{4,})/i.test(
      apiKey
    )
  ) {
    return { ok: false, error: '检测到占位文字，请先填入真实 API Key 后再导入。' };
  }

  const providerId = normalizeProviderId(providerRaw, baseUrl);
  const preset = getProviderPreset(providerId);
  const resolvedBaseUrl = normalizeBaseUrl(baseUrl || preset.baseUrl);
  let resolvedModel = (model || preset.defaultModel || (isLocalEndpoint(resolvedBaseUrl) ? 'llama3.2' : '')).trim();
  if (providerId === 'gemini' && resolvedModel === 'gemini-3.8-flash') {
    resolvedModel = getProviderPreset('gemini').defaultModel;
  }

  if (!resolvedBaseUrl) {
    return { ok: false, error: '未识别到有效的接口地址或 API Key，请粘贴智能体输出的 JSON 或 .env 片段。' };
  }
  if (!isSecureEndpointUrl(resolvedBaseUrl)) {
    return { ok: false, error: '出于安全原因，非本机接口必须使用 https:// 地址，拒绝明文 http:// 传输密钥。' };
  }
  if (rtcProxyUrl && !isSecureEndpointUrl(rtcProxyUrl)) {
    return { ok: false, error: '实时语音中转地址必须使用 https://（或本机 localhost）。' };
  }
  if (!isLocalEndpoint(resolvedBaseUrl) && !apiKey) {
    return { ok: false, error: '未检测到 API Key，请确认智能体返回中已包含有效的 apiKey。' };
  }
  if (!resolvedModel) {
    return { ok: false, error: '未检测到模型名称，请补充 model 字段。' };
  }

  const config: RoleplayApiConfig = {
    providerId,
    baseUrl: resolvedBaseUrl,
    apiKey: apiKey.trim(),
    model: resolvedModel,
    autoSpeak,
    realtimeModel: realtimeModel || preset.defaultRealtimeModel || fallback.realtimeModel,
    realtimeVoice: fallback.realtimeVoice ?? 'auto',
    workspaceId: workspaceId || fallback.workspaceId || '',
    rtcProxyUrl: rtcProxyUrl ? normalizeBaseUrl(rtcProxyUrl) : fallback.rtcProxyUrl || '',
    useHostedRealtime: false,
    useApiTts: fallback.useApiTts ?? true,
    ttsModel: preset.defaultTtsModel ?? '',
    ttsVoice: 'auto',
    handsFree: fallback.handsFree ?? true
  };

  return {
    ok: true,
    config,
    summary: `${preset.label} · ${providerId === 'bailian' ? config.realtimeModel || resolvedModel : resolvedModel}`
  };
}

function parseStoredRoleplayConfig(raw: string): RoleplayApiConfig {
  const parsed = JSON.parse(raw) as Partial<RoleplayApiConfig> & { providerId?: string };
  const known = API_PROVIDER_PRESETS.some((p) => p.id === parsed.providerId);
  const providerId: ApiProviderPresetId = known
    ? (parsed.providerId as ApiProviderPresetId)
    : 'custom';
  const preset = getProviderPreset(providerId);

  const merged: RoleplayApiConfig = {
    ...DEFAULT_ROLEPLAY_API_CONFIG,
    ...parsed,
    providerId
  };

  // Migrate legacy retired Gemini model without clobbering user's apiKey
  if (merged.providerId === 'gemini' && merged.model === 'gemini-3.8-flash') {
    merged.model = getProviderPreset('gemini').defaultModel;
  }

  // Repair stale Gemini ttsModel left on non-Gemini presets from older UI bug
  if (merged.providerId === 'openai' && merged.ttsModel && /gemini/i.test(merged.ttsModel)) {
    merged.ttsModel = preset.defaultTtsModel ?? 'tts-1';
  }

  return merged;
}

function emitRoleplayConfigUpdated(config: RoleplayApiConfig): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent<RoleplayApiConfig>(ROLEPLAY_CONFIG_UPDATED_EVENT, { detail: config }));
    }
  } catch {
    // ignore in non-DOM test environments
  }
}

export function getRoleplayApiStorageScope(): ApiKeyStorageScope {
  try {
    if (typeof window !== 'undefined') {
      if (window.localStorage?.getItem(ROLEPLAY_API_STORAGE_KEY)) {
        return 'local';
      }
      if (window.sessionStorage?.getItem(ROLEPLAY_API_SESSION_KEY)) {
        return 'session';
      }
    }
  } catch {
    // ignore
  }
  // Default to persistent local storage so users never have to re-enter their API key on reload/reopen
  return 'local';
}

export function loadRoleplayApiConfig(): RoleplayApiConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_ROLEPLAY_API_CONFIG };
    const localRaw = window.localStorage?.getItem(ROLEPLAY_API_STORAGE_KEY);
    if (localRaw) return parseStoredRoleplayConfig(localRaw);
    const sessionRaw = window.sessionStorage?.getItem(ROLEPLAY_API_SESSION_KEY);
    if (sessionRaw) return parseStoredRoleplayConfig(sessionRaw);
    return { ...DEFAULT_ROLEPLAY_API_CONFIG };
  } catch {
    return { ...DEFAULT_ROLEPLAY_API_CONFIG };
  }
}

export function saveRoleplayApiConfig(
  config: RoleplayApiConfig,
  scope: ApiKeyStorageScope = 'local'
): RoleplayApiConfig {
  const cleaned: RoleplayApiConfig = {
    ...config,
    baseUrl: normalizeBaseUrl(config.baseUrl),
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    realtimeModel: config.realtimeModel?.trim() || undefined,
    workspaceId: config.workspaceId?.trim() || '',
    rtcProxyUrl: config.rtcProxyUrl ? normalizeBaseUrl(config.rtcProxyUrl) : ''
  };
  const serialized = JSON.stringify(cleaned);
  try {
    if (typeof window === 'undefined') return cleaned;
    const useSession = scope === 'session' && Boolean(window.sessionStorage);
    if (useSession) {
      window.sessionStorage.setItem(ROLEPLAY_API_SESSION_KEY, serialized);
      window.localStorage?.removeItem(ROLEPLAY_API_STORAGE_KEY);
    } else if (window.localStorage) {
      window.localStorage.setItem(ROLEPLAY_API_STORAGE_KEY, serialized);
      window.sessionStorage?.removeItem(ROLEPLAY_API_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emitRoleplayConfigUpdated(cleaned);
  return cleaned;
}

export function clearRoleplayApiConfig(): RoleplayApiConfig {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage?.removeItem(ROLEPLAY_API_SESSION_KEY);
      window.localStorage?.removeItem(ROLEPLAY_API_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  const reset = { ...DEFAULT_ROLEPLAY_API_CONFIG };
  emitRoleplayConfigUpdated(reset);
  return reset;
}

function hasMeaningfulConfig(config: RoleplayApiConfig): boolean {
  return Boolean(
    config.apiKey.trim() ||
      config.useHostedRealtime ||
      (config.baseUrl && isLocalEndpoint(config.baseUrl))
  );
}

/**
 * Encrypt the user's roleplay API config client-side with AES-256-GCM before uploading
 * to Supabase (`user_roleplay_configs`). Refuses to upload plaintext if passphrase is missing/weak.
 */
export async function pushRoleplayApiConfigToCloud(
  client: SupabaseClient,
  userId: string,
  config: RoleplayApiConfig,
  passphrase: string
): Promise<{ ok: boolean; error?: string }> {
  if (!userId || !hasMeaningfulConfig(config)) {
    return { ok: false, error: '当前没有可上传的有效配置。' };
  }
  const secret = (passphrase || '').trim();
  if (secret.length < 6) {
    return { ok: false, error: '出于安全考虑，云同步必须设置至少 6 位客户端加密口令（严禁明文上传密钥）。' };
  }
  try {
    const encryptedEnvelope = await encryptJsonWithPassphrase(config, secret);
    const { error } = await client.from('user_roleplay_configs').upsert(
      {
        user_id: userId,
        config: encryptedEnvelope,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'user_id' }
    );
    if (error) return { ok: false, error: error.message || '云端保存失败' };
    setRoleplayCloudSyncEnabled(true);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '客户端加密失败' };
  }
}

/** Delete the authenticated user's saved cloud roleplay API config when user explicitly clears it. */
export async function deleteRoleplayApiConfigFromCloud(
  client: SupabaseClient,
  userId: string
): Promise<boolean> {
  if (!userId) return false;
  try {
    const { error } = await client.from('user_roleplay_configs').delete().eq('user_id', userId);
    if (!error) setRoleplayCloudSyncEnabled(false);
    return !error;
  } catch {
    return false;
  }
}

export type RoleplayCloudSyncResult = {
  status: 'none' | 'decrypted' | 'needs_passphrase' | 'legacy_plaintext' | 'error';
  config?: RoleplayApiConfig;
  error?: string;
};

/**
 * Inspect/restore the authenticated user's cloud roleplay API config.
 * - NEVER auto-uploads local API keys to the cloud.
 * - Decrypts AES-GCM envelopes strictly client-side when the user supplies a passphrase.
 */
export async function syncRoleplayApiConfigFromCloud(
  client: SupabaseClient,
  userId: string,
  passphrase?: string
): Promise<RoleplayCloudSyncResult> {
  if (!userId) return { status: 'none' };
  try {
    const { data, error } = await client
      .from('user_roleplay_configs')
      .select('config')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return { status: 'error', error: error.message };

    const rawCloud = (data as { config?: unknown } | null)?.config;
    if (!rawCloud || typeof rawCloud !== 'object') {
      return { status: 'none' };
    }

    if (isEncryptedPayload(rawCloud)) {
      const secret = (passphrase || '').trim();
      if (!secret) {
        return { status: 'needs_passphrase' };
      }
      const decrypted = await decryptJsonWithPassphrase<RoleplayApiConfig>(rawCloud, secret);
      const parsed = parseStoredRoleplayConfig(JSON.stringify(decrypted));
      if (hasMeaningfulConfig(parsed)) {
        const saved = saveRoleplayApiConfig(parsed, 'local');
        setRoleplayCloudSyncEnabled(true);
        return { status: 'decrypted', config: saved };
      }
      return { status: 'none' };
    }

    // Legacy plaintext record created prior to Stage 4 encryption
    const parsedLegacy = parseStoredRoleplayConfig(JSON.stringify(rawCloud));
    if (hasMeaningfulConfig(parsedLegacy)) {
      return { status: 'legacy_plaintext', config: parsedLegacy };
    }
    return { status: 'none' };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : '读取云端加密配置失败'
    };
  }
}
