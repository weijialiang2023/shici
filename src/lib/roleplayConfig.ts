import type {
  ApiProviderPresetId,
  RoleplayApiConfig,
  RoleplayHistoryItem
} from '../types/roleplay';

export interface ApiProviderPreset {
  id: ApiProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  modelHints: string[];
  keyPlaceholder: string;
  supportsAudioApi?: boolean;
}

export const API_PROVIDER_PRESETS: ApiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.8-flash',
    modelHints: ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'],
    keyPlaceholder: 'AIza...'
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    modelHints: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    modelHints: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    keyPlaceholder: 'sk-proj-...',
    supportsAudioApi: true
  },
  {
    id: 'siliconflow',
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    modelHints: ['Qwen/Qwen2.5-7B-Instruct', 'Qwen/Qwen2.5-72B-Instruct', 'deepseek-ai/DeepSeek-V3'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    modelHints: ['glm-4-flash', 'glm-4-air', 'glm-4-plus'],
    keyPlaceholder: '输入智谱 API Key'
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    modelHints: ['moonshot-v1-8k', 'kimi-k2-0711-preview'],
    keyPlaceholder: 'sk-...'
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    modelHints: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    keyPlaceholder: 'gsk_...',
    supportsAudioApi: true
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-3.1-flash-lite',
    modelHints: ['google/gemini-3.1-flash-lite', 'openai/gpt-4o-mini', 'anthropic/claude-3.5-haiku'],
    keyPlaceholder: 'sk-or-...'
  },
  {
    id: 'custom',
    label: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    modelHints: [],
    keyPlaceholder: 'sk-...（本地 Ollama 可留空或填 ollama）'
  }
];

export const DEFAULT_ROLEPLAY_API_CONFIG: RoleplayApiConfig = {
  providerId: 'gemini',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  apiKey: '',
  model: 'gemini-3.8-flash',
  speechRate: 0.94,
  autoSpeak: true,
  handsFree: true,
  useApiStt: false,
  sttModel: 'whisper-1',
  useApiTts: false,
  ttsModel: 'tts-1',
  ttsVoice: 'alloy'
};

export const ROLEPLAY_API_STORAGE_KEY = 'shici_roleplay_api_v1';
export const ROLEPLAY_HISTORY_STORAGE_KEY = 'shici_roleplay_history_v1';

export function getProviderPreset(id: ApiProviderPresetId): ApiProviderPreset {
  return API_PROVIDER_PRESETS.find((p) => p.id === id) ?? API_PROVIDER_PRESETS[0];
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  // Strip accidental trailing /chat/completions so users can paste either form
  return trimmed.replace(/\/chat\/completions$/i, '');
}

export function buildEndpointUrl(baseUrl: string, path: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export function isApiConfigReady(config: RoleplayApiConfig): boolean {
  const base = normalizeBaseUrl(config.baseUrl);
  const model = config.model.trim();
  if (!base || !/^https?:\/\//i.test(base) || !model) return false;
  // Allow localhost / local Ollama without API key
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?/i.test(base);
  return isLocal || config.apiKey.trim().length > 0;
}

export function loadRoleplayApiConfig(): RoleplayApiConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_ROLEPLAY_API_CONFIG };
    }
    const raw = window.localStorage.getItem(ROLEPLAY_API_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ROLEPLAY_API_CONFIG };
    const parsed = JSON.parse(raw) as Partial<RoleplayApiConfig>;
    const merged: RoleplayApiConfig = {
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      ...parsed,
      speechRate: Math.max(0.7, Math.min(1.25, Number(parsed.speechRate) || 0.94))
    };

    // Upgrade previous unconfigured default to Gemini 3.8 Flash
    if (!merged.apiKey.trim() && parsed.providerId === 'deepseek') {
      merged.providerId = 'gemini';
      merged.baseUrl = DEFAULT_ROLEPLAY_API_CONFIG.baseUrl;
      merged.model = DEFAULT_ROLEPLAY_API_CONFIG.model;
    }

    // Upgrade retired/deprecated Gemini model strings automatically
    if (
      merged.providerId === 'gemini' &&
      (merged.model === 'gemini-2.0-flash' || merged.model === 'gemini-2.5-flash')
    ) {
      merged.model = 'gemini-3.8-flash';
    }

    return merged;
  } catch {
    return { ...DEFAULT_ROLEPLAY_API_CONFIG };
  }
}

export function saveRoleplayApiConfig(config: RoleplayApiConfig): RoleplayApiConfig {
  const cleaned: RoleplayApiConfig = {
    ...config,
    baseUrl: normalizeBaseUrl(config.baseUrl),
    apiKey: config.apiKey.trim(),
    model: config.model.trim(),
    speechRate: Math.max(0.7, Math.min(1.25, Number(config.speechRate) || 0.94))
  };
  try {
    window.localStorage.setItem(ROLEPLAY_API_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function loadRoleplayHistory(): RoleplayHistoryItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(ROLEPLAY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RoleplayHistoryItem[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function appendRoleplayHistory(entry: RoleplayHistoryItem): RoleplayHistoryItem[] {
  const next = [entry, ...loadRoleplayHistory().filter((h) => h.id !== entry.id)].slice(0, 30);
  try {
    window.localStorage.setItem(ROLEPLAY_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}
