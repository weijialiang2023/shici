import type { SupabaseClient } from '@supabase/supabase-js';
import { db, type ShiciDatabase } from '../db/database';
import type { StudyLog, VocabBookEntry, WordProgress } from '../types/vocab';

export interface SyncResult {
  status: 'synced' | 'offline' | 'unconfigured' | 'unauthenticated' | 'error';
  pushed: number;
  pulled: number;
  syncedAt: string | null;
  error?: string;
}

/**
 * Pure conflict resolver: latest `updatedAt` wins.
 */
export function resolveLatestWins<T extends { updatedAt: string }>(
  local: T | undefined,
  remote: T
): { winner: 'local' | 'remote'; record: T } {
  if (!local) return { winner: 'remote', record: remote };
  const localTs = Date.parse(local.updatedAt) || 0;
  const remoteTs = Date.parse(remote.updatedAt) || 0;
  if (remoteTs >= localTs) {
    return { winner: 'remote', record: remote };
  }
  return { winner: 'local', record: local };
}

/**
 * Merge guest/local study log with remote log when both exist for the same day:
 * if timestamps differ, take latest-wins, but preserve non-zero max counts if merging guest data.
 */
export function mergeStudyLogs(local: StudyLog | undefined, remote: StudyLog): StudyLog {
  if (!local) return { ...remote, dirty: 0 };
  const localTs = Date.parse(local.updatedAt) || 0;
  const remoteTs = Date.parse(remote.updatedAt) || 0;
  return {
    dateKey: remote.dateKey,
    learnedCount: Math.max(local.learnedCount, remote.learnedCount),
    reviewedCount: Math.max(local.reviewedCount, remote.reviewedCount),
    againCount: Math.max(local.againCount, remote.againCount),
    hardCount: Math.max(local.hardCount, remote.hardCount),
    goodCount: Math.max(local.goodCount, remote.goodCount),
    easyCount: Math.max(local.easyCount, remote.easyCount),
    seconds: Math.max(local.seconds, remote.seconds),
    updatedAt: remoteTs >= localTs ? remote.updatedAt : local.updatedAt,
    dirty: localTs > remoteTs ? 1 : 0
  };
}

/**
 * Marks all local records as dirty when a guest signs in so they merge losslessly into the cloud account.
 */
export async function markGuestDataForMerge(database: ShiciDatabase = db): Promise<void> {
  await database.transaction('rw', [database.wordProgress, database.vocabBook, database.studyLogs], async () => {
    await database.wordProgress.toCollection().modify({ dirty: 1 });
    await database.vocabBook.toCollection().modify({ dirty: 1 });
    await database.studyLogs.toCollection().modify({ dirty: 1 });
  });
}

/**
 * Real bidirectional incremental sync with Supabase Postgres.
 * 1. Pull remote changes since `lastSyncedAt` (full pull on first sync for this user).
 * 2. Merge into local Dexie using `updated_at` latest-wins.
 * 3. Push all local `dirty === 1` records via upsert, then clear dirty flags.
 */
