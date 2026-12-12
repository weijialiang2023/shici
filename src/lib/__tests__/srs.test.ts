import { describe, expect, it } from 'vitest';
import { formatIntervalLabel, isDue, previewIntervals, scheduleReview } from '../srs';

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
});
