import {
  getPriorityCandidateTuples,
  hydrateExamModePriority,
  loadExamExpressionPack,
  rankBookWordsForExamMode,
  resolveExamMode
} from './examModes';
import { isGradeEnabled } from './gradeOptions';
import type { QaDistractorEntry } from './qaStudy';
import { computeDailyNewLimit, selectDailyReviews, toDateKey } from './srs';
import { findWordById, loadSearchIndex, loadUnitShard } from './vocab';
import type {
  BookMeta,
  ExamModeDefinition,
  GradeLevel,
  SearchTuple,
  StudyLog,
  UnitShard,
  VocabBookEntry,
  VocabWord,
  WordProgress
} from '../types/vocab';

export interface QueueItem {
  word: VocabWord;
  progress: WordProgress | null;
  kind: 'review' | 'new';
  gradeMatch?: boolean;
}

export interface BuildQueueResult {
  items: QueueItem[];
  qaMeaningPool: QaDistractorEntry[];
  deferredDueCount: number;
  newCountThrottled: boolean;
}

export interface QueueBuilderDeps {
  loadSearchIndex?: (book: BookMeta) => Promise<SearchTuple[]>;
  loadUnitShard?: (book: BookMeta, unitId: number) => Promise<UnitShard>;
  findWordById?: (book: BookMeta, wordId: string) => Promise<VocabWord | null>;
  loadExamExpressionPack?: (packKey: string, subject: BookMeta['subject']) => Promise<VocabWord[]>;
  hydrateExamModePriority?: (mode: ExamModeDefinition) => Promise<ExamModeDefinition>;
  loadSecondaryMeaningsMap?: () => Promise<Record<string, unknown>>;
  loadVocabBands?: () => Promise<{
    english: { wordBand: Record<string, number> };
    wenyan: { wordBand: Record<string, number> };
  } | null>;
}

export interface BuildTodayQueueParams {
  book: BookMeta;
  currentProgress: WordProgress[];
  goal: number;
  reviewCap: number;
  examModeId?: string;
  extraOnly?: boolean;
  gradeLevel?: GradeLevel;
  now?: Date;
  deps?: QueueBuilderDeps;
}

/**
 * Pure async builder for today's study queue. Heavy optional data modules
 * (exam priority lists, secondary meanings, grade tables, vocab bands) are
 * dynamically imported only when the user actually enables them.
 */
