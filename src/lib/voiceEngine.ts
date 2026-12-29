import type { RoleplayApiConfig } from '../types/roleplay';
import { callHostedRoleplayApi } from './hostedRoleplayClient';
import { isHostedAiAvailable } from './membership';
import { buildEndpointUrl, normalizeBaseUrl } from './roleplayConfig';
import { getEdgeTtsUrl } from './siteConfig';
import { speakUtterance, stopSpeaking } from './tts';

export type AccentLang = 'en-US' | 'en-GB' | 'en-AU';

export interface CapturedVoiceUtterance {
  base64: string;
  mimeType: string;
  durationMs: number;
}

export interface SpeakRoleplayOptions {
  rate?: number;
  lang?: AccentLang;
  config?: RoleplayApiConfig;
  scenarioId?: string;
  voiceName?: string;
  onSynthesizing?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
  onFallback?: (reason: string) => void;
}

export const GEMINI_NEURAL_VOICES: { id: string; label: string; desc: string }[] = [
  { id: 'auto', label: '按场景角色自动配音', desc: '不同人物自动匹配自然男/女声' },
  { id: 'Aoede', label: 'Aoede（温暖女声）', desc: '自然亲和，适合日常与服务对话' },
  { id: 'Kore', label: 'Kore（清晰女声）', desc: '干练清晰，适合出行与职场' },
  { id: 'Puck', label: 'Puck（活力男声）', desc: '轻松口语感，适合同学/街头场景' },
  { id: 'Charon', label: 'Charon（沉稳男声）', desc: '低沉稳重，适合边检/面试官' },
  { id: 'Fenrir', label: 'Fenrir（温和教授男声）', desc: '理性沉稳，适合教授/导师场景' },
  { id: 'Zephyr', label: 'Zephyr（清爽青年）', desc: '语调明快自然' },
  { id: 'Leda', label: 'Leda（柔和女声）', desc: '耐心细致，适合药店/咨询' }
];

export const BAILIAN_REALTIME_VOICES: { id: string; label: string; desc: string }[] = [
  { id: 'auto', label: '按场景角色自动配音', desc: '不同场景自动匹配自然男/女声' },
  { id: 'Tina', label: 'Tina（自然温和女声）', desc: '英语口语自然流畅，百炼实时默认声线' },
  { id: 'Cherry', label: 'Cherry（明快亲和女声）', desc: '语调轻快自然，适合咖啡馆/日常场景' },
  { id: 'Serena', label: 'Serena（沉稳专业女声）', desc: '清晰干练，适合前台/航司/药店' },
  { id: 'Ethan', label: 'Ethan（阳光标准男声）', desc: '自然清晰，适合边检/面试官/教授/同学' },
  { id: 'Chelsie', label: 'Chelsie（活力青年女声）', desc: '生动活泼，适合校园与生活闲聊' }
];

const SCENARIO_DEFAULT_VOICES: Record<string, string> = {
  airport_customs: 'Charon',
  flight_rebook: 'Kore',
  hotel_checkin: 'Kore',
  transit_lost: 'Puck',
  cafe_order: 'Aoede',
  restaurant_dining: 'Aoede',
  apartment_viewing: 'Charon',
  shopping_return: 'Aoede',
  clinic_pharmacy: 'Leda',
  lost_passport_card: 'Charon',
  lost_luggage_claim: 'Kore',
  phone_sim_bank: 'Leda',
  campus_chat: 'Zephyr',
  professor_office_hour: 'Fenrir',
  host_family_welcome: 'Aoede',
  club_fair_signup: 'Kore',
  job_interview: 'Charon',
  part_time_interview: 'Puck',
  internship_standup: 'Kore',
  networking_smalltalk: 'Fenrir'
};

const SCENARIO_BAILIAN_VOICES: Record<string, string> = {
  airport_customs: 'Ethan',
  flight_rebook: 'Serena',
  hotel_checkin: 'Serena',
  transit_lost: 'Ethan',
  cafe_order: 'Cherry',
  restaurant_dining: 'Tina',
  apartment_viewing: 'Ethan',
  shopping_return: 'Cherry',
  clinic_pharmacy: 'Serena',
  lost_passport_card: 'Ethan',
  lost_luggage_claim: 'Serena',
  phone_sim_bank: 'Tina',
  campus_chat: 'Ethan',
  professor_office_hour: 'Ethan',
  host_family_welcome: 'Tina',
  club_fair_signup: 'Chelsie',
  job_interview: 'Ethan',
  part_time_interview: 'Ethan',
  internship_standup: 'Serena',
  networking_smalltalk: 'Ethan'
};

const MALE_SCENARIOS = new Set([
  'airport_customs',
  'transit_lost',
  'lost_passport_card',
  'campus_chat',
  'professor_office_hour',
  'job_interview',
  'apartment_viewing',
  'part_time_interview',
  'networking_smalltalk'
]);

const MALE_VOICES = new Set(['Puck', 'Charon', 'Fenrir', 'Zephyr', 'Ethan', 'onyx', 'echo', 'ash']);

export const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const GEMINI_TTS_FALLBACK_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts'
];

// Per-model quick fail timeout (4.5s) so users never sit in 16s silence before fallback
const TTS_PER_MODEL_TIMEOUT_MS = 4_500;
const OPENAI_TTS_TIMEOUT_MS = 6_000;

// Shared persistent HTMLAudioElement (unlocked once on user tap for Safari/iOS hands-free playback)
let sharedAudioEl: HTMLAudioElement | null = null;
let sharedDecodeCtx: AudioContext | null = null;
let activeAudioUrl: string | null = null;
let activeAudioCancel: (() => void) | null = null;
let activeTtsAbort: AbortController | null = null;
let playbackSeq = 0;
let audioUnlocked = false;
let isPlayingRealAudio = false;

// 44-byte silent WAV (1 sample at 8kHz mono) used to unlock Safari autoplay during user tap
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'auto';
  }
  return sharedAudioEl;
}

function getSharedDecodeContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedDecodeCtx || sharedDecodeCtx.state === 'closed') {
    sharedDecodeCtx = new AudioCtx();
  }
  return sharedDecodeCtx;
}

/**
 * Call synchronously inside a user tap/click handler (e.g. "开始真人语音通话")
 * so iOS / macOS Safari permits subsequent hands-free neural TTS playback after async fetches.
 * Race-safe: never pauses a real playback that starts immediately after unlock.
 */
export function unlockRoleplayAudio(): void {
  const el = getSharedAudioElement();
  if (!el || audioUnlocked || isPlayingRealAudio) return;
  const unlockSeq = playbackSeq;
  try {
    el.muted = true;
    el.src = SILENT_WAV_DATA_URI;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      void p
        .then(() => {
          audioUnlocked = true;
          if (playbackSeq === unlockSeq && !isPlayingRealAudio) {
            el.pause();
            el.muted = false;
          }
        })
        .catch(() => {
          if (playbackSeq === unlockSeq && !isPlayingRealAudio) {
            el.muted = false;
          }
        });
    } else {
      audioUnlocked = true;
      el.muted = false;
    }
  } catch {
    el.muted = false;
  }
}

// In-memory LRU blob cache (replay & prefetched opening line play instantaneously with zero extra API calls)
const neuralAudioCache = new Map<string, Blob>();
const inFlightSyntheses = new Map<string, Promise<SynthAttemptResult>>();
let activePrefetchAbort: AbortController | null = null;
const MAX_AUDIO_CACHE = 40;

// Persistent browser Cache API store for neural MP3 clips (survives page reloads)
const PERSISTENT_TTS_CACHE_NAME = 'shici-neural-tts-v1';
const MAX_PERSISTENT_TTS_ENTRIES = 80;

// Per-engine session circuit breakers (2 consecutive failures -> open for 90s)
const BREAKER_FAILURE_THRESHOLD = 2;
const BREAKER_OPEN_MS = 90_000;
const circuitBreakers: Record<'edge' | 'hosted', { failures: number; openUntil: number }> = {
  edge: { failures: 0, openUntil: 0 },
  hosted: { failures: 0, openUntil: 0 }
};

function isCircuitClosed(engine: 'edge' | 'hosted'): boolean {
  const state = circuitBreakers[engine];
  if (state.openUntil > 0 && Date.now() < state.openUntil) return false;
  if (state.openUntil > 0 && Date.now() >= state.openUntil) {
    state.failures = 0;
    state.openUntil = 0;
  }
  return true;
}

function recordEngineSuccess(engine: 'edge' | 'hosted'): void {
  circuitBreakers[engine].failures = 0;
  circuitBreakers[engine].openUntil = 0;
}

function recordEngineFailure(engine: 'edge' | 'hosted'): void {
  const state = circuitBreakers[engine];
  state.failures += 1;
  if (state.failures >= BREAKER_FAILURE_THRESHOLD) {
    state.openUntil = Date.now() + BREAKER_OPEN_MS;
  }
}

export function resetTtsCircuitBreakers(): void {
  circuitBreakers.edge = { failures: 0, openUntil: 0 };
  circuitBreakers.hosted = { failures: 0, openUntil: 0 };
  neuralAudioCache.clear();
  inFlightSyntheses.clear();
}

function toPersistentCacheUrl(cacheKey: string): string {
  return `https://shici-tts-local.cache/${encodeURIComponent(cacheKey)}`;
}

async function readPersistentTtsCache(cacheKey: string): Promise<Blob | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(PERSISTENT_TTS_CACHE_NAME);
    const match = await cache.match(toPersistentCacheUrl(cacheKey));
    if (!match) return null;
    const blob = await match.blob();
    return blob.size > 256 ? blob : null;
  } catch {
    return null;
  }
}

