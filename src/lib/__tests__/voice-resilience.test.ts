import { afterEach, describe, expect, it, vi } from 'vitest';
import { scoreSystemVoice } from '../tts';
import { resetTtsCircuitBreakers, speakRoleplayLine } from '../voiceEngine';
import type { RoleplayApiConfig } from '../../types/roleplay';

const HOSTED_CFG: RoleplayApiConfig = {
  providerId: 'gemini',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  model: 'gemini-3.5-flash-lite',
  apiKey: '',
  autoSpeak: true,
  useApiTts: true
};

describe('voice resilience & China-friendly fallback', () => {
  afterEach(() => {
    resetTtsCircuitBreakers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('scores Microsoft Online Natural and Apple Premium/Enhanced voices above robotic compact defaults', () => {
    const edgeNatural = scoreSystemVoice(
      { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false },
      'en-US',
      'female'
    );
    const applePremium = scoreSystemVoice(
      { name: 'Ava (Premium)', lang: 'en-US', localService: true },
      'en-US',
      'female'
    );
    const appleEnhanced = scoreSystemVoice(
      { name: 'Samantha (Enhanced)', lang: 'en-US', localService: true },
      'en-US',
      'female'
    );
    const appleCompact = scoreSystemVoice(
      { name: 'Samantha', lang: 'en-US', localService: true },
      'en-US',
      'female'
    );

    expect(edgeNatural).toBeGreaterThan(applePremium);
    expect(applePremium).toBeGreaterThan(appleCompact);
    expect(appleEnhanced).toBeGreaterThan(appleCompact);
  });

  it('opens edge TTS circuit breaker after 2 consecutive failures and skips failing edge fetches', async () => {
    vi.stubEnv('VITE_EDGE_TTS_URL', 'https://shici-7ma.pages.dev/api/tts');

    const fetchMock = vi.fn(async () => new Response('boom', { status: 502 }));
    vi.stubGlobal('fetch', fetchMock);

    // First turn fails -> failure #1
    const r1 = await speakRoleplayLine('Hello there.', {
      config: HOSTED_CFG,
      scenarioId: 'cafe_order',
      lang: 'en-US'
    });
    expect(r1).toBe('browser');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second turn fails -> failure #2 -> opens circuit breaker for 90s
    const r2 = await speakRoleplayLine('Nice to meet you.', {
      config: HOSTED_CFG,
      scenarioId: 'cafe_order',
      lang: 'en-US'
    });
    expect(r2).toBe('browser');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Third turn MUST bypass edge TTS immediately without calling fetch!
    const r3 = await speakRoleplayLine('What would you like to drink?', {
      config: HOSTED_CFG,
      scenarioId: 'cafe_order',
      lang: 'en-US'
    });
    expect(r3).toBe('browser');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('routes primary hosted playback to Cloudflare Edge TTS with scenarioId and lang', async () => {
    vi.stubEnv('VITE_EDGE_TTS_URL', '/api/tts');

    const fakeMp3 = new Uint8Array(512);
    const fetchMock = vi.fn(async () => new Response(fakeMp3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }));
    vi.stubGlobal('fetch', fetchMock);

    // Mock minimal Audio so playAudioBlob succeeds in jsdom
    class MockAudio {
      preload = '';
      muted = false;
      src = '';
      playbackRate = 1;
      currentTime = 0;
      onplay: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause() {}
      play() {
        this.onplay?.();
        queueMicrotask(() => this.onended?.());
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Audio', MockAudio);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: () => 'blob:mock-tts',
      revokeObjectURL: () => {}
    });

    const result = await speakRoleplayLine('Passport, please.', {
      config: HOSTED_CFG,
      scenarioId: 'airport_customs',
      lang: 'en-GB'
    });

    expect(result).toBe('neural');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(calledUrl).toBe('/api/tts');
    const parsed = JSON.parse(String(init.body));
    expect(parsed).toMatchObject({
      text: 'Passport, please.',
      scenarioId: 'airport_customs',
      lang: 'en-GB'
    });
  });
});
