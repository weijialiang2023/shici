const FEMALE_EN = [
  'samantha', 'ava', 'allison', 'susan', 'victoria', 'aria', 'jenny', 'zira',
  'serena', 'martha', 'kate', 'karen', 'catherine', 'fiona',
  'zoe', 'emma', 'stephanie', 'libby', 'sonia',
  'google us english', 'google uk english female'
];
const MALE_EN = [
  'alex', 'fred', 'tom', 'aaron', 'evan', 'nathan', 'david', 'mark', 'ryan', 'guy',
  'daniel', 'arthur', 'oliver', 'george', 'gordon', 'james', 'brian',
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

/**
 * Wait briefly (up to 250ms) for browser voices to populate on cold start.
 */
function waitForVoices(timeoutMs = 250): Promise<SpeechSynthesisVoice[]> {
  const initial = getVoices();
  if (initial.length > 0 || !isSpeechSupported()) return Promise.resolve(initial);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.speechSynthesis.removeEventListener?.('voiceschanged', onChanged);
      resolve(getVoices());
    };
    const onChanged = () => {
      if (getVoices().length > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.('voiceschanged', onChanged);
  });
}

export interface SystemVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

/**
 * Score system speechSynthesis voices so natural/neural/enhanced voices win over robotic defaults.
 */
export function scoreSystemVoice(
  voice: SystemVoiceLike,
  targetLang: string,
  gender: 'male' | 'female'
): number {
  const nameLower = (voice.name || '').toLowerCase();
  const langNorm = (voice.lang || '').replace('_', '-').toLowerCase();
  const targetNorm = (targetLang || 'en-US').replace('_', '-').toLowerCase();

  let score = 0;
  // Microsoft Edge free Azure Online Natural voices
  if (nameLower.includes('online (natural)') || nameLower.includes('neural')) {
    score += 100;
  }
  // Apple iOS/macOS offline Premium / Enhanced / Siri voices
  if (nameLower.includes('(premium)') || nameLower.includes('(enhanced)') || nameLower.includes('siri')) {
    score += 80;
  }
  // Exact locale match vs en-US fallback
  if (langNorm === targetNorm) {
    score += 40;
  } else if (langNorm === 'en-us') {
    score += 20;
  }
  // Preferred gender voice match
  const preferredNames = gender === 'male' ? MALE_EN : FEMALE_EN;
  if (preferredNames.some((n) => nameLower.includes(n))) {
    score += 25;
  }
  if (voice.localService) {
    score += 10;
  }
  return score;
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

    const run = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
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

        if (utterance.lang.toLowerCase().startsWith('zh')) {
          const zh =
            voices.find((v) => /^zh-CN/i.test(v.lang)) || voices.find((v) => /^zh/i.test(v.lang));
          if (zh) utterance.voice = zh;
        } else {
          const pool = voices.filter((v) => /^en(-|$)/i.test(v.lang.replace('_', '-')));
          let best: SpeechSynthesisVoice | null = null;
          let bestScore = -1;
          for (const candidate of pool) {
            const sc = scoreSystemVoice(candidate, utterance.lang, gender);
            if (sc > bestScore) {
              bestScore = sc;
              best = candidate;
            }
          }
          if (best) utterance.voice = best;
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
    };

    const currentVoices = getVoices();
    if (currentVoices.length > 0) {
      run(currentVoices);
    } else {
      void waitForVoices(250).then(run);
    }
  });
}

export function speakWord(
  text: string,
  options: { gender?: 'female' | 'male'; rate?: number } = {}
): void {
  void speakUtterance(text, options);
}
