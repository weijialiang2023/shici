import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { submitWordFeedback, trackProductEvent } from '../telemetry';

describe('growth funnel & word feedback helpers', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      }
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps trackProductEvent strictly no-op when unconfigured or on localhost', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    trackProductEvent('landing_visit');
    trackProductEvent('pro_modal_open', { hasReason: true });
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test');
    // jsdom defaults to http://localhost
    trackProductEvent('app_enter');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('queues word feedback locally with sanitized text when offline or unconfigured', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');

    const res = await submitWordFeedback({
      wordId: 'gaokao_address',
      wordText: 'address',
      bookId: 'gaokao',
      subject: 'english',
      category: 'meaning',
      note: '联系邮箱 test@example.com 补充考场生义',
      contact: 'student@example.com'
    });

    expect(res).toEqual({ ok: true, mode: 'local' });
    const raw = localStorage.getItem('shici.word_feedback_queue.v1');
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as Array<{
      word_text: string;
      note: string;
      status: string;
    }>;
    expect(parsed).toHaveLength(1);
    expect(parsed[0].word_text).toBe('address');
    expect(parsed[0].status).toBe('open');
    expect(parsed[0].note).not.toContain('test@example.com');
  });
});
