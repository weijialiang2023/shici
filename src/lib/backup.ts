import { db, getSettings, saveSettings, type ShiciDatabase } from '../db/database';
import type {
  ReviewEventRecord,
  SenseProgressRecord,
  StudyLog,
  UserSettings,
  VocabBookEntry,
  WordMediaRecord,
  WordProgress
} from '../types/vocab';

export interface ShiciBackupV2 {
  schemaVersion: 2;
  exportedAt: string;
  settings: UserSettings;
  wordProgress: WordProgress[];
  vocabBook: VocabBookEntry[];
  studyLogs: StudyLog[];
  wordMedia?: WordMediaRecord[];
  senseProgress?: SenseProgressRecord[];
  reviewEvents?: ReviewEventRecord[];
}

export async function exportBackupJson(database: ShiciDatabase = db): Promise<string> {
  const [settings, wordProgress, vocabBook, studyLogs, allMedia, senseProgress, reviewEvents] =
    await Promise.all([
      getSettings(database),
      database.wordProgress.toArray(),
      database.vocabBook.toArray(),
      database.studyLogs.toArray(),
      database.word_media.toArray(),
      database.senseProgress.toArray(),
      database.reviewEvents.toArray()
    ]);

  const wordMedia = allMedia.filter((m) => Boolean(m.customImage || m.wikiBlocked));

  const payload: ShiciBackupV2 = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    settings,
    wordProgress,
    vocabBook,
    studyLogs,
    wordMedia,
    senseProgress,
    reviewEvents
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(
  raw: string,
  database: ShiciDatabase = db
): Promise<{ importedProgress: number; importedVocab: number; importedLogs: number; importedMedia: number }> {
  if (typeof raw !== 'string' || raw.length > 25 * 1024 * 1024) {
    throw new Error('备份文件过大或格式无效');
  }
  const parsed = JSON.parse(raw) as Partial<ShiciBackupV2> & {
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

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件格式不正确');
  }

  // Support v2 backup format
  if (parsed.schemaVersion === 2 && Array.isArray(parsed.wordProgress)) {
    const progress = parsed.wordProgress
      .filter((r) => r && typeof r.wordId === 'string')
      .map((r) => ({ ...r, dirty: 1 as const }));
    const vocab = Array.isArray(parsed.vocabBook)
      ? parsed.vocabBook
          .filter((r) => r && typeof r.wordId === 'string')
          .map((r) => ({ ...r, dirty: 1 as const }))
      : [];
    const logs = Array.isArray(parsed.studyLogs)
      ? parsed.studyLogs
          .filter((r) => r && typeof r.dateKey === 'string')
          .map((r) => ({ ...r, dirty: 1 as const }))
      : [];
    const media: WordMediaRecord[] = Array.isArray(parsed.wordMedia)
      ? parsed.wordMedia
          .filter((r) => r && typeof r.wordId === 'string')
          .map((r) => ({
            wordId: r.wordId,
            ...(typeof r.customImage === 'string' ? { customImage: r.customImage } : {}),
            ...(typeof r.wikiImageUrl === 'string' ? { wikiImageUrl: r.wikiImageUrl } : {}),
            ...(typeof r.wikiExtract === 'string' ? { wikiExtract: r.wikiExtract } : {}),
            ...(typeof r.wikiBlocked === 'boolean' ? { wikiBlocked: r.wikiBlocked } : {}),
            updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now()
          }))
      : [];
    const senses: SenseProgressRecord[] = Array.isArray(parsed.senseProgress)
      ? parsed.senseProgress.filter((r) => r && typeof r.key === 'string' && typeof r.wordId === 'string')
      : [];
    const events: ReviewEventRecord[] = Array.isArray(parsed.reviewEvents)
      ? parsed.reviewEvents
          .filter((r) => r && typeof r.wordId === 'string' && typeof r.dateKey === 'string')
          .map(({ id: _omitId, ...rest }) => rest)
      : [];

    await database.transaction(
      'rw',
      [
        database.wordProgress,
        database.vocabBook,
        database.studyLogs,
        database.appMeta,
        database.word_media,
        database.senseProgress,
        database.reviewEvents
      ],
      async () => {
        if (progress.length) await database.wordProgress.bulkPut(progress);
        if (vocab.length) await database.vocabBook.bulkPut(vocab);
        if (logs.length) await database.studyLogs.bulkPut(logs);
        if (media.length) await database.word_media.bulkPut(media);
        if (senses.length) await database.senseProgress.bulkPut(senses);
        if (events.length) {
          const existingEvents = await database.reviewEvents.toArray();
          const seen = new Set(
            existingEvents.map(
              (ev) => `${ev.wordId}|${ev.bookId}|${ev.dateKey}|${ev.rating}|${ev.elapsedDays}|${ev.createdAt}`
            )
          );
          const uniqueNew: ReviewEventRecord[] = [];
          for (const ev of events) {
            const sig = `${ev.wordId}|${ev.bookId}|${ev.dateKey}|${ev.rating}|${ev.elapsedDays}|${ev.createdAt}`;
            if (!seen.has(sig)) {
              seen.add(sig);
              uniqueNew.push(ev);
            }
          }
          if (uniqueNew.length) await database.reviewEvents.bulkAdd(uniqueNew);
        }
        if (parsed.settings && typeof parsed.settings === 'object') {
          await saveSettings(parsed.settings, database);
        }
      }
    );

    return {
      importedProgress: progress.length,
      importedVocab: vocab.length,
      importedLogs: logs.length,
      importedMedia: media.length
    };
  }

  // Support legacy v1 JSON export (`shici.state.v1` format)
  if (parsed.words && typeof parsed.words === 'object') {
    const nowIso = new Date().toISOString();
    const progress: WordProgress[] = [];
    const vocab: VocabBookEntry[] = [];

    for (const [wordId, rec] of Object.entries(parsed.words)) {
      if (!rec || typeof rec !== 'object') continue;
      const bookId = Array.isArray(rec.books) && rec.books[0]
        ? rec.books[0]
        : (wordId.startsWith('wy_') ? 'wenyan' : 'gaokao');

      if ((rec.seen ?? 0) > 0) {
        const stage = Number(rec.stage) || 0;
        progress.push({
          wordId,
          bookId,
          state: stage >= 5 ? 'mastered' : (stage >= 1 ? 'review' : 'learning'),
          reps: Math.max(1, stage),
          lapses: Number(rec.lapseCount) || 0,
          easeFactor: 2.5,
          intervalDays: Math.max(1, Number(rec.stabilityDays) || 1),
          dueAt: rec.due && /^\d{4}-\d{2}-\d{2}$/.test(rec.due) ? `${rec.due}T04:00:00.000Z` : nowIso,
          lastReviewedAt: rec.lastReviewed ? `${rec.lastReviewed}T04:00:00.000Z` : nowIso,
          updatedAt: nowIso,
          dirty: 1
        });
      }
      if (rec.favorite || rec.weak) {
        vocab.push({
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

    await database.transaction('rw', [database.wordProgress, database.vocabBook], async () => {
      if (progress.length) await database.wordProgress.bulkPut(progress);
      if (vocab.length) await database.vocabBook.bulkPut(vocab);
    });

    return {
      importedProgress: progress.length,
      importedVocab: vocab.length,
      importedLogs: 0,
      importedMedia: 0
    };
  }

  throw new Error('无法识别的备份格式，请确认文件来自拾词导出');
}
