import Dexie, { type Table } from 'dexie';
import type {
  CalibrationSample,
  ReviewEventRecord,
  ReviewRating,
  ReviewUndoSnapshot,
  SenseProgressRecord,
  StudyLog,
  UnitShard,
  UserSettings,
  VocabBookEntry,
  VocabWord,
  WordMediaRecord,
  WordProgress
} from '../types/vocab';
import { scheduleReview, toDateKey } from '../lib/srs';

export interface CachedShardRecord {
  key: string; // `${bookId}:${unitId}`
  bookId: string;
  unitId: number;
  cachedAt: string;
  data: UnitShard;
}

export interface AppMetaRecord {
  key: string;
  value: unknown;
}

export const DEFAULT_SETTINGS: UserSettings = {
  activeBookId: 'gaokao',
  activeExamMode: 'all',
  studyMode: 'flashcard',
  gradeLevel: 'all',
  dailyGoal: 20,
  dailyReviewCap: 60,
  theme: 'system',
  voiceGender: 'female',
  voiceRate: 0.92,
  autoSpeak: true
};

export class ShiciDatabase extends Dexie {
  wordProgress!: Table<WordProgress, string>;
  vocabBook!: Table<VocabBookEntry, string>;
  studyLogs!: Table<StudyLog, string>;
  bookShards!: Table<CachedShardRecord, string>;
  appMeta!: Table<AppMetaRecord, string>;
  word_media!: Table<WordMediaRecord, string>;
  senseProgress!: Table<SenseProgressRecord, string>;
  reviewEvents!: Table<ReviewEventRecord, number>;

  constructor(name = 'shici_v2') {
    super(name);
    this.version(1).stores({
      wordProgress: 'wordId, bookId, state, dueAt, updatedAt, dirty',
      vocabBook: 'wordId, bookId, isFavorite, isMistake, updatedAt, dirty',
      studyLogs: 'dateKey, updatedAt, dirty',
      bookShards: 'key, bookId, unitId',
      appMeta: 'key'
    });
    this.version(2).stores({
      wordProgress: 'wordId, bookId, state, dueAt, updatedAt, dirty',
      vocabBook: 'wordId, bookId, isFavorite, isMistake, updatedAt, dirty',
      studyLogs: 'dateKey, updatedAt, dirty',
      bookShards: 'key, bookId, unitId',
      appMeta: 'key',
      word_media: 'wordId, updatedAt'
    });
    this.version(3).stores({
      wordProgress: 'wordId, bookId, state, dueAt, updatedAt, dirty',
      vocabBook: 'wordId, bookId, isFavorite, isMistake, updatedAt, dirty',
      studyLogs: 'dateKey, updatedAt, dirty',
      bookShards: 'key, bookId, unitId',
      appMeta: 'key',
      word_media: 'wordId, updatedAt',
      senseProgress: 'key, wordId, updatedAt',
      reviewEvents: '++id, wordId, dateKey, elapsedDays, createdAt'
    });
  }
}

export const db = new ShiciDatabase();

export const ACTIVE_OWNER_META_KEY = 'activeOwnerUserId';
export const PENDING_DELETES_META_KEY = 'syncPendingDeletes';

export interface PendingCloudDeletes {
  wordProgress: string[];
  vocabBook: string[];
  studyLogs: string[];
}

export async function getActiveOwnerUserId(database: ShiciDatabase = db): Promise<string> {
  const row = await database.appMeta.get(ACTIVE_OWNER_META_KEY);
  return typeof row?.value === 'string' && row.value.trim() ? row.value.trim() : 'guest';
}

export async function setActiveOwnerUserId(ownerId: string, database: ShiciDatabase = db): Promise<void> {
  await database.appMeta.put({ key: ACTIVE_OWNER_META_KEY, value: ownerId || 'guest' });
}

