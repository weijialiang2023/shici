import type { VocabWord, WenyanReviewStatus, WenyanSenseExample } from '../types/vocab';

export interface IndexedWenyanSense {
  index: number;
  meaning: string;
  sense: WenyanSenseExample;
  status: WenyanReviewStatus;
}

export function getSenseReviewStatus(
  sense: WenyanSenseExample | undefined | null
): WenyanReviewStatus {
  if (!sense) return 'unreviewed';
  if (
    sense.reviewStatus === 'human_verified' ||
    sense.reviewStatus === 'machine_reviewed' ||
    sense.reviewStatus === 'unreviewed'
  ) {
    return sense.reviewStatus;
  }
  // Legacy cache fallback (pre-Stage-1 records without reviewStatus field)
  const hasQuote = Boolean(sense.example?.trim());
  const src = (sense.sourceTitle || sense.source || '').trim();
  if (hasQuote && src && src !== '待人工核对') {
    return 'machine_reviewed';
  }
  return 'unreviewed';
}

export function isSenseQuizEligible(sense: WenyanSenseExample | undefined | null): boolean {
  if (!sense || !sense.example?.trim()) return false;
  const status = getSenseReviewStatus(sense);
  return status === 'machine_reviewed' || status === 'human_verified';
}

export function getQuizEligibleWenyanSenses(word: VocabWord): IndexedWenyanSense[] {
  if (word.subject !== 'wenyan') return [];
  const list = word.senseExamples ?? [];
  const out: IndexedWenyanSense[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const se = list[i];
    if (isSenseQuizEligible(se)) {
      out.push({
        index: i,
        meaning: (se.meaning || word.meanings[i] || '').trim(),
        sense: se,
        status: getSenseReviewStatus(se)
      });
    }
  }
  return out;
}

export function isWordWenyanQuizEligible(word: VocabWord): boolean {
  if (word.subject !== 'wenyan') return true;
  if (word.category === 'expression') return true;
  // Legacy word objects without senseExamples stay allowed only if explicitly reviewed
  if (!word.senseExamples || word.senseExamples.length === 0) {
    return word.reviewStatus === 'machine_reviewed' || word.reviewStatus === 'human_verified';
  }
  return getQuizEligibleWenyanSenses(word).length > 0;
}

export function getWordReviewStatus(word: VocabWord): WenyanReviewStatus {
  if (
    word.reviewStatus === 'human_verified' ||
    word.reviewStatus === 'machine_reviewed' ||
    word.reviewStatus === 'unreviewed'
  ) {
    return word.reviewStatus;
  }
  if (word.senseExamples && word.senseExamples.length > 0) {
    const statuses = word.senseExamples.map(getSenseReviewStatus);
    if (statuses.every((s) => s === 'human_verified')) return 'human_verified';
    if (statuses.some((s) => s === 'machine_reviewed' || s === 'human_verified')) {
      return 'machine_reviewed';
    }
    return 'unreviewed';
  }
  return 'unreviewed';
}

export function reviewStatusLabel(status: WenyanReviewStatus): string {
  switch (status) {
    case 'human_verified':
      return '已审定';
    case 'machine_reviewed':
      return '机审';
    case 'unreviewed':
      return '待审核';
  }
}
