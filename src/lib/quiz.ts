import type { VocabWord } from '../types/vocab';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeSpelling(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Mask occurrences of target English word (and common inflections) in an example sentence.
 */
export function maskWordInExample(example: string, targetWord: string): { masked: string; found: boolean } {
  const cleanExample = example.trim();
  const cleanTarget = targetWord.trim();
  if (!cleanExample || !cleanTarget) {
    return { masked: cleanExample, found: false };
  }

  const parts = [escapeRegExp(cleanTarget)];
  if (!cleanTarget.includes(' ') && cleanTarget.length >= 3) {
    parts.push(`${escapeRegExp(cleanTarget)}(?:s|es|ed|ing|er|est|ly)`);
    if (cleanTarget.endsWith('e')) {
      parts.push(`${escapeRegExp(cleanTarget.slice(0, -1))}(?:ed|ing|er|est)`);
    } else if (cleanTarget.endsWith('y')) {
      parts.push(`${escapeRegExp(cleanTarget.slice(0, -1))}(?:ies|ied|ier|iest)`);
    }
  }

  const pattern = new RegExp(`\\b(?:${parts.join('|')})\\b`, 'gi');
  let found = false;
  const masked = cleanExample.replace(pattern, () => {
    found = true;
    return '______';
  });

  return { masked, found };
}

export interface SpellingDiffChar {
  char: string;
  status: 'match' | 'wrong' | 'missing';
}

export function computeSpellingDiff(typed: string, expected: string): SpellingDiffChar[] {
  const actual = normalizeSpelling(typed);
  const target = normalizeSpelling(expected);
  const result: SpellingDiffChar[] = [];

  for (let i = 0; i < target.length; i += 1) {
    const expectedChar = target[i];
    const actualChar = actual[i];
    if (actualChar === undefined) {
      result.push({ char: expectedChar, status: 'missing' });
    } else if (actualChar === expectedChar) {
      result.push({ char: expectedChar, status: 'match' });
    } else {
      result.push({ char: actualChar, status: 'wrong' });
    }
  }

  return result;
}

export interface WenyanQuizQuestion {
  options: string[];
  correctIndex: number;
  correctAnswer: string;
}

/**
 * Build 4 unique MCQ options for a Wenyan character in context:
 * prioritizes the character's own secondary senses as tricky distractors,
 * then fills remaining slots from other words' meanings in the same book.
 */
export function buildWenyanQuizOptions(
  word: VocabWord,
  distractorPool: string[],
  randomFn: () => number = Math.random
): WenyanQuizQuestion {
  const correctAnswer = (word.coreMeanings[0] || word.meanings[0] || '').trim() || '（暂无释义）';
  const seen = new Set<string>([normalizeSpelling(correctAnswer)]);
  const distractors: string[] = [];

  const addCandidate = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const norm = normalizeSpelling(clean);
    if (seen.has(norm)) return;
    seen.add(norm);
    distractors.push(clean);
  };

  // Priority 1: this character's other polysemy senses (best anti-recognition distractors)
  for (const sense of word.meanings.slice(1)) {
    if (distractors.length >= 3) break;
    addCandidate(sense);
  }

  // Priority 2: sampled meanings from other characters in the pool
  if (distractors.length < 3 && distractorPool.length > 0) {
    const pool = distractorPool.slice();
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(randomFn() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (const candidate of pool) {
      if (distractors.length >= 3) break;
      addCandidate(candidate);
    }
  }

  const combined = [correctAnswer, ...distractors.slice(0, 3)];
  for (let i = combined.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }

  const correctIndex = combined.indexOf(correctAnswer);
  return {
    options: combined,
    correctIndex: correctIndex >= 0 ? correctIndex : 0,
    correctAnswer
  };
}
