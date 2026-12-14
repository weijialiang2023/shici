import type { ReviewRating, VocabWord } from '../types/vocab';

export interface QaQuestion {
  options: string[];
  correctIndex: number;
  correctAnswer: string;
}

export interface QaOutcome {
  rating: ReviewRating;
  verdictLabel: string;
}

const FALLBACK_DISTRACTORS = [
  '促进，推动',
  '保留，维持',
  '拒绝，推辞',
  '观察，察觉',
  '显著的，突出的',
  '谨慎地，小心地'
];

function stripNoise(raw: string): string {
  return raw
    .replace(/^(?:[a-z]+\.\s*)+/i, '')
    .replace(/(?:（[^）]*）|\([^)]*\))?\s*人名[；;，,]?\s*/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/^(?:同|通)[“"][^”"]+[”"][，,]?\s*/g, '')
    .replace(/^[；;，,\s]+/, '')
    .trim();
}

/**
 * Extract one clean, concise single meaning so every Q&A option shows
 * exactly one clear definition without clutter or length giveaways.
 */
export function extractSingleMeaning(raw: string): string {
  const cleaned = stripNoise(raw);
  if (!cleaned) return '';

  const semiParts = cleaned
    .split(/[；;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  let chosen = semiParts[0] ?? cleaned;

  if (chosen.length > 14) {
    const commaParts = chosen
      .split(/[，,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (commaParts.length > 1 && commaParts[0].length >= 2) {
      chosen = commaParts[0];
    }
  }

  return chosen.replace(/[；;，,。]+$/, '').trim();
}

function buildForbiddenTokenSet(word: VocabWord): Set<string> {
  const tokens = new Set<string>();
  for (const m of word.meanings) {
    const single = extractSingleMeaning(m);
    if (single) tokens.add(single.toLowerCase());
    const parts = m
      .split(/[，,；;、/\s（）()]+/)
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length >= 2);
    for (const p of parts) {
      tokens.add(p);
    }
  }
  return tokens;
}

function hasOverlapWithForbidden(candidate: string, forbidden: Set<string>): boolean {
  const lower = candidate.toLowerCase();
  if (forbidden.has(lower)) return true;
  for (const tok of forbidden) {
    if (tok.length >= 2 && (lower.includes(tok) || tok.includes(lower))) {
      return true;
    }
  }
  return false;
}

/**
 * Build 4 unique single-meaning MCQ options:
 * - Prevents synonym/polysemy overlap with any valid meaning of the target word
 * - Matches option lengths closely to eliminate guessing by length cues
 * - Shuffles deterministically via optional randomFn
 */
export function buildQaOptions(
  word: VocabWord,
  distractorPool: string[],
  randomFn: () => number = Math.random
): QaQuestion {
  const rawPrimary = word.coreMeanings[0] || word.meanings[0] || '暂无释义';
  const correctAnswer = extractSingleMeaning(rawPrimary) || rawPrimary.trim() || '暂无释义';
  const forbidden = buildForbiddenTokenSet(word);
  forbidden.add(correctAnswer.toLowerCase());

  const targetLen = correctAnswer.length;
  const seenNormalized = new Set<string>([correctAnswer.toLowerCase()]);
  const scoredCandidates: { text: string; diff: number; tie: number }[] = [];

  const poolLength = distractorPool.length;
  const stride = poolLength > 120 ? Math.max(1, Math.floor(poolLength / 100)) : 1;
  const startOffset = poolLength > 0 ? Math.floor(randomFn() * Math.min(poolLength, 25)) : 0;

  for (let count = 0; count < poolLength && scoredCandidates.length < 48; count += 1) {
    const idx = (startOffset + count * stride) % poolLength;
    const raw = distractorPool[idx];
    if (!raw) continue;
    const single = extractSingleMeaning(raw);
    if (!single || single.length < 2 || single.length > 26) continue;
    const lower = single.toLowerCase();
    if (seenNormalized.has(lower)) continue;
    if (hasOverlapWithForbidden(single, forbidden)) continue;

    seenNormalized.add(lower);
    scoredCandidates.push({
      text: single,
      diff: Math.abs(single.length - targetLen),
      tie: randomFn()
    });
  }

  // Sort by length proximity to the correct answer (prevents longest-option bias)
  scoredCandidates.sort((a, b) => a.diff - b.diff || a.tie - b.tie);
  const distractors = scoredCandidates.slice(0, 3).map((c) => c.text);

  for (const fallback of FALLBACK_DISTRACTORS) {
    if (distractors.length >= 3) break;
    const lower = fallback.toLowerCase();
    if (!seenNormalized.has(lower) && !hasOverlapWithForbidden(fallback, forbidden)) {
      seenNormalized.add(lower);
      distractors.push(fallback);
    }
  }

  const options = [correctAnswer, ...distractors.slice(0, 3)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    options,
    correctIndex: options.indexOf(correctAnswer),
    correctAnswer
  };
}

/**
 * Calibrate SRS rating from retrieval accuracy and response latency:
 * - Give-up or wrong -> 1 (不认识, re-queued in same round)
 * - Slow correct (>7s) -> 2 (模糊, shorter review interval)
 * - Fast fluent recall on a review word (<=2.8s) -> 4 (很熟)
 * - Normal correct or fast new word -> 3 (认识; new words stay <=3 for 1d confirmation)
 */
export function evaluateQaOutcome(params: {
  isCorrect: boolean;
  gaveUp: boolean;
  elapsedSec: number;
  isReview: boolean;
}): QaOutcome {
  const { isCorrect, gaveUp, elapsedSec, isReview } = params;

  if (gaveUp) {
    return { rating: 1, verdictLabel: '已跳过 · 本轮稍后重测' };
  }
  if (!isCorrect) {
    return { rating: 1, verdictLabel: '答错 · 本轮稍后重测' };
  }
  if (elapsedSec > 7) {
    return { rating: 2, verdictLabel: '答对 · 偏慢，提前巩固' };
  }
  if (isReview && elapsedSec <= 2.8) {
    return { rating: 4, verdictLabel: '秒答 · 记忆牢固' };
  }
  return { rating: 3, verdictLabel: '答对' };
}
