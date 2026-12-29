import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callHostedRoleplayApi,
  getGuestQuotaSnapshot,
  isQuotaExceededError,
  QuotaExceededError
} from '../hostedRoleplayClient';
import { sendRoleplayTurn } from '../roleplayAi';
import { DEFAULT_ROLEPLAY_API_CONFIG } from '../roleplayConfig';
import { BUILTIN_SCENARIOS } from '../roleplayScenarios';
import {
  clearCachedMembership,
  loadCachedMembership
} from '../membership';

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

describe('hosted roleplay proxy client', () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key');
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true
    });
    clearCachedMembership();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true
    });
  });

  it('sends apikey and Authorization Bearer headers and updates live guest quota on 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: JSON.stringify({ reply: 'Welcome!', translation: '欢迎！' }),
        quota: { tier: 'guest', used: 2, limit: 6, reason: 'ok' }
      })
    } as Response);
    globalThis.fetch = fetchMock;

    const res = await callHostedRoleplayApi<{ content: string }>({
      action: 'chat',
      messages: [{ role: 'user', content: 'Hi' }]
    });

    expect(res.content).toContain('Welcome!');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://demo.supabase.co/functions/v1/roleplay-chat');
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe('anon-test-key');
    expect(headers.Authorization).toBe('Bearer anon-test-key');

    expect(getGuestQuotaSnapshot()).toEqual({ used: 2, limit: 6 });
  });

  it('throws typed QuotaExceededError on HTTP 429 and updates membership cache', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: '今日免费版口语额度（15 轮）已用完，开通拾词 Pro 立即解锁每日 150 轮。',
        code: 'QUOTA_EXCEEDED',
        tier: 'free',
        used: 15,
        limit: 15
      })
    } as Response);

    let caught: unknown = null;
    try {
      await callHostedRoleplayApi({ action: 'chat', messages: [{ role: 'user', content: 'Hi' }] });
    } catch (err) {
      caught = err;
    }

    expect(isQuotaExceededError(caught)).toBe(true);
    expect((caught as QuotaExceededError).tier).toBe('free');
    expect((caught as QuotaExceededError).used).toBe(15);
    expect((caught as QuotaExceededError).limit).toBe(15);
    expect(loadCachedMembership().dailyChatUsed).toBe(15);
    expect(loadCachedMembership().dailyChatLimit).toBe(15);
  });

  it('routes sendRoleplayTurn through hosted proxy without any client API key', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: JSON.stringify({
          reply: 'Sure, may I see your passport please?',
          translation: '当然，请出示您的护照。',
          goalsAchieved: [0]
        }),
        quota: { tier: 'pro', used: 12, limit: 150, reason: 'ok' }
      })
    } as Response);
    globalThis.fetch = fetchMock;

    const result = await sendRoleplayTurn({
      config: { ...DEFAULT_ROLEPLAY_API_CONFIG, apiKey: '' },
      scenario: BUILTIN_SCENARIOS[0],
      history: [],
      userText: 'Hello, I am here for a summer program.'
    });

    expect(result.reply).toBe('Sure, may I see your passport please?');
    expect(result.goalsAchieved).toEqual([0]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://demo.supabase.co/functions/v1/roleplay-chat');
    const body = JSON.parse(String(init.body)) as { action: string };
    expect(body.action).toBe('chat');
    expect(loadCachedMembership().isPro).toBe(true);
    expect(loadCachedMembership().dailyChatUsed).toBe(12);
    expect(loadCachedMembership().dailyChatLimit).toBe(150);
  });
});
