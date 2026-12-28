import type { SupabaseClient } from '@supabase/supabase-js';
import {
  clearPendingCloudDeletes,
  clearUserStateTables,
  db,
  getActiveOwnerUserId,
  getPendingCloudDeletes,
  setActiveOwnerUserId,
  type ShiciDatabase
} from '../db/database';
import type { StudyLog, VocabBookEntry, WordProgress } from '../types/vocab';

export interface SyncResult {
  status: 'synced' | 'offline' | 'unconfigured' | 'unauthenticated' | 'error';
  pushed: number;
  pulled: number;
  syncedAt: string | null;
  error?: string;
}

const PULL_PAGE_SIZE = 1000;
const PUSH_BATCH_SIZE = 500;
const CLOCK_SKEW_TIE_MS = 5 * 60 * 1000;

function extractSyncErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return '同步失败，请稍后重试';
}

function isMissingColumnError(error: unknown, columnName: string): boolean {
  const msg = extractSyncErrorMessage(error).toLowerCase();
  return msg.includes(columnName.toLowerCase()) && (msg.includes('column') || msg.includes('schema cache'));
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
 * Word progress resolver with mild clock-skew resilience:
 * when timestamps are within 5 minutes of each other, keep the record with higher total reviews (`reps + lapses`)
 * so small device clock drift never rolls back a freshly completed review.
 */
export function resolveWordProgressConflict(
  local: WordProgress | undefined,
  remote: WordProgress
): { winner: 'local' | 'remote'; record: WordProgress } {
  if (!local) return { winner: 'remote', record: remote };
  const localTs = Date.parse(local.updatedAt) || 0;
  const remoteTs = Date.parse(remote.updatedAt) || 0;
  if (Math.abs(localTs - remoteTs) <= CLOCK_SKEW_TIE_MS) {
    const localActivity = local.reps + local.lapses;
    const remoteActivity = remote.reps + remote.lapses;
    if (localActivity > remoteActivity) {
      return { winner: 'local', record: local };
    }
    if (remoteActivity > localActivity) {
      return { winner: 'remote', record: remote };
    }
  }
  return resolveLatestWins(local, remote);
}

/**
 * Per-field timestamp merge for `VocabBookEntry` (SEC-06):
 * prevents a concurrent mistake update on Device B from resurrecting a word that Device A unfavorited.
 */
export function mergeVocabBookEntry(
  local: VocabBookEntry | undefined,
  remote: VocabBookEntry
): { record: VocabBookEntry; changedLocal: boolean } {
  if (!local) return { record: { ...remote, dirty: 0 }, changedLocal: true };

  const localFavTs = Date.parse(local.favoriteUpdatedAt || local.updatedAt) || 0;
  const remoteFavTs = Date.parse(remote.favoriteUpdatedAt || remote.updatedAt) || 0;
  const useRemoteFav = remoteFavTs >= localFavTs;

  const localMisTs = Date.parse(local.mistakeUpdatedAt || local.updatedAt) || 0;
  const remoteMisTs = Date.parse(remote.mistakeUpdatedAt || remote.updatedAt) || 0;
  const useRemoteMis = remoteMisTs >= localMisTs;

  const localNoteTs = Date.parse(local.noteUpdatedAt || local.updatedAt) || 0;
  const remoteNoteTs = Date.parse(remote.noteUpdatedAt || remote.updatedAt) || 0;
  const useRemoteNote = remoteNoteTs >= localNoteTs;

  const isFavorite = useRemoteFav ? remote.isFavorite : local.isFavorite;
  const isMistake = useRemoteMis ? remote.isMistake : local.isMistake;
  const mistakeCount = Math.max(local.mistakeCount, remote.mistakeCount);
  const note = useRemoteNote ? remote.note : local.note;

  const latestTs = Math.max(Date.parse(local.updatedAt) || 0, Date.parse(remote.updatedAt) || 0);
  const updatedAt = new Date(latestTs || Date.now()).toISOString();

  const needsPushBack =
    isFavorite !== remote.isFavorite ||
    isMistake !== remote.isMistake ||
    mistakeCount !== remote.mistakeCount ||
    note !== remote.note;

  const changedLocal =
    isFavorite !== local.isFavorite ||
    isMistake !== local.isMistake ||
    mistakeCount !== local.mistakeCount ||
    note !== local.note;

  return {
    changedLocal,
    record: {
      wordId: remote.wordId,
      bookId: local.bookId || remote.bookId,
      isFavorite,
      isMistake,
      mistakeCount,
      note,
      favoriteUpdatedAt: useRemoteFav
        ? remote.favoriteUpdatedAt || remote.updatedAt
        : local.favoriteUpdatedAt || local.updatedAt,
      mistakeUpdatedAt: useRemoteMis
        ? remote.mistakeUpdatedAt || remote.updatedAt
        : local.mistakeUpdatedAt || local.updatedAt,
      noteUpdatedAt: useRemoteNote
        ? remote.noteUpdatedAt || remote.updatedAt
        : local.noteUpdatedAt || local.updatedAt,
      updatedAt,
      dirty: needsPushBack || local.dirty === 1 ? 1 : 0
    }
  };
}

/**
 * Merge local & remote study log for the same day (SEC-05):
 * preserves max counts across devices and marks `dirty: 1` whenever ANY merged field exceeds remote
 * so the higher count is always pushed back to the cloud.
 */
export function mergeStudyLogs(local: StudyLog | undefined, remote: StudyLog): StudyLog {
  if (!local) return { ...remote, dirty: 0 };
  const localTs = Date.parse(local.updatedAt) || 0;
  const remoteTs = Date.parse(remote.updatedAt) || 0;

  const learnedCount = Math.max(local.learnedCount, remote.learnedCount);
  const reviewedCount = Math.max(local.reviewedCount, remote.reviewedCount);
  const againCount = Math.max(local.againCount, remote.againCount);
  const hardCount = Math.max(local.hardCount, remote.hardCount);
  const goodCount = Math.max(local.goodCount, remote.goodCount);
  const easyCount = Math.max(local.easyCount, remote.easyCount);
  const seconds = Math.max(local.seconds, remote.seconds);

  const localContributedHigher =
    learnedCount > remote.learnedCount ||
    reviewedCount > remote.reviewedCount ||
    againCount > remote.againCount ||
    hardCount > remote.hardCount ||
    goodCount > remote.goodCount ||
    easyCount > remote.easyCount ||
    seconds > remote.seconds;

  return {
    dateKey: remote.dateKey,
    learnedCount,
    reviewedCount,
    againCount,
    hardCount,
    goodCount,
    easyCount,
    seconds,
    updatedAt: remoteTs >= localTs ? remote.updatedAt : local.updatedAt,
    dirty: localContributedHigher || localTs > remoteTs ? 1 : 0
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
 * Account isolation guard (SEC-01):
 * - Same authenticated owner reloading the page -> keep local store as-is (no redundant guest merge).
 * - Transition from `'guest'` -> mark genuine local guest rows dirty for lossless merge and claim ownership.
 * - Transition from Account A -> Account B -> WIPE user-owned tables first so Account A's data NEVER leaks into Account B!
 */
export async function prepareLocalStoreForUser(
  userId: string,
  database: ShiciDatabase = db
): Promise<'same_user' | 'merged_guest' | 'switched_account'> {
  const currentOwner = await getActiveOwnerUserId(database);
  if (currentOwner === userId) {
    return 'same_user';
  }
  if (currentOwner !== 'guest') {
    await clearUserStateTables(database);
    await setActiveOwnerUserId(userId, database);
    return 'switched_account';
  }

  const [pCount, vCount, lCount] = await Promise.all([
    database.wordProgress.count(),
    database.vocabBook.count(),
    database.studyLogs.count()
  ]);
  if (pCount + vCount + lCount > 0) {
    await markGuestDataForMerge(database);
  }
  await setActiveOwnerUserId(userId, database);
  return 'merged_guest';
}

type PostgrestRow = Record<string, unknown>;

async function pullTablePaginated(
  client: SupabaseClient,
  table: string,
  columns: string,
  userId: string,
  since: string | null,
  cursorColumn: 'server_synced_at' | 'updated_at',
  tieOrderCol: string
): Promise<PostgrestRow[]> {
  const all: PostgrestRow[] = [];
  let from = 0;

  while (true) {
    let query = client
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .order(cursorColumn, { ascending: true })
      .order(tieOrderCol, { ascending: true })
      .range(from, from + PULL_PAGE_SIZE - 1);

    if (since) {
      // Use >= with server_synced_at (or > with legacy updated_at) to avoid skipping same-millisecond updates
      query = cursorColumn === 'server_synced_at' ? query.gte(cursorColumn, since) : query.gt(cursorColumn, since);
    }

    const { data, error } = await query;
    if (error) throw error;
    const rows = (data as unknown as PostgrestRow[] | null) ?? [];
    all.push(...rows);
    if (rows.length < PULL_PAGE_SIZE) break;
    from += PULL_PAGE_SIZE;
  }

  return all;
}

async function upsertInBatches(
  client: SupabaseClient,
  table: string,
  rows: Record<string, unknown>[],
  onConflict: string
): Promise<void> {
  for (let i = 0; i < rows.length; i += PUSH_BATCH_SIZE) {
    const batch = rows.slice(i, i + PUSH_BATCH_SIZE);
    const { error } = await client.from(table).upsert(batch, { onConflict });
    if (error) throw error;
  }
}

/**
 * Bidirectional incremental sync with Supabase Postgres (hardened for SEC-02 / SEC-05 / SEC-06):
 * 1. Push pending cloud deletes (from `revertReview` on first-time words) first so deleted rows never resurrect.
 * 2. Pull ALL remote changes using paginated `.range()` queries ordered by server-maintained `server_synced_at`
 *    (with seamless fallback to `updated_at` if the remote schema has not been upgraded yet).
 * 3. Merge into local Dexie with clock-skew resilient `wordProgress` merge, field-level `vocabBook` merge,
 *    and high-water `studyLogs` merge.
 * 4. Push local `dirty === 1` rows in batches and clear `dirty` ONLY for rows whose `updatedAt` did not change mid-flight.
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
    // 0. Flush pending cloud deletes (from undo on newly learned words) BEFORE pulling
    const pendingDeletes = await getPendingCloudDeletes(database);
    const hasPendingDeletes =
      pendingDeletes.wordProgress.length > 0 ||
      pendingDeletes.vocabBook.length > 0 ||
      pendingDeletes.studyLogs.length > 0;
    if (hasPendingDeletes) {
      if (pendingDeletes.wordProgress.length > 0) {
        const { error } = await client
          .from('user_word_progress')
          .delete()
          .eq('user_id', userId)
          .in('word_id', pendingDeletes.wordProgress);
        if (error) throw error;
      }
      if (pendingDeletes.vocabBook.length > 0) {
        const { error } = await client
          .from('user_vocab_book')
          .delete()
          .eq('user_id', userId)
          .in('word_id', pendingDeletes.vocabBook);
        if (error) throw error;
      }
      if (pendingDeletes.studyLogs.length > 0) {
        const { error } = await client
          .from('user_study_logs')
          .delete()
          .eq('user_id', userId)
          .in('date_key', pendingDeletes.studyLogs);
        if (error) throw error;
      }
      await clearPendingCloudDeletes(database);
    }

    const syncMetaKey = `lastSyncedAt:${userId}`;
    const lastMeta = await database.appMeta.get(syncMetaKey);
    const since = typeof lastMeta?.value === 'string' ? lastMeta.value : null;

    let pulled = 0;
    let cursorColumn: 'server_synced_at' | 'updated_at' = 'server_synced_at';
    let hasExtendedVocabCols = true;

    let remoteProgress: PostgrestRow[] = [];
    let remoteVocab: PostgrestRow[] = [];
    let remoteLogs: PostgrestRow[] = [];

    // 1. Pull remote word_progress (prefer server_synced_at, gracefully fall back to updated_at)
    try {
      remoteProgress = await pullTablePaginated(
        client,
        'user_word_progress',
        'word_id, book_id, state, reps, lapses, ease_factor, interval_days, due_at, last_reviewed_at, updated_at, server_synced_at',
        userId,
        since,
        'server_synced_at',
        'word_id'
      );
    } catch (err) {
      if (isMissingColumnError(err, 'server_synced_at')) {
        cursorColumn = 'updated_at';
        remoteProgress = await pullTablePaginated(
          client,
          'user_word_progress',
          'word_id, book_id, state, reps, lapses, ease_factor, interval_days, due_at, last_reviewed_at, updated_at',
          userId,
          since,
          'updated_at',
          'word_id'
        );
      } else {
        throw err;
      }
    }

    // 2. Pull remote vocab_book (gracefully fall back if field-level timestamp cols not yet migrated)
    try {
      const vocabCols =
        cursorColumn === 'server_synced_at'
          ? 'word_id, book_id, is_favorite, is_mistake, mistake_count, note, favorite_updated_at, mistake_updated_at, note_updated_at, updated_at, server_synced_at'
          : 'word_id, book_id, is_favorite, is_mistake, mistake_count, note, updated_at';
      if (cursorColumn !== 'server_synced_at') hasExtendedVocabCols = false;
      remoteVocab = await pullTablePaginated(
        client,
        'user_vocab_book',
        vocabCols,
        userId,
        since,
        cursorColumn,
        'word_id'
      );
    } catch (err) {
      if (isMissingColumnError(err, 'favorite_updated_at') || isMissingColumnError(err, 'server_synced_at')) {
        hasExtendedVocabCols = false;
        const fallbackCols =
          cursorColumn === 'server_synced_at' && !isMissingColumnError(err, 'server_synced_at')
            ? 'word_id, book_id, is_favorite, is_mistake, mistake_count, note, updated_at, server_synced_at'
            : 'word_id, book_id, is_favorite, is_mistake, mistake_count, note, updated_at';
        const fallbackCursor = isMissingColumnError(err, 'server_synced_at') ? 'updated_at' : cursorColumn;
        remoteVocab = await pullTablePaginated(
          client,
          'user_vocab_book',
          fallbackCols,
          userId,
          since,
          fallbackCursor,
          'word_id'
        );
      } else {
        throw err;
      }
    }

    // 3. Pull remote study_logs
    const logCols =
      cursorColumn === 'server_synced_at'
        ? 'date_key, learned_count, reviewed_count, again_count, hard_count, good_count, easy_count, seconds, updated_at, server_synced_at'
        : 'date_key, learned_count, reviewed_count, again_count, hard_count, good_count, easy_count, seconds, updated_at';
    remoteLogs = await pullTablePaginated(
      client,
      'user_study_logs',
      logCols,
      userId,
      since,
      cursorColumn,
      'date_key'
    );

    // Track the highest server-side cursor seen across all pulled rows (immune to client clock skew!)
    let maxServerCursorTs = since ? Date.parse(since) || 0 : 0;
    const observeCursor = (row: PostgrestRow) => {
      const raw = row[cursorColumn] ?? row.updated_at;
      if (typeof raw === 'string') {
        const ts = Date.parse(raw);
        if (Number.isFinite(ts) && ts > maxServerCursorTs) maxServerCursorTs = ts;
      }
    };

    // Merge remote into local Dexie
    await database.transaction('rw', [database.wordProgress, database.vocabBook, database.studyLogs], async () => {
      for (const row of remoteProgress) {
        observeCursor(row);
        const remoteItem: WordProgress = {
          wordId: String(row.word_id),
          bookId: String(row.book_id),
          state: row.state as WordProgress['state'],
          reps: Number(row.reps) || 0,
          lapses: Number(row.lapses) || 0,
          easeFactor: Number(row.ease_factor) || 2.5,
          intervalDays: Number(row.interval_days) || 0,
          dueAt: String(row.due_at),
          lastReviewedAt: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
          updatedAt: String(row.updated_at),
          dirty: 0
        };
        const localItem = await database.wordProgress.get(remoteItem.wordId);
        const { winner, record } = resolveWordProgressConflict(localItem, remoteItem);
        if (winner === 'remote') {
          await database.wordProgress.put({ ...record, dirty: 0 });
          pulled += 1;
        }
      }

      for (const row of remoteVocab) {
        observeCursor(row);
        const remoteItem: VocabBookEntry = {
          wordId: String(row.word_id),
          bookId: String(row.book_id),
          isFavorite: Boolean(row.is_favorite),
          isMistake: Boolean(row.is_mistake),
          mistakeCount: Number(row.mistake_count) || 0,
          note: typeof row.note === 'string' ? row.note : '',
          favoriteUpdatedAt: typeof row.favorite_updated_at === 'string' ? row.favorite_updated_at : undefined,
          mistakeUpdatedAt: typeof row.mistake_updated_at === 'string' ? row.mistake_updated_at : undefined,
          noteUpdatedAt: typeof row.note_updated_at === 'string' ? row.note_updated_at : undefined,
          updatedAt: String(row.updated_at),
          dirty: 0
        };
        const localItem = await database.vocabBook.get(remoteItem.wordId);
        const { record, changedLocal } = mergeVocabBookEntry(localItem, remoteItem);
        await database.vocabBook.put(record);
        if (changedLocal) pulled += 1;
      }

      for (const row of remoteLogs) {
        observeCursor(row);
        const remoteLog: StudyLog = {
          dateKey: String(row.date_key),
          learnedCount: Number(row.learned_count) || 0,
          reviewedCount: Number(row.reviewed_count) || 0,
          againCount: Number(row.again_count) || 0,
          hardCount: Number(row.hard_count) || 0,
          goodCount: Number(row.good_count) || 0,
          easyCount: Number(row.easy_count) || 0,
          seconds: Number(row.seconds) || 0,
          updatedAt: String(row.updated_at),
          dirty: 0
        };
        const localLog = await database.studyLogs.get(remoteLog.dateKey);
        const merged = mergeStudyLogs(localLog, remoteLog);
        await database.studyLogs.put(merged);
        pulled += 1;
      }
    });

    // 4. Push local dirty records to Supabase in batches & clear dirty race-safely (SEC-05)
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
      await upsertInBatches(client, 'user_word_progress', payload, 'user_id,word_id');
      await database.transaction('rw', database.wordProgress, async () => {
        for (const p of dirtyProgress) {
          const current = await database.wordProgress.get(p.wordId);
          if (current && current.updatedAt === p.updatedAt) {
            await database.wordProgress.put({ ...current, dirty: 0 });
          }
        }
      });
      pushed += dirtyProgress.length;
    }

    if (dirtyVocab.length > 0) {
      const buildVocabPayload = (withExtended: boolean) =>
        dirtyVocab.map((v) => ({
          user_id: userId,
          word_id: v.wordId,
          book_id: v.bookId,
          is_favorite: v.isFavorite,
          is_mistake: v.isMistake,
          mistake_count: v.mistakeCount,
          note: v.note.slice(0, 2000),
          ...(withExtended
            ? {
                favorite_updated_at: v.favoriteUpdatedAt ?? v.updatedAt,
                mistake_updated_at: v.mistakeUpdatedAt ?? v.updatedAt,
                note_updated_at: v.noteUpdatedAt ?? v.updatedAt
              }
            : {}),
          updated_at: v.updatedAt
        }));

      try {
        await upsertInBatches(client, 'user_vocab_book', buildVocabPayload(hasExtendedVocabCols), 'user_id,word_id');
      } catch (err) {
        if (hasExtendedVocabCols && isMissingColumnError(err, 'favorite_updated_at')) {
          await upsertInBatches(client, 'user_vocab_book', buildVocabPayload(false), 'user_id,word_id');
        } else {
          throw err;
        }
      }

      await database.transaction('rw', database.vocabBook, async () => {
        for (const v of dirtyVocab) {
          const current = await database.vocabBook.get(v.wordId);
          if (current && current.updatedAt === v.updatedAt) {
            await database.vocabBook.put({ ...current, dirty: 0 });
          }
        }
      });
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
      await upsertInBatches(client, 'user_study_logs', payload, 'user_id,date_key');
      await database.transaction('rw', database.studyLogs, async () => {
        for (const l of dirtyLogs) {
          const current = await database.studyLogs.get(l.dateKey);
          if (current && current.updatedAt === l.updatedAt) {
            await database.studyLogs.put({ ...current, dirty: 0 });
          }
        }
      });
      pushed += dirtyLogs.length;
    }

    // Advance cursor using server-returned timestamp when available (never jump ahead via skewed client clock!)
    const syncedAt = new Date().toISOString();
    if (maxServerCursorTs > 0) {
      await database.appMeta.put({ key: syncMetaKey, value: new Date(maxServerCursorTs).toISOString() });
    } else if (!since && cursorColumn === 'updated_at') {
      await database.appMeta.put({ key: syncMetaKey, value: syncedAt });
    }

    return { status: 'synced', pushed, pulled, syncedAt };
  } catch (error) {
    return {
      status: 'error',
      pushed: 0,
      pulled: 0,
      syncedAt: null,
      error: extractSyncErrorMessage(error)
    };
  }
}

export interface DeleteCloudAccountResult {
  cloudTablesCleared: boolean;
  authAccountDeleted: boolean;
  error?: string;
}

/**
 * Delete all cloud-synced user rows across every table, then invoke `public.delete_my_account()`
 * RPC to remove the auth.users record (gracefully degrading if RPC hasn't been deployed yet).
 */
export async function deleteCloudUserDataAndAccount(
  client: SupabaseClient | null,
  userId: string | null
): Promise<DeleteCloudAccountResult> {
  if (!client || !userId) {
    return { cloudTablesCleared: false, authAccountDeleted: false, error: '当前未登录云端账号' };
  }
  try {
    await Promise.all([
      client.from('user_word_progress').delete().eq('user_id', userId),
      client.from('user_vocab_book').delete().eq('user_id', userId),
      client.from('user_study_logs').delete().eq('user_id', userId),
      client.from('user_roleplay_configs').delete().eq('user_id', userId)
    ]);

    const { error: rpcErr } = await client.rpc('delete_my_account');
    if (rpcErr) {
      return {
        cloudTablesCleared: true,
        authAccountDeleted: false,
        error: `云端学习数据已清空，但账号注销接口暂未启用（${extractSyncErrorMessage(rpcErr)}）。`
      };
    }
    return { cloudTablesCleared: true, authAccountDeleted: true };
  } catch (err) {
    return {
      cloudTablesCleared: false,
      authAccountDeleted: false,
      error: extractSyncErrorMessage(err)
    };
  }
}
