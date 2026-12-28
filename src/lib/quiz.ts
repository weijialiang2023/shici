import type { VocabWord } from '../types/vocab';
import { getQuizEligibleWenyanSenses, getSenseReviewStatus } from './wenyanReview';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeSpelling(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

const IRREGULAR_MASK_FORMS: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'],
  do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone', 'going'],
  say: ['says', 'said'],
  make: ['made'],
  take: ['took', 'taken'],
  come: ['came'],
  see: ['saw', 'seen'],
  know: ['knew', 'known'],
  get: ['got', 'gotten'],
  give: ['gave', 'given'],
  find: ['found'],
  think: ['thought'],
  tell: ['told'],
  become: ['became'],
  show: ['shown'],
  leave: ['left'],
  feel: ['felt'],
  bring: ['brought'],
  begin: ['began', 'begun', 'beginning'],
  keep: ['kept'],
  hold: ['held'],
  write: ['wrote', 'written', 'writing'],
  stand: ['stood'],
  hear: ['heard'],
  mean: ['meant'],
  meet: ['met'],
  run: ['ran', 'running'],
  pay: ['paid'],
  sit: ['sat', 'sitting'],
  speak: ['spoke', 'spoken'],
  lie: ['lay', 'lain', 'lying'],
  lead: ['led'],
  grow: ['grew', 'grown'],
  lose: ['lost'],
  fall: ['fell', 'fallen'],
  send: ['sent'],
  build: ['built'],
  understand: ['understood'],
  draw: ['drew', 'drawn'],
  break: ['broke', 'broken'],
  spend: ['spent'],
  rise: ['rose', 'risen'],
  drive: ['drove', 'driven'],
  buy: ['bought'],
  wear: ['wore', 'worn'],
  choose: ['chose', 'chosen'],
  eat: ['ate', 'eaten'],
  drink: ['drank', 'drunk'],
  sing: ['sang', 'sung'],
  swim: ['swam', 'swum', 'swimming'],
  fly: ['flew', 'flown'],
  throw: ['threw', 'thrown'],
  catch: ['caught'],
  teach: ['taught'],
  fight: ['fought'],
  seek: ['sought'],
  sell: ['sold'],
  sleep: ['slept'],
  win: ['won', 'winning'],
  beat: ['beaten'],
  shoot: ['shot'],
  bite: ['bit', 'bitten'],
  hide: ['hid', 'hidden'],
  ride: ['rode', 'ridden'],
  wake: ['woke', 'woken'],
  shake: ['shook', 'shaken'],
  steal: ['stole', 'stolen'],
  freeze: ['froze', 'frozen'],
  tear: ['tore', 'torn'],
  bear: ['bore', 'borne', 'born'],
  swear: ['swore', 'sworn'],
  strike: ['struck', 'stricken'],
  stick: ['stuck'],
  dig: ['dug', 'digging'],
  hang: ['hung'],
  ring: ['rang', 'rung'],
  sink: ['sank', 'sunk'],
  shrink: ['shrank', 'shrunk'],
  spring: ['sprang', 'sprung'],
  blow: ['blew', 'blown'],
  forget: ['forgot', 'forgotten', 'forgetting'],
  forgive: ['forgave', 'forgiven'],
  forbid: ['forbade', 'forbidden'],
  arise: ['arose', 'arisen'],
  bend: ['bent'],
  lend: ['lent'],
  bind: ['bound'],
  wind: ['wound'],
  feed: ['fed'],
  flee: ['fled'],
  burn: ['burnt'],
  learn: ['learnt'],
  deal: ['dealt'],
  lay: ['laid'],
  light: ['lit'],
  slide: ['slid'],
  shine: ['shone'],
  die: ['dying'],
  tie: ['tying'],
  good: ['better', 'best'],
  bad: ['worse', 'worst'],
  far: ['farther', 'farthest', 'further', 'furthest'],
  little: ['less', 'least'],
  much: ['more', 'most'],
  many: ['more', 'most'],
  man: ['men'],
  woman: ['women'],
  child: ['children'],
  foot: ['feet'],
  tooth: ['teeth'],
  goose: ['geese'],
  mouse: ['mice'],
  person: ['people'],
  knife: ['knives'],
  wife: ['wives'],
  life: ['lives'],
  leaf: ['leaves'],
  half: ['halves'],
  wolf: ['wolves'],
  thief: ['thieves'],
  shelf: ['shelves'],
  analysis: ['analyses'],
  basis: ['bases'],
  crisis: ['crises'],
  criterion: ['criteria'],
  phenomenon: ['phenomena'],
  medium: ['media']
};

