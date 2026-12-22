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

export interface BrowserSpeechSession {
  stop: () => void;
  abort: () => void;
}

export function startBrowserSpeechRecognition(options: {
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}): BrowserSpeechSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError('当前浏览器不支持内置语音听写，请直接打字对话。');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finished = false;
  let finalText = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i]?.[0]?.transcript ?? '';
      if (event.results[i]?.isFinal) {
        finalText = `${finalText} ${piece}`.trim();
      } else {
        interim = `${interim} ${piece}`.trim();
      }
    }
    const merged = [finalText, interim].filter(Boolean).join(' ').trim();
    if (merged) options.onInterim(merged);
  };

  recognition.onerror = (event) => {
    const msg = mapSpeechError(event.error);
    if (msg) options.onError(msg);
  };

  recognition.onend = () => {
    if (finished) return;
    finished = true;
    const text = finalText.trim();
    if (text) options.onFinal(text);
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    options.onError('无法启动语音识别，请检查麦克风权限或改用文字输入。');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
    abort: () => {
      finished = true;
      try {
        recognition.abort();
      } catch {
        // ignore
      }
    }
  };
}

export function stopRoleplayVoice(): void {
  stopSpeaking();
}

export async function speakRoleplayLine(
  text: string,
  rate = 0.95,
  onEnd?: () => void,
  lang: 'en-US' | 'en-GB' | 'en-AU' = 'en-US'
): Promise<void> {
  if (!text.trim()) {
    onEnd?.();
    return;
  }
  stopSpeaking();
  await speakUtterance(text, {
    gender: 'female',
    rate,
    lang,
    onEnd
  });
}
