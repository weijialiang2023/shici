import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEndpointUrl,
  DEFAULT_ROLEPLAY_API_CONFIG,
  isApiConfigReady,
  loadRoleplayApiConfig,
  normalizeBaseUrl,
  saveRoleplayApiConfig
} from '../roleplayConfig';
import { BUILTIN_SCENARIOS } from '../roleplayScenarios';
import {
  buildRoleplaySystemPrompt,
  extractJsonBlock,
  findUsedChallengeWords,
  formatApiError,
  parseAiTurnPayload,
  sendRoleplayTurn,
  testApiConnection
} from '../roleplayAi';
import { mapSpeechError } from '../voiceEngine';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

describe('slimmed vocab-driven roleplay modules', () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createMemoryStorage() },
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true
    });
    globalThis.fetch = originalFetch;
  });

  it('preserves existing localStorage configs and upgrades legacy Gemini default safely', () => {
    expect(normalizeBaseUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1');
    expect(buildEndpointUrl('https://api.openai.com/v1/', '/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions'
    );

    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: '' })).toBe(false);
    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-test' })).toBe(true);

    // Migrates retired gemini-3.8-flash string while keeping user apiKey
    saveRoleplayApiConfig({
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'gemini',
      model: 'gemini-3.8-flash',
      apiKey: 'AIza-saved-key'
    });
    const loaded = loadRoleplayApiConfig();
    expect(loaded.apiKey).toBe('AIza-saved-key');
    expect(loaded.model).toBe('gemini-2.5-flash');

    // Maps legacy removed preset cleanly to 'custom' without dropping baseUrl or key
    window.localStorage.setItem(
      'shici_roleplay_api_v1',
      JSON.stringify({
        providerId: 'groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_keep_me',
        model: 'llama-3.3-70b-versatile'
      })
    );
    const legacyGroq = loadRoleplayApiConfig();
    expect(legacyGroq.providerId).toBe('custom');
    expect(legacyGroq.apiKey).toBe('gsk_keep_me');
    expect(legacyGroq.baseUrl).toBe('https://api.groq.com/openai/v1');
  });

  it('tracks target challenge word usage and parses AI turn JSON', () => {
    const scenario = BUILTIN_SCENARIOS[0];
    const prompt = buildRoleplaySystemPrompt(scenario, ['abandon', 'ability']);
    expect(prompt).toContain('abandon, ability');

    const used = findUsedChallengeWords(
      [
        { role: 'assistant', content: 'Please share your plan with abandon or ability.' },
        { role: 'user', content: 'I decided to abandon the old plan and improve my ability.' }
      ],
      ['abandon', 'ability', 'achieve']
    );
    expect(used).toEqual(['abandon', 'ability']);

    const parsed = parseAiTurnPayload(
      '```json\n{"reply":"Great point!","translation":"说得不错！","coaching":{"score":5,"feedback":"用词准确","betterWay":"I chose to drop the plan."}}\n```'
    );
    expect(parsed.reply).toBe('Great point!');
    expect(parsed.coaching?.score).toBe(5);
    expect(extractJsonBlock('bad')).toBeNull();
  });

  it('maps speech and API errors and tests live turn requests', async () => {
    expect(mapSpeechError('not-allowed')).toContain('麦克风权限');
    expect(formatApiError(401)).toContain('API Key');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: JSON.stringify({ reply: 'OK' }) } }]
      })
    } as Response);

    const okRes = await testApiConnection({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' });
    expect(okRes.ok).toBe(true);

    const turn = await sendRoleplayTurn({
      config: { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'test' },
      scenario: BUILTIN_SCENARIOS[0],
      history: [],
      userText: 'Hello!',
      challengeWords: ['ability']
    });
    expect(turn.reply).toBe('OK');
  });
});