/**
 * Mask occurrences of target English word (including irregulars, consonant doubling,
 * silent-e / -y changes, and US/UK spelling variants) in an example sentence so prompts
 * never prematurely leak the target word.
 */
export function maskWordInExample(example: string, targetWord: string): { masked: string; found: boolean } {
  const cleanExample = example.trim();
  const cleanTarget = targetWord.trim();
  if (!cleanExample || !cleanTarget) {
    return { masked: cleanExample, found: false };
  }

  const lower = cleanTarget.toLowerCase();
  const forms = new Set<string>([cleanTarget]);

  if (!cleanTarget.includes(' ') && cleanTarget.length >= 2) {
    const irregulars = IRREGULAR_MASK_FORMS[lower];
    if (irregulars) {
      for (const f of irregulars) forms.add(f);
    }

    // Spelling variants (-our/-or, -ise/-ize, -re/-er)
    if (lower.endsWith('our')) forms.add(`${lower.slice(0, -3)}or`);
    else if (lower.endsWith('or') && lower.length > 3) forms.add(`${lower.slice(0, -2)}our`);
    if (lower.endsWith('ise') && lower.length > 4) forms.add(`${lower.slice(0, -3)}ize`);
    else if (lower.endsWith('ize') && lower.length > 4) forms.add(`${lower.slice(0, -3)}ise`);

    const bases = [...forms];
    for (const base of bases) {
      const esc = escapeRegExp(base);
      forms.add(`${base}s`);
      forms.add(`${base}es`);
      forms.add(`${base}ed`);
      forms.add(`${base}d`);
      forms.add(`${base}ing`);
      forms.add(`${base}er`);
      forms.add(`${base}est`);
      forms.add(`${base}ly`);
      if (base.endsWith('e') && base.length > 2) {
        const stem = base.slice(0, -1);
        forms.add(`${stem}ed`);
        forms.add(`${stem}ing`);
        forms.add(`${stem}er`);
        forms.add(`${stem}est`);
      } else if (base.endsWith('y') && base.length > 2) {
        const stem = base.slice(0, -1);
        forms.add(`${stem}ies`);
        forms.add(`${stem}ied`);
        forms.add(`${stem}ier`);
        forms.add(`${stem}iest`);
        forms.add(`${stem}ily`);
      }
      // Consonant doubling (stop -> stopped/stopping, plan -> planned/planning, prefer -> preferred)
      const last = base[base.length - 1];
      if (base.length >= 3 && /[bcdfghjklmnpqrstvwxz]/i.test(last)) {
        forms.add(`${base}${last}ed`);
        forms.add(`${base}${last}ing`);
        forms.add(`${base}${last}er`);
        forms.add(`${base}${last}est`);
      }
      if (base.endsWith('c')) {
        forms.add(`${base}ked`);
        forms.add(`${base}king`);
      }
      void esc;
    }
  }

  // Sort longer forms first so regex matches longest inflection cleanly
  const sortedPatterns = [...forms]
    .sort((a, b) => b.length - a.length)
    .map((f) => escapeRegExp(f));

  const pattern = new RegExp(`\\b(?:${sortedPatterns.join('|')})\\b`, 'gi');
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
 * - Only considers quiz-eligible (machine_reviewed / human_verified) senses as the target answer.
 * - Prioritizes the character's own secondary classical senses as tricky distractors
 *   (strictly excluding modernMeanings).
 * - Fills remaining slots from other words' classical meanings in the same book.
 */
export function buildWenyanQuizOptions(
  word: VocabWord,
  distractorPool: string[],
  randomFn: () => number = Math.random
): WenyanQuizQuestion {
  const eligible = getQuizEligibleWenyanSenses(word);
  const modernSet = new Set((word.modernMeanings ?? []).map(normalizeSpelling));
  const fallbackAnswer = (word.coreMeanings[0] || word.meanings[0] || '').trim() || '（暂无释义）';
  const correctAnswer = eligible[0]?.meaning || fallbackAnswer;
  const seen = new Set<string>([normalizeSpelling(correctAnswer)]);
  const distractors: string[] = [];

  const addCandidate = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const norm = normalizeSpelling(clean);
    if (seen.has(norm) || modernSet.has(norm)) return;
    seen.add(norm);
    distractors.push(clean);
  };

  // Priority 1: this character's other reviewed/classical polysemy senses (best anti-recognition distractors)
  for (let i = 0; i < word.meanings.length; i += 1) {
    if (distractors.length >= 3) break;
    const se = word.senseExamples?.[i];
    // Skip explicitly unreviewed senses unless word itself has no senseExamples
    if (se && getSenseReviewStatus(se) === 'unreviewed' && eligible.length > 0) continue;
    addCandidate(word.meanings[i]);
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
