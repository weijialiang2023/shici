import { describe, expect, it } from 'vitest';
import {
  computeDailyNewLimit,
  computeRetentionMetrics,
  formatIntervalLabel,
  isDue,
  previewIntervals,
  scheduleReview,
  selectDailyReviews,
  toDateKey
} from '../srs';
import type { ReviewEventRecord, WordProgress } from '../../types/vocab';

describe('SM-2 / FSRS 4-grade SRS scheduler', () => {
  const base = new Date('2026-12-12T08:00:00.000Z');

  it('schedules a new card across all 4 grades', () => {
    const again = scheduleReview(null, 1, 'w1', 'gaokao', base);
    expect(again.reps).toBe(0);
    expect(again.lapses).toBe(1);
    expect(again.intervalDays).toBe(0);
    expect(again.state).toBe('learning');

    const hard = scheduleReview(null, 2, 'w1', 'gaokao', base);
    expect(hard.reps).toBe(1);
    expect(hard.intervalDays).toBe(1);
    expect(hard.easeFactor).toBeLessThan(2.5);

    const good = scheduleReview(null, 3, 'w1', 'gaokao', base);
    expect(good.reps).toBe(1);
    expect(good.intervalDays).toBe(1);
    expect(good.state).toBe('review');

    const easy = scheduleReview(null, 4, 'w1', 'gaokao', base);
    expect(easy.reps).toBe(1);
    expect(easy.intervalDays).toBe(4);
    expect(easy.easeFactor).toBeGreaterThan(2.5);
  });

  it('expands intervals on consecutive Good/Easy reviews and reaches mastered', () => {
    const r1 = scheduleReview(null, 3, 'w2', 'gaokao', base);
    const d1 = new Date(r1.dueAt);
    const r2 = scheduleReview(r1, 3, 'w2', 'gaokao', d1);
    expect(r2.intervalDays).toBe(4);

    const d2 = new Date(r2.dueAt);
    const r3 = scheduleReview(r2, 3, 'w2', 'gaokao', d2);
    expect(r3.intervalDays).toBeGreaterThanOrEqual(9);

    const d3 = new Date(r3.dueAt);
    const r4 = scheduleReview(r3, 3, 'w2', 'gaokao', d3);
    expect(r4.intervalDays).toBeGreaterThanOrEqual(21);
    expect(r4.state).toBe('mastered');
  });

  it('resets reps and increments lapses when rated Again on a mature card', () => {
    const mature = scheduleReview(
      scheduleReview(null, 4, 'w3', 'wenyan', base),
      4,
      'w3',
      'wenyan',
      new Date('2026-12-16T08:00:00.000Z')
    );
    const lapsed = scheduleReview(mature, 1, 'w3', 'wenyan', new Date('2026-12-24T08:00:00.000Z'));
    expect(lapsed.reps).toBe(0);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.intervalDays).toBe(0);
    expect(lapsed.state).toBe('learning');
  });

  it('checks isDue and formats interval labels accurately', () => {
    const r = scheduleReview(null, 3, 'w4', 'gaokao', base);
    expect(isDue(r, base)).toBe(false);
    expect(isDue(r, new Date('2026-12-14T08:00:00.000Z'))).toBe(true);
    expect(formatIntervalLabel(0)).toBe('10 分钟后');
    expect(formatIntervalLabel(1)).toBe('1 天后');
    expect(formatIntervalLabel(7)).toBe('7 天后');
    const previews = previewIntervals(null, base);
    expect(previews[1]).toBe('10 分钟后');
    expect(previews[4]).toBe('4 天后');
  });

  it('caps daily backlog reviews cleanly and prioritizes fragile/lapsed cards', () => {
    const dueNow = new Date('2026-12-20T08:00:00.000Z');
    const items: WordProgress[] = [];

    for (let i = 0; i < 210; i += 1) {
      items.push({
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
      });
    }

    const { selected, deferredCount } = selectDailyReviews(items, 60, dueNow);
    expect(selected).toHaveLength(60);
    expect(deferredCount).toBe(150);
    // Fragile learning card with 3 lapses must be selected first
    expect(selected[0].wordId).toBe('w_205');
    // Review card with 2 lapses must come next
    expect(selected[1].wordId).toBe('w_200');
  });

  it('recovers interval gently after a lapse on a familiar card and clamps ease factor', () => {
    const mature = scheduleReview(
      scheduleReview(null, 4, 'w5', 'gaokao', base),
      4,
      'w5',
      'gaokao',
      new Date('2026-12-16T08:00:00.000Z')
    );
    let lapsed = scheduleReview(mature, 1, 'w5', 'gaokao', new Date('2026-12-23T08:00:00.000Z'));
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.easeFactor).toBeGreaterThanOrEqual(1.3);

    // Next Good review recovers to 2 days instead of resetting to 1 day
    const recovered = scheduleReview(lapsed, 3, 'w5', 'gaokao', new Date('2026-12-23T08:15:00.000Z'));
    expect(recovered.intervalDays).toBe(2);

    // Consecutive lapses never drop easeFactor below 1.3
    for (let i = 0; i < 10; i += 1) {
      lapsed = scheduleReview(lapsed, 1, 'w5', 'gaokao', new Date('2026-12-24T08:00:00.000Z'));
    }
    expect(lapsed.easeFactor).toBe(1.3);
    expect(lapsed.lapses).toBe(11);
  });

  it('handles cross-day dateKey and exact dueAt timestamp boundary', () => {
    const beforeMidnight = new Date(2026, 11, 22, 23, 59, 0);
    const afterMidnight = new Date(2026, 11, 23, 0, 1, 0);
    expect(toDateKey(beforeMidnight)).toBe('2026-12-22');
    expect(toDateKey(afterMidnight)).toBe('2026-12-23');

    const dueAtExact = '2026-12-23T00:00:00.000Z';
    expect(isDue({ dueAt: dueAtExact }, new Date('2026-12-22T23:59:59.999Z'))).toBe(false);
    expect(isDue({ dueAt: dueAtExact }, new Date('2026-12-23T00:00:00.000Z'))).toBe(true);
  });

  it('throttles new words automatically when backlog is heavy', () => {
    expect(computeDailyNewLimit(20, 10, 0, 60)).toEqual({
      targetNewCount: 20,
      totalTargetCount: 20,
      throttled: false
    });
    expect(computeDailyNewLimit(20, 45, 0, 60)).toEqual({
      targetNewCount: 10,
      totalTargetCount: 55,
      throttled: true
    });
    expect(computeDailyNewLimit(20, 60, 40, 60)).toEqual({
      targetNewCount: 5,
      totalTargetCount: 25,
      throttled: true
    });
  });

  it('computes day 1-2 and day 7+ retention metrics accurately', () => {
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
