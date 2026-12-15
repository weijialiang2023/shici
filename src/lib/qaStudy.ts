import type { ReviewRating, VocabWord } from '../types/vocab';

export interface QaQuestion {
  options: string[];
  correctIndices: number[];
  correctAnswers: string[];
  multiSelect: boolean;
}

export interface QaOutcome {
  rating: ReviewRating;
  verdictLabel: string;
  hitCount: number;
  missedCount: number;
  wrongCount: number;
  outcomeKind: 'perfect' | 'partial' | 'wrong';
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

function tokenizeMeaning(text: string): string[] {
  return text
    .split(/[，,；;、/\s（）()]+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length >= 2);
}

const RARE_TAG_RE = /<[^>]+>|〈[^〉]+〉|【[^】]+】|\[[^\]]+\]/;
const PROPER_OR_INFLECTION_RE =
  /(?:^|[（(）)\s])(?:人名|姓氏|牌名|商标)(?:$|[；;，,\s])|\([A-Za-z]+\)\s*人名|(?:的复数|复数形式|过去式|过去分词|现在分词)[）)]?$/;
const ENGLISH_NICHE_DOMAIN_RE =
  /^[（(](?:法律|医学|化学|物理|生物|植物|动物|矿物|数学|天文|音乐|体育|军事|宗教|航海|航空|船、飞机|建筑|计算机|电学|农业|财政|会计|语言学|语法|古|旧|俚|方|罕|贬|美|英|澳|苏格兰|英格兰|爱尔兰|美国[^）)]*|英国[^）)]*)[）)]/;
const ENGLISH_LONG_PAREN_RE = /[（(][^）)]{6,}[）)]/;

/**
 * Identify rare, slang, proper-noun, inflectional, or niche-domain glosses that should
 * not be tested as multi-select choices or distractors. Evaluated on the raw string
 * before tags like `<俚>` are stripped.
 */
export function isRareOrObscureMeaning(
  raw: string,
  subject: 'english' | 'wenyan' = 'english'
): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (RARE_TAG_RE.test(trimmed)) return true;
  if (PROPER_OR_INFLECTION_RE.test(trimmed)) return true;
  if (subject === 'english') {
    if (ENGLISH_NICHE_DOMAIN_RE.test(trimmed)) return true;
    if (ENGLISH_LONG_PAREN_RE.test(trimmed)) return true;
  }
  return false;
}

/**
 * Extract up to `maxCount` common, distinct, non-overlapping meanings for a word.
 * Restricts multi-select options to `coreMeanings` (never `extendedMeanings`), falling
 * back to `meanings.slice(0, 2)` only when `coreMeanings` is empty, and skips rare/obscure senses.
 */
export function extractDistinctMeanings(word: VocabWord, maxCount = 3): string[] {
  const candidates =
    word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2);
  const kept: string[] = [];
  const keptNormalized = new Set<string>();
  const keptTokens: string[] = [];

  for (const raw of candidates) {
    if (!raw || isRareOrObscureMeaning(raw, word.subject)) continue;
    const single = extractSingleMeaning(raw);
    if (!single) continue;
    const lower = single.toLowerCase();
    if (keptNormalized.has(lower)) continue;

    const tokens = tokenizeMeaning(single);
    const overlaps =
      tokens.some((t) =>
        keptTokens.some((kt) => kt === t || kt.includes(t) || t.includes(kt))
      ) ||
      keptNormalized.has(lower);
    if (overlaps) continue;

    kept.push(single);
    keptNormalized.add(lower);
    for (const t of tokens) keptTokens.push(t);
    if (kept.length >= maxCount) break;
  }

  if (kept.length === 0) {
    const fallback = word.coreMeanings[0] || word.meanings[0] || '暂无释义';
    return [extractSingleMeaning(fallback) || fallback.trim() || '暂无释义'];
  }
  return kept;
}