async function writePersistentTtsCache(cacheKey: string, blob: Blob): Promise<void> {
  try {
    if (typeof caches === 'undefined' || blob.size <= 256) return;
    const cache = await caches.open(PERSISTENT_TTS_CACHE_NAME);
    await cache.put(
      toPersistentCacheUrl(cacheKey),
      new Response(blob, {
        headers: {
          'Content-Type': blob.type || 'audio/mpeg',
          'Cache-Control': 'public, max-age=604800'
        }
      })
    );
    const keys = await cache.keys();
    if (keys.length > MAX_PERSISTENT_TTS_ENTRIES) {
      const overflow = keys.length - MAX_PERSISTENT_TTS_ENTRIES;
      for (let i = 0; i < overflow; i += 1) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    // non-fatal
  }
}

interface SynthAttemptResult {
  blob: Blob | null;
  reason?: string;
}

function cacheAudioBlob(key: string, blob: Blob) {
  if (neuralAudioCache.size >= MAX_AUDIO_CACHE) {
    const oldestKey = neuralAudioCache.keys().next().value;
    if (oldestKey) neuralAudioCache.delete(oldestKey);
  }
  neuralAudioCache.set(key, blob);
}

export function isGeminiApiConfig(config?: RoleplayApiConfig): boolean {
  if (!config) return false;
  return (
    config.providerId === 'gemini' ||
    /generativelanguage\.googleapis\.com/i.test(config.baseUrl || '')
  );
}

export function isBailianApiConfig(config?: RoleplayApiConfig): boolean {
  if (!config) return false;
  return (
    config.providerId === 'bailian' ||
    /dashscope\.aliyuncs\.com|maas\.aliyuncs\.com/i.test(config.baseUrl || '')
  );
}

/**
 * Resolve the native Gemini REST base URL while respecting user-configured reverse proxies.
 * Example:
 * - "https://generativelanguage.googleapis.com/v1beta/openai" -> "https://generativelanguage.googleapis.com/v1beta"
 * - "https://my-proxy.example.com/v1beta/openai" -> "https://my-proxy.example.com/v1beta"
 * - "https://my-proxy.example.com" -> "https://my-proxy.example.com/v1beta"
 */
export function resolveGeminiNativeBaseUrl(baseUrl?: string): string {
  const clean = normalizeBaseUrl(baseUrl || '');
  if (!clean || /generativelanguage\.googleapis\.com/i.test(clean)) {
    return 'https://generativelanguage.googleapis.com/v1beta';
  }
  const withoutOpenAi = clean.replace(/\/openai$/i, '').replace(/\/+$/, '');
  if (/\/v1(?:beta|alpha)?$/i.test(withoutOpenAi)) {
    return withoutOpenAi;
  }
  return `${withoutOpenAi}/v1beta`;
}

export function canUseNeuralTts(config?: RoleplayApiConfig): boolean {
  if (!config || config.useApiTts === false) return false;
  if (!config.apiKey.trim()) return Boolean(getEdgeTtsUrl()) || isHostedAiAvailable();
  return isGeminiApiConfig(config) || config.providerId === 'openai' || Boolean(getEdgeTtsUrl());
}

export function canUseDirectAudioInput(config?: RoleplayApiConfig): boolean {
  if (!config) return false;
  if (!config.apiKey.trim()) return isHostedAiAvailable();
  return isGeminiApiConfig(config) || config.providerId === 'openai';
}

export function pickScenarioVoiceName(scenarioId?: string, overrideVoice?: string): string {
  if (overrideVoice && overrideVoice !== 'auto') return overrideVoice;
  if (scenarioId && SCENARIO_DEFAULT_VOICES[scenarioId]) {
    return SCENARIO_DEFAULT_VOICES[scenarioId];
  }
  return 'Aoede';
}

export function pickBailianScenarioVoice(scenarioId?: string, overrideVoice?: string): string {
  if (overrideVoice && overrideVoice !== 'auto') return overrideVoice;
  if (scenarioId && SCENARIO_BAILIAN_VOICES[scenarioId]) {
    return SCENARIO_BAILIAN_VOICES[scenarioId];
  }
  return 'Tina';
}

export function pickScenarioGender(scenarioId?: string, voiceName?: string): 'male' | 'female' {
  if (voiceName && voiceName !== 'auto' && MALE_VOICES.has(voiceName)) return 'male';
  if (scenarioId && MALE_SCENARIOS.has(scenarioId)) return 'male';
  return 'female';
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

/**
 * Wrap raw signed 16-bit little-endian PCM bytes in a standard RIFF WAV container.
 */
export function encodePcm16ToWav(pcmBytes: Uint8Array, sampleRate = 24000, channels = 1): Uint8Array {
  const byteLength = pcmBytes.byteLength;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM linear format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, byteLength, true);

  const wav = new Uint8Array(44 + byteLength);
  wav.set(new Uint8Array(header), 0);
  wav.set(pcmBytes, 44);
  return wav;
}

/**
 * Convert Float32 mono audio samples in [-1, 1] into a compact 16kHz mono WAV byte array.
 */
export function encodeFloat32SamplesToWav(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Uint8Array {
  let resampled = samples;
  let rate = inputSampleRate;
  if (inputSampleRate > targetSampleRate) {
    const ratio = inputSampleRate / targetSampleRate;
    const outLen = Math.max(1, Math.floor(samples.length / ratio));
    resampled = new Float32Array(outLen);
    for (let i = 0; i < outLen; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j += 1) {
        sum += samples[j];
        count += 1;
      }
      resampled[i] = count > 0 ? sum / count : samples[start];
    }
    rate = targetSampleRate;
  }

  const pcm = new Uint8Array(resampled.length * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < resampled.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return encodePcm16ToWav(pcm, rate, 1);
}

/**
 * Split longer spoken replies into up to 3 natural sentences for pipelined TTS playback
 * (chunk 0 starts speaking while chunk 1 synthesizes in parallel).
 */
export function splitSpeakableSentences(text: string): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= 85) return clean ? [clean] : [];
  const rawParts = clean.match(/[^.!?]+(?:[.!?]+["”']?|$)/g) || [clean];
  const merged: string[] = [];
  for (const part of rawParts) {
    const piece = part.trim();
    if (!piece) continue;
    if (merged.length > 0 && merged[merged.length - 1].length < 28) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${piece}`;
    } else if (merged.length >= 3) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${piece}`;
    } else {
      merged.push(piece);
    }
  }
  return merged.length > 0 ? merged : [clean];
}

function parsePcmSampleRate(mimeType: string): number {
  const m = mimeType.match(/rate=(\d+)/i);
  const parsed = m ? Number(m[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000;
}

function describeHttpTtsError(status: number): string {
  if (status === 401 || status === 403) return `API Key 无效或无语音权限（HTTP ${status}）`;
  if (status === 404) return '语音模型不存在（HTTP 404）';
  if (status === 429) return '语音接口触发限流或额度不足（HTTP 429）';
  if (status >= 500) return `语音服务繁忙（HTTP ${status}）`;
  return `语音参数或请求失败（HTTP ${status}）`;
}

function createAttemptSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const onOuterAbort = () => ctrl.abort();
  if (outerSignal) {
    if (outerSignal.aborted) ctrl.abort();
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }
  return {
    signal: ctrl.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  };
}

async function synthesizeGeminiNeuralAudio(
  text: string,
  config: RoleplayApiConfig,
  voiceName: string,
  _lang: AccentLang,
  outerSignal?: AbortSignal
): Promise<SynthAttemptResult> {
  const configuredModel = (config.ttsModel || '').trim();
  const preferredModel =
    configuredModel && /gemini/i.test(configuredModel) ? configuredModel : DEFAULT_GEMINI_TTS_MODEL;
  // Cap failover to 2 models so total worst-case wait stays <= ~9s instead of 16s+
  const candidates = Array.from(new Set([preferredModel, ...GEMINI_TTS_FALLBACK_MODELS])).slice(0, 2);
  const nativeBase = resolveGeminiNativeBaseUrl(config.baseUrl);
  let lastReason = '神经语音连接超时';

  for (const model of candidates) {
    if (outerSignal?.aborted) return { blob: null };
    const attempt = createAttemptSignal(outerSignal, TTS_PER_MODEL_TIMEOUT_MS);
    try {
      const res = await fetch(
        `${nativeBase}/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.apiKey.trim()
          },
          body: JSON.stringify({
            // IMPORTANT: Gemini TTS models treat `contents` as a verbatim script to read aloud.
            // Pass ONLY the exact spoken line here so instructions are never spoken out loud!
            contents: [
              {
                parts: [{ text }]
              }
            ],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName }
                }
              }
            }
          }),
          signal: attempt.signal
        }
      );

      if (!res.ok) {
        lastReason = describeHttpTtsError(res.status);
        if (res.status === 404 || res.status === 503 || res.status === 429) {
          continue;
        }
        return { blob: null, reason: lastReason };
      }

      const json = (await res.json()) as {
        candidates?: {
          content?: {
            parts?: { inlineData?: { mimeType?: string; data?: string } }[];
          };
        }[];
      };
      const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        lastReason = '语音接口未返回音频数据';
        continue;
      }

      const rawBytes = base64ToUint8Array(inline.data);
      const mime = (inline.mimeType || 'audio/wav').toLowerCase();

      if (mime.includes('l16') || mime.includes('pcm')) {
        const sr = parsePcmSampleRate(mime);
        const wavBytes = encodePcm16ToWav(rawBytes, sr, 1);
        return { blob: new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }) };
      }
      return { blob: new Blob([rawBytes.buffer as ArrayBuffer], { type: inline.mimeType || 'audio/wav' }) };
    } catch {
      if (outerSignal?.aborted) return { blob: null };
      lastReason = attempt.didTimeout()
        ? `语音合成超时（>${Math.round(TTS_PER_MODEL_TIMEOUT_MS / 1000)}s，跨境网络较慢）`
        : '语音网络请求失败（可能受跨境网络或跨域影响）';
      continue;
    } finally {
      attempt.cleanup();
    }
  }
  return { blob: null, reason: lastReason };
}

async function synthesizeOpenAiNeuralAudio(
  text: string,
  config: RoleplayApiConfig,
  outerSignal?: AbortSignal
): Promise<SynthAttemptResult> {
  const attempt = createAttemptSignal(outerSignal, OPENAI_TTS_TIMEOUT_MS);
  try {
    const url = buildEndpointUrl(config.baseUrl, '/audio/speech');
    // Guard against stale Gemini ttsModel left over from provider switch
    const rawTtsModel = (config.ttsModel || '').trim();
    const safeModel = !rawTtsModel || /gemini/i.test(rawTtsModel) ? 'tts-1' : rawTtsModel;
    const rawVoice = (config.ttsVoice || '').trim();
    const validOpenAiVoices = new Set(['alloy', 'ash', 'coral', 'echo', 'fable', 'onyx', 'nova', 'sage', 'shimmer']);
    const safeVoice = validOpenAiVoices.has(rawVoice.toLowerCase()) ? rawVoice.toLowerCase() : 'nova';

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: safeModel,
        voice: safeVoice,
        input: text,
        response_format: 'mp3'
      }),
      signal: attempt.signal
    });
    if (!res.ok) {
      return { blob: null, reason: describeHttpTtsError(res.status) };
    }
    return { blob: await res.blob() };
  } catch {
    if (outerSignal?.aborted) return { blob: null };
    return {
      blob: null,
      reason: attempt.didTimeout() ? '语音合成超时（>6s）' : '语音网络连接失败'
    };
  } finally {
    attempt.cleanup();
  }
}

const EDGE_TTS_TIMEOUT_MS = 5_500;
const HOSTED_TTS_TIMEOUT_MS = 6_000;

async function synthesizeEdgeNeuralAudio(
  text: string,
  voiceName: string,
  scenarioId: string | undefined,
  lang: AccentLang,
  outerSignal?: AbortSignal
): Promise<SynthAttemptResult> {
  const edgeUrl = getEdgeTtsUrl();
  if (!edgeUrl) return { blob: null, reason: '边缘语音未启用' };

  const attempt = createAttemptSignal(outerSignal, EDGE_TTS_TIMEOUT_MS);
  try {
    const res = await fetch(edgeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        voiceName,
        scenarioId: scenarioId || '',
        lang
      }),
      signal: attempt.signal
    });
    if (!res.ok) {
      return { blob: null, reason: `边缘语音暂不可用（HTTP ${res.status}）` };
    }
    const blob = await res.blob();
    if (!blob || blob.size <= 256) {
      return { blob: null, reason: '边缘语音返回空音频' };
    }
    return { blob: blob.type ? blob : new Blob([blob], { type: 'audio/mpeg' }) };
  } catch {
    if (outerSignal?.aborted) return { blob: null };
    return {
      blob: null,
      reason: attempt.didTimeout() ? '边缘语音响应超时（>5.5s）' : '边缘语音网络连接失败'
    };
  } finally {
    attempt.cleanup();
  }
}

async function synthesizeHostedNeuralAudio(
  text: string,
  voiceName: string,
  outerSignal?: AbortSignal
): Promise<SynthAttemptResult> {
  try {
    const res = await callHostedRoleplayApi<{
      fallback?: boolean;
      proOnly?: boolean;
      audioBase64?: string;
      mimeType?: string;
    }>(
      { action: 'tts', text, voiceName },
      { timeoutMs: HOSTED_TTS_TIMEOUT_MS, signal: outerSignal }
    );
    if (res.proOnly) {
      return { blob: null, reason: 'PRO_ONLY_TTS' };
    }
    if (res.fallback || !res.audioBase64) {
      return { blob: null, reason: '已自动切换浏览器语音朗读' };
    }
    const rawBytes = base64ToUint8Array(res.audioBase64);
    const mime = (res.mimeType || 'audio/wav').toLowerCase();
    if (mime.includes('l16') || mime.includes('pcm')) {
      const sr = parsePcmSampleRate(mime);
      const wavBytes = encodePcm16ToWav(rawBytes, sr, 1);
      return { blob: new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }) };
    }
    return { blob: new Blob([rawBytes.buffer as ArrayBuffer], { type: res.mimeType || 'audio/wav' }) };
  } catch {
    if (outerSignal?.aborted) return { blob: null };
    return { blob: null, reason: '已自动切换浏览器语音朗读' };
  }
}

function buildCacheKey(
  config: RoleplayApiConfig,
  voiceName: string,
  lang: AccentLang,
  text: string,
  scenarioId?: string
): string {
  if (!config.apiKey.trim()) {
    return `edge:${scenarioId || 'default'}:${voiceName}:${lang}:${text}`;
  }
  const baseTag = normalizeBaseUrl(config.baseUrl || '');
  return `${config.providerId}:${baseTag}:${voiceName}:${lang}:${text}`;
}

async function runResilientNeuralSynthesis(
  text: string,
  config: RoleplayApiConfig,
  voiceName: string,
  lang: AccentLang,
  scenarioId: string | undefined,
  signal?: AbortSignal
): Promise<SynthAttemptResult> {
  const edgeUrl = getEdgeTtsUrl();
  const hasByokKey = Boolean(config.apiKey.trim());
  let lastReason: string | undefined;

  if (!hasByokKey) {
    // 1) Primary: Cloudflare Edge Deepgram Aura-2 Neural TTS (zero Google dependency, fast China route)
    if (edgeUrl && isCircuitClosed('edge')) {
      const edgeRes = await synthesizeEdgeNeuralAudio(text, voiceName, scenarioId, lang, signal);
      if (signal?.aborted) return { blob: null };
      if (edgeRes.blob) {
        recordEngineSuccess('edge');
        return edgeRes;
      }
      recordEngineFailure('edge');
      lastReason = edgeRes.reason;
    }

    // 2) Secondary: Hosted Supabase TTS (Aliyun Bailian Qwen-TTS / Gemini multi-model)
    if (isHostedAiAvailable() && isCircuitClosed('hosted')) {
      const hostedRes = await synthesizeHostedNeuralAudio(text, voiceName, signal);
      if (signal?.aborted) return { blob: null };
      if (hostedRes.blob) {
        recordEngineSuccess('hosted');
        return hostedRes;
      }
      if (hostedRes.reason === 'PRO_ONLY_TTS') {
        return { blob: null, reason: lastReason || 'PRO_ONLY_TTS' };
      }
      recordEngineFailure('hosted');
      lastReason = hostedRes.reason || lastReason;
    }

    return { blob: null, reason: lastReason || '已自动切换本机自然语音' };
  }

  // BYOK path: try user-configured Gemini/OpenAI first, then fall back to Edge TTS before browser TTS
  const byokRes = isGeminiApiConfig(config)
    ? await synthesizeGeminiNeuralAudio(text, config, voiceName, lang, signal)
    : await synthesizeOpenAiNeuralAudio(text, config, signal);
  if (signal?.aborted || byokRes.blob) return byokRes;

  if (edgeUrl && isCircuitClosed('edge')) {
    const edgeRes = await synthesizeEdgeNeuralAudio(text, voiceName, scenarioId, lang, signal);
    if (signal?.aborted) return { blob: null };
    if (edgeRes.blob) {
      recordEngineSuccess('edge');
      return edgeRes;
    }
    recordEngineFailure('edge');
  }

  return byokRes;
}

function fetchOrReuseNeuralAudio(
  text: string,
  config: RoleplayApiConfig,
  voiceName: string,
  lang: AccentLang,
  signal?: AbortSignal,
  scenarioId?: string
): Promise<SynthAttemptResult> {
  const cacheKey = buildCacheKey(config, voiceName, lang, text, scenarioId);
  const cached = neuralAudioCache.get(cacheKey);
  if (cached) return Promise.resolve({ blob: cached });

  const existing = inFlightSyntheses.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const persisted = await readPersistentTtsCache(cacheKey);
    if (persisted) {
      cacheAudioBlob(cacheKey, persisted);
      return { blob: persisted };
    }
    const result = await runResilientNeuralSynthesis(text, config, voiceName, lang, scenarioId, signal);
    if (result.blob) {
      cacheAudioBlob(cacheKey, result.blob);
      void writePersistentTtsCache(cacheKey, result.blob);
    }
    return result;
  })().finally(() => {
    if (inFlightSyntheses.get(cacheKey) === task) {
      inFlightSyntheses.delete(cacheKey);
    }
  });

  inFlightSyntheses.set(cacheKey, task);
  return task;
}

/**
 * Quietly pre-synthesize a line (e.g., scenario opening line upon entering the room)
 * so tapping "开始真人语音通话" plays instantaneously with zero wait.
 */
export function prefetchRoleplayLine(
  text: string,
  options: { config?: RoleplayApiConfig; scenarioId?: string; lang?: AccentLang; voiceName?: string }
): void {
  const clean = text.trim();
  const config = options.config;
  if (!clean || !config || !canUseNeuralTts(config)) return;

  cancelPrefetchRoleplayLine();
  const lang: AccentLang = options.lang ?? 'en-US';
  const voiceName = pickScenarioVoiceName(options.scenarioId, options.voiceName || config.ttsVoice);
  const sentences = splitSpeakableSentences(clean);
  const firstChunk = sentences[0] || clean;
  const cacheKey = buildCacheKey(config, voiceName, lang, firstChunk, options.scenarioId);
  if (neuralAudioCache.has(cacheKey) || inFlightSyntheses.has(cacheKey)) return;

  const controller = new AbortController();
  activePrefetchAbort = controller;
  void fetchOrReuseNeuralAudio(firstChunk, config, voiceName, lang, controller.signal, options.scenarioId).then(() => {
    if (controller.signal.aborted || sentences.length <= 1) return;
    // Also warm chunk 1 if opening line was split
    void fetchOrReuseNeuralAudio(sentences[1], config, voiceName, lang, controller.signal, options.scenarioId);
  });
}

export function cancelPrefetchRoleplayLine(): void {
  if (activePrefetchAbort) {
    activePrefetchAbort.abort();
    activePrefetchAbort = null;
  }
}

function playAudioBlob(
  blob: Blob,
  rate: number,
  seq: number,
  onStart?: () => void
): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = getSharedAudioElement();
    if (seq !== playbackSeq || !audio || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(false);
      return;
    }

    const url = URL.createObjectURL(blob);
    isPlayingRealAudio = true;
    audio.pause();
    audio.muted = false;
    audio.src = url;
    audio.playbackRate = Math.max(0.7, Math.min(1.3, rate));
    const pitchAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
    if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = true;

    activeAudioUrl = url;

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      isPlayingRealAudio = false;
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudioCancel === cancel) activeAudioCancel = null;
      if (activeAudioUrl === url) activeAudioUrl = null;
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      resolve(ok);
    };

    const cancel = () => {
      try {
        audio.pause();
        // Keep unlocked state intact on iOS Safari (avoid removeAttribute('src') + load())
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      finish(false);
    };

    activeAudioCancel = cancel;

    audio.onplay = () => {
      if (seq === playbackSeq) onStart?.();
    };
    audio.onended = () => finish(true);
    audio.onerror = () => finish(false);

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => finish(false));
    }
  });
}

export function stopRoleplayVoice(): void {
  playbackSeq += 1;
  isPlayingRealAudio = false;
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeAudioCancel) {
    const cancel = activeAudioCancel;
    activeAudioCancel = null;
    cancel();
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  stopSpeaking();
}

/**
 * Speak an AI roleplay line using human-like Neural TTS (Gemini / OpenAI) whenever configured,
 * with sentence-level pipelining, fast per-model timeout, and transparent fallback notification.
 */
export async function speakRoleplayLine(
  text: string,
  rateOrOptions: number | SpeakRoleplayOptions = 0.95,
  legacyOnEnd?: () => void,
  legacyLang: AccentLang = 'en-US'
): Promise<'neural' | 'browser' | 'cancelled'> {
  const opts: SpeakRoleplayOptions =
    typeof rateOrOptions === 'number'
      ? { rate: rateOrOptions, onEnd: legacyOnEnd, lang: legacyLang }
      : rateOrOptions;

  const clean = text.trim();
  if (!clean) {
    opts.onEnd?.();
    return 'cancelled';
  }

  stopRoleplayVoice();
  const seq = playbackSeq;
  const rate = opts.rate ?? 0.95;
  const lang: AccentLang = opts.lang ?? 'en-US';
  const config = opts.config;
  const voiceName = pickScenarioVoiceName(opts.scenarioId, opts.voiceName || config?.ttsVoice);
  const fallbackGender = pickScenarioGender(opts.scenarioId, voiceName);

  let fallbackReason: string | undefined;

  if (canUseNeuralTts(config) && config) {
    const sentences = splitSpeakableSentences(clean);
    const controller = new AbortController();
    activeTtsAbort = controller;

    // Kick off all sentence syntheses immediately in parallel so chunk 1 is ready before chunk 0 finishes!
    const firstCached = neuralAudioCache.has(
      buildCacheKey(config, voiceName, lang, sentences[0], opts.scenarioId)
    );
    if (!firstCached) opts.onSynthesizing?.();

    const chunkPromises = sentences.map((sentence) =>
      fetchOrReuseNeuralAudio(sentence, config, voiceName, lang, controller.signal, opts.scenarioId)
    );

    let startedAny = false;
    let failedAtIndex = -1;

    try {
      for (let idx = 0; idx < chunkPromises.length; idx += 1) {
        const result = await chunkPromises[idx];
        if (seq !== playbackSeq) return 'cancelled';

        if (!result.blob) {
          fallbackReason = result.reason || '神经语音合成失败';
          failedAtIndex = idx;
          break;
        }

        const played = await playAudioBlob(
          result.blob,
          rate,
          seq,
          !startedAny
            ? () => {
                startedAny = true;
                opts.onStart?.();
              }
            : undefined
        );
        if (seq !== playbackSeq) return 'cancelled';
        if (!played) {
          fallbackReason = '浏览器音频播放被拦截，请检查静音或点击页面后重试';
          failedAtIndex = idx;
          break;
        }
        startedAny = true;
      }
    } finally {
      if (activeTtsAbort === controller) activeTtsAbort = null;
    }

    if (seq !== playbackSeq) return 'cancelled';

    if (failedAtIndex === -1) {
      opts.onEnd?.();
      return 'neural';
    }

    // If chunk 0 already played and only a trailing chunk failed, speak ONLY the remaining text via browser fallback
    if (failedAtIndex > 0) {
      const remaining = sentences.slice(failedAtIndex).join(' ').trim();
      if (remaining) {
        opts.onFallback?.(fallbackReason || '部分语音合成超时');
        await speakUtterance(remaining, {
          gender: fallbackGender,
          rate,
          lang,
          onEnd: () => {
            if (seq === playbackSeq) opts.onEnd?.();
          }
        });
        return seq === playbackSeq ? 'browser' : 'cancelled';
      }
      opts.onEnd?.();
      return 'neural';
    }
  }

  if (seq !== playbackSeq) return 'cancelled';

  if (fallbackReason) {
    opts.onFallback?.(fallbackReason);
  }

  opts.onStart?.();
  await speakUtterance(clean, {
    gender: fallbackGender,
    rate,
    lang,
    onEnd: () => {
      if (seq === playbackSeq) opts.onEnd?.();
    }
  });
  return seq === playbackSeq ? 'browser' : 'cancelled';
}

/* --------------------------------------------------------------------------
 * Real Direct Audio Recording + Adaptive VAD (Voice Activity Detection)
 * Captures the user's actual microphone audio, trims leading silence,
 * uploads compact compressed audio when possible, and commits cleanly.
 * ------------------------------------------------------------------------ */

export function isDirectAudioRecordingSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return Boolean(typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined');
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const preferred = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  for (const mime of preferred) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

const COMPACT_DIRECT_MIMES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']);

async function blobToDirectAudioPayload(
  blob: Blob,
  durationMs: number,
  leadingSilenceMs = 0
): Promise<CapturedVoiceUtterance> {
  const arrayBuffer = await blob.arrayBuffer();
  const baseMime = (blob.type || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';

  // Fast path: if leading silence is short (<2.4s) and format is natively compressed & widely supported,
  // upload directly (~10x smaller than uncompressed 16kHz WAV and saves decode CPU!)
  if (leadingSilenceMs < 2400 && COMPACT_DIRECT_MIMES.has(baseMime) && arrayBuffer.byteLength < 1_500_000) {
    return {
      base64: uint8ArrayToBase64(new Uint8Array(arrayBuffer)),
      mimeType: baseMime,
      durationMs
    };
  }

  // Long leading silence (user thought for several seconds before speaking) or exotic format:
  // decode, slice off excess leading silence (keeping 450ms pre-roll), and encode compact 16kHz WAV.
  const ctx = getSharedDecodeContext();
  if (ctx) {
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const trimStartSec = Math.max(0, (leadingSilenceMs - 450) / 1000);
      const startSample = Math.min(
        Math.max(0, decoded.length - Math.floor(decoded.sampleRate * 0.4)),
        Math.floor(trimStartSec * decoded.sampleRate)
      );
      const trimmedLen = Math.max(1, decoded.length - startSample);
      const mono = new Float32Array(trimmedLen);
      const chCount = decoded.numberOfChannels;
      for (let c = 0; c < chCount; c += 1) {
        const ch = decoded.getChannelData(c);
        for (let i = 0; i < trimmedLen; i += 1) {
          mono[i] += ch[startSample + i] / chCount;
        }
      }
      const wavBytes = encodeFloat32SamplesToWav(mono, decoded.sampleRate, 16000);
      return {
        base64: uint8ArrayToBase64(wavBytes),
        mimeType: 'audio/wav',
        durationMs
      };
    } catch {
      // Fall back directly to original MediaRecorder compressed audio
    }
  }

  return {
    base64: uint8ArrayToBase64(new Uint8Array(arrayBuffer)),
    mimeType: baseMime,
    durationMs
  };
}

export interface HandsFreeAudioSession {
  startListening: () => void;
  pauseListening: () => void;
  commitNow: () => void;
  destroy: () => void;
}

export interface HandsFreeAudioCallbacks {
  onListeningState: (state: 'idle' | 'waiting_speech' | 'speaking') => void;
  onLevel: (level: number) => void;
  onUtterance: (utterance: CapturedVoiceUtterance) => void;
  onEmptyCapture?: () => void;
  onError: (message: string) => void;
}

const VAD_TICK_MS = 50;
const VAD_MIN_START_THRESHOLD = 0.012;
const VAD_MAX_START_THRESHOLD = 0.048;
const VAD_MIN_SPEECH_HOLD_MS = 160;
const VAD_SILENCE_COMMIT_MS = 1050;
const VAD_MAX_UTTERANCE_MS = 28_000;
const VAD_SILENT_ROTATE_MS = 12_000;

/**
 * Opens the microphone stream ONCE and runs an adaptive Voice Activity Detection loop
 * with ambient noise-floor tracking, hysteresis thresholds, leading-silence trimming,
 * and epoch-guarded commit safety.
 */
export async function createHandsFreeAudioSession(
  callbacks: HandsFreeAudioCallbacks
): Promise<HandsFreeAudioSession | null> {
  if (!isDirectAudioRecordingSupported()) {
    callbacks.onError('当前浏览器不支持直接麦克风录音，请改用文字模式或更换 Chrome / Safari。');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
  } catch (err) {
    const name = (err as Error)?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      callbacks.onError('未获得麦克风权限，请在浏览器地址栏允许麦克风访问后再开启语音通话。');
    } else if (name === 'NotFoundError') {
      callbacks.onError('未检测到可用麦克风设备。');
    } else {
      callbacks.onError('无法启动麦克风录音，请检查系统权限设置。');
    }
    return null;
  }

  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const timeDomain = new Uint8Array(analyser.fftSize);

  const recorderMime = pickSupportedRecorderMime();
  let activeRecorder: { instance: MediaRecorder; discard: boolean; epoch: number } | null = null;
  let vadTimer: number | null = null;
  let active = false;
  let destroyed = false;
  let sessionEpoch = 0;

  let listeningStartedAt = 0;
  let speechDetectedAt = 0;
  let speechAccumMs = 0;
  let lastLoudAt = 0;
  let lastTickAt = 0;
  let hasSpoken = false;
  let noiseFloor = 0.005;
  let calibrationFrames = 0;

  function nowMs(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function stopVadTimer() {
    if (vadTimer !== null) {
      window.clearInterval(vadTimer);
      vadTimer = null;
    }
  }

  function stopRecorderInternal(discard: boolean, bumpEpoch = discard) {
    stopVadTimer();
    active = false;
    if (bumpEpoch) sessionEpoch += 1;
    callbacks.onLevel(0);
    callbacks.onListeningState('idle');
    const current = activeRecorder;
    if (current) {
      current.discard = discard;
      activeRecorder = null;
      if (current.instance.state !== 'inactive') {
        try {
          current.instance.stop();
        } catch {
          // ignore
        }
      }
    }
  }

  function startListening() {
    if (destroyed) return;
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    if (active) return;

    sessionEpoch += 1;
    const myEpoch = sessionEpoch;
    const recordedChunks: Blob[] = [];
    const now = nowMs();
    hasSpoken = false;
    speechAccumMs = 0;
    listeningStartedAt = now;
    speechDetectedAt = 0;
    lastLoudAt = 0;
    lastTickAt = now;
    noiseFloor = 0.005;
    calibrationFrames = 0;
    active = true;

    let instance: MediaRecorder;
    try {
      instance = recorderMime ? new MediaRecorder(stream, { mimeType: recorderMime }) : new MediaRecorder(stream);
    } catch {
      instance = new MediaRecorder(stream);
    }
    const handle = { instance, discard: false, epoch: myEpoch };
    activeRecorder = handle;

    instance.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
    };

    instance.onstop = () => {
      const stopNow = nowMs();
      const spokenStart = speechDetectedAt || listeningStartedAt;
      const durationMs = Math.max(0, Math.round(stopNow - spokenStart));
      const leadingSilenceMs = speechDetectedAt > listeningStartedAt ? Math.round(speechDetectedAt - listeningStartedAt) : 0;
      if (activeRecorder === handle) activeRecorder = null;

      if (destroyed || handle.discard || handle.epoch !== sessionEpoch) return;
      if (recordedChunks.length === 0) {
        callbacks.onEmptyCapture?.();
        return;
      }

      const blob = new Blob(recordedChunks, { type: recorderMime || recordedChunks[0]?.type || 'audio/webm' });
      if (blob.size < 250) {
        callbacks.onEmptyCapture?.();
        return;
      }

      void blobToDirectAudioPayload(blob, durationMs, leadingSilenceMs)
        .then((payload) => {
          if (!destroyed && handle.epoch === sessionEpoch) {
            callbacks.onUtterance(payload);
          }
        })
        .catch(() => {
          if (!destroyed && handle.epoch === sessionEpoch) {
            callbacks.onError('语音音频编码失败，请再说一次。');
          }
        });
    };

    try {
      instance.start(250);
    } catch {
      active = false;
      if (activeRecorder === handle) activeRecorder = null;
      callbacks.onError('录音启动失败，请重试。');
      return;
    }

    callbacks.onListeningState('waiting_speech');

    vadTimer = window.setInterval(() => {
      if (!active || destroyed) return;
      analyser.getByteTimeDomainData(timeDomain);
      let sumSq = 0;
      for (let i = 0; i < timeDomain.length; i += 1) {
        const centered = (timeDomain[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / timeDomain.length);
      const level = Math.min(1, rms * 6.5);
      callbacks.onLevel(level);

      const tickNow = nowMs();
      const dt = Math.max(10, Math.min(250, tickNow - lastTickAt));
      lastTickAt = tickNow;

      // Calibrate ambient noise floor over the initial ~250ms and gently track quiet background
      if (!hasSpoken) {
        if (calibrationFrames < 5) {
          noiseFloor = calibrationFrames === 0 ? rms : noiseFloor * 0.6 + rms * 0.4;
          calibrationFrames += 1;
        } else if (rms < noiseFloor * 2.2) {
          noiseFloor = noiseFloor * 0.92 + rms * 0.08;
        }
      }

      const startThreshold = Math.max(
        VAD_MIN_START_THRESHOLD,
        Math.min(VAD_MAX_START_THRESHOLD, noiseFloor * 2.8 + 0.004)
      );
      const keepThreshold = Math.max(0.008, startThreshold * 0.65);

      if (!hasSpoken) {
        if (rms >= startThreshold) {
          lastLoudAt = tickNow;
          speechAccumMs += dt;
          if (speechAccumMs >= VAD_MIN_SPEECH_HOLD_MS) {
            hasSpoken = true;
            speechDetectedAt = Math.max(listeningStartedAt, tickNow - speechAccumMs);
            callbacks.onListeningState('speaking');
          }
        } else {
          speechAccumMs = Math.max(0, speechAccumMs - dt * 1.2);
        }
      } else if (rms >= keepThreshold) {
        lastLoudAt = tickNow;
      }

      if (hasSpoken) {
        const silentFor = tickNow - lastLoudAt;
        const speakingFor = tickNow - speechDetectedAt;
        if (silentFor >= VAD_SILENCE_COMMIT_MS || speakingFor >= VAD_MAX_UTTERANCE_MS) {
          stopRecorderInternal(false, false);
        }
      } else if (tickNow - listeningStartedAt > VAD_SILENT_ROTATE_MS && speechAccumMs === 0) {
        // Rotate buffer silently ONLY when completely quiet (never mid-onset) to keep memory/upload small
        stopRecorderInternal(true, true);
        if (!destroyed) startListening();
      }
    }, VAD_TICK_MS);
  }

  function pauseListening() {
    if (!active && (!activeRecorder || activeRecorder.instance.state === 'inactive')) {
      sessionEpoch += 1;
      callbacks.onLevel(0);
      callbacks.onListeningState('idle');
      return;
    }
    stopRecorderInternal(true, true);
  }

  function commitNow() {
    if (!active) return;
    if (!hasSpoken) {
      stopRecorderInternal(true, true);
      callbacks.onEmptyCapture?.();
      return;
    }
    stopRecorderInternal(false, false);
  }

  function destroy() {
    destroyed = true;
    stopRecorderInternal(true, true);
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    void audioCtx.close().catch(() => {});
  }

  return {
    startListening,
    pauseListening,
    commitNow,
    destroy
  };
}

/* --------------------------------------------------------------------------
 * Legacy browser SpeechRecognition helper (kept for fallback / tests)
 * ------------------------------------------------------------------------ */

export function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '未获得麦克风权限，请在浏览器设置中允许麦克风访问或改用打字输入。';
    case 'audio-capture':
      return '未检测到可用麦克风，请改用打字输入。';
    case 'no-speech':
      return '未检测到语音输入，请再试一次。';
    case 'network':
      return '浏览器语音识别网络受限，可直接使用键盘输入对话。';
    case 'aborted':
      return '';
    default:
      return '语音输入中断，可改用打字输入。';
  }
}
