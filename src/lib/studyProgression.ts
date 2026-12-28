import type { ReviewRating, VocabWord, WordProgress } from '../types/vocab';
import type { QaDistractorEntry, QaDistractorInput } from './qaStudy';
import { buildWenyanQuizOptions } from './quiz';
import { getQuizEligibleWenyanSenses, isSenseQuizEligible } from './wenyanReview';

export type AdaptivePromptType =
  | 'en-meaning'      // 认词选义 (reps === 0 or lapsed)
  | 'en-recall-word'  // 看义想词 (reps === 1)
  | 'en-spelling'     // 例句填空 / 拼写 (reps >= 2)
  | 'wenyan-context'; // 文言实词：语境中判断词义

export function resolveAdaptivePromptType(
  word: Pick<VocabWord, 'subject' | 'category' | 'word' | 'example'>,
  progress: Pick<WordProgress, 'reps' | 'lapses'> | null | undefined
): AdaptivePromptType {
  if (word.subject === 'wenyan') {
    return 'wenyan-context';
  }
  if (word.category === 'expression' || word.word.includes(' ')) {
    return 'en-meaning';
  }
  const reps = progress?.reps ?? 0;
  const lapses = progress?.lapses ?? 0;
  if (reps === 0 || (lapses > 0 && reps < 2)) {
    return 'en-meaning';
  }
  if (reps === 1) {
    return 'en-recall-word';
  }
  return 'en-spelling';
}

export function promptTypeLabel(type: AdaptivePromptType): string {
  switch (type) {
    case 'en-meaning':
      return '认词选义';
    case 'en-recall-word':
      return '看义想词';
    case 'en-spelling':
      return '语境拼写';
    case 'wenyan-context':
      return '语境辨义';
  }
}

export interface RecallWordQuestion {
  targetMeaning: string;
  options: string[];
  correctIndex: number;
}

export function buildRecallWordOptions(
  word: VocabWord,
  pool: QaDistractorInput[],
  targetSenseIndex = 0,
  randomFn: () => number = Math.random
): RecallWordQuestion {
  const targetMeaning =
    word.meanings[targetSenseIndex] || word.coreMeanings[0] || word.meanings[0] || '';
  const targetLower = word.word.trim().toLowerCase();

  const seen = new Set<string>([targetLower]);
  const distractors: string[] = [];

  const candidates = pool
    .map((item) => (typeof item === 'string' ? null : item))
    .filter((entry): entry is QaDistractorEntry => {
      if (!entry || !entry.word) return false;
      const w = entry.word.trim();
      const wl = w.toLowerCase();
      if (!w || w.includes(' ') || seen.has(wl)) return false;
      return /^[a-zA-Z-]{2,20}$/.test(w);
    });

  // Prefer words sharing initial letter, length similarity, or POS for plausible anti-guess distractors
  const scored = candidates.map((c) => {
    let score = 0;
    const cw = c.word.toLowerCase();
    if (cw[0] === targetLower[0]) score += 3;
    if (Math.abs(cw.length - targetLower.length) <= 2) score += 2;
    if (word.pos && c.pos && c.pos.split('/')[0].trim() === word.pos.split('/')[0].trim()) score += 2;
    return { word: c.word, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topSlice = scored.slice(0, 24);
  for (let i = topSlice.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [topSlice[i], topSlice[j]] = [topSlice[j], topSlice[i]];
  }
  for (const item of topSlice) {
    if (distractors.length >= 3) break;
    const wl = item.word.toLowerCase();
    if (!seen.has(wl)) {
      seen.add(wl);
      distractors.push(item.word);
    }
  }

  const fallbacks = ['consider', 'maintain', 'develop', 'provide', 'improve', 'support'];
  for (const fb of fallbacks) {
    if (distractors.length >= 3) break;
    if (!seen.has(fb)) {
      seen.add(fb);
      distractors.push(fb);
    }
  }

  const options = [word.word, ...distractors.slice(0, 3)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  const correctIndex = options.findIndex((o) => o.toLowerCase() === targetLower);

  return {
    targetMeaning,
    options,
    correctIndex: correctIndex >= 0 ? correctIndex : 0
  };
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

export function gradeForAdaptiveOutcome(passed: boolean, promptType: AdaptivePromptType, seconds: number): ReviewRating {
  if (!passed) return 1;
  if (promptType === 'en-spelling' && seconds <= 7) return 4;
  return 3;
}

export function shouldSuppressAudioForPrompt(promptType: AdaptivePromptType): boolean {
  return promptType === 'en-recall-word' || promptType === 'en-spelling';
}

export function shouldAutoSpeakStudyCard(params: {
  autoSpeak: boolean;
  subject: VocabWord['subject'];
  studyMode: 'flashcard' | 'qa';
  promptType: AdaptivePromptType;
}): boolean {
  if (!params.autoSpeak) return false;
  if (params.subject !== 'english') return false;
  if (params.studyMode === 'qa' && shouldSuppressAudioForPrompt(params.promptType)) return false;
  return true;
}