function buildForbiddenTokenSet(word: VocabWord): Set<string> {
  const tokens = new Set<string>();
  for (const m of word.meanings) {
    const single = extractSingleMeaning(m);
    if (single) tokens.add(single.toLowerCase());
    for (const p of tokenizeMeaning(m)) {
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
 * Build single-select (1 meaning -> 4 options) or multi-select (2 meanings -> 4 options,
 * 3 meanings -> 5 options) Q&A choices:
 * - Prevents synonym/polysemy overlap with any valid meaning of the target word
 * - Matches option lengths closely to eliminate guessing by length cues
 * - Guarantees at least 2 real distractors even on 3-sense words
 */
export function buildQaOptions(
  word: VocabWord,
  distractorPool: string[],
  randomFn: () => number = Math.random
): QaQuestion {
  const correctAnswers = extractDistinctMeanings(word, 3);
  const multiSelect = correctAnswers.length > 1;
  const distractorCount = correctAnswers.length <= 1 ? 3 : 2;

  const forbidden = buildForbiddenTokenSet(word);
  for (const ans of correctAnswers) {
    forbidden.add(ans.toLowerCase());
  }

  const targetLen =
    correctAnswers.reduce((sum, ans) => sum + ans.length, 0) / Math.max(1, correctAnswers.length);
  const seenNormalized = new Set<string>(correctAnswers.map((a) => a.toLowerCase()));
  const scoredCandidates: { text: string; diff: number; tie: number }[] = [];

  const poolLength = distractorPool.length;
  const stride = poolLength > 120 ? Math.max(1, Math.floor(poolLength / 100)) : 1;
  const startOffset = poolLength > 0 ? Math.floor(randomFn() * Math.min(poolLength, 25)) : 0;

  for (let count = 0; count < poolLength && scoredCandidates.length < 48; count += 1) {
    const idx = (startOffset + count * stride) % poolLength;
    const raw = distractorPool[idx];
    if (!raw || isRareOrObscureMeaning(raw, word.subject)) continue;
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

  // Sort by length proximity to the correct answers (prevents length-cue guessing)
  scoredCandidates.sort((a, b) => a.diff - b.diff || a.tie - b.tie);
  const distractors = scoredCandidates.slice(0, distractorCount).map((c) => c.text);

  for (const fallback of FALLBACK_DISTRACTORS) {
    if (distractors.length >= distractorCount) break;
    const lower = fallback.toLowerCase();
    if (!seenNormalized.has(lower) && !hasOverlapWithForbidden(fallback, forbidden)) {
      seenNormalized.add(lower);
      distractors.push(fallback);
    }
  }

  const options = [...correctAnswers, ...distractors.slice(0, distractorCount)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  const answerSet = new Set(correctAnswers);
  const correctIndices: number[] = [];
  for (let i = 0; i < options.length; i += 1) {
    if (answerSet.has(options[i])) {
      correctIndices.push(i);
    }
  }

  return {
    options,
    correctIndices,
    correctAnswers,
    multiSelect
  };
}

/**
 * Calibrate SRS rating from single/multi-select retrieval accuracy and response latency:
 * - Give-up -> 1 (不认识, re-queued)
 * - Any wrong selection or zero hits -> 1 (不认识, re-queued)
 * - Partial multi-select (0 wrong, missed >=1):
 *   - Severe miss (<50% hit) -> 1 (不认识, re-queued)
 *   - Partial recall (>=50% hit) -> 2 (模糊, shorter interval without full reset)
 * - Full match:
 *   - Slow (>11s multi / >7s single) -> 2 (模糊)
 *   - Fast review (<=4.5s multi / <=2.8s single) -> 4 (很熟)
 *   - Normal correct or fast new word -> 3 (认识; new words stay <=3 for 1d confirmation)
 */
export function evaluateQaOutcome(params: {
  selectedIndices: number[];
  correctIndices: number[];
  gaveUp: boolean;
  elapsedSec: number;
  isReview: boolean;
  multiSelect: boolean;
}): QaOutcome {
  const { selectedIndices, correctIndices, gaveUp, elapsedSec, isReview, multiSelect } = params;
  const correctSet = new Set(correctIndices);
  const pickedSet = new Set(selectedIndices);

  let hitCount = 0;
  let wrongCount = 0;
  for (const idx of pickedSet) {
    if (correctSet.has(idx)) hitCount += 1;
    else wrongCount += 1;
  }
  const missedCount = Math.max(0, correctSet.size - hitCount);

  if (gaveUp) {
    return {
      rating: 1,
      verdictLabel: '已跳过 · 本轮稍后重测',
      hitCount: 0,
      missedCount: correctSet.size,
      wrongCount: 0,
      outcomeKind: 'wrong'
    };
  }

  if (wrongCount > 0 || hitCount === 0) {
    const verdictLabel = !multiSelect
      ? '答错 · 本轮稍后重测'
      : hitCount > 0
        ? `误选 ${wrongCount} 项 · 本轮稍后重测`
        : '选错 · 本轮稍后重测';
    return {
      rating: 1,
      verdictLabel,
      hitCount,
      missedCount,
      wrongCount,
      outcomeKind: 'wrong'
    };
  }

  if (multiSelect && missedCount > 0) {
    if (hitCount * 2 < correctSet.size) {
      return {
        rating: 1,
        verdictLabel: `漏选 ${missedCount} 项 · 本轮稍后重测`,
        hitCount,
        missedCount,
        wrongCount,
        outcomeKind: 'wrong'
      };
    }
    return {
      rating: 2,
      verdictLabel: `漏选 ${missedCount} 项 · 提前巩固`,
      hitCount,
      missedCount,
      wrongCount,
      outcomeKind: 'partial'
    };
  }

  const slowThreshold = multiSelect ? 11 : 7;
  const fastThreshold = multiSelect ? 4.5 : 2.8;

  if (elapsedSec > slowThreshold) {
    return {
      rating: 2,
      verdictLabel: multiSelect ? '全对 · 偏慢，提前巩固' : '答对 · 偏慢，提前巩固',
      hitCount,
      missedCount: 0,
      wrongCount: 0,
      outcomeKind: 'perfect'
    };
  }

  if (isReview && elapsedSec <= fastThreshold) {
    return {
      rating: 4,
      verdictLabel: multiSelect ? '全对 · 记忆牢固' : '秒答 · 记忆牢固',
      hitCount,
      missedCount: 0,
      wrongCount: 0,
      outcomeKind: 'perfect'
    };
  }

  return {
    rating: 3,
    verdictLabel: multiSelect ? '全对' : '答对',
    hitCount,
    missedCount: 0,
    wrongCount: 0,
    outcomeKind: 'perfect'
  };
}
