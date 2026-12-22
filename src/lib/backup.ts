import { DEFAULT_SETTINGS, db, getSettings, saveSettings, type ShiciDatabase } from '../db/database';
import type {
  GradeLevel,
  ReviewEventRecord,
  ReviewRating,
  SenseProgressRecord,
  StudyLog,
  StudyMode,
  ThemePreference,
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

const MAX_IMPORT_ROWS_PER_TABLE = 50_000;
const MAX_CUSTOM_IMAGE_CHARS = 550_000; // ~400 KB binary base64
const VALID_WORD_STATES = new Set(['new', 'learning', 'review', 'mastered']);
const VALID_THEMES = new Set<ThemePreference>(['system', 'light', 'dark']);
const VALID_STUDY_MODES = new Set<StudyMode>(['flashcard', 'qa']);
const VALID_GRADES = new Set<GradeLevel>([
  'all', 'j1a', 'j1b', 'j2a', 'j2b', 'j3a', 'j3b', 'g1a', 'g1b', 'g2a', 'g2b', 'g3a', 'g3b'
]);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const SAFE_WIKI_IMAGE_RE = /^https:\/\/upload\.wikimedia\.org\/[^\s"'<>]+$/;

function isValidIsoTimestamp(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length < 10 || raw.length > 64) return false;
  return Number.isFinite(Date.parse(raw));
}

function isNonNegInt(raw: unknown, max = 1_000_000): raw is number {
  return typeof raw === 'number' && Number.isFinite(raw) && Number.isInteger(raw) && raw >= 0 && raw <= max;
}

function sanitizeSettingsWhitelist(raw: unknown): Partial<UserSettings> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: Partial<UserSettings> = {};
  if (typeof src.activeBookId === 'string' && src.activeBookId.trim().length > 0 && src.activeBookId.length <= 64) {
    out.activeBookId = src.activeBookId.trim();
  }
  if (typeof src.activeExamMode === 'string' && src.activeExamMode.length <= 64) {
    out.activeExamMode = src.activeExamMode;
  }
  if (typeof src.studyMode === 'string' && VALID_STUDY_MODES.has(src.studyMode as StudyMode)) {
    out.studyMode = src.studyMode as StudyMode;
  }
  if (typeof src.gradeLevel === 'string' && VALID_GRADES.has(src.gradeLevel as GradeLevel)) {
    out.gradeLevel = src.gradeLevel as GradeLevel;
  }
  if (typeof src.dailyGoal === 'number' && Number.isFinite(src.dailyGoal)) {
    out.dailyGoal = Math.max(5, Math.min(200, Math.round(src.dailyGoal)));
  }
  if (typeof src.dailyReviewCap === 'number' && Number.isFinite(src.dailyReviewCap)) {
    out.dailyReviewCap = Math.max(30, Math.min(150, Math.round(src.dailyReviewCap)));
  }
  if (typeof src.theme === 'string' && VALID_THEMES.has(src.theme as ThemePreference)) {
    out.theme = src.theme as ThemePreference;
  }
  if (src.voiceGender === 'female' || src.voiceGender === 'male') {
    out.voiceGender = src.voiceGender;
  }
  if (typeof src.voiceRate === 'number' && Number.isFinite(src.voiceRate)) {
    out.voiceRate = Math.max(0.7, Math.min(1.2, src.voiceRate));
  }
  if (typeof src.autoSpeak === 'boolean') {
    out.autoSpeak = src.autoSpeak;
  }
  // Ensure we never leak unknown keys; only keys belonging to DEFAULT_SETTINGS can pass
  const allowed = new Set(Object.keys(DEFAULT_SETTINGS));
  for (const k of Object.keys(out)) {
    if (!allowed.has(k)) delete (out as Record<string, unknown>)[k];
  }
  return out;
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

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件格式不正确');
  }

  // Support v2 backup format with strict schema & protocol validation (SEC-04)
  if (parsed.schemaVersion === 2 && Array.isArray(parsed.wordProgress)) {
    const tablesToCheck = [
      parsed.wordProgress,
      parsed.vocabBook,
      parsed.studyLogs,
      parsed.wordMedia,
      parsed.senseProgress,
      parsed.reviewEvents
    ];
    for (const arr of tablesToCheck) {
      if (Array.isArray(arr) && arr.length > MAX_IMPORT_ROWS_PER_TABLE) {
        throw new Error(`备份单表条数超过安全上限（${MAX_IMPORT_ROWS_PER_TABLE} 条），已拒绝导入`);
      }
    }

    const invalidReasons: string[] = [];

    const progress: WordProgress[] = [];
    for (const r of parsed.wordProgress) {
      if (!r || typeof r !== 'object') {
        invalidReasons.push('wordProgress 包含空项');
        continue;
      }
      const wordId = typeof r.wordId === 'string' ? r.wordId.trim() : '';
      const bookId = typeof r.bookId === 'string' ? r.bookId.trim() : '';
      const stateOk = typeof r.state === 'string' && VALID_WORD_STATES.has(r.state);
      const repsOk = isNonNegInt(r.reps, 100_000);
      const lapsesOk = isNonNegInt(r.lapses, 100_000);
      const intervalOk = isNonNegInt(r.intervalDays, 36_500);
      const easeOk = typeof r.easeFactor === 'number' && Number.isFinite(r.easeFactor) && r.easeFactor >= 1.3 && r.easeFactor <= 4.0;
      const dueOk = isValidIsoTimestamp(r.dueAt);
      const updatedOk = isValidIsoTimestamp(r.updatedAt);
      const lastRevOk = r.lastReviewedAt === null || r.lastReviewedAt === undefined || isValidIsoTimestamp(r.lastReviewedAt);

      if (!wordId || wordId.length > 128 || !bookId || bookId.length > 64 || !stateOk || !repsOk || !lapsesOk || !intervalOk || !easeOk || !dueOk || !updatedOk || !lastRevOk) {
        invalidReasons.push(`学习进度条目 "${wordId || '未知'}" 字段损坏`);
        continue;
      }

      progress.push({
        wordId,
        bookId,
        state: r.state,
        reps: r.reps,
        lapses: r.lapses,
        easeFactor: r.easeFactor,
        intervalDays: r.intervalDays,
        dueAt: r.dueAt,
        lastReviewedAt: r.lastReviewedAt ?? null,
        updatedAt: r.updatedAt,
        dirty: 1
      });
    }

    const vocab: VocabBookEntry[] = [];
    if (Array.isArray(parsed.vocabBook)) {
      for (const r of parsed.vocabBook) {
        if (!r || typeof r !== 'object') {
          invalidReasons.push('vocabBook 包含空项');
          continue;
        }
        const wordId = typeof r.wordId === 'string' ? r.wordId.trim() : '';
        const bookId = typeof r.bookId === 'string' ? r.bookId.trim() : '';
        const updatedOk = isValidIsoTimestamp(r.updatedAt);
        const mistakeCountOk = isNonNegInt(r.mistakeCount ?? 0, 100_000);
        const noteStr = typeof r.note === 'string' ? r.note.slice(0, 2000) : '';
        if (!wordId || wordId.length > 128 || !bookId || bookId.length > 64 || !updatedOk || !mistakeCountOk || typeof r.isFavorite !== 'boolean' || typeof r.isMistake !== 'boolean') {
          invalidReasons.push(`生词本条目 "${wordId || '未知'}" 字段损坏`);
          continue;
        }
        vocab.push({
          wordId,
          bookId,
          isFavorite: r.isFavorite,
          isMistake: r.isMistake,
          mistakeCount: r.mistakeCount ?? 0,
          note: noteStr,
          updatedAt: r.updatedAt,
          ...(isValidIsoTimestamp(r.favoriteUpdatedAt) ? { favoriteUpdatedAt: r.favoriteUpdatedAt } : {}),
          ...(isValidIsoTimestamp(r.mistakeUpdatedAt) ? { mistakeUpdatedAt: r.mistakeUpdatedAt } : {}),
          ...(isValidIsoTimestamp(r.noteUpdatedAt) ? { noteUpdatedAt: r.noteUpdatedAt } : {}),
          dirty: 1
        });
      }
    }

    const logs: StudyLog[] = [];
    if (Array.isArray(parsed.studyLogs)) {
      for (const r of parsed.studyLogs) {
        if (!r || typeof r !== 'object') {
          invalidReasons.push('studyLogs 包含空项');
          continue;
        }
        const dateKey = typeof r.dateKey === 'string' ? r.dateKey.trim() : '';
        const countsOk =
          isNonNegInt(r.learnedCount, 100_000) &&
          isNonNegInt(r.reviewedCount, 100_000) &&
          isNonNegInt(r.againCount, 100_000) &&
          isNonNegInt(r.hardCount, 100_000) &&
          isNonNegInt(r.goodCount, 100_000) &&
          isNonNegInt(r.easyCount, 100_000) &&
          isNonNegInt(r.seconds, 86_400 * 30);
        if (!DATE_KEY_RE.test(dateKey) || !countsOk || !isValidIsoTimestamp(r.updatedAt)) {
          invalidReasons.push(`学习日志 "${dateKey || '未知'}" 字段损坏`);
          continue;
        }
        logs.push({
          dateKey,
          learnedCount: r.learnedCount,
          reviewedCount: r.reviewedCount,
          againCount: r.againCount,
          hardCount: r.hardCount,
          goodCount: r.goodCount,
          easyCount: r.easyCount,
          seconds: r.seconds,
          updatedAt: r.updatedAt,
          dirty: 1
        });
      }
    }

    const media: WordMediaRecord[] = [];
    if (Array.isArray(parsed.wordMedia)) {
      for (const r of parsed.wordMedia) {
        if (!r || typeof r !== 'object' || typeof r.wordId !== 'string' || !r.wordId.trim() || r.wordId.length > 128) {
          invalidReasons.push('助记图条目 wordId 无效');
          continue;
        }
        const clean: WordMediaRecord = {
          wordId: r.wordId.trim(),
          updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now()
        };
        if (r.customImage !== undefined) {
          if (typeof r.customImage !== 'string' || r.customImage.length > MAX_CUSTOM_IMAGE_CHARS || !SAFE_DATA_IMAGE_RE.test(r.customImage)) {
            invalidReasons.push(`助记图 "${r.wordId}" 自定义图片协议或格式不安全`);
            continue;
          }
          clean.customImage = r.customImage;
        }
        if (r.wikiImageUrl !== undefined) {
          if (typeof r.wikiImageUrl !== 'string' || !SAFE_WIKI_IMAGE_RE.test(r.wikiImageUrl)) {
            invalidReasons.push(`助记图 "${r.wordId}" 外链地址不在 Wikimedia 白名单中`);
            continue;
          }
          clean.wikiImageUrl = r.wikiImageUrl;
        }
        if (typeof r.wikiExtract === 'string') {
          clean.wikiExtract = r.wikiExtract.slice(0, 600);
        }
        if (typeof r.wikiBlocked === 'boolean') {
          clean.wikiBlocked = r.wikiBlocked;
        }
        media.push(clean);
      }
    }

    if (invalidReasons.length > 0) {
      throw new Error(`备份文件校验失败（发现 ${invalidReasons.length} 处损坏或非法字段，例如：${invalidReasons[0]}），已中止导入以保护现有数据`);
    }

    const senses: SenseProgressRecord[] = Array.isArray(parsed.senseProgress)
      ? parsed.senseProgress
          .filter(
            (r) =>
              r &&
              typeof r.key === 'string' &&
              typeof r.wordId === 'string' &&
              isNonNegInt(r.senseIndex, 50) &&
              isNonNegInt(r.reps, 100_000) &&
              isNonNegInt(r.lapses, 100_000) &&
              (r.lastResult === 'ok' || r.lastResult === 'wrong') &&
              isValidIsoTimestamp(r.updatedAt)
          )
          .map((r) => ({
            key: r.key.slice(0, 140),
            wordId: r.wordId.slice(0, 128),
            senseIndex: r.senseIndex,
            meaning: typeof r.meaning === 'string' ? r.meaning.slice(0, 200) : '',
            reps: r.reps,
            lapses: r.lapses,
            lastResult: r.lastResult,
            updatedAt: r.updatedAt
          }))
      : [];

    const events: ReviewEventRecord[] = Array.isArray(parsed.reviewEvents)
      ? parsed.reviewEvents
          .filter(
            (r) =>
              r &&
              typeof r.wordId === 'string' &&
              typeof r.bookId === 'string' &&
              DATE_KEY_RE.test(r.dateKey) &&
              (r.rating === 1 || r.rating === 2 || r.rating === 3 || r.rating === 4) &&
              isNonNegInt(r.elapsedDays, 36_500) &&
              isValidIsoTimestamp(r.createdAt)
          )
          .map((r) => ({
            wordId: r.wordId.slice(0, 128),
            bookId: r.bookId.slice(0, 64),
            dateKey: r.dateKey,
            rating: r.rating as ReviewRating,
            elapsedDays: r.elapsedDays,
            createdAt: r.createdAt
          }))
      : [];

    const cleanSettings = sanitizeSettingsWhitelist(parsed.settings);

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
        if (cleanSettings && Object.keys(cleanSettings).length > 0) {
          await saveSettings(cleanSettings, database);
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
  if (parsed.words && typeof parsed.words === 'object' && !Array.isArray(parsed.words)) {
    const entries = Object.entries(parsed.words);
    if (entries.length > MAX_IMPORT_ROWS_PER_TABLE) {
      throw new Error(`备份词条数超过安全上限（${MAX_IMPORT_ROWS_PER_TABLE} 条）`);
    }

    const nowIso = new Date().toISOString();
    const progress: WordProgress[] = [];
    const vocab: VocabBookEntry[] = [];

    for (const [wordId, rec] of entries) {
      if (!rec || typeof rec !== 'object' || !wordId || wordId.length > 128) continue;
      const bookId = Array.isArray(rec.books) && typeof rec.books[0] === 'string' && rec.books[0].trim()
        ? rec.books[0].trim().slice(0, 64)
        : (wordId.startsWith('wy_') ? 'wenyan' : 'gaokao');

      if ((Number(rec.seen) || 0) > 0) {
        const stage = Math.max(0, Math.min(100, Math.round(Number(rec.stage) || 0)));
        const lastRevIso =
          typeof rec.lastReviewed === 'string' && DATE_KEY_RE.test(rec.lastReviewed)
            ? `${rec.lastReviewed}T04:00:00.000Z`
            : nowIso;
        progress.push({
          wordId,
          bookId,
          state: stage >= 5 ? 'mastered' : (stage >= 1 ? 'review' : 'learning'),
          reps: Math.max(1, stage),
          lapses: Math.max(0, Math.min(1000, Math.round(Number(rec.lapseCount) || 0))),
          easeFactor: 2.5,
          intervalDays: Math.max(1, Math.min(3650, Math.round(Number(rec.stabilityDays) || 1))),
          dueAt: typeof rec.due === 'string' && DATE_KEY_RE.test(rec.due) ? `${rec.due}T04:00:00.000Z` : nowIso,
          lastReviewedAt: lastRevIso,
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
          mistakeCount: Math.max(0, Math.min(1000, Math.round(Number(rec.lapseCount) || (rec.weak ? 1 : 0)))),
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