export async function syncWithSupabase(
  client: SupabaseClient | null,
  userId: string | null,
  database: ShiciDatabase = db
): Promise<SyncResult> {
  if (!client) {
    return { status: 'unconfigured', pushed: 0, pulled: 0, syncedAt: null };
  }
  if (!userId) {
    return { status: 'unauthenticated', pushed: 0, pulled: 0, syncedAt: null };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', pushed: 0, pulled: 0, syncedAt: null };
  }

  try {
    const syncMetaKey = `lastSyncedAt:${userId}`;
    const lastMeta = await database.appMeta.get(syncMetaKey);
    const since = typeof lastMeta?.value === 'string' ? lastMeta.value : null;

    let pulled = 0;

    // 1. Pull remote word_progress
    let progressQuery = client
      .from('user_word_progress')
      .select('word_id, book_id, state, reps, lapses, ease_factor, interval_days, due_at, last_reviewed_at, updated_at')
      .eq('user_id', userId);
    if (since) progressQuery = progressQuery.gt('updated_at', since);
    const { data: remoteProgress, error: pErr } = await progressQuery;
    if (pErr) throw pErr;

    // 2. Pull remote vocab_book
    let vocabQuery = client
      .from('user_vocab_book')
      .select('word_id, book_id, is_favorite, is_mistake, mistake_count, note, updated_at')
      .eq('user_id', userId);
    if (since) vocabQuery = vocabQuery.gt('updated_at', since);
    const { data: remoteVocab, error: vErr } = await vocabQuery;
    if (vErr) throw vErr;

    // 3. Pull remote study_logs
    let logsQuery = client
      .from('user_study_logs')
      .select('date_key, learned_count, reviewed_count, again_count, hard_count, good_count, easy_count, seconds, updated_at')
      .eq('user_id', userId);
    if (since) logsQuery = logsQuery.gt('updated_at', since);
    const { data: remoteLogs, error: lErr } = await logsQuery;
    if (lErr) throw lErr;

    // Merge remote into local Dexie (latest updated_at wins)
    await database.transaction('rw', [database.wordProgress, database.vocabBook, database.studyLogs], async () => {
      for (const row of remoteProgress ?? []) {
        const remoteItem: WordProgress = {
          wordId: row.word_id,
          bookId: row.book_id,
          state: row.state,
          reps: row.reps,
          lapses: row.lapses,
          easeFactor: row.ease_factor,
          intervalDays: row.interval_days,
          dueAt: row.due_at,
          lastReviewedAt: row.last_reviewed_at,
          updatedAt: row.updated_at,
          dirty: 0
        };
        const localItem = await database.wordProgress.get(remoteItem.wordId);
        const { winner, record } = resolveLatestWins(localItem, remoteItem);
        if (winner === 'remote') {
          await database.wordProgress.put({ ...record, dirty: 0 });
          pulled += 1;
        }
      }

      for (const row of remoteVocab ?? []) {
        const remoteItem: VocabBookEntry = {
          wordId: row.word_id,
          bookId: row.book_id,
          isFavorite: row.is_favorite,
          isMistake: row.is_mistake,
          mistakeCount: row.mistake_count,
          note: row.note ?? '',
          updatedAt: row.updated_at,
          dirty: 0
        };
        const localItem = await database.vocabBook.get(remoteItem.wordId);
        const { winner, record } = resolveLatestWins(localItem, remoteItem);
        if (winner === 'remote') {
          await database.vocabBook.put({ ...record, dirty: 0 });
          pulled += 1;
        }
      }

      for (const row of remoteLogs ?? []) {
        const remoteLog: StudyLog = {
          dateKey: row.date_key,
          learnedCount: row.learned_count,
          reviewedCount: row.reviewed_count,
          againCount: row.again_count,
          hardCount: row.hard_count,
          goodCount: row.good_count,
          easyCount: row.easy_count,
          seconds: row.seconds,
          updatedAt: row.updated_at,
          dirty: 0
        };
        const localLog = await database.studyLogs.get(remoteLog.dateKey);
        const merged = mergeStudyLogs(localLog, remoteLog);
        await database.studyLogs.put(merged);
        pulled += 1;
      }
    });

    // 4. Push local dirty records to Supabase
    const [dirtyProgress, dirtyVocab, dirtyLogs] = await Promise.all([
      database.wordProgress.where('dirty').equals(1).toArray(),
      database.vocabBook.where('dirty').equals(1).toArray(),
      database.studyLogs.where('dirty').equals(1).toArray()
    ]);

    let pushed = 0;

    if (dirtyProgress.length > 0) {
      const payload = dirtyProgress.map((p) => ({
        user_id: userId,
        word_id: p.wordId,
        book_id: p.bookId,
        state: p.state,
        reps: p.reps,
        lapses: p.lapses,
        ease_factor: p.easeFactor,
        interval_days: p.intervalDays,
        due_at: p.dueAt,
        last_reviewed_at: p.lastReviewedAt,
        updated_at: p.updatedAt
      }));
      const { error } = await client.from('user_word_progress').upsert(payload, {
        onConflict: 'user_id,word_id'
      });
      if (error) throw error;
      await database.wordProgress.bulkPut(dirtyProgress.map((p) => ({ ...p, dirty: 0 })));
      pushed += dirtyProgress.length;
    }

    if (dirtyVocab.length > 0) {
      const payload = dirtyVocab.map((v) => ({
        user_id: userId,
        word_id: v.wordId,
        book_id: v.bookId,
        is_favorite: v.isFavorite,
        is_mistake: v.isMistake,
        mistake_count: v.mistakeCount,
        note: v.note,
        updated_at: v.updatedAt
      }));
      const { error } = await client.from('user_vocab_book').upsert(payload, {
        onConflict: 'user_id,word_id'
      });
      if (error) throw error;
      await database.vocabBook.bulkPut(dirtyVocab.map((v) => ({ ...v, dirty: 0 })));
      pushed += dirtyVocab.length;
    }

    if (dirtyLogs.length > 0) {
      const payload = dirtyLogs.map((l) => ({
        user_id: userId,
        date_key: l.dateKey,
        learned_count: l.learnedCount,
        reviewed_count: l.reviewedCount,
        again_count: l.againCount,
        hard_count: l.hardCount,
        good_count: l.goodCount,
        easy_count: l.easyCount,
        seconds: l.seconds,
        updated_at: l.updatedAt
      }));
      const { error } = await client.from('user_study_logs').upsert(payload, {
        onConflict: 'user_id,date_key'
      });
      if (error) throw error;
      await database.studyLogs.bulkPut(dirtyLogs.map((l) => ({ ...l, dirty: 0 })));
      pushed += dirtyLogs.length;
    }

    const syncedAt = new Date().toISOString();
    await database.appMeta.put({ key: syncMetaKey, value: syncedAt });

    return { status: 'synced', pushed, pulled, syncedAt };
  } catch (error) {
    return {
      status: 'error',
      pushed: 0,
      pulled: 0,
      syncedAt: null,
      error: error instanceof Error ? error.message : '同步失败，请稍后重试'
    };
  }
}
