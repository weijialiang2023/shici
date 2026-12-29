import type { ReviewRating, SecondaryMeaningEntry, VocabWord, WordProgress } from '../types/vocab';
import {
  buildQaOptions,
  extractSingleMeaning,
  type QaDistractorInput
} from './qaStudy';
import { buildWenyanQuizOptions } from './quiz';
import { getQuizEligibleWenyanSenses, isSenseQuizEligible } from './wenyanReview';

export type AdaptivePromptType =
  | 'en-meaning'         // 看词选义（英→中）
  | 'en-context-meaning' // 语境判义（英文例句→中）
  | 'en-listen-meaning'  // 听音辨义（听音→中）
  | 'en-translate'       // 重点英译中（主动回译/输入中文）
  | 'wenyan-context';    // 文言实词：语境辨义

export type KeyWordReason = '错词' | '收藏' | '熟词生义' | '高频重点';

export interface KeyWordEvaluation {
  isKey: boolean;
  reason?: KeyWordReason;
}

export function evaluateKeyEnglishWord(
  word: Pick<VocabWord, 'id' | 'word' | 'subject' | 'level' | 'category'>,
  opts: {
    isFavorite?: boolean;
    isMistake?: boolean;
    progress?: Pick<WordProgress, 'lapses'> | null;
    secondaryKeySet?: ReadonlySet<string>;
    priorityWordSet?: ReadonlySet<string>;
  } = {}
): KeyWordEvaluation {
  if (word.subject !== 'english') {
    return { isKey: false };
  }
  const lower = word.word.trim().toLowerCase();
  if (opts.isMistake || (opts.progress?.lapses ?? 0) > 0) {
    return { isKey: true, reason: '错词' };
  }
  if (opts.isFavorite) {
    return { isKey: true, reason: '收藏' };
  }
  if (opts.secondaryKeySet?.has(lower)) {
    return { isKey: true, reason: '熟词生义' };
  }
  if (opts.priorityWordSet?.has(lower) || word.level >= 2 || word.category === 'core') {
    return { isKey: true, reason: '高频重点' };
  }
  return { isKey: false };
}

export interface AdaptivePromptContext {
  index?: number;
  isKeyWord?: boolean;
}

/**
 * Strictly English -> Chinese (zero Chinese -> English prompts):
 * - Wenyan always uses `wenyan-context`.
 * - Key English words always use `en-translate` (重点英译中).
 * - Other English words rotate across `en-meaning` (看词选义),
 *   `en-context-meaning` (语境判义, when an example exists), and
 *   `en-listen-meaning` (听音辨义, single words only).
 */
export function resolveAdaptivePromptType(
  word: Pick<VocabWord, 'subject' | 'category' | 'word' | 'example'>,
  progress: Pick<WordProgress, 'reps' | 'lapses'> | null | undefined,
  context: AdaptivePromptContext = {}
): AdaptivePromptType {
  if (word.subject === 'wenyan') {
    return 'wenyan-context';
  }
  if (context.isKeyWord) {
    return 'en-translate';
  }

  const index = Math.max(0, Math.floor(context.index ?? 0));
  const reps = Math.max(0, Math.floor(progress?.reps ?? 0));
  const hasExample = Boolean(word.example && word.example.trim().length > 0);
  const isPhrase = word.category === 'expression' || word.word.trim().includes(' ');

  if (isPhrase) {
    const phraseCycle: AdaptivePromptType[] = hasExample
      ? ['en-meaning', 'en-context-meaning']
      : ['en-meaning'];
    return phraseCycle[(index + reps) % phraseCycle.length];
  }

  const cycle: AdaptivePromptType[] = hasExample
    ? ['en-meaning', 'en-context-meaning', 'en-listen-meaning']
    : ['en-meaning', 'en-listen-meaning'];
  return cycle[(index + reps) % cycle.length];
}

export function promptTypeLabel(type: AdaptivePromptType): string {
  switch (type) {
    case 'en-meaning':
      return '看词选义';
    case 'en-context-meaning':
      return '语境判义';
    case 'en-listen-meaning':
      return '听音辨义';
    case 'en-translate':
      return '重点英译中';
    case 'wenyan-context':
      return '语境辨义';
  }
}

export interface EnglishContextQuestion {
  sentence: string;
  correctAnswer: string;
  options: string[];
  correctIndex: number;
}

const ENGLISH_CONTEXT_FALLBACK_DISTRACTORS = [
  '促进，推动',
  '保留，维持',
  '拒绝，推辞',
  '观察，察觉',
  '显著的，突出的',
  '谨慎地，小心地'
];

