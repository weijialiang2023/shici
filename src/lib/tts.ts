const FEMALE_US = [
  'samantha', 'ava', 'allison', 'susan', 'victoria', 'aria', 'jenny', 'zira', 'google us english'
];
const MALE_US = [
  'alex', 'fred', 'tom', 'aaron', 'evan', 'nathan', 'david', 'mark', 'ryan', 'guy'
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

export function speakWord(
  text: string,
  options: { gender?: 'female' | 'male'; rate?: number } = {}
): void {
  if (!text || !isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();

    const isChinese = /[\u3400-\u9fff]/.test(text);
    const gender = options.gender === 'male' ? 'male' : 'female';
    const rate = Math.max(0.7, Math.min(1.2, Number(options.rate) || 0.92));

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isChinese ? 'zh-CN' : 'en-US';
    utterance.rate = isChinese ? 0.78 : rate;
    utterance.pitch = isChinese ? 1 : (gender === 'male' ? 0.88 : 1.05);

    const voices = getVoices();
    if (isChinese) {
      const zh = voices.find((v) => /^zh-CN/i.test(v.lang)) || voices.find((v) => /^zh/i.test(v.lang));
      if (zh) utterance.voice = zh;
    } else {
      const enUs = voices.filter((v) => /^en-US$/i.test(v.lang.replace('_', '-')));
      const preferredNames = gender === 'male' ? MALE_US : FEMALE_US;
      const pick =
        enUs.find((v) => preferredNames.some((n) => v.name.toLowerCase().includes(n))) ||
        enUs.find((v) => v.localService) ||
        enUs[0];
      if (pick) utterance.voice = pick;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Pronunciation is progressive enhancement and must never break study flow.
  }
}
