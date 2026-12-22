import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ShiciDatabase, getWordMedia, recordReview, toggleFavorite, upsertWordMedia } from '../../db/database';
import { exportBackupJson, importBackupJson } from '../backup';
import { mergeStudyLogs, resolveLatestWins, syncWithSupabase } from '../sync';

describe('Sync conflict resolution and JSON backup', () => {
  let dbA: ShiciDatabase;
  let dbB: ShiciDatabase;

  beforeEach(async () => {
    dbA = new ShiciDatabase(`shici_sync_a_${Math.random().toString(36).slice(2)}`);
    dbB = new ShiciDatabase(`shici_sync_b_${Math.random().toString(36).slice(2)}`);
    await dbA.open();
    await dbB.open();
  });

  it('resolves conflicts by latest updatedAt', () => {
    const older = { wordId: 'w1', updatedAt: '2026-12-10T08:00:00.000Z', reps: 1 };
    const newer = { wordId: 'w1', updatedAt: '2026-12-12T08:00:00.000Z', reps: 3 };
    expect(resolveLatestWins(older, newer).winner).toBe('remote');
    expect(resolveLatestWins(newer, older).winner).toBe('local');
  });

  it('merges guest and remote study logs losslessly', () => {
    const merged = mergeStudyLogs(
      {
        dateKey: '2026-12-12',
        learnedCount: 5,
        reviewedCount: 2,
        againCount: 1,
        hardCount: 1,
        goodCount: 3,
        easyCount: 2,
        seconds: 120,
        updatedAt: '2026-12-12T09:00:00.000Z',
        dirty: 1
      },
      {
        dateKey: '2026-12-12',
        learnedCount: 3,
        reviewedCount: 6,
        againCount: 0,
        hardCount: 2,
        goodCount: 4,
        easyCount: 3,
        seconds: 90,
        updatedAt: '2026-12-12T08:00:00.000Z',
        dirty: 0
      }
    );
    expect(merged.learnedCount).toBe(5);
    expect(merged.reviewedCount).toBe(6);
    expect(merged.seconds).toBe(120);
    expect(merged.dirty).toBe(1);
  });

  it('degrades gracefully when Supabase client is null', async () => {
    const res = await syncWithSupabase(null, null, dbA);
    expect(res.status).toBe('unconfigured');
  });

  it('round-trips v2 JSON backups cleanly (including wordMedia) and imports legacy v1 backups', async () => {
    await recordReview('gk_able', 'gaokao', 3, 10, dbA, new Date('2026-12-12T08:00:00.000Z'));
    await toggleFavorite('gk_able', 'gaokao', dbA);
    await upsertWordMedia('gk_able', { customImage: 'data:image/webp;base64,AA==', wikiBlocked: true }, dbA);

    const exported = await exportBackupJson(dbA);
    const result = await importBackupJson(exported, dbB);
    expect(result.importedProgress).toBe(1);
    expect(result.importedVocab).toBe(1);
    expect(result.importedLogs).toBe(1);
    expect(result.importedMedia).toBe(1);

    const restored = await dbB.wordProgress.get('gk_able');
    expect(restored?.reps).toBe(1);
    const restoredMedia = await getWordMedia('gk_able', dbB);
    expect(restoredMedia?.customImage).toBe('data:image/webp;base64,AA==');
    expect(restoredMedia?.wikiBlocked).toBe(true);

    // Legacy v1 import compatibility
    const legacy = JSON.stringify({
      version: 3,
      words: {
        wy_爱: { seen: 2, stage: 2, due: '2026-12-15', favorite: true, books: ['wenyan'] }
      }
    });
    const v1Res = await importBackupJson(legacy, dbB);
    expect(v1Res.importedProgress).toBe(1);
    expect((await dbB.vocabBook.get('wy_爱'))?.isFavorite).toBe(true);
    expect(await dbB.reviewEvents.count()).toBe(1);
  });
});
