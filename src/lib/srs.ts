import type { CardState, ReviewRating, WordProgress } from '../types/vocab';

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const DEFAULT_EASE = 2.5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(base: Date, days: number): string {
  return new Date(base.getTime() + days * DAY_MS).toISOString();
}

export function isDue(progress: Pick<WordProgress, 'dueAt'> | null | undefined, now: Date = new Date()): boolean {
  if (!progress || !progress.dueAt) return false;
  return Date.parse(progress.dueAt) <= now.getTime();
}

const STATE_PRIORITY: Record<CardState, number> = {
  learning: 0,
  review: 1,
  new: 2,
  mastered: 3
};

/**
 * Smoothly distribute review backlogs after study gaps:
 * selects up to `dailyReviewCap` highest-priority due words (lowest memory stability /
 * highest lapses / earliest due date) and smoothly defers the rest to future days.
 */
export function selectDailyReviews(
  progressList: WordProgress[],
  dailyReviewCap: number,
  now: Date = new Date()
): { selected: WordProgress[]; deferredCount: number } {
  const cap = Math.max(1, Math.round(dailyReviewCap || 60));
  const dueSorted = progressList
    .filter((p) => isDue(p, now))
    .sort((a, b) => {
      const stateDiff = (STATE_PRIORITY[a.state] ?? 2) - (STATE_PRIORITY[b.state] ?? 2);
      if (stateDiff !== 0) return stateDiff;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
      if (a.easeFactor !== b.easeFactor) return a.easeFactor - b.easeFactor;
      if (a.intervalDays !== b.intervalDays) return a.intervalDays - b.intervalDays;
      return Date.parse(a.dueAt) - Date.parse(b.dueAt);
    });

  const selected = dueSorted.slice(0, cap);
  return {
    selected,
    deferredCount: Math.max(0, dueSorted.length - selected.length)
  };
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays <= 0) return '10 分钟后';
  if (intervalDays === 1) return '1 天后';
  if (intervalDays < 30) return `${intervalDays} 天后`;
  const months = Math.round(intervalDays / 30);
  return `${months} 个月后`;
}

/**
 * SM-2 / FSRS-inspired 4-grade spaced repetition scheduler:
 *   1 = 不认识 (Again) — resets repetitions, schedules 10 minutes later
 *   2 = 模糊   (Hard)  — reduces ease factor, modest interval
 *   3 = 认识   (Good)  — standard exponential growth by easeFactor
 *   4 = 很熟   (Easy)  — boosts ease factor and applies 1.3x interval bonus
 */
export function scheduleReview(
  current: WordProgress | null | undefined,
  rating: ReviewRating,
  wordId: string,
  bookId: string,
  now: Date = new Date()
): WordProgress {
  const prevReps = current?.reps ?? 0;
  const prevLapses = current?.lapses ?? 0;
  const prevEase = current?.easeFactor ?? DEFAULT_EASE;
  const prevInterval = current?.intervalDays ?? 0;

  let reps = prevReps;
  let lapses = prevLapses;
  let easeFactor = prevEase;
  let intervalDays = 0;
  let state: CardState = 'learning';
  let dueAt: string;

  if (rating === 1) {
    reps = 0;
    lapses = prevLapses + 1;
    easeFactor = clamp(Number((prevEase - 0.2).toFixed(2)), MIN_EASE, MAX_EASE);
    intervalDays = 0;
    state = 'learning';
    dueAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
  } else if (rating === 2) {
    easeFactor = clamp(Number((prevEase - 0.14).toFixed(2)), MIN_EASE, MAX_EASE);
    if (prevReps === 0) {
      intervalDays = 1;
      reps = 1;
      state = 'learning';
    } else {
      intervalDays = Math.max(1, Math.round(Math.max(1, prevInterval) * 1.15));
      reps = prevReps + 1;
      state = 'review';
    }
    dueAt = addDaysIso(now, intervalDays);
  } else if (rating === 3) {
    easeFactor = clamp(Number((prevEase + 0.02).toFixed(2)), MIN_EASE, MAX_EASE);
    if (prevReps === 0) {
      intervalDays = 1;
    } else if (prevReps === 1) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * easeFactor));
    }
    reps = prevReps + 1;
    state = intervalDays >= 21 && reps >= 3 ? 'mastered' : 'review';
    dueAt = addDaysIso(now, intervalDays);
  } else {
    // rating === 4 (很熟)
    easeFactor = clamp(Number((prevEase + 0.15).toFixed(2)), MIN_EASE, MAX_EASE);
    if (prevReps === 0) {
      intervalDays = 4;
    } else if (prevReps === 1) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(prevInterval + 2, Math.round(prevInterval * easeFactor * 1.3));
    }
    reps = prevReps + 1;
    state = intervalDays >= 14 && reps >= 2 ? 'mastered' : 'review';
    dueAt = addDaysIso(now, intervalDays);
  }

  const isoNow = now.toISOString();
  return {
    wordId,
    bookId,
    state,
    reps,
    lapses,
    easeFactor,
    intervalDays,
    dueAt,
    lastReviewedAt: isoNow,
    updatedAt: isoNow,
    dirty: 1
  };
}

export function previewIntervals(
  current: WordProgress | null | undefined,
  now: Date = new Date()
): Record<ReviewRating, string> {
  const ratings: ReviewRating[] = [1, 2, 3, 4];
  const result = {} as Record<ReviewRating, string>;
  for (const r of ratings) {
    const next = scheduleReview(current, r, 'preview', 'preview', now);
    result[r] = formatIntervalLabel(next.intervalDays);
  }
  return result;
}
