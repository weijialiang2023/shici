import type { RoleplayApiConfig } from '../types/roleplay';
import { buildEndpointUrl } from './roleplayConfig';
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
  onStart?: () => void;
  onEnd?: () => void;
}

export const GEMINI_NEURAL_VOICES: { id: string; label: string; desc: string }[] = [
  { id: 'auto', label: '按场景角色自动配音', desc: '不同人物自动匹配自然男/女声' },
  { id: 'Aoede', label: 'Aoede（温暖女声）', desc: '自然亲和，适合日常与服务对话' },
  { id: 'Kore', label: 'Kore（清晰女声）', desc: '干练清晰，适合出行与职场' },
  { id: 'Puck', label: 'Puck（活力男声）', desc: '轻松口语感，适合同学/街头场景' },
  { id: 'Charon', label: 'Charon（沉稳男声）', desc: '低沉稳重，适合边检/面试官' },
  { id: 'Zephyr', label: 'Zephyr（清爽青年）', desc: '语调明快自然' },
  { id: 'Leda', label: 'Leda（柔和女声）', desc: '耐心细致，适合药店/咨询' }
];

const SCENARIO_DEFAULT_VOICES: Record<string, string> = {
  airport_customs: 'Charon',
  flight_rebook: 'Kore',
  hotel_checkin: 'Kore',
  transit_lost: 'Puck',
  cafe_order: 'Aoede',
  restaurant_dining: 'Aoede',
  clinic_pharmacy: 'Leda',
  lost_passport_card: 'Charon',
  campus_chat: 'Zephyr',
  professor_office_hour: 'Fenrir',
  job_interview: 'Charon'
};

export const DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const GEMINI_TTS_FALLBACK_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts'
];

// Shared persistent HTMLAudioElement (unlocked once on user tap for Safari/iOS hands-free playback)
let sharedAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAudioCancel: (() => void) | null = null;
let activeTtsAbort: AbortController | null = null;
let playbackSeq = 0;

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

/**
 * Call synchronously inside a user tap/click handler (e.g. "开始真人语音通话")
 * so iOS / macOS Safari permits subsequent hands-free neural TTS playback after async fetches.
 */
export function unlockRoleplayAudio(): void {
  const el = getSharedAudioElement();
  if (!el) return;
  try {
    el.muted = true;
    el.src = SILENT_WAV_DATA_URI;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      void p
        .then(() => {
          el.pause();
          el.muted = false;
        })
        .catch(() => {
          el.muted = false;
        });
    } else {
      el.muted = false;
    }
  } catch {
    el.muted = false;
  }
}

// In-memory LRU blob cache (replay is instantaneous with zero extra API calls)
const neuralAudioCache = new Map<string, Blob>();
const MAX_AUDIO_CACHE = 40;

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

export function canUseNeuralTts(config?: RoleplayApiConfig): boolean {
  if (!config || config.useApiTts === false || !config.apiKey.trim()) return false;
  return isGeminiApiConfig(config) || config.providerId === 'openai';
}

export function canUseDirectAudioInput(config?: RoleplayApiConfig): boolean {
  if (!config || !config.apiKey.trim()) return false;
  return isGeminiApiConfig(config) || config.providerId === 'openai';
}

