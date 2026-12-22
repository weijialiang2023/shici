import { describe, expect, it } from 'vitest';
import {
  computeDailyNewLimit,
  computeRetentionMetrics,
  estimateRetrievability,
  formatIntervalLabel,
  isDue,
  previewIntervals,
  scheduleReview,
  selectDailyReviews,
  toDateKey
} from '../srs';
import type { ReviewEventRecord, WordProgress } from '../../types/vocab';

describe('Enhanced SM-2 4-grade SRS scheduler & retention metrics', () => {
  const base = new Date('2026-12-12T08:00:00.000Z');

  it('differentiates all 4 grades cleanly on a new card (10m / 1d / 2d / 4d)', () => {
    const again = scheduleReview(null, 1, 'w1', 'gaokao', base);
    expect(again.reps).toBe(0);
    expect(again.lapses).toBe(1);
    expect(again.intervalDays).toBe(0);
    expect(again.state).toBe('learning');

    const hard = scheduleReview(null, 2, 'w1', 'gaokao', base);
    expect(hard.reps).toBe(1);
    expect(hard.intervalDays).toBe(1);
    expect(hard.state).toBe('learning');
    expect(hard.easeFactor).toBeLessThan(2.5);

    const good = scheduleReview(null, 3, 'w1', 'gaokao', base);
    expect(good.reps).toBe(1);
    expect(good.intervalDays).toBe(2);
    expect(good.state).toBe('review');

    const easy = scheduleReview(null, 4, 'w1', 'gaokao', base);
    expect(easy.reps).toBe(1);
    expect(easy.intervalDays).toBe(4);
    expect(easy.easeFactor).toBeGreaterThan(2.5);

    const previews = previewIntervals(null, base);
    expect(previews[1]).toBe('10 分钟后');
    expect(previews[2]).toBe('1 天后');
    expect(previews[3]).toBe('2 天后');
    expect(previews[4]).toBe('4 天后');
  });

  it('expands intervals on consecutive Good reviews and reaches mastered', () => {
    const r1 = scheduleReview(null, 3, 'w2', 'gaokao', base);
    expect(r1.intervalDays).toBe(2);

    const r2 = scheduleReview(r1, 3, 'w2', 'gaokao', new Date(r1.dueAt));
    expect(r2.intervalDays).toBe(5);

    const r3 = scheduleReview(r2, 3, 'w2', 'gaokao', new Date(r2.dueAt));
    expect(r3.intervalDays).toBeGreaterThanOrEqual(12);

    const r4 = scheduleReview(r3, 3, 'w2', 'gaokao', new Date(r3.dueAt));
    expect(r4.intervalDays).toBeGreaterThanOrEqual(21);
    expect(r4.state).toBe('mastered');
  });

  it('rewards successful overdue recall with spacing-effect interval bonus', () => {
    const r1 = scheduleReview(null, 3, 'w_over', 'gaokao', base);
    const r2 = scheduleReview(r1, 3, 'w_over', 'gaokao', new Date(r1.dueAt)); // intervalDays = 5

    // On-time recall after 5 days
    const onTime = scheduleReview(r2, 3, 'w_over', 'gaokao', new Date(r2.dueAt));
    // Overdue recall after 15 days (10 days late, yet still remembered!)
    const overdueDate = new Date(Date.parse(r2.lastReviewedAt!) + 15 * 24 * 60 * 60 * 1000);
    const overdueRecall = scheduleReview(r2, 3, 'w_over', 'gaokao', overdueDate);

    expect(overdueRecall.intervalDays).toBeGreaterThan(onTime.intervalDays);
  });

  it('handles lapse recovery gently and escapes Ease Hell on consecutive Good reviews', () => {
    const mature = scheduleReview(
      scheduleReview(null, 4, 'w3', 'wenyan', base),
      4,
      'w3',
      'wenyan',
      new Date('2026-12-16T08:00:00.000Z')
    );
    let lapsed = scheduleReview(mature, 1, 'w3', 'wenyan', new Date('2026-12-23T08:00:00.000Z'));
    expect(lapsed.reps).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.intervalDays).toBe(0);
    expect(lapsed.state).toBe('learning');

    // Familiar lapsed card (ease >= 2.1) recovers to 2 days on Good
    const recovered = scheduleReview(lapsed, 3, 'w3', 'wenyan', new Date('2026-12-23T08:15:00.000Z'));
    expect(recovered.intervalDays).toBe(2);

    // Consecutive lapses clamp easeFactor at 1.3
    for (let i = 0; i < 10; i += 1) {
      lapsed = scheduleReview(lapsed, 1, 'w3', 'wenyan', new Date('2026-12-24T08:00:00.000Z'));
    }
    expect(lapsed.easeFactor).toBe(1.3);
    expect(lapsed.lapses).toBe(11);

    // Fragile card (ease=1.3) rebounds faster (+0.05/Good) to escape Ease Hell
    const rebound1 = scheduleReview(lapsed, 3, 'w3', 'wenyan', new Date('2026-12-24T08:15:00.000Z'));
    expect(rebound1.intervalDays).toBe(1);
    expect(rebound1.easeFactor).toBe(1.35);
    const rebound2 = scheduleReview(rebound1, 3, 'w3', 'wenyan', new Date(rebound1.dueAt));
    expect(rebound2.intervalDays).toBe(3);
    expect(rebound2.easeFactor).toBe(1.4);
  });

  it('prioritizes fragile learning cards and highest forgetting-risk overdue cards during backlog', () => {
    const dueNow = new Date('2026-12-20T08:00:00.000Z');
    const items: WordProgress[] = [
      // Stable 30-day card only 1 day overdue (slightly lower ease 2.45) — still high retrievability
      {
        wordId: 'stable_30d',
        bookId: 'gaokao',
        state: 'mastered',
        reps: 5,
        lapses: 0,
        easeFactor: 2.45,
        intervalDays: 30,
        dueAt: '2026-12-19T08:00:00.000Z',
        lastReviewedAt: '2026-11-19T08:00:00.000Z',
        updatedAt: '2026-11-19T08:00:00.000Z',
        dirty: 0
      },
      // Endangered 1-day card overdue by 5 days (ease 2.50) — much lower retrievability!
      {
        wordId: 'endangered_1d',
        bookId: 'gaokao',
        state: 'review',
        reps: 1,
        lapses: 0,
        easeFactor: 2.5,
        intervalDays: 1,
        dueAt: '2026-12-15T08:00:00.000Z',
        lastReviewedAt: '2026-12-14T08:00:00.000Z',
        updatedAt: '2026-12-14T08:00:00.000Z',
        dirty: 0
      },
      // Fragile learning card after recent lapse — must be #1
      {
        wordId: 'fragile_learning',
        bookId: 'gaokao',
        state: 'learning',
        reps: 0,
        lapses: 2,
        easeFactor: 1.9,
        intervalDays: 0,
        dueAt: '2026-12-19T08:00:00.000Z',
        lastReviewedAt: '2026-12-19T07:50:00.000Z',
        updatedAt: '2026-12-19T07:50:00.000Z',
        dirty: 0
      }
    ];

    expect(estimateRetrievability(items[1], dueNow)).toBeLessThan(estimateRetrievability(items[0], dueNow));

    const { selected, deferredCount } = selectDailyReviews(items, 2, dueNow);
    expect(deferredCount).toBe(1);
    expect(selected.map((x) => x.wordId)).toEqual(['fragile_learning', 'endangered_1d']);
  });

  it('caps large review backlogs cleanly and reports deferredCount accurately', () => {
    const dueNow = new Date('2026-12-20T08:00:00.000Z');
    const items: WordProgress[] = Array.from({ length: 210 }, (_, i) => ({
      wordId: `w_${i}`,
      bookId: 'gaokao',
      state: i === 205 ? 'learning' : 'review',
      reps: i === 205 ? 0 : 2,
      lapses: i === 205 ? 3 : i === 200 ? 2 : 0,
      easeFactor: i === 205 ? 1.5 : 2.5,
      intervalDays: i === 205 ? 0 : 5,
      dueAt: '2026-12-15T08:00:00.000Z',
      lastReviewedAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      dirty: 0
    }));

    const { selected, deferredCount } = selectDailyReviews(items, 60, dueNow);
    expect(selected).toHaveLength(60);
    expect(deferredCount).toBe(150);
    expect(selected[0].wordId).toBe('w_205');
    expect(selected[1].wordId).toBe('w_200');
  });

  it('progressively throttles new words down to 0 during severe review backlog', () => {
    // Normal load (< dailyGoal)
    expect(computeDailyNewLimit(20, 10, 0, 60)).toEqual({
      targetNewCount: 20,
      totalTargetCount: 20,
      throttled: false
    });
    // Moderate backlog (>= dailyGoal) -> 50%
    expect(computeDailyNewLimit(20, 24, 0, 60)).toEqual({
      targetNewCount: 10,
      totalTargetCount: 34,
      throttled: true
    });
    // Heavy backlog (>= 70% dailyReviewCap) -> 25%
    expect(computeDailyNewLimit(20, 45, 0, 60)).toEqual({
      targetNewCount: 5,
      totalTargetCount: 50,
      throttled: true
    });
    // Severe backlog (deferredDueCount > 0) -> pause new words (0)
    expect(computeDailyNewLimit(20, 60, 40, 60)).toEqual({
      targetNewCount: 0,
      totalTargetCount: 60,
      throttled: true
    });
  });

  it('handles cross-day dateKey, isDue boundary, and formatIntervalLabel', () => {
    const beforeMidnight = new Date(2026, 11, 22, 23, 59, 0);
    const afterMidnight = new Date(2026, 11, 23, 0, 1, 0);
    expect(toDateKey(beforeMidnight)).toBe('2026-12-22');
    expect(toDateKey(afterMidnight)).toBe('2026-12-23');

    const dueAtExact = '2026-12-23T00:00:00.000Z';
    expect(isDue({ dueAt: dueAtExact }, new Date('2026-12-22T23:59:59.999Z'))).toBe(false);
    expect(isDue({ dueAt: dueAtExact }, new Date('2026-12-23T00:00:00.000Z'))).toBe(true);

    expect(formatIntervalLabel(0)).toBe('10 分钟后');
    expect(formatIntervalLabel(1)).toBe('1 天后');
    expect(formatIntervalLabel(7)).toBe('7 天后');
  });

  it('computes day 1-2 and day 7+ retention accuracy metrics accurately', () => {
    const events: ReviewEventRecord[] = [
      { wordId: 'a', bookId: 'gaokao', dateKey: '2026-12-10', rating: 3, elapsedDays: 1, createdAt: '' },
      { wordId: 'b', bookId: 'gaokao', dateKey: '2026-12-10', rating: 1, elapsedDays: 2, createdAt: '' },
      { wordId: 'c', bookId: 'gaokao', dateKey: '2026-12-10', rating: 4, elapsedDays: 7, createdAt: '' },
      { wordId: 'd', bookId: 'gaokao', dateKey: '2026-12-10', rating: 3, elapsedDays: 10, createdAt: '' },
      { wordId: 'e', bookId: 'gaokao', dateKey: '2026-12-10', rating: 2, elapsedDays: 8, createdAt: '' }
    ];
    const stats = computeRetentionMetrics(events);
    expect(stats.day1to2).toEqual({ total: 2, passed: 1, accuracyPct: 50 });
    expect(stats.day7plus).toEqual({ total: 3, passed: 2, accuracyPct: 67 });
    expect(computeRetentionMetrics([]).day7plus.accuracyPct).toBeNull();
  });
});
