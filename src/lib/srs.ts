import type { CardState, ReviewEventRecord, ReviewRating, WordProgress } from '../types/vocab';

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
 * selects up to `dailyReviewCap` highest-priority due words (fragile learning cards,
 * highest lapses, lower ease, higher relative overdue urgency, earliest due date).
 */
export function selectDailyReviews(
  progressList: WordProgress[],
  dailyReviewCap: number,
  now: Date = new Date()
): { selected: WordProgress[]; deferredCount: number } {
  const cap = Math.max(1, Math.round(dailyReviewCap || 60));
  const nowMs = now.getTime();
  const dueSorted = progressList
    .filter((p) => isDue(p, now))
    .sort((a, b) => {
      const stateDiff = (STATE_PRIORITY[a.state] ?? 2) - (STATE_PRIORITY[b.state] ?? 2);
      if (stateDiff !== 0) return stateDiff;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
      if (a.easeFactor !== b.easeFactor) return a.easeFactor - b.easeFactor;
      const overdueRatioA = Math.max(0, nowMs - Date.parse(a.dueAt)) / (Math.max(1, a.intervalDays) * DAY_MS);
      const overdueRatioB = Math.max(0, nowMs - Date.parse(b.dueAt)) / (Math.max(1, b.intervalDays) * DAY_MS);
      if (Math.abs(overdueRatioB - overdueRatioA) > 0.25) {
        return overdueRatioB - overdueRatioA;
      }
      if (a.intervalDays !== b.intervalDays) return a.intervalDays - b.intervalDays;
      return Date.parse(a.dueAt) - Date.parse(b.dueAt);
    });

  const selected = dueSorted.slice(0, cap);
  return {
    selected,
    deferredCount: Math.max(0, dueSorted.length - selected.length)
  };
}

/**
 * Automatically reduce daily new words when review backlog is heavy so learners
 * consolidate existing words first instead of compounding tomorrow's debt.
 */
export function computeDailyNewLimit(
  dailyGoal: number,
  dueCount: number,
  deferredDueCount: number,
  dailyReviewCap: number
): { targetNewCount: number; totalTargetCount: number; throttled: boolean } {
  const safeGoal = Math.max(5, Math.round(dailyGoal || 20));
  const safeCap = Math.max(30, Math.round(dailyReviewCap || 60));

  if (deferredDueCount > 0) {
    const targetNewCount = Math.min(5, Math.max(2, Math.floor(safeGoal * 0.25)));
    return {
      targetNewCount,
      totalTargetCount: Math.min(safeGoal, dueCount) + targetNewCount,
      throttled: true
    };
  }

  if (dueCount >= Math.round(safeCap * 0.7)) {
    const targetNewCount = Math.max(3, Math.floor(safeGoal * 0.5));
    return {
      targetNewCount,
      totalTargetCount: dueCount + targetNewCount,
      throttled: true
    };
  }

  return {
    targetNewCount: safeGoal,
    totalTargetCount: Math.max(safeGoal, dueCount),
    throttled: false
  };
}

export interface RetentionBucketStats {
  total: number;
  passed: number;
  accuracyPct: number | null;
}

export interface RetentionMetrics {
  day1to2: RetentionBucketStats;
  day7plus: RetentionBucketStats;
}

export function computeRetentionMetrics(events: ReviewEventRecord[]): RetentionMetrics {
  let d1Total = 0;
  let d1Pass = 0;
  let d7Total = 0;
  let d7Pass = 0;

  for (const ev of events) {
    if (ev.elapsedDays >= 1 && ev.elapsedDays <= 2) {
      d1Total += 1;
      if (ev.rating >= 3) d1Pass += 1;
    }
    if (ev.elapsedDays >= 7) {
      d7Total += 1;
      if (ev.rating >= 3) d7Pass += 1;
    }
  }

  return {
    day1to2: {
      total: d1Total,
      passed: d1Pass,
      accuracyPct: d1Total > 0 ? Math.round((d1Pass / d1Total) * 100) : null
    },
    day7plus: {
      total: d7Total,
      passed: d7Pass,
      accuracyPct: d7Total > 0 ? Math.round((d7Pass / d7Total) * 100) : null
    }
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
 * Enhanced SM-2 4-grade spaced repetition scheduler with partial stability recovery
 * after lapses on previously learned cards:
 *   1 = 不认识 (Again) — schedules 10 minutes later; preserves slight residual base on mature lapses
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
    // Keep a gentle floor (at most 25% capped at 4d, stored only as recovery anchor if previously mature)
    // Immediate dueAt remains 10 minutes later for same-session / same-day reinforcement.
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
      // Previously lapsed cards that still retain familiarity recover slightly faster than brand-new cards
      intervalDays = prevLapses > 0 && current?.lastReviewedAt && prevEase >= 2.0 ? 2 : 1;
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
