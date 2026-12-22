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
    defaultModel: 'gemini-2.5-flash',
    modelHints: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
    keyPlaceholder: 'AIza...'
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
  model: 'gemini-2.5-flash',
  autoSpeak: true
};

export const ROLEPLAY_API_STORAGE_KEY = 'shici_roleplay_api_v1';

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

export function isApiConfigReady(config: RoleplayApiConfig): boolean {
  const base = normalizeBaseUrl(config.baseUrl);
  const model = config.model.trim();
  if (!base || !/^https?:\/\//i.test(base) || !model) return false;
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
    const parsed = JSON.parse(raw) as Partial<RoleplayApiConfig> & { providerId?: string };

    // Map removed presets (groq / openrouter) safely to custom preserving baseUrl/apiKey/model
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
  } catch {
    return { ...DEFAULT_ROLEPLAY_API_CONFIG };
  }
}

export function saveRoleplayApiConfig(config: RoleplayApiConfig): RoleplayApiConfig {
  const cleaned: RoleplayApiConfig = {
    ...config,
    baseUrl: normalizeBaseUrl(config.baseUrl),
    apiKey: config.apiKey.trim(),
    model: config.model.trim()
  };
  try {
    window.localStorage.setItem(ROLEPLAY_API_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
  return cleaned;
}