export async function buildTodayQueueData({
  book,
  currentProgress,
  goal,
  reviewCap,
  examModeId = 'all',
  extraOnly = false,
  gradeLevel = 'all',
  now = new Date(),
  deps
}: BuildTodayQueueParams): Promise<BuildQueueResult> {
  const _loadSearchIndex = deps?.loadSearchIndex ?? loadSearchIndex;
  const _loadUnitShard = deps?.loadUnitShard ?? loadUnitShard;
  const _findWordById = deps?.findWordById ?? findWordById;
  const _loadExamExpressionPack = deps?.loadExamExpressionPack ?? loadExamExpressionPack;
  const _hydrateExamModePriority = deps?.hydrateExamModePriority ?? hydrateExamModePriority;

  const baseMode = resolveExamMode(book, examModeId);
  const mode = baseMode.kind === 'priority' ? await _hydrateExamModePriority(baseMode) : baseMode;
  const gradeActive = isGradeEnabled(gradeLevel);
  const progById = new Map<string, WordProgress>();
  for (const p of currentProgress) progById.set(p.wordId, p);

  const items: QueueItem[] = [];
  const usedIds = new Set<string>();
  const needFullIndex = mode.kind === 'priority' || gradeActive;
  let searchIdx: SearchTuple[] = [];
  let bookIds = new Set<string>();

  if (needFullIndex) {
    try {
      searchIdx = await _loadSearchIndex(book);
      bookIds = new Set(searchIdx.map((tuple) => tuple[0]));
    } catch {
      bookIds = new Set();
    }
  }

  const baseNewCap = extraOnly ? 10 : Math.min(goal, 20);
  let maxNewWords = baseNewCap;
  let targetCount = baseNewCap;
  let deferredDueCount = 0;
  let newCountThrottled = false;

  // Expression packs (作文词组句型 / 作文名句)
  if (mode.kind === 'expression' && mode.packKey) {
    const packWords = await _loadExamExpressionPack(mode.packKey, book.subject);
    const packById = new Map(packWords.map((w) => [w.id, w]));

    if (!extraOnly) {
      const exprProgress = currentProgress.filter((p) => packById.has(p.wordId));
      const { selected: dueExpr, deferredCount } = selectDailyReviews(exprProgress, reviewCap, now);
      deferredDueCount = deferredCount;
      for (const p of dueExpr) {
        const word = packById.get(p.wordId);
        if (word && !usedIds.has(word.id)) {
          usedIds.add(word.id);
          items.push({ word, progress: p, kind: 'review' });
        }
      }
    }

    for (const w of packWords) {
      if (items.length >= targetCount) break;
      if (usedIds.has(w.id)) continue;
      if (!progById.has(w.id)) {
        usedIds.add(w.id);
        items.push({ word: w, progress: null, kind: 'new' });
      }
    }

    // If user finished all expressions once and requests another round, allow reviewing from pack
    if (items.length === 0 && packWords.length > 0 && extraOnly) {
      for (const w of packWords.slice(0, targetCount)) {
        items.push({ word: w, progress: progById.get(w.id) ?? null, kind: 'review' });
      }
    }

    return {
      items,
      qaMeaningPool: packWords
        .filter((w) => Boolean(w.meanings[0]))
        .map((w) => ({ word: w.word, meaning: w.meanings[0], pos: w.pos })),
      deferredDueCount,
      newCountThrottled
    };
  }

  const loadedWordById = new Map<string, VocabWord>();

  let secondarySet: Set<string> | undefined;
  const needSecondary =
    (mode.kind === 'priority' && mode.useSecondaryBoost) ||
    (gradeActive && book.subject === 'english' && (gradeLevel === 'g3a' || gradeLevel === 'g3b'));
  if (needSecondary) {
    try {
      const loader =
        deps?.loadSecondaryMeaningsMap ??
        (async () => (await import('./secondaryMeanings')).loadSecondaryMeaningsMap());
      const secMap = await loader();
      secondarySet = new Set(Object.keys(secMap));
    } catch {
      secondarySet = undefined;
    }
  }

  let wordBandMap: Record<string, number> | undefined;
  let gradeOrderMod: typeof import('./gradeOrder') | null = null;
  if (gradeActive) {
    try {
      const [bandsMod, gMod] = await Promise.all([
        deps?.loadVocabBands
          ? deps.loadVocabBands()
          : import('./vocabEstimator').then((m) => m.loadVocabBands()),
        import('./gradeOrder')
      ]);
      gradeOrderMod = gMod;
      wordBandMap =
        book.subject === 'wenyan' ? bandsMod?.wenyan.wordBand : bandsMod?.english.wordBand;
    } catch {
      wordBandMap = undefined;
    }
  }

  // 1. Collect prioritized due review words up to dailyReviewCap
  if (!extraOnly) {
    const bookProgress = currentProgress.filter((p) => {
      if (bookIds.size > 0) return bookIds.has(p.wordId);
      return (
        p.bookId === book.id ||
        (book.id === 'curated' && p.bookId === 'wenyan') ||
        (book.id === 'wenyan' && p.bookId === 'curated')
      );
    });
    const { selected: dueProgress, deferredCount } = selectDailyReviews(bookProgress, reviewCap, now);
    deferredDueCount = deferredCount;

    const throttle = computeDailyNewLimit(
      Math.min(goal, 20),
      dueProgress.length,
      deferredCount,
      reviewCap
    );
    maxNewWords = throttle.targetNewCount;
    targetCount = Math.max(dueProgress.length + maxNewWords, Math.min(goal, 20));
    newCountThrottled = throttle.throttled;

    const dueWords: { word: VocabWord; progress: WordProgress; gradeMatch?: boolean }[] = [];
    for (const p of dueProgress) {
      const word = await _findWordById(book, p.wordId);
      if (word) {
        loadedWordById.set(word.id, word);
        const gradeMatch =
          gradeActive && gradeOrderMod
            ? gradeOrderMod.evaluateWordForGrade({
                wordText: word.word,
                subject: book.subject,
                gradeLevel,
                wordBand: wordBandMap?.[word.word.trim().toLowerCase()],
                isSecondary: secondarySet?.has(word.word.trim().toLowerCase())
              }).isTarget
            : undefined;
        dueWords.push({ word, progress: p, gradeMatch });
      }
    }

    if (mode.kind === 'priority' && dueWords.length > 1) {
      const orderedWords = rankBookWordsForExamMode(
        dueWords.map((d) => d.word),
        mode,
        secondarySet
      );
      const lookup = new Map(dueWords.map((d) => [d.word.id, d]));
      for (const word of orderedWords) {
        if (usedIds.has(word.id)) continue;
        const rec = lookup.get(word.id)!;
        usedIds.add(word.id);
        items.push({
          word,
          progress: rec.progress,
          kind: 'review',
          gradeMatch: rec.gradeMatch
        });
      }
    } else {
      const orderedDue = gradeActive
        ? [...dueWords].sort((a, b) => Number(Boolean(b.gradeMatch)) - Number(Boolean(a.gradeMatch)))
        : dueWords;
      for (const d of orderedDue) {
        if (!usedIds.has(d.word.id)) {
          usedIds.add(d.word.id);
          items.push({
            word: d.word,
            progress: d.progress,
            kind: 'review',
            gradeMatch: d.gradeMatch
          });
        }
      }
    }
  }

  let newAdded = 0;

  // 2. Fill remaining slots with unseen words (respecting backlog throttling maxNewWords)
  if (gradeActive && gradeOrderMod && items.length < targetCount && newAdded < maxNewWords && searchIdx.length > 0) {
    const unseenTuples = searchIdx.filter(([id]) => !usedIds.has(id) && !progById.has(id));
    let examPriorityBonus: Map<string, number> | undefined;
    if (mode.kind === 'priority') {
      const rankedExam = getPriorityCandidateTuples(searchIdx, mode, secondarySet);
      examPriorityBonus = new Map<string, number>();
      rankedExam.slice(0, 120).forEach(([id], idx) => {
        examPriorityBonus!.set(id, Math.max(4, 24 - Math.floor(idx / 6)));
      });
    }

    const selected = gradeOrderMod.selectGradeOrderedTuples({
      unseenTuples,
      subject: book.subject,
      gradeLevel,
      targetCount: Math.min(maxNewWords - newAdded, targetCount - items.length),
      wordBandMap,
      secondarySet,
      examPriorityBonus,
      primaryRatio: 0.5
    });

    const unitIdsNeeded = Array.from(new Set(selected.map((s) => s.tuple[4])));
    for (const uid of unitIdsNeeded) {
      const shard = await _loadUnitShard(book, uid);
      for (const w of shard.words) loadedWordById.set(w.id, w);
    }

    for (const { tuple, gradeMatch } of selected) {
      if (items.length >= targetCount || newAdded >= maxNewWords) break;
      const w = loadedWordById.get(tuple[0]);
      if (!w || usedIds.has(w.id)) continue;
      usedIds.add(w.id);
      items.push({ word: w, progress: null, kind: 'new', gradeMatch });
      newAdded += 1;
    }
  } else if (mode.kind === 'priority' && items.length < targetCount && newAdded < maxNewWords && searchIdx.length > 0) {
    const rankedTuples = getPriorityCandidateTuples(searchIdx, mode, secondarySet);
    const unseenTopTuples = rankedTuples
      .filter(([id]) => !usedIds.has(id) && !progById.has(id))
      .slice(0, Math.max(targetCount * 3, 45));

    const unitIdsNeeded = Array.from(new Set(unseenTopTuples.map((t) => t[4])));
    const candidatePool: VocabWord[] = [];
    const unseenSet = new Set(unseenTopTuples.map((t) => t[0]));

    for (const uid of unitIdsNeeded) {
      const shard = await _loadUnitShard(book, uid);
      for (const w of shard.words) {
        loadedWordById.set(w.id, w);
        if (unseenSet.has(w.id)) candidatePool.push(w);
      }
    }

    const rankedCandidates = rankBookWordsForExamMode(candidatePool, mode, secondarySet);
    for (const w of rankedCandidates) {
      if (items.length >= targetCount || newAdded >= maxNewWords) break;
      if (usedIds.has(w.id)) continue;
      usedIds.add(w.id);
      items.push({ word: w, progress: null, kind: 'new' });
      newAdded += 1;
    }
  }

  // Fallback sequential scan if more words are needed
  for (const u of book.units) {
    if (items.length >= targetCount || newAdded >= maxNewWords) break;
    const shard = await _loadUnitShard(book, u.id);
    for (const w of shard.words) {
      loadedWordById.set(w.id, w);
      if (items.length >= targetCount || newAdded >= maxNewWords) break;
      if (usedIds.has(w.id)) continue;
      if (!progById.has(w.id)) {
        usedIds.add(w.id);
        items.push({ word: w, progress: null, kind: 'new' });
        newAdded += 1;
      }
    }
  }

  let qaMeaningPool: QaDistractorEntry[];
  if (searchIdx.length > 0) {
    qaMeaningPool = [];
    for (const [id, wordText, , meaning] of searchIdx) {
      const loaded = loadedWordById.get(id);
      if (meaning) {
        qaMeaningPool.push({ word: wordText, meaning, pos: loaded?.pos });
      }
      if (loaded && loaded.coreMeanings[1] && loaded.coreMeanings[1] !== meaning) {
        qaMeaningPool.push({
          word: loaded.word,
          meaning: loaded.coreMeanings[1],
          pos: loaded.pos
        });
      }
    }
  } else {
    const poolWords =
      loadedWordById.size > 0 ? Array.from(loadedWordById.values()) : items.map((it) => it.word);
    qaMeaningPool = poolWords
      .filter((w) => Boolean(w.coreMeanings[0] || w.meanings[0]))
      .map((w) => ({
        word: w.word,
        meaning: w.coreMeanings[0] || w.meanings[0],
        pos: w.pos
      }));
  }

  return {
    items,
    qaMeaningPool,
    deferredDueCount,
    newCountThrottled
  };
}