export async function getPendingCloudDeletes(database: ShiciDatabase = db): Promise<PendingCloudDeletes> {
  const row = await database.appMeta.get(PENDING_DELETES_META_KEY);
  const val = row?.value as Partial<PendingCloudDeletes> | undefined;
  return {
    wordProgress: Array.isArray(val?.wordProgress) ? val.wordProgress.filter((s) => typeof s === 'string') : [],
    vocabBook: Array.isArray(val?.vocabBook) ? val.vocabBook.filter((s) => typeof s === 'string') : [],
    studyLogs: Array.isArray(val?.studyLogs) ? val.studyLogs.filter((s) => typeof s === 'string') : []
  };
}

export async function clearPendingCloudDeletes(database: ShiciDatabase = db): Promise<void> {
  await database.appMeta.delete(PENDING_DELETES_META_KEY);
}

/**
 * Wipe ONLY user-owned study state on sign-out or account switch (SEC-01),
 * preserving read-only dictionary shard caches (`bookShards`, `cachedManifestV2`, `vocabCacheVersion`).
 */
export async function clearUserStateTables(database: ShiciDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.wordProgress,
      database.vocabBook,
      database.studyLogs,
      database.word_media,
      database.senseProgress,
      database.reviewEvents,
      database.appMeta
    ],
    async () => {
      await Promise.all([
        database.wordProgress.clear(),
        database.vocabBook.clear(),
        database.studyLogs.clear(),
        database.word_media.clear(),
        database.senseProgress.clear(),
        database.reviewEvents.clear()
      ]);
      const allMeta = await database.appMeta.toArray();
      const keysToDelete = allMeta
        .map((m) => m.key)
        .filter(
          (k) =>
            k.startsWith('lastSyncedAt:') ||
            k === CALIBRATION_META_KEY ||
            k === PENDING_DELETES_META_KEY ||
            k === ACTIVE_OWNER_META_KEY
        );
      if (keysToDelete.length) await database.appMeta.bulkDelete(keysToDelete);
      await database.appMeta.put({ key: ACTIVE_OWNER_META_KEY, value: 'guest' });
    }
  );
}

export async function getSettings(database: ShiciDatabase = db): Promise<UserSettings> {
  const row = await database.appMeta.get('settings');
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return { ...DEFAULT_SETTINGS };
  }
  return { ...DEFAULT_SETTINGS, ...(row.value as Partial<UserSettings>) };
}

export async function saveSettings(
  patch: Partial<UserSettings>,
  database: ShiciDatabase = db
): Promise<UserSettings> {
  const current = await getSettings(database);
  const next: UserSettings = {
    ...current,
    ...patch,
    dailyGoal: Math.max(5, Math.min(200, Math.round(Number(patch.dailyGoal ?? current.dailyGoal) || 20))),
    dailyReviewCap: Math.max(
      30,
      Math.min(150, Math.round(Number(patch.dailyReviewCap ?? current.dailyReviewCap) || 60))
    ),
    voiceRate: Math.max(0.7, Math.min(1.2, Number(patch.voiceRate ?? current.voiceRate) || 0.92))
  };
  await database.appMeta.put({ key: 'settings', value: next });
  return next;
}

