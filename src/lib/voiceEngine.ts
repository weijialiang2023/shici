import type { RoleplayApiConfig } from '../types/roleplay';
import { buildEndpointUrl, isApiConfigReady } from './roleplayConfig';
import { speakUtterance, stopSpeaking } from './tts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isBrowserSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

export function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return '未获得麦克风权限，请在浏览器或系统隐私设置中允许麦克风访问。';
    case 'audio-capture':
      return '未检测到可用的麦克风设备，请检查输入设备。';
    case 'no-speech':
      return '未检测到语音输入，请靠近麦克风重试。';
    case 'network':
      return '浏览器内置语音识别网络连接失败，可改用文字输入或在 API 设置中开启 Whisper 语音识别。';
    case 'aborted':
      return '';
    default:
      return '语音识别中断，请重试或改用文字输入。';
  }
}

export interface BrowserSpeechSession {
  stop: () => void;
  abort: () => void;
}

export function startBrowserSpeechRecognition(options: {
  lang?: string;
  autoSubmitSilenceMs?: number;
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}): BrowserSpeechSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError('当前浏览器暂不支持内置语音识别，可使用文字输入或开启 Whisper API 语音转文字。');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = options.lang ?? 'en-US';
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalText = '';
  let latestCombined = '';
  let finished = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const clearSilenceTimer = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const emitFinalAndClose = () => {
    if (finished) return;
    finished = true;
    clearSilenceTimer();
    const result = latestCombined.trim();
    if (result) {
      options.onFinal(result);
    }
    options.onEnd?.();
  };

  const resetSilenceTimer = () => {
    clearSilenceTimer();
    if (!options.autoSubmitSilenceMs || options.autoSubmitSilenceMs <= 0) return;
    silenceTimer = setTimeout(() => {
      try {
        recognition.stop();
      } catch {
        emitFinalAndClose();
      }
    }, options.autoSubmitSilenceMs);
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      const text = res[0]?.transcript ?? '';
      if (res.isFinal) {
        finalText = `${finalText} ${text}`.trim();
      } else {
        interim = `${interim} ${text}`.trim();
      }
    }
    latestCombined = `${finalText} ${interim}`.trim();
    options.onInterim(latestCombined);
    if (latestCombined) {
      resetSilenceTimer();
    }
  };

  recognition.onerror = (event) => {
    clearSilenceTimer();
    const msg = mapSpeechError(event.error);
    if (msg) options.onError(msg);
  };

  recognition.onend = () => {
    emitFinalAndClose();
  };

  try {
    recognition.start();
  } catch {
    options.onError('无法启动麦克风监听，请稍后重试。');
    return null;
  }

  return {
    stop: () => {
      clearSilenceTimer();
      try {
        recognition.stop();
      } catch {
        emitFinalAndClose();
      }
    },
    abort: () => {
      finished = true;
      clearSilenceTimer();
      try {
        recognition.abort();
      } catch {
        // ignore
      }
      options.onEnd?.();
    }
  };
}

export interface ApiRecorderSession {
  stopAndTranscribe: () => Promise<string>;
  abort: () => void;
}

export async function startApiAudioRecording(
  config: RoleplayApiConfig,
  onLevel?: (level: number) => void
): Promise<ApiRecorderSession> {
  if (!isMediaRecorderSupported()) {
    throw new Error('当前环境不支持录音，请改用浏览器语音识别或文字输入。');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : MediaRecorder.isTypeSupported('audio/mp4')
      ? 'audio/mp4'
      : '';
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks: Blob[] = [];

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  let stopLevelMonitor: (() => void) | null = null;
  if (onLevel) {
    stopLevelMonitor = attachStreamLevelMonitor(stream, onLevel);
  }

  const cleanup = () => {
    stopLevelMonitor?.();
    for (const track of stream.getTracks()) track.stop();
  };

  recorder.start(250);

  return {
    abort: () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
    },
    stopAndTranscribe: async () => {
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanup();
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        }
      });

      if (blob.size < 800) {
        return '';
      }

      const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
      const form = new FormData();
      form.append('file', blob, `speech.${ext}`);
      form.append('model', config.sttModel.trim() || 'whisper-1');
      form.append('language', 'en');

      const headers: Record<string, string> = {};
      if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;

      const res = await fetch(buildEndpointUrl(config.baseUrl, '/audio/transcriptions'), {
        method: 'POST',
        headers,
        body: form
      });

      if (!res.ok) {
        throw new Error(`Whisper 语音转文字失败（HTTP ${res.status}），可关闭 Whisper 改用浏览器语音识别。`);
      }

      const json = (await res.json()) as { text?: string };
      return (json.text ?? '').trim();
    }
  };
}

function attachStreamLevelMonitor(stream: MediaStream, onLevel: (level: number) => void): () => void {
  let rafId = 0;
  let ctx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return () => {};
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      onLevel(Math.min(1, rms * 4.5));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  } catch {
    return () => {};
  }

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    onLevel(0);
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  };
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

export function stopRoleplayVoice(): void {
  stopSpeaking();
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
}

export async function speakRoleplayLine(
  text: string,
  config: RoleplayApiConfig,
  options: {
    gender?: 'female' | 'male';
    onStart?: () => void;
    onEnd?: () => void;
  } = {}
): Promise<void> {
  if (!text.trim()) {
    options.onEnd?.();
    return;
  }
  stopRoleplayVoice();

  if (config.useApiTts && isApiConfigReady(config)) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;

      const res = await fetch(buildEndpointUrl(config.baseUrl, '/audio/speech'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.ttsModel.trim() || 'tts-1',
          voice: config.ttsVoice.trim() || 'alloy',
          input: text,
          speed: config.speechRate
        })
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        await new Promise<void>((resolve) => {
          const audio = new Audio(url);
          activeAudioEl = audio;
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            if (activeAudioUrl === url) {
              URL.revokeObjectURL(url);
              activeAudioUrl = null;
            }
            if (activeAudioEl === audio) activeAudioEl = null;
            options.onEnd?.();
            resolve();
          };
          audio.onplay = () => options.onStart?.();
          audio.onended = finish;
          audio.onerror = finish;
          void audio.play().catch(finish);
        });
        return;
      }
    } catch {
      // Gracefully fall back to local browser TTS
    }
  }

  await speakUtterance(text, {
    gender: options.gender ?? 'female',
    rate: config.speechRate,
    lang: 'en-US',
    onStart: options.onStart,
    onEnd: options.onEnd
  });
}