export function buildEnglishContextQuestion(
  word: VocabWord,
  targetSenseIndex = 0,
  pool: QaDistractorInput[] = [],
  randomFn: () => number = Math.random
): EnglishContextQuestion {
  const rawTarget =
    word.coreMeanings[targetSenseIndex] ||
    word.meanings[targetSenseIndex] ||
    word.coreMeanings[0] ||
    word.meanings[0] ||
    '';
  const correctAnswer = extractSingleMeaning(rawTarget) || rawTarget.trim() || '暂无释义';
  const answerLower = correctAnswer.toLowerCase();

  const qa = buildQaOptions(
    {
      ...word,
      coreMeanings: [rawTarget || correctAnswer],
      meanings: word.meanings.length > 0 ? word.meanings : [correctAnswer]
    },
    pool,
    randomFn
  );

  const wrongSet = new Set<string>();
  const distractors: string[] = [];
  const correctIdxSet = new Set(qa.correctIndices);

  for (let i = 0; i < qa.options.length; i += 1) {
    if (correctIdxSet.has(i)) continue;
    const opt = qa.options[i].trim();
    const optLower = opt.toLowerCase();
    if (!opt || optLower === answerLower || wrongSet.has(optLower)) continue;
    wrongSet.add(optLower);
    distractors.push(opt);
    if (distractors.length >= 3) break;
  }

  for (const fb of ENGLISH_CONTEXT_FALLBACK_DISTRACTORS) {
    if (distractors.length >= 3) break;
    const fbLower = fb.toLowerCase();
    if (fbLower !== answerLower && !wrongSet.has(fbLower)) {
      wrongSet.add(fbLower);
      distractors.push(fb);
    }
  }

  const options = [correctAnswer, ...distractors.slice(0, 3)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  const correctIndex = options.findIndex((o) => o === correctAnswer);

  return {
    sentence: word.example || word.word,
    correctAnswer,
    options,
    correctIndex: correctIndex >= 0 ? correctIndex : 0
  };
}

const CN_FUNC_CHARS = new Set('的地得在有无人不非使让被把为于之而以与和或着了过'.split(''));

function normalizeZhText(raw: string): string {
  return raw
    .replace(/^(?:[a-z]+\.\s*)+/gi, '')
    .replace(/（[^）]*）|\([^)]*\)|<[^>]+>|〈[^〉]+〉/g, '')
    .replace(/[a-zA-Z]+/g, '')
    .replace(/[\s，,；;、。！？!?:：·"'“”‘’/\\—–-]+/g, '')
    .trim();
}

function splitCleanZhGlosses(rawList: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawList) {
    if (!raw) continue;
    const withoutPos = raw
      .replace(/^(?:[a-z]+\.\s*)+/gi, '')
      .replace(/（[^）]*）|\([^)]*\)|<[^>]+>|〈[^〉]+〉/g, '');
    const parts = withoutPos.split(/[；;，,、/]/);
    for (const part of parts) {
      const cleaned = normalizeZhText(part);
      if (cleaned.length >= 1 && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
  }
  return out;
}

function extractZhBigrams(text: string): string[] {
  const chars = [...text].filter((ch) => /[\u4e00-\u9fff]/.test(ch));
  const result: string[] = [];
  for (let i = 0; i < chars.length - 1; i += 1) {
    const a = chars[i];
    const b = chars[i + 1];
    if (CN_FUNC_CHARS.has(a) && CN_FUNC_CHARS.has(b)) continue;
    result.push(`${a}${b}`);
  }
  return result;
}

export interface TranslationMatchResult {
  matched: boolean;
  matchedGloss?: string;
}

/**
 * Check a learner's typed Chinese translation against a word's standard glosses
 * (including Gaokao secondary meanings when available).
 */
export function checkChineseTranslationMatch(
  typed: string,
  word: Pick<VocabWord, 'coreMeanings' | 'meanings'>,
  secondaryEntry?: Pick<SecondaryMeaningEntry, 'commonMeaning' | 'secondaryMeaning'> | null
): TranslationMatchResult {
  const rawParts = typed
    .split(/[\s，,；;、/]+/)
    .map((p) => normalizeZhText(p))
    .filter(Boolean);

  if (rawParts.length === 0) {
    return { matched: false };
  }

  const targetSources = [
    ...(word.coreMeanings ?? []),
    ...(word.meanings ?? []),
    ...(secondaryEntry ? [secondaryEntry.commonMeaning, secondaryEntry.secondaryMeaning] : [])
  ];
  const glosses = splitCleanZhGlosses(targetSources);
  if (glosses.length === 0) {
    return { matched: false };
  }

  for (const guess of rawParts) {
    for (const gloss of glosses) {
      if (guess === gloss) {
        return { matched: true, matchedGloss: gloss };
      }
      if (guess.length >= 2 && gloss.includes(guess)) {
        return { matched: true, matchedGloss: gloss };
      }
      if (gloss.length >= 2 && guess.includes(gloss)) {
        return { matched: true, matchedGloss: gloss };
      }
    }

    if (guess.length >= 2) {
      const guessBigrams = extractZhBigrams(guess);
      for (const gloss of glosses) {
        if (gloss.length < 2) continue;
        const glossBigrams = new Set(extractZhBigrams(gloss));
        if (guessBigrams.some((bg) => glossBigrams.has(bg))) {
          return { matched: true, matchedGloss: gloss };
        }
      }
    }
  }

  return { matched: false };
}

export interface WenyanContextQuestion {
  sentence: string;
  source: string;
  translation?: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
}

export function buildWenyanContextQuestion(
  word: VocabWord,
  targetSenseIndex: number,
  pool: QaDistractorInput[],
  randomFn: () => number = Math.random
): WenyanContextQuestion | null {
  const eligible = getQuizEligibleWenyanSenses(word);
  if (eligible.length === 0) {
    // Strictly exclude unreviewed Wenyan entries from scored context questions
    return null;
  }

  const preferred = word.senseExamples?.[targetSenseIndex];
  const chosen =
    preferred && isSenseQuizEligible(preferred)
      ? {
          index: targetSenseIndex,
          meaning: (preferred.meaning || word.meanings[targetSenseIndex] || '').trim(),
          sense: preferred
        }
      : eligible[0];

  const sentence = chosen.sense.example;
  const source = chosen.sense.source || chosen.sense.sourceTitle || '';
  const targetMeaning = chosen.meaning;
  const modernSet = new Set((word.modernMeanings ?? []).map((m) => m.trim()));

  const stringPool = pool
    .map((p) => (typeof p === 'string' ? p : p.meaning))
    .filter((m) => Boolean(m) && !modernSet.has(m.trim()));

  // Build synthetic word carrying the targeted reviewed meaning first so buildWenyanQuizOptions prioritizes own senses
  const reorderedMeanings = [
    targetMeaning,
    ...eligible.map((e) => e.meaning).filter((m) => m !== targetMeaning)
  ].filter((m) => Boolean(m) && !modernSet.has(m.trim()));

  const reorderedSenses = [
    chosen.sense,
    ...eligible.filter((e) => e.index !== chosen.index).map((e) => e.sense)
  ];

  const synthetic: VocabWord = {
    ...word,
    meanings: reorderedMeanings,
    coreMeanings: [targetMeaning],
    senseExamples: reorderedSenses
  };
  const q = buildWenyanQuizOptions(synthetic, stringPool, randomFn);

  return {
    sentence,
    source,
    translation: chosen.sense.translation,
    options: q.options,
    correctIndex: q.correctIndex,
    correctAnswer: q.correctAnswer
  };
}

/**
 * Re-insert an "不认识" (rating === 1) word a few cards ahead (default gap = 4)
 * rather than pushing straight to the very end, capped at 2 re-insertions per session.
 */
export function insertRequeueWithGap<
  T extends { word: { id: string }; progress: WordProgress | null; kind: 'review' | 'new' }
>(
  queue: T[],
  currentIndex: number,
  updatedProgress: WordProgress | null,
  reinsertCounts: Record<string, number>,
  gap = 4
): { nextQueue: T[]; inserted: boolean; nextCounts: Record<string, number> } {
  const current = queue[currentIndex];
  if (!current) {
    return { nextQueue: queue, inserted: false, nextCounts: reinsertCounts };
  }
  const wordId = current.word.id;
  const used = reinsertCounts[wordId] ?? 0;
  if (used >= 2) {
    return { nextQueue: queue, inserted: false, nextCounts: reinsertCounts };
  }
  // Avoid duplicating if already pending in the next few cards
  const alreadyAhead = queue.slice(currentIndex + 1).some((q) => q.word.id === wordId);
  if (alreadyAhead) {
    return { nextQueue: queue, inserted: false, nextCounts: reinsertCounts };
  }

  const nextQueue = queue.slice();
  const insertAt = Math.min(nextQueue.length, currentIndex + Math.max(2, gap));
  nextQueue.splice(insertAt, 0, {
    ...current,
    progress: updatedProgress,
    kind: 'review'
  });

  return {
    nextQueue,
    inserted: true,
    nextCounts: { ...reinsertCounts, [wordId]: used + 1 }
  };
}

export function gradeForAdaptiveOutcome(
  passed: boolean,
  promptType: AdaptivePromptType,
  seconds: number
): ReviewRating {
  if (!passed) return 1;
  if (promptType === 'en-translate' && seconds <= 6) return 4;
  return 3;
}

export function shouldSuppressAudioForPrompt(_promptType: AdaptivePromptType): boolean {
  return false;
}

export function shouldAutoSpeakStudyCard(params: {
  autoSpeak: boolean;
  subject: VocabWord['subject'];
  studyMode: 'flashcard' | 'qa';
  promptType: AdaptivePromptType;
}): boolean {
  if (params.subject !== 'english') return false;
  if (params.studyMode === 'qa' && params.promptType === 'en-listen-meaning') return true;
  return Boolean(params.autoSpeak);
}
