import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEndpointUrl,
  DEFAULT_ROLEPLAY_API_CONFIG,
  isApiConfigReady,
  loadRoleplayApiConfig,
  normalizeBaseUrl,
  saveRoleplayApiConfig
} from '../roleplayConfig';
import {
  BUILTIN_SCENARIOS,
  deleteCustomScenario,
  loadCustomScenarios,
  saveCustomScenario
} from '../roleplayScenarios';
import {
  buildRoleplaySystemPrompt,
  extractJsonBlock,
  formatApiError,
  parseAiTurnPayload,
  sendRoleplayTurn,
  testApiConnection
} from '../roleplayAi';
import { isBrowserSpeechRecognitionSupported, mapSpeechError } from '../voiceEngine';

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

describe('real-world AI voice roleplay modules', () => {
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

  it('normalizes user API endpoints and validates local vs remote API config', () => {
    expect(normalizeBaseUrl('https://api.deepseek.com/v1/')).toBe('https://api.deepseek.com/v1');
    expect(normalizeBaseUrl('https://api.openai.com/v1/chat/completions')).toBe(
      'https://api.openai.com/v1'
    );
    expect(buildEndpointUrl('https://api.openai.com/v1/', '/chat/completions')).toBe(
      'https://api.openai.com/v1/chat/completions'
    );

    expect(DEFAULT_ROLEPLAY_API_CONFIG.providerId).toBe('gemini');
    expect(DEFAULT_ROLEPLAY_API_CONFIG.model).toBe('gemini-3.8-flash');

    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: '' })).toBe(false);
    expect(isApiConfigReady({ ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-test-123' })).toBe(true);

    // Migrates retired gemini-2.0-flash to active gemini-3.8-flash on load
    saveRoleplayApiConfig({
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      providerId: 'gemini',
      model: 'gemini-2.0-flash',
      apiKey: 'AIza-old-saved'
    });
    expect(loadRoleplayApiConfig().model).toBe('gemini-3.8-flash');

    // Local Ollama endpoint allowed without API key
    expect(
      isApiConfigReady({
        ...DEFAULT_ROLEPLAY_API_CONFIG,
        providerId: 'custom',
        baseUrl: 'http://localhost:11434/v1',
        apiKey: '',
        model: 'qwen2.5:7b'
      })
    ).toBe(true);

    const saved = saveRoleplayApiConfig({
      ...DEFAULT_ROLEPLAY_API_CONFIG,
      baseUrl: 'https://api.deepseek.com/v1/chat/completions',
      apiKey: '  sk-abc  ',
      speechRate: 2.5
    });
    expect(saved.baseUrl).toBe('https://api.deepseek.com/v1');
    expect(saved.apiKey).toBe('sk-abc');
    expect(saved.speechRate).toBe(1.25);
    expect(loadRoleplayApiConfig().apiKey).toBe('sk-abc');
  });

  it('provides rich builtin scenarios and supports saving/deleting custom scenarios', () => {
    expect(BUILTIN_SCENARIOS.length).toBeGreaterThanOrEqual(10);
    for (const s of BUILTIN_SCENARIOS) {
      expect(s.missions.length).toBeGreaterThanOrEqual(2);
      expect(s.openingLine.length).toBeGreaterThan(10);
      expect(s.usefulPhrases.length).toBeGreaterThanOrEqual(3);
    }

    const custom = {
      ...BUILTIN_SCENARIOS[0],
      id: 'custom_rent_flat',
      title: '伦敦租房看房沟通'
    };
    saveCustomScenario(custom);
    expect(loadCustomScenarios().map((s) => s.id)).toEqual(['custom_rent_flat']);
    deleteCustomScenario('custom_rent_flat');
    expect(loadCustomScenarios()).toEqual([]);
  });

  it('parses structured JSON, fenced JSON, and plain-text fallbacks safely', () => {
    const clean = parseAiTurnPayload(
      JSON.stringify({
        reply: 'Sure! How long will you be staying in London?',
        translation: '好的！您打算在伦敦停留多久？',
        coaching: {
          score: 4,
          feedback: '表达清楚自然',
          betterWay: "I'm visiting London for a ten-day sightseeing trip."
        },
        completedMissions: [0, 99, -1],
        suggestedReplies: ['For ten days.', 'Just a week.']
      }),
      3
    );
    expect(clean.reply).toBe('Sure! How long will you be staying in London?');
    expect(clean.coaching?.score).toBe(4);
    expect(clean.completedMissions).toEqual([0]);
    expect(clean.suggestedReplies).toEqual(['For ten days.', 'Just a week.']);

    const fenced = extractJsonBlock('Here is JSON:\n```json\n{"reply":"Hello!"}\n```');
    expect(fenced?.reply).toBe('Hello!');

    const plainFallback = parseAiTurnPayload('Welcome! What would you like to order?', 3);
    expect(plainFallback.reply).toBe('Welcome! What would you like to order?');
    expect(plainFallback.completedMissions).toEqual([]);
  });

  it('builds focused system prompts and sends/tests OpenAI-compatible requests cleanly', async () => {
    const scenario = BUILTIN_SCENARIOS[0];
    const prompt = buildRoleplaySystemPrompt(scenario, 'B1', ['accommodation', 'itinerary']);
    expect(prompt).toContain(scenario.aiRole);
    expect(prompt).toContain('accommodation');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: 'Got it. Where will you be staying during your trip?',
                translation: '明白了，请问您旅行期间住在哪里？',
                coaching: {
                  score: 5,
                  feedback: '非常地道！',
                  betterWay: "I'm here for sightseeing."
                },
                completedMissions: [0],
                suggestedReplies: ["I'm staying at the Hilton downtown."]
              })
            }
          }
        ]
      })
    });
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const cfg = { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: 'AIza-live-test' };
    const ping = await testApiConnection(cfg);
    expect(ping.ok).toBe(true);

    const turn = await sendRoleplayTurn({
      config: cfg,
      scenario,
      difficulty: 'B1',
      history: [{ id: 'm0', role: 'assistant', content: scenario.openingLine, timestamp: 1 }],
      userText: "I'm here for sightseeing.",
      challengeWords: ['accommodation']
    });
    expect(turn.reply).toContain('Where will you be staying');
    expect(turn.completedMissions).toEqual([0]);

    const secondCallBody = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(secondCallBody.model).toBe('gemini-3.8-flash');
    expect(secondCallBody.reasoning_effort).toBe('low');
    expect(secondCallBody.response_format).toEqual({ type: 'json_object' });
    expect(secondCallBody.max_tokens).toBeGreaterThanOrEqual(1200);

    expect(formatApiError(401)).toContain('API Key');
    expect(mapSpeechError('not-allowed')).toContain('麦克风权限');
    expect(mapSpeechError('network')).toContain('Whisper');
    expect(isBrowserSpeechRecognitionSupported()).toBe(false);
  });
});
