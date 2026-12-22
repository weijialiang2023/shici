import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ShiciDatabase,
  clearUserStateTables,
  getActiveOwnerUserId,
  getPendingCloudDeletes,
  getSettings,
  getWordMedia,
  recordReview,
  recordReviewWithUndo,
  revertReview,
  toggleFavorite,
  upsertWordMedia
} from '../../db/database';
import { exportBackupJson, importBackupJson } from '../backup';
import {
  mergeStudyLogs,
  mergeVocabBookEntry,
  prepareLocalStoreForUser,
  resolveLatestWins,
  resolveWordProgressConflict,
  syncWithSupabase
} from '../sync';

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

    // Re-importing the exact same backup must NOT duplicate reviewEvents (SEC-04)
    await importBackupJson(exported, dbB);
    expect(await dbB.reviewEvents.count()).toBe(1);
  });

  it('SEC-01: isolates accounts on switch, wipes on sign-out, and only merges genuine guest rows', async () => {
    await recordReview('guest_word', 'gaokao', 3, 8, dbA, new Date('2026-12-12T08:00:00.000Z'));
    expect(await getActiveOwnerUserId(dbA)).toBe('guest');

    // Guest -> User A merges guest rows
    expect(await prepareLocalStoreForUser('user-A', dbA)).toBe('merged_guest');
    expect(await getActiveOwnerUserId(dbA)).toBe('user-A');
    expect((await dbA.wordProgress.get('guest_word'))?.dirty).toBe(1);

    // Same user reload -> skips redundant merge
    await dbA.wordProgress.update('guest_word', { dirty: 0 });
    expect(await prepareLocalStoreForUser('user-A', dbA)).toBe('same_user');
    expect((await dbA.wordProgress.get('guest_word'))?.dirty).toBe(0);

    // Switching directly to User B wipes User A's user-state tables (zero cross-account leak!)
    await toggleFavorite('guest_word', 'gaokao', dbA);
    expect(await prepareLocalStoreForUser('user-B', dbA)).toBe('switched_account');
    expect(await dbA.wordProgress.count()).toBe(0);
    expect(await dbA.vocabBook.count()).toBe(0);
    expect(await getActiveOwnerUserId(dbA)).toBe('user-B');

    // Sign-out wipes user state and resets owner to guest while keeping read-only bookShards
    await dbA.bookShards.put({
      key: 'gaokao:1',
      bookId: 'gaokao',
      unitId: 1,
      cachedAt: '2026-12-12T08:00:00.000Z',
      data: { bookId: 'gaokao', unitId: 1, title: 'U1', subtitle: '', words: [] }
    });
    await recordReview('userB_word', 'gaokao', 3, 5, dbA);
    await clearUserStateTables(dbA);
    expect(await dbA.wordProgress.count()).toBe(0);
    expect(await getActiveOwnerUserId(dbA)).toBe('guest');
    expect(await dbA.bookShards.count()).toBe(1);
  });

  it('SEC-04: rejects corrupted backups, unsafe media URLs, and strips unknown settings keys', async () => {
    const corruptedState = JSON.stringify({
      schemaVersion: 2,
      wordProgress: [
        {
          wordId: 'bad1',
          bookId: 'gaokao',
          state: 'CORRUPTED_STATE',
          reps: 1,
          lapses: 0,
          easeFactor: 2.5,
          intervalDays: 1,
          dueAt: 'not-a-date',
          lastReviewedAt: null,
          updatedAt: '2026-12-12T08:00:00.000Z'
        }
      ]
    });
    await expect(importBackupJson(corruptedState, dbA)).rejects.toThrow('备份文件校验失败');
    expect(await dbA.wordProgress.count()).toBe(0);

    const evilMedia = JSON.stringify({
      schemaVersion: 2,
      wordProgress: [],
      wordMedia: [
        { wordId: 'gk_1', customImage: 'https://evil.example/track.png', updatedAt: 1 },
        { wordId: 'gk_2', wikiImageUrl: 'javascript:alert(1)', updatedAt: 1 }
      ]
    });
    await expect(importBackupJson(evilMedia, dbA)).rejects.toThrow('备份文件校验失败');
    expect(await dbA.word_media.count()).toBe(0);

    const injectedSettings = JSON.stringify({
      schemaVersion: 2,
      wordProgress: [],
      settings: { dailyGoal: 35, injectedEvilKey: 'boom' }
    });
    await importBackupJson(injectedSettings, dbA);
    const settings = (await getSettings(dbA)) as unknown as Record<string, unknown>;
    expect(settings.dailyGoal).toBe(35);
    expect(settings.injectedEvilKey).toBeUndefined();
  });

  it('SEC-05 & SEC-06: merges studyLogs high-water mark, per-field vocabBook, bookId preservation, and undo tombstones', async () => {
    // High local count with older timestamp MUST still mark dirty=1 to push back to cloud
    const mergedLog = mergeStudyLogs(
      {
        dateKey: '2026-12-12',
        learnedCount: 20,
        reviewedCount: 0,
        againCount: 0,
        hardCount: 0,
        goodCount: 20,
        easyCount: 0,
        seconds: 100,
        updatedAt: '2026-12-12T10:00:00.000Z',
        dirty: 0
      },
      {
        dateKey: '2026-12-12',
        learnedCount: 5,
        reviewedCount: 0,
        againCount: 0,
        hardCount: 0,
        goodCount: 5,
        easyCount: 0,
        seconds: 30,
        updatedAt: '2026-12-12T10:05:00.000Z',
        dirty: 0
      }
    );
    expect(mergedLog.learnedCount).toBe(20);
    expect(mergedLog.dirty).toBe(1);

    // Concurrent mistake on Device B must NOT resurrect unfavorited state from Device A
    const mergedVocab = mergeVocabBookEntry(
      {
        wordId: 'abandon',
        bookId: 'gaokao',
        isFavorite: false,
        isMistake: false,
        mistakeCount: 0,
        note: '',
        favoriteUpdatedAt: '2026-12-12T10:10:00.000Z',
        mistakeUpdatedAt: '2026-12-12T09:00:00.000Z',
        updatedAt: '2026-12-12T10:10:00.000Z',
        dirty: 1
      },
      {
        wordId: 'abandon',
        bookId: 'gaokao',
        isFavorite: true,
        isMistake: true,
        mistakeCount: 2,
        note: '',
        favoriteUpdatedAt: '2026-12-12T08:00:00.000Z',
        mistakeUpdatedAt: '2026-12-12T10:15:00.000Z',
        updatedAt: '2026-12-12T10:15:00.000Z',
        dirty: 0
      }
    );
    expect(mergedVocab.record.isFavorite).toBe(false);
    expect(mergedVocab.record.isMistake).toBe(true);
    expect(mergedVocab.record.dirty).toBe(1);

    // toggleFavorite preserves original bookId instead of overwriting with activeBookId
    await toggleFavorite('wy_安', 'wenyan', dbA);
    await toggleFavorite('wy_安', 'gaokao', dbA);
    expect((await dbA.vocabBook.get('wy_安'))?.bookId).toBe('wenyan');

    // revertReview on first-time word records pending cloud delete tombstone
    const { undo } = await recordReviewWithUndo('brand_new_word', 'gaokao', 3, 5, dbA);
    await revertReview(undo, dbA);
    const pending = await getPendingCloudDeletes(dbA);
    expect(pending.wordProgress).toContain('brand_new_word');

    // Clock-skew tie-breaker within 5 minutes keeps higher activity (reps+lapses)
    const tieWinner = resolveWordProgressConflict(
      {
        wordId: 'w1',
        bookId: 'gaokao',
        state: 'review',
        reps: 2,
        lapses: 0,
        easeFactor: 2.5,
        intervalDays: 6,
        dueAt: '2026-12-18T00:00:00.000Z',
        lastReviewedAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
        dirty: 1
      },
      {
        wordId: 'w1',
        bookId: 'gaokao',
        state: 'learning',
        reps: 1,
        lapses: 0,
        easeFactor: 2.5,
        intervalDays: 1,
        dueAt: '2026-12-13T00:00:00.000Z',
        lastReviewedAt: '2026-12-12T10:02:00.000Z',
        updatedAt: '2026-12-12T10:02:00.000Z',
        dirty: 0
      }
    );
    expect(tieWinner.winner).toBe('local');
  });

  it('SEC-02: paginates beyond 1000 PostgREST rows and advances cursor using server_synced_at', async () => {
    const cloudProgress = Array.from({ length: 1250 }, (_, idx) => ({
      user_id: 'u1',
      word_id: `w_${String(idx).padStart(4, '0')}`,
      book_id: 'gaokao',
      state: 'review',
      reps: 1,
      lapses: 0,
      ease_factor: 2.5,
      interval_days: 2,
      due_at: '2026-12-15T00:00:00.000Z',
      last_reviewed_at: '2026-12-12T08:00:00.000Z',
      updated_at: '2026-12-12T08:00:00.000Z',
      server_synced_at: '2026-12-12T09:30:00.000Z'
    }));

    const mockClient = {
      from(table: string) {
        let rangeStart = 0;
        let rangeEnd = 999;
        const builder = {
          select() { return builder; },
          eq() { return builder; },
          order() { return builder; },
          gte() { return builder; },
          gt() { return builder; },
          range(from: number, to: number) {
            rangeStart = from;
            rangeEnd = to;
            return builder;
          },
          then(resolve: (v: unknown) => unknown) {
            const source = table === 'user_word_progress' ? cloudProgress : [];
            const slice = source.slice(rangeStart, rangeEnd + 1);
            return Promise.resolve({ data: slice, error: null }).then(resolve);
          },
          upsert: async () => ({ error: null }),
          delete() {
            return { eq: () => ({ in: async () => ({ error: null }) }) };
          }
        };
        return builder;
      }
    } as unknown as SupabaseClient;

    const res = await syncWithSupabase(mockClient, 'u1', dbA);
    expect(res.status).toBe('synced');
    expect(res.pulled).toBe(1250);
    expect(await dbA.wordProgress.count()).toBe(1250);
    const meta = await dbA.appMeta.get('lastSyncedAt:u1');
    expect(meta?.value).toBe('2026-12-12T09:30:00.000Z');
  });
});