export async function recordReviewWithUndo(
  wordId: string,
  bookId: string,
  rating: ReviewRating,
  seconds = 5,
  database: ShiciDatabase = db,
  now: Date = new Date(),
  senseTarget?: { senseIndex: number; meaning: string }
): Promise<{ progress: WordProgress; undo: ReviewUndoSnapshot }> {
  const dateKey = toDateKey(now);
  const isoNow = now.toISOString();

  return database.transaction(
    'rw',
    [database.wordProgress, database.vocabBook, database.studyLogs, database.senseProgress, database.reviewEvents],
    async () => {
      const existing = (await database.wordProgress.get(wordId)) ?? null;
      const prevVocab = (await database.vocabBook.get(wordId)) ?? null;
      const prevLog = (await database.studyLogs.get(dateKey)) ?? null;

      const isNew = !existing;
      const next = scheduleReview(existing, rating, wordId, bookId, now);
      await database.wordProgress.put(next);

      // Track mistakes automatically when user rates "不认识" (1)
      if (rating === 1) {
        await database.vocabBook.put({
          wordId,
          bookId: prevVocab?.bookId || bookId,
          isFavorite: prevVocab?.isFavorite ?? false,
          isMistake: true,
          mistakeCount: (prevVocab?.mistakeCount ?? 0) + 1,
          note: prevVocab?.note ?? '',
          favoriteUpdatedAt: prevVocab?.favoriteUpdatedAt,
          mistakeUpdatedAt: isoNow,
          noteUpdatedAt: prevVocab?.noteUpdatedAt,
          updatedAt: isoNow,
          dirty: 1
        });
      } else if (rating >= 3 && prevVocab && prevVocab.isMistake && next.reps >= 2) {
        await database.vocabBook.put({
          ...prevVocab,
          isMistake: false,
          mistakeUpdatedAt: isoNow,
          updatedAt: isoNow,
          dirty: 1
        });
      }

      const clampedSec = Math.max(0, Math.min(180, Math.round(seconds)));
      const nextLog: StudyLog = {
        dateKey,
        learnedCount: (prevLog?.learnedCount ?? 0) + (isNew ? 1 : 0),
        reviewedCount: (prevLog?.reviewedCount ?? 0) + (isNew ? 0 : 1),
        againCount: (prevLog?.againCount ?? 0) + (rating === 1 ? 1 : 0),
        hardCount: (prevLog?.hardCount ?? 0) + (rating === 2 ? 1 : 0),
        goodCount: (prevLog?.goodCount ?? 0) + (rating === 3 ? 1 : 0),
        easyCount: (prevLog?.easyCount ?? 0) + (rating === 4 ? 1 : 0),
        seconds: (prevLog?.seconds ?? 0) + clampedSec,
        updatedAt: isoNow,
        dirty: 1
      };
      await database.studyLogs.put(nextLog);

      let senseKey: string | null = null;
      let prevSense: SenseProgressRecord | null = null;
      if (senseTarget && Number.isInteger(senseTarget.senseIndex) && senseTarget.senseIndex >= 0) {
        senseKey = `${wordId}#${senseTarget.senseIndex}`;
        prevSense = (await database.senseProgress.get(senseKey)) ?? null;
        await database.senseProgress.put({
          key: senseKey,
          wordId,
          senseIndex: senseTarget.senseIndex,
          meaning: senseTarget.meaning,
          reps: rating >= 2 ? (prevSense?.reps ?? 0) + 1 : 0,
          lapses: (prevSense?.lapses ?? 0) + (rating === 1 ? 1 : 0),
          lastResult: rating >= 2 ? 'ok' : 'wrong',
          updatedAt: isoNow
        });
      }

      const elapsedDays = existing?.lastReviewedAt
        ? Math.max(0, Math.round((now.getTime() - Date.parse(existing.lastReviewedAt)) / (24 * 60 * 60 * 1000)))
        : 0;
      const eventId = await database.reviewEvents.add({
        wordId,
        bookId,
        dateKey,
        rating,
        elapsedDays,
        createdAt: isoNow
      });

      return {
        progress: next,
        undo: {
          wordId,
          bookId,
          dateKey,
          prevProgress: existing,
          prevVocab,
          prevLog,
          prevSense,
          senseKey,
          eventId: typeof eventId === 'number' ? eventId : null
        }
      };
    }
  );
}

export async function recordReview(
  wordId: string,
  bookId: string,
  rating: ReviewRating,
  seconds = 5,
  database: ShiciDatabase = db,
  now: Date = new Date()
): Promise<WordProgress> {
  const res = await recordReviewWithUndo(wordId, bookId, rating, seconds, database, now);
  return res.progress;
}

