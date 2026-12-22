import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import {
  ShiciDatabase,
  clearCustomWordImage,
  getSettings,
  getWordMedia,
  pickTargetSenseIndex,
  recordReview,
  recordReviewWithUndo,
  revertReview,
  saveSettings,
  toggleFavorite,
  upsertWordMedia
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

  it('upgrades Dexie v1 -> v2 losslessly and persists word_media state', async () => {
    const dbName = `shici_upgrade_${Math.random().toString(36).slice(2)}`;
    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      wordProgress: 'wordId, bookId, state, dueAt, updatedAt, dirty',
      vocabBook: 'wordId, bookId, isFavorite, isMistake, updatedAt, dirty',
      studyLogs: 'dateKey, updatedAt, dirty',
      bookShards: 'key, bookId, unitId',
      appMeta: 'key'
    });
    await legacyDb.open();
    await legacyDb.table('wordProgress').put({
      wordId: 'gk_abandon',
      bookId: 'gaokao',
      state: 'review',
      reps: 3,
      lapses: 0,
      easeFactor: 2.5,
      intervalDays: 6,
      dueAt: '2026-12-20T00:00:00.000Z',
      lastReviewedAt: '2026-12-14T00:00:00.000Z',
      updatedAt: '2026-12-14T00:00:00.000Z',
      dirty: 0
    });
    legacyDb.close();

    const upgradedDb = new ShiciDatabase(dbName);
    await upgradedDb.open();
    const preserved = await upgradedDb.wordProgress.get('gk_abandon');
    expect(preserved?.reps).toBe(3);

    await upsertWordMedia('gk_abandon', { wikiBlocked: true, customImage: 'data:image/webp;base64,test' }, upgradedDb);
    const media = await getWordMedia('gk_abandon', upgradedDb);
    expect(media?.wikiBlocked).toBe(true);
    expect(media?.customImage).toBe('data:image/webp;base64,test');

    const afterClear = await clearCustomWordImage('gk_abandon', upgradedDb);
    expect(afterClear?.customImage).toBeUndefined();
    expect(afterClear?.wikiBlocked).toBe(true);
    upgradedDb.close();
  });

  it('reverts a review atomically and tracks polysemy senses cleanly', async () => {
    const t1 = new Date('2026-12-15T08:00:00.000Z');
    const first = await recordReviewWithUndo('wy_安', 'curated', 1, 6, testDb, t1, {
      senseIndex: 0,
      meaning: '安逸，安乐'
    });
    expect(await testDb.wordProgress.get('wy_安')).toBeDefined();
    expect((await testDb.vocabBook.get('wy_安'))?.isMistake).toBe(true);
    expect((await testDb.studyLogs.get('2026-12-15'))?.learnedCount).toBe(1);
    expect(await testDb.reviewEvents.count()).toBe(1);

    await revertReview(first.undo, testDb);
    expect(await testDb.wordProgress.get('wy_安')).toBeUndefined();
    expect(await testDb.vocabBook.get('wy_安')).toBeUndefined();
    expect(await testDb.studyLogs.get('2026-12-15')).toBeUndefined();
    expect(await testDb.reviewEvents.count()).toBe(0);
    expect(await testDb.senseProgress.count()).toBe(0);

    // Sense progression starts at 0, then rotates to 1 after 0 passes
    const polyWord = { id: 'wy_安', meanings: ['安逸，安乐', '怎么，哪里', '安定，安置'] };
    expect(pickTargetSenseIndex(polyWord, [])).toBe(0);

    await recordReviewWithUndo('wy_安', 'curated', 3, 4, testDb, t1, {
      senseIndex: 0,
      meaning: '安逸，安乐'
    });
    const senses = await testDb.senseProgress.where('wordId').equals('wy_安').toArray();
    expect(pickTargetSenseIndex(polyWord, senses)).toBe(1);
  });
});