export function pickScenarioVoiceName(scenarioId?: string, overrideVoice?: string): string {
  if (overrideVoice && overrideVoice !== 'auto') return overrideVoice;
  if (scenarioId && SCENARIO_DEFAULT_VOICES[scenarioId]) {
    return SCENARIO_DEFAULT_VOICES[scenarioId];
  }
  return 'Aoede';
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
export function encodeFloat32SamplesToWav(samples: Float32Array, inputSampleRate: number, targetSampleRate = 16000): Uint8Array {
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

function parsePcmSampleRate(mimeType: string): number {
  const m = mimeType.match(/rate=(\d+)/i);
  const parsed = m ? Number(m[1]) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000 ? parsed : 24000;
}

function accentHintText(lang: AccentLang): string {
  if (lang === 'en-GB') return 'natural British English';
  if (lang === 'en-AU') return 'natural Australian English';
  return 'natural American English';
}

async function synthesizeGeminiNeuralAudio(
  text: string,
  config: RoleplayApiConfig,
  voiceName: string,
  lang: AccentLang,
  signal: AbortSignal
): Promise<Blob | null> {
  const preferredModel = (config.ttsModel || DEFAULT_GEMINI_TTS_MODEL).trim();
  const candidates = Array.from(new Set([preferredModel, ...GEMINI_TTS_FALLBACK_MODELS]));

  for (const model of candidates) {
    if (signal.aborted) return null;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': config.apiKey.trim()
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Speak the following line aloud naturally like a real person in ${accentHintText(lang)}, with authentic conversational intonation and brief human pauses. Read ONLY the spoken line itself:\n${text}`
                  }
                ]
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
          signal
        }
      );

      if (!res.ok) {
        if (res.status === 404 || res.status === 503 || res.status === 429) {
          continue;
        }
        return null;
      }

      const json = (await res.json()) as {
        candidates?: {
          content?: {
            parts?: { inlineData?: { mimeType?: string; data?: string } }[];
          };
        }[];
      };
      const inline = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) continue;

      const rawBytes = base64ToUint8Array(inline.data);
      const mime = (inline.mimeType || 'audio/wav').toLowerCase();

      if (mime.includes('l16') || mime.includes('pcm')) {
        const sr = parsePcmSampleRate(mime);
        const wavBytes = encodePcm16ToWav(rawBytes, sr, 1);
        return new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
      }
      return new Blob([rawBytes.buffer as ArrayBuffer], { type: inline.mimeType || 'audio/wav' });
    } catch {
      if (signal.aborted) return null;
      continue;
    }
  }
  return null;
}

async function synthesizeOpenAiNeuralAudio(
  text: string,
  config: RoleplayApiConfig,
  signal: AbortSignal
): Promise<Blob | null> {
  try {
    const url = buildEndpointUrl(config.baseUrl, '/audio/speech');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.ttsModel || 'tts-1',
        voice: config.ttsVoice && config.ttsVoice !== 'auto' ? config.ttsVoice : 'nova',
        input: text,
        response_format: 'mp3'
      }),
      signal
    });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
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
        audio.removeAttribute('src');
        audio.load();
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
 * falling back seamlessly to browser TTS only when neural audio is unavailable.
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

  if (canUseNeuralTts(config) && config) {
    const voiceName = pickScenarioVoiceName(opts.scenarioId, opts.voiceName || config.ttsVoice);
    const cacheKey = `${config.providerId}:${voiceName}:${lang}:${clean}`;
    let blob = neuralAudioCache.get(cacheKey) ?? null;

    if (!blob) {
      const controller = new AbortController();
      activeTtsAbort = controller;
      const timer = setTimeout(() => controller.abort(), 16_000);
      try {
        blob = isGeminiApiConfig(config)
          ? await synthesizeGeminiNeuralAudio(clean, config, voiceName, lang, controller.signal)
          : await synthesizeOpenAiNeuralAudio(clean, config, controller.signal);
        if (blob) cacheAudioBlob(cacheKey, blob);
      } finally {
        clearTimeout(timer);
        if (activeTtsAbort === controller) activeTtsAbort = null;
      }
    }

    if (seq !== playbackSeq) return 'cancelled';

    if (blob) {
      const played = await playAudioBlob(blob, rate, seq, opts.onStart);
      if (seq !== playbackSeq) return 'cancelled';
      if (played) {
        opts.onEnd?.();
        return 'neural';
      }
    }
  }

  if (seq !== playbackSeq) return 'cancelled';

  opts.onStart?.();
  await speakUtterance(clean, {
    gender: 'female',
    rate,
    lang,
    onEnd: () => {
      if (seq === playbackSeq) opts.onEnd?.();
    }
  });
  return 'browser';
}

/* --------------------------------------------------------------------------
 * Real Direct Audio Recording + Automatic VAD (Voice Activity Detection)
 * Captures the user's actual microphone audio (NOT Web Speech dictation)
 * and auto-commits when the user finishes speaking.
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

async function blobToDirectAudioPayload(blob: Blob, durationMs: number): Promise<CapturedVoiceUtterance> {
  const arrayBuffer = await blob.arrayBuffer();

  // Prefer decoding & downsampling to universal 16kHz mono WAV for rock-solid Safari/Chrome compatibility
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (AudioCtx) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const mono = new Float32Array(decoded.length);
      const chCount = decoded.numberOfChannels;
      for (let c = 0; c < chCount; c += 1) {
        const ch = decoded.getChannelData(c);
        for (let i = 0; i < decoded.length; i += 1) mono[i] += ch[i] / chCount;
      }
      const wavBytes = encodeFloat32SamplesToWav(mono, decoded.sampleRate, 16000);
      return {
        base64: uint8ArrayToBase64(wavBytes),
        mimeType: 'audio/wav',
        durationMs
      };
    } catch {
      // Fall back directly to original MediaRecorder compressed audio
    } finally {
      if (ctx) void ctx.close().catch(() => {});
    }
  }

  const rawMime = (blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  return {
    base64: uint8ArrayToBase64(new Uint8Array(arrayBuffer)),
    mimeType: rawMime,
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

const VAD_TICK_MS = 60;
const VAD_SPEECH_RMS_THRESHOLD = 0.016;
const VAD_MIN_SPEECH_HOLD_MS = 180;
const VAD_SILENCE_COMMIT_MS = 1450;
const VAD_MAX_UTTERANCE_MS = 28_000;

/**
 * Opens the microphone stream ONCE and runs an automatic Voice Activity Detection loop.
 * Call `startListening()` after AI finishes speaking -> automatically records when the user
 * speaks -> automatically stops and emits raw audio when the user pauses for ~1.45s!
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
  let activeRecorder: { instance: MediaRecorder; discard: boolean } | null = null;
  let vadTimer: number | null = null;
  let active = false;
  let destroyed = false;

  let listeningStartedAt = 0;
  let speechDetectedAt = 0;
  let speechAccumMs = 0;
  let lastLoudAt = 0;
  let hasSpoken = false;

  function stopVadTimer() {
    if (vadTimer !== null) {
      window.clearInterval(vadTimer);
      vadTimer = null;
    }
  }

  function stopRecorderInternal(discard: boolean) {
    stopVadTimer();
    active = false;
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

    const recordedChunks: Blob[] = [];
    hasSpoken = false;
    speechAccumMs = 0;
    listeningStartedAt = Date.now();
    speechDetectedAt = 0;
    lastLoudAt = 0;
    active = true;

    let instance: MediaRecorder;
    try {
      instance = recorderMime ? new MediaRecorder(stream, { mimeType: recorderMime }) : new MediaRecorder(stream);
    } catch {
      instance = new MediaRecorder(stream);
    }
    const handle = { instance, discard: false };
    activeRecorder = handle;

    instance.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
    };

    instance.onstop = () => {
      const spokenStart = speechDetectedAt || listeningStartedAt;
      const durationMs = Math.max(0, Date.now() - spokenStart);
      if (activeRecorder === handle) activeRecorder = null;

      if (destroyed || handle.discard) return;
      if (recordedChunks.length === 0) {
        callbacks.onEmptyCapture?.();
        return;
      }

      const blob = new Blob(recordedChunks, { type: recorderMime || recordedChunks[0]?.type || 'audio/webm' });
      if (blob.size < 250) {
        callbacks.onEmptyCapture?.();
        return;
      }

      void blobToDirectAudioPayload(blob, durationMs)
        .then((payload) => {
          if (!destroyed) callbacks.onUtterance(payload);
        })
        .catch(() => {
          if (!destroyed) callbacks.onError('语音音频编码失败，请再说一次。');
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

      const now = Date.now();
      if (rms >= VAD_SPEECH_RMS_THRESHOLD) {
        lastLoudAt = now;
        speechAccumMs += VAD_TICK_MS;
        if (!hasSpoken && speechAccumMs >= VAD_MIN_SPEECH_HOLD_MS) {
          hasSpoken = true;
          speechDetectedAt = now;
          callbacks.onListeningState('speaking');
        }
      } else if (!hasSpoken) {
        speechAccumMs = Math.max(0, speechAccumMs - VAD_TICK_MS);
      }

      if (hasSpoken) {
        const silentFor = now - lastLoudAt;
        const speakingFor = now - speechDetectedAt;
        if (silentFor >= VAD_SILENCE_COMMIT_MS || speakingFor >= VAD_MAX_UTTERANCE_MS) {
          stopRecorderInternal(false);
        }
      } else if (now - listeningStartedAt > 45_000) {
        // Keep audio buffer small during long silence by rotating silently
        stopRecorderInternal(true);
        window.setTimeout(() => {
          if (!destroyed) startListening();
        }, 120);
      }
    }, VAD_TICK_MS);
  }

  function pauseListening() {
    if (!active && (!activeRecorder || activeRecorder.instance.state === 'inactive')) {
      callbacks.onLevel(0);
      callbacks.onListeningState('idle');
      return;
    }
    stopRecorderInternal(true);
  }

  function commitNow() {
    if (!active) return;
    stopRecorderInternal(false);
  }

  function destroy() {
    destroyed = true;
    stopRecorderInternal(true);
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