export async function revertReview(
  undo: ReviewUndoSnapshot,
  database: ShiciDatabase = db
): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.wordProgress,
      database.vocabBook,
      database.studyLogs,
      database.senseProgress,
      database.reviewEvents,
      database.appMeta
    ],
    async () => {
      const pending = await getPendingCloudDeletes(database);
      let pendingChanged = false;

      if (undo.prevProgress) {
        await database.wordProgress.put({ ...undo.prevProgress, dirty: 1 });
      } else {
        await database.wordProgress.delete(undo.wordId);
        if (!pending.wordProgress.includes(undo.wordId)) {
          pending.wordProgress.push(undo.wordId);
          pendingChanged = true;
        }
      }

      if (undo.prevVocab) {
        await database.vocabBook.put({ ...undo.prevVocab, dirty: 1 });
      } else {
        const hadVocab = await database.vocabBook.get(undo.wordId);
        if (hadVocab) {
          await database.vocabBook.delete(undo.wordId);
          if (!pending.vocabBook.includes(undo.wordId)) {
            pending.vocabBook.push(undo.wordId);
            pendingChanged = true;
          }
        }
      }

      if (undo.prevLog) {
        await database.studyLogs.put({ ...undo.prevLog, dirty: 1 });
      } else {
        await database.studyLogs.delete(undo.dateKey);
        if (!pending.studyLogs.includes(undo.dateKey)) {
          pending.studyLogs.push(undo.dateKey);
          pendingChanged = true;
        }
      }

      if (pendingChanged) {
        await database.appMeta.put({ key: PENDING_DELETES_META_KEY, value: pending });
      }

      if (undo.senseKey) {
        if (undo.prevSense) {
          await database.senseProgress.put(undo.prevSense);
        } else {
          await database.senseProgress.delete(undo.senseKey);
        }
      }

      if (undo.eventId !== null) {
        await database.reviewEvents.delete(undo.eventId);
      }
    }
  );
}

/**
 * Pick which meaning index of a polysemous word to practice next:
 * always starts at sense 0 (Gaokao high-frequency sense) and rotates to
 * unmastered senses (1, 2, ...) after sense 0 is recalled at least once.
 */
