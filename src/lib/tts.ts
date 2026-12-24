const FEMALE_EN = [
  'samantha', 'ava', 'allison', 'susan', 'victoria', 'aria', 'jenny', 'zira',
  'serena', 'martha', 'kate', 'karen', 'catherine', 'fiona',
  'google us english', 'google uk english female'
];
const MALE_EN = [
  'alex', 'fred', 'tom', 'aaron', 'evan', 'nathan', 'david', 'mark', 'ryan', 'guy',
  'daniel', 'arthur', 'oliver', 'george', 'gordon', 'james',
  'google uk english male'
];

let cachedVoices: SpeechSynthesisVoice[] = [];

function getVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  cachedVoices = window.speechSynthesis.getVoices() || [];
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', getVoices);
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakUtterance(
  text: string,
  options: {
    gender?: 'female' | 'male';
    rate?: number;
    lang?: string;
    onStart?: () => void;
    onEnd?: () => void;
  } = {}
): Promise<void> {
  return new Promise((resolve) => {
    if (!text || !isSpeechSupported()) {
      options.onEnd?.();
      resolve();
      return;
    }

    let settled = false;
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (watchdog) clearTimeout(watchdog);
      options.onEnd?.();
      resolve();
    };

    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();

      const isChinese = !options.lang && /[\u3400-\u9fff]/.test(text);
      const gender = options.gender === 'male' ? 'male' : 'female';
      const rate = Math.max(0.7, Math.min(1.25, Number(options.rate) || 0.92));

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options.lang || (isChinese ? 'zh-CN' : 'en-US');
      utterance.rate = isChinese ? 0.78 : rate;
      utterance.pitch = isChinese ? 1 : gender === 'male' ? 0.88 : 1.04;

      const voices = getVoices();
      if (utterance.lang.toLowerCase().startsWith('zh')) {
        const zh =
          voices.find((v) => /^zh-CN/i.test(v.lang)) || voices.find((v) => /^zh/i.test(v.lang));
        if (zh) utterance.voice = zh;
      } else {
        const targetLang = utterance.lang.replace('_', '-').toLowerCase();
        const exactLocale = voices.filter((v) => v.lang.replace('_', '-').toLowerCase() === targetLang);
        const enUs = voices.filter((v) => /^en-us$/i.test(v.lang.replace('_', '-')));
        const anyEn = voices.filter((v) => /^en(-|$)/i.test(v.lang.replace('_', '-')));
        const pool = exactLocale.length > 0 ? exactLocale : enUs.length > 0 ? enUs : anyEn;
        const preferredNames = gender === 'male' ? MALE_EN : FEMALE_EN;
        const pick =
          pool.find((v) => preferredNames.some((n) => v.name.toLowerCase().includes(n))) ||
          pool.find((v) => v.localService) ||
          pool[0];
        if (pick) utterance.voice = pick;
      }

      utterance.onstart = () => options.onStart?.();
      utterance.onend = finish;
      utterance.onerror = finish;

      // Safety watchdog in case browser TTS omits onend event
      const estimatedMs = Math.max(4000, Math.min(28_000, Math.round((text.length * 95) / rate) + 3000));
      watchdog = setTimeout(finish, estimatedMs);

      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  });
}

export function speakWord(
  text: string,
  options: { gender?: 'female' | 'male'; rate?: number } = {}
): void {
  void speakUtterance(text, options);
}
