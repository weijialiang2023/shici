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

/**
 * Estimate current recall probability R(t, S) in [0, 1] using the FSRS power-law decay shape:
 *   R = (1 + elapsedDays / (9 * stabilityDays))^-1
 * where R = 0.9 when elapsedDays === intervalDays.
 */
export function estimateRetrievability(
  progress: Pick<WordProgress, 'intervalDays' | 'dueAt' | 'lastReviewedAt'>,
  now: Date = new Date()
): number {
  const stability = Math.max(0.5, progress.intervalDays || 0.5);
  const nowMs = now.getTime();
  let elapsedDays: number;
  if (progress.lastReviewedAt) {
    elapsedDays = Math.max(0, (nowMs - Date.parse(progress.lastReviewedAt)) / DAY_MS);
  } else {
    const overdueDays = Math.max(0, (nowMs - Date.parse(progress.dueAt)) / DAY_MS);
    elapsedDays = stability + overdueDays;
  }
  return Number(Math.pow(1 + elapsedDays / (9 * stability), -1).toFixed(4));
}

const STATE_PRIORITY: Record<CardState, number> = {
  learning: 0,
  review: 1,
  new: 2,
  mastered: 3
};

/**
 * Smoothly distribute review backlogs after study gaps:
 * 1. Fragile `learning` cards (fresh lapses / unstabilized) always come first.
 * 2. Among `review` / `mastered` cards, prioritize highest forgetting risk:
 *    lowest estimated retrievability R (relative overdue ratio against stability),
 *    weighted by lapse history and low easeFactor — preventing a tiny easeFactor
 *    difference on a stable 30-day card from starving a 5x-overdue 1-day card.
 */
export function selectDailyReviews(
  progressList: WordProgress[],
  dailyReviewCap: number,
  now: Date = new Date()
): { selected: WordProgress[]; deferredCount: number } {
  const cap = Math.max(1, Math.round(dailyReviewCap || 60));

  const urgencyScore = (p: WordProgress): number => {
    const r = estimateRetrievability(p, now);
    const forgettingRisk = 1 - r; // Higher when more overdue relative to stability
    const lapseBoost = Math.min(0.45, p.lapses * 0.09);
    const easePenalty = Math.max(0, (DEFAULT_EASE - p.easeFactor) * 0.15);
    return forgettingRisk + lapseBoost + easePenalty;
  };

  const dueSorted = progressList
    .filter((p) => isDue(p, now))
    .sort((a, b) => {
      // Learning cards always precede review/mastered
      const aLearning = a.state === 'learning' ? 0 : 1;
      const bLearning = b.state === 'learning' ? 0 : 1;
      if (aLearning !== bLearning) return aLearning - bLearning;

      if (aLearning === 0) {
        if (b.lapses !== a.lapses) return b.lapses - a.lapses;
        return Date.parse(a.dueAt) - Date.parse(b.dueAt);
      }

      const scoreDiff = urgencyScore(b) - urgencyScore(a);
      if (Math.abs(scoreDiff) > 0.015) return scoreDiff;

      const stateDiff = (STATE_PRIORITY[a.state] ?? 2) - (STATE_PRIORITY[b.state] ?? 2);
      if (stateDiff !== 0) return stateDiff;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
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
 * consolidate existing words first instead of compounding tomorrow's debt:
 *  - Severe backlog (deferredDueCount > 0, exceeds dailyReviewCap): pause new words (0)
 *  - Heavy backlog (dueCount >= 70% of dailyReviewCap): cut to 25% (2–5 words)
 *  - Moderate backlog (dueCount >= dailyGoal): cut to 50% (min 4 words)
 *  - Normal load: full dailyGoal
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
    return {
      targetNewCount: 0,
      totalTargetCount: dueCount,
      throttled: true
    };
  }

  if (dueCount >= Math.round(safeCap * 0.7)) {
    const targetNewCount = Math.min(5, Math.max(2, Math.floor(safeGoal * 0.25)));
    return {
      targetNewCount,
      totalTargetCount: dueCount + targetNewCount,
      throttled: true
    };
  }

  if (dueCount >= safeGoal) {
    const targetNewCount = Math.max(4, Math.floor(safeGoal * 0.5));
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
 * Enhanced SM-2 4-grade spaced repetition scheduler with:
 *  - Clear initial grade separation: Again (10m) / Hard (1d) / Good (2d) / Easy (4d)
 *  - Post-lapse stability recovery + Ease-Hell escape (+0.05 ease rebound when ease < 2.2)
 *  - Overdue recall bonus (spacing effect): recalling an overdue review card credits
 *    a portion of the actual elapsed gap into the next interval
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

  const actualElapsedDays =
    current?.lastReviewedAt && prevInterval >= 1
      ? Math.max(prevInterval, Math.round((now.getTime() - Date.parse(current.lastReviewedAt)) / DAY_MS))
      : prevInterval;
  const overdueBonusDays = Math.max(0, actualElapsedDays - prevInterval);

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
    // Faster ease rebound when recovering from repeated lapses ("Ease Hell" escape)
    const easeDelta = prevEase < 2.2 ? 0.05 : 0.02;
    easeFactor = clamp(Number((prevEase + easeDelta).toFixed(2)), MIN_EASE, MAX_EASE);

    if (prevReps === 0) {
      if (prevLapses > 0) {
        // Post-lapse recovery: familiar lapsed cards bounce to 2d, fragile cards consolidate at 1d
        intervalDays = prevEase >= 2.1 ? 2 : 1;
      } else {
        // Brand-new card rated Good: clearly separated from Hard (1d) and Easy (4d)
        intervalDays = 2;
      }
    } else if (prevReps === 1) {
      intervalDays = prevLapses > 0 && prevEase < 2.0 ? 3 : 5;
    } else {
      const effectiveBase = prevInterval + Math.min(prevInterval, Math.round(overdueBonusDays * 0.35));
      intervalDays = Math.max(prevInterval + 1, Math.round(effectiveBase * easeFactor));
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
      const effectiveBase = prevInterval + Math.min(prevInterval, Math.round(overdueBonusDays * 0.5));
      intervalDays = Math.max(prevInterval + 2, Math.round(effectiveBase * easeFactor * 1.3));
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