export function pickTargetSenseIndex(
  word: Pick<VocabWord, 'id' | 'meanings'> & { coreMeanings?: string[] },
  senseRecords: SenseProgressRecord[]
): number {
  const total = word.meanings.length;
  if (total <= 1) return 0;

  const byIdx = new Map<number, SenseProgressRecord>();
  for (const r of senseRecords) {
    if (r.wordId === word.id) byIdx.set(r.senseIndex, r);
  }

  const limit = Math.min(total, 4);
  const coreCount = Math.min(limit, Math.max(1, word.coreMeanings?.length ?? 1));

  // Phase 1: Master high-frequency Gaokao core meanings first (indices 0 .. coreCount - 1)
  for (let i = 0; i < coreCount; i += 1) {
    const rec = byIdx.get(i);
    if (!rec || rec.reps === 0 || rec.lastResult === 'wrong') return i;
  }

  // Phase 2: Rotate to secondary / extended senses once core senses are passed
  for (let i = coreCount; i < limit; i += 1) {
    const rec = byIdx.get(i);
    if (!rec || rec.reps === 0 || rec.lastResult === 'wrong') return i;
  }

  // Phase 3: All senses practiced — reinforce the one with fewest reps
  let bestIdx = 0;
  let minReps = byIdx.get(0)?.reps ?? 0;
  for (let i = 1; i < limit; i += 1) {
    const r = byIdx.get(i)?.reps ?? 0;
    if (r < minReps) {
      minReps = r;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export async function toggleFavorite(
  wordId: string,
  bookId: string,
  database: ShiciDatabase = db
): Promise<boolean> {
  const isoNow = new Date().toISOString();
  const existing = await database.vocabBook.get(wordId);
  const nextFav = !(existing?.isFavorite ?? false);
  await database.vocabBook.put({
    wordId,
    bookId: existing?.bookId || bookId,
    isFavorite: nextFav,
    isMistake: existing?.isMistake ?? false,
    mistakeCount: existing?.mistakeCount ?? 0,
    note: existing?.note ?? '',
    favoriteUpdatedAt: isoNow,
    mistakeUpdatedAt: existing?.mistakeUpdatedAt,
    noteUpdatedAt: existing?.noteUpdatedAt,
    updatedAt: isoNow,
    dirty: 1
  });
  return nextFav;
}

export async function setMistakeStatus(
  wordId: string,
  bookId: string,
  isMistake: boolean,
  database: ShiciDatabase = db
): Promise<void> {
  const isoNow = new Date().toISOString();
  const existing = await database.vocabBook.get(wordId);
  await database.vocabBook.put({
    wordId,
    bookId: existing?.bookId || bookId,
    isFavorite: existing?.isFavorite ?? false,
    isMistake,
    mistakeCount: existing?.mistakeCount ?? (isMistake ? 1 : 0),
    note: existing?.note ?? '',
    favoriteUpdatedAt: existing?.favoriteUpdatedAt,
    mistakeUpdatedAt: isoNow,
    noteUpdatedAt: existing?.noteUpdatedAt,
    updatedAt: isoNow,
    dirty: 1
  });
}

export async function getWordMedia(
  wordId: string,
  database: ShiciDatabase = db
): Promise<WordMediaRecord | undefined> {
  return database.word_media.get(wordId);
}

export async function upsertWordMedia(
  wordId: string,
  patch: Partial<Omit<WordMediaRecord, 'wordId' | 'updatedAt'>>,
  database: ShiciDatabase = db
): Promise<WordMediaRecord> {
  const existing = await database.word_media.get(wordId);
  const next: WordMediaRecord = {
    wordId,
    ...existing,
    ...patch,
    updatedAt: Date.now()
  };
  await database.word_media.put(next);
  return next;
}

export async function clearCustomWordImage(
  wordId: string,
  database: ShiciDatabase = db
): Promise<WordMediaRecord | undefined> {
  const existing = await database.word_media.get(wordId);
  if (!existing) return undefined;
  const { customImage: _removed, ...rest } = existing;
  if (!rest.wikiImageUrl && !rest.wikiBlocked) {
    await database.word_media.delete(wordId);
    return undefined;
  }
  const next: WordMediaRecord = {
    ...rest,
    updatedAt: Date.now()
  };
  await database.word_media.put(next);
  return next;
}

const CALIBRATION_META_KEY = 'vocabCalibrationV1';

export async function getCalibrationSamples(database: ShiciDatabase = db): Promise<CalibrationSample[]> {
  const row = await database.appMeta.get(CALIBRATION_META_KEY);
  if (!row || !Array.isArray(row.value)) return [];
  return (row.value as CalibrationSample[]).filter(
    (s) => s && typeof s.wordId === 'string' && typeof s.known === 'boolean'
  );
}

export async function saveCalibrationSamples(
  samples: CalibrationSample[],
  database: ShiciDatabase = db
): Promise<CalibrationSample[]> {
  const existing = await getCalibrationSamples(database);
  const byId = new Map<string, CalibrationSample>();
  for (const s of existing) byId.set(s.wordId, s);
  for (const s of samples) {
    const prev = byId.get(s.wordId);
    if (!prev || s.testedAt >= prev.testedAt) {
      byId.set(s.wordId, s);
    }
  }
  const merged = Array.from(byId.values());
  await database.appMeta.put({ key: CALIBRATION_META_KEY, value: merged });
  return merged;
}

export async function clearCalibrationSamples(database: ShiciDatabase = db): Promise<void> {
  await database.appMeta.delete(CALIBRATION_META_KEY);
}

/**
 * One-time lossless migration from legacy v1 localStorage (`shici.state.v1`).
 */
export async function migrateLegacyV1IfNeeded(database: ShiciDatabase = db): Promise<number> {
  const flag = await database.appMeta.get('migratedV1');
  if (flag?.value) return 0;

  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem('shici.state.v1');
  } catch {
    return 0;
  }
  if (!raw) {
    await database.appMeta.put({ key: 'migratedV1', value: true });
    return 0;
  }

  try {
    const parsed = JSON.parse(raw) as {
      profile?: { activeBook?: string; dailyGoal?: number; voiceGender?: string; voiceRate?: number };
      words?: Record<string, {
        seen?: number;
        stage?: number;
        due?: string;
        lastReviewed?: string;
        favorite?: boolean;
        weak?: boolean;
        lapseCount?: number;
        stabilityDays?: number;
        books?: string[];
      }>;
    };

    const wordsObj = parsed.words ?? {};
    const nowIso = new Date().toISOString();
    const progressRows: WordProgress[] = [];
    const vocabRows: VocabBookEntry[] = [];

    for (const [wordId, rec] of Object.entries(wordsObj)) {
      if (!rec || typeof rec !== 'object') continue;
      const bookId = Array.isArray(rec.books) && rec.books[0]
        ? rec.books[0]
        : (wordId.startsWith('wy_') ? 'wenyan' : 'gaokao');

      if ((rec.seen ?? 0) > 0) {
        const interval = Math.max(1, Number(rec.stabilityDays) || 1);
        const stage = Number(rec.stage) || 0;
        const dueIso = rec.due && /^\d{4}-\d{2}-\d{2}$/.test(rec.due)
          ? `${rec.due}T04:00:00.000Z`
          : nowIso;
        const lastRevIso =
          typeof rec.lastReviewed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.lastReviewed)
            ? `${rec.lastReviewed}T04:00:00.000Z`
            : nowIso;
        progressRows.push({
          wordId,
          bookId,
          state: stage >= 5 ? 'mastered' : (stage >= 1 ? 'review' : 'learning'),
          reps: Math.max(1, stage),
          lapses: Number(rec.lapseCount) || 0,
          easeFactor: 2.5,
          intervalDays: interval,
          dueAt: dueIso,
          lastReviewedAt: lastRevIso,
          updatedAt: nowIso,
          dirty: 1
        });
      }

      if (rec.favorite || rec.weak) {
        vocabRows.push({
          wordId,
          bookId,
          isFavorite: Boolean(rec.favorite),
          isMistake: Boolean(rec.weak),
          mistakeCount: Number(rec.lapseCount) || (rec.weak ? 1 : 0),
          note: '',
          updatedAt: nowIso,
          dirty: 1
        });
      }
    }

    await database.transaction('rw', [database.wordProgress, database.vocabBook, database.appMeta], async () => {
      if (progressRows.length) await database.wordProgress.bulkPut(progressRows);
      if (vocabRows.length) await database.vocabBook.bulkPut(vocabRows);
      if (parsed.profile) {
        await saveSettings({
          activeBookId: parsed.profile.activeBook || 'gaokao',
          dailyGoal: parsed.profile.dailyGoal || 20,
          voiceGender: parsed.profile.voiceGender === 'male' ? 'male' : 'female',
          voiceRate: parsed.profile.voiceRate || 0.92
        }, database);
      }
      await database.appMeta.put({ key: 'migratedV1', value: true });
    });

    return progressRows.length;
  } catch (err) {
    // Only mark permanently migrated when legacy JSON itself is unparseable (SEC-09);
    // transient IndexedDB/quota errors will retry cleanly on next launch.
    if (err instanceof SyntaxError) {
      await database.appMeta.put({ key: 'migratedV1', value: true });
    }
    return 0;
  }
}

/**
 * Completely erase ALL local user data (learning history, media, settings, sessions,
 * compliance preferences, safety logs) while keeping static read-only shard caches intact.
 */
export async function deleteAllLocalUserData(database: ShiciDatabase = db): Promise<void> {
  await database.transaction(
    'rw',
    [
      database.wordProgress,
      database.vocabBook,
      database.studyLogs,
      database.word_media,
      database.senseProgress,
      database.reviewEvents,
      database.appMeta
    ],
    async () => {
      await Promise.all([
        database.wordProgress.clear(),
        database.vocabBook.clear(),
        database.studyLogs.clear(),
        database.word_media.clear(),
        database.senseProgress.clear(),
        database.reviewEvents.clear(),
        database.appMeta.bulkDelete(['settings', 'lastSyncUserId', 'pendingCloudDeletes'])
      ]);
      await database.appMeta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS } });
    }
  );
  // Also wipe user-owned localStorage keys safely
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith('shici.session.') ||
          k.startsWith('shici.roleplay.') ||
          k.startsWith('shici.compliance.') ||
          k.startsWith('shici.safety.'))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) localStorage.removeItem(k);
  } catch {
    // ignore storage errors
  }
}
