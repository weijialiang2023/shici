import type { ApiProviderPresetId, RoleplayApiConfig } from '../types/roleplay';

export interface ApiProviderPreset {
  id: ApiProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  modelHints: string[];
  keyPlaceholder: string;
}

export const API_PROVIDER_PRESETS: ApiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.5-flash-lite',
    modelHints: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'],
    keyPlaceholder: 'AQ... 或 AIza...'
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    modelHints: ['deepseek-chat'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelHints: ['gpt-4o-mini', 'gpt-4.1-mini'],
    keyPlaceholder: 'sk-proj-...'
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    modelHints: ['Qwen/Qwen2.5-7B-Instruct', 'deepseek-ai/DeepSeek-V3'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    modelHints: ['glm-4-flash'],
    keyPlaceholder: '输入智谱 API Key'
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    modelHints: ['moonshot-v1-8k'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'custom',
    label: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    modelHints: [],
    keyPlaceholder: 'sk-...（本地 Ollama 可留空）'
  }
];

export const DEFAULT_ROLEPLAY_API_CONFIG: RoleplayApiConfig = {
  providerId: 'gemini',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  apiKey: '',
  model: 'gemini-3.5-flash-lite',
  autoSpeak: true,
  useApiTts: true,
  ttsModel: 'gemini-3.8-flash-lite-tts',
  ttsVoice: 'auto',
  handsFree: true
};

export const ROLEPLAY_API_STORAGE_KEY = 'shici_roleplay_api_v1';
export const ROLEPLAY_API_SESSION_KEY = 'shici_roleplay_api_session_v1';
export type ApiKeyStorageScope = 'session' | 'local';

export const AGENT_CONFIG_PROMPT = `请帮我配置「拾词」英语情景口语的 AI 接口。
请优先使用我已有的低延迟对话模型配置（推荐 Gemini 3.5 Flash Lite / Gemini 3.1 Flash Lite 支持原生真人语音通话，或 DeepSeek、OpenAI、硅基流动、智谱 GLM、Kimi、本地 Ollama），只输出一段可直接粘贴的 JSON（不要多余解释）：
{"providerId":"gemini","baseUrl":"https://generativelanguage.googleapis.com/v1beta/openai","model":"gemini-3.5-flash-lite","apiKey":"填入我的API Key"}`;

export function getProviderPreset(id: ApiProviderPresetId): ApiProviderPreset {
  return API_PROVIDER_PRESETS.find((p) => p.id === id) ?? API_PROVIDER_PRESETS[0];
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

export function isApiConfigReady(config: RoleplayApiConfig): boolean {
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
  if (lower === 'google' || lower === 'google-ai' || lower === 'gemini') return 'gemini';
  if (lower === 'deepseek') return 'deepseek';
  if (lower === 'openai' || lower === 'chatgpt') return 'openai';
  if (lower === 'siliconflow' || lower === '硅基流动') return 'siliconflow';
  if (lower === 'zhipu' || lower === 'glm' || lower === '智谱') return 'zhipu';
  if (lower === 'moonshot' || lower === 'kimi') return 'moonshot';
  if (lower === 'custom' || lower === 'ollama') return 'custom';
  const inferred = inferProviderByUrl(baseUrl);
  if (inferred) return inferred;
  return baseUrl ? 'custom' : 'gemini';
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

    const envKeyProviders: [string, ApiProviderPresetId][] = [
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
    resolvedModel = DEFAULT_ROLEPLAY_API_CONFIG.model;
  }

  if (!resolvedBaseUrl) {
    return { ok: false, error: '未识别到有效的接口地址或 API Key，请粘贴智能体输出的 JSON 或 .env 片段。' };
  }
  if (!isSecureEndpointUrl(resolvedBaseUrl)) {
    return { ok: false, error: '出于安全原因，非本机接口必须使用 https:// 地址，拒绝明文 http:// 传输密钥。' };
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
    useApiTts: fallback.useApiTts ?? true,
    ttsModel: fallback.ttsModel ?? DEFAULT_ROLEPLAY_API_CONFIG.ttsModel,
    ttsVoice: fallback.ttsVoice ?? DEFAULT_ROLEPLAY_API_CONFIG.ttsVoice,
    handsFree: fallback.handsFree ?? true
  };

  return {
    ok: true,
    config,
    summary: `${preset.label} · ${resolvedModel}`
  };
}

function parseStoredRoleplayConfig(raw: string): RoleplayApiConfig {
  const parsed = JSON.parse(raw) as Partial<RoleplayApiConfig> & { providerId?: string };
  const known = API_PROVIDER_PRESETS.some((p) => p.id === parsed.providerId);
  const providerId: ApiProviderPresetId = known
    ? (parsed.providerId as ApiProviderPresetId)
    : 'custom';

  const merged: RoleplayApiConfig = {
    ...DEFAULT_ROLEPLAY_API_CONFIG,
    ...parsed,
    providerId
  };

  if (merged.providerId === 'gemini' && merged.model === 'gemini-3.8-flash') {
    merged.model = DEFAULT_ROLEPLAY_API_CONFIG.model;
  }

  return merged;
}

export function getRoleplayApiStorageScope(): ApiKeyStorageScope {
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem(ROLEPLAY_API_STORAGE_KEY)) {
      return 'local';
    }
  } catch {
    // ignore
  }
  return 'session';
}

export function loadRoleplayApiConfig(): RoleplayApiConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_ROLEPLAY_API_CONFIG };
    const sessionRaw = window.sessionStorage?.getItem(ROLEPLAY_API_SESSION_KEY);
    if (sessionRaw) return parseStoredRoleplayConfig(sessionRaw);
    const localRaw = window.localStorage?.getItem(ROLEPLAY_API_STORAGE_KEY);
    if (localRaw) return parseStoredRoleplayConfig(localRaw);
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
    model: config.model.trim()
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
  return { ...DEFAULT_ROLEPLAY_API_CONFIG };
}