export function pickRoleplayChallengeWords(params: {
  seedWords: string[];
  progressList: WordProgress[];
  vocabBookMap: Map<string, VocabBookEntry>;
  queue: QueueItem[];
  limit?: number;
}): string[] {
  const { seedWords, progressList, vocabBookMap, queue, limit = 4 } = params;
  const picked: string[] = [];
  const addWord = (raw: string | undefined) => {
    if (!raw) return;
    const w = raw.trim();
    if (/^[a-zA-Z]{4,16}$/.test(w) && !picked.includes(w)) picked.push(w);
  };

  for (const w of seedWords) {
    addWord(w);
    if (picked.length >= limit) return picked;
  }

  const byRecency = [...progressList]
    .filter((p) => !p.wordId.startsWith('wy_') && /^[a-zA-Z]{4,16}$/.test(p.wordId))
    .sort((a, b) => {
      const errA = vocabBookMap.get(a.wordId)?.isMistake ? 1 : 0;
      const errB = vocabBookMap.get(b.wordId)?.isMistake ? 1 : 0;
      if (errB !== errA) return errB - errA;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
      return Date.parse(b.lastReviewedAt || b.updatedAt) - Date.parse(a.lastReviewedAt || a.updatedAt);
    });
  for (const p of byRecency) {
    addWord(p.wordId);
    if (picked.length >= limit) return picked;
  }

  for (const item of queue) {
    if (item.word.subject === 'english') addWord(item.word.word);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function computeDaysSinceLastStudy(logs: StudyLog[], now: Date = new Date()): number | null {
  const todayKey = toDateKey(now);
  const pastKeys = logs
    .filter((l) => l.dateKey < todayKey && l.learnedCount + l.reviewedCount > 0)
    .map((l) => l.dateKey)
    .sort();
  const lastKey = pastKeys[pastKeys.length - 1];
  if (!lastKey) return null;
  const diffMs = Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${lastKey}T00:00:00Z`);
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  return days >= 2 ? days : null;
}
