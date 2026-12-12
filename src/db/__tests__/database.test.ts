import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ShiciDatabase,
  getSettings,
  recordReview,
  saveSettings,
  toggleFavorite
} from '../database';

describe('Dexie Local-First database layer', () => {
  let testDb: ShiciDatabase;

  beforeEach(async () => {
    testDb = new ShiciDatabase(`shici_test_${Math.random().toString(36).slice(2)}`);
    await testDb.open();
  });

  it('persists and clamps user settings', async () => {
    const def = await getSettings(testDb);
    expect(def.activeBookId).toBe('gaokao');
    expect(def.dailyGoal).toBe(20);

    const updated = await saveSettings({ activeBookId: 'wenyan', dailyGoal: 999, theme: 'dark' }, testDb);
    expect(updated.activeBookId).toBe('wenyan');
    expect(updated.dailyGoal).toBe(200);
    expect(updated.theme).toBe('dark');
  });

  it('records reviews atomically into progress, mistake book, and study logs', async () => {
    const now = new Date('2026-12-12T10:00:00.000Z');
    const p1 = await recordReview('wy_爱', 'wenyan', 1, 8, testDb, now);
    expect(p1.lapses).toBe(1);
    expect(p1.dirty).toBe(1);

    const mistake = await testDb.vocabBook.get('wy_爱');
    expect(mistake?.isMistake).toBe(true);
    expect(mistake?.mistakeCount).toBe(1);

    const log = await testDb.studyLogs.get('2026-12-12');
    expect(log?.learnedCount).toBe(1);
    expect(log?.againCount).toBe(1);

    // Two consecutive Good ratings clear mistake flag
    await recordReview('wy_爱', 'wenyan', 3, 6, testDb, new Date('2026-12-12T10:15:00.000Z'));
    await recordReview('wy_爱', 'wenyan', 3, 6, testDb, new Date('2026-12-13T10:00:00.000Z'));
    const cleared = await testDb.vocabBook.get('wy_爱');
    expect(cleared?.isMistake).toBe(false);
  });

  it('toggles favorites and marks entries dirty for sync', async () => {
    const fav1 = await toggleFavorite('gk_abandon', 'gaokao', testDb);
    expect(fav1).toBe(true);
    const fav2 = await toggleFavorite('gk_abandon', 'gaokao', testDb);
    expect(fav2).toBe(false);
    const row = await testDb.vocabBook.get('gk_abandon');
    expect(row?.dirty).toBe(1);
  });
});
