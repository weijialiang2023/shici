import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BookOpen, Layers, Loader2, Mic, WifiOff } from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  clearUserStateTables,
  db,
  deleteAllLocalUserData,
  getSettings,
  migrateLegacyV1IfNeeded,
  recordReviewWithUndo,
  revertReview,
  saveSettings,
  toggleFavorite
} from './db/database';
import { findWordById, loadManifest, loadSearchIndex, loadUnitShard } from './lib/vocab';
import {
  DEFAULT_EXAM_MODE,
  getExamModesForBook,
  getPriorityCandidateTuples,
  loadExamExpressionPack,
  rankBookWordsForExamMode,
  resolveExamMode
} from './lib/examModes';
import { loadSecondaryMeaningsMap } from './lib/secondaryMeanings';
import { loadVocabBands } from './lib/vocabEstimator';
import { evaluateWordForGrade, isGradeEnabled, selectGradeOrderedTuples } from './lib/gradeOrder';
import { computeDailyNewLimit, selectDailyReviews, toDateKey } from './lib/srs';
import type { QaDistractorEntry } from './lib/qaStudy';
import { clearAllSavedSessions, clearSavedSession } from './lib/studySession';
import { getSupabase, hasStoredSupabaseSession, isSupabaseConfigured } from './lib/supabase';
import { formatAuthError } from './lib/auth';
import {
  deleteCloudUserDataAndAccount,
  prepareLocalStoreForUser,
  syncWithSupabase,
  type SyncResult
} from './lib/sync';
import { speakWord } from './lib/tts';
import { isWordWenyanQuizEligible } from './lib/wenyanReview';
import type {
  BookMeta,
  GradeLevel,
  ReviewEventRecord,
  ReviewRating,
  ReviewUndoSnapshot,
  SenseProgressRecord,
  StudyLog,
  ThemePreference,
  UserSettings,
  VocabBookEntry,
  VocabManifest,
  VocabWord,
  WordProgress
} from './types/vocab';
import { TodayPage, type QueueItem } from './pages/TodayPage';

const RoleplayPage = lazy(() =>
  import('./pages/RoleplayPage').then((m) => ({ default: m.RoleplayPage }))
);
const LibraryPage = lazy(() =>
  import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage }))
);
const StatsSettingsPage = lazy(() =>
  import('./pages/StatsSettingsPage').then((m) => ({ default: m.StatsSettingsPage }))
);
const QuizSession = lazy(() =>
  import('./components/QuizSession').then((m) => ({ default: m.QuizSession }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const WordDetailModal = lazy(() =>
  import('./components/WordDetailModal').then((m) => ({ default: m.WordDetailModal }))
);

type NavTab = 'today' | 'roleplay' | 'library' | 'stats';

function applyTheme(preference: ThemePreference) {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolved = preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#121417' : '#f6f5f1');
  try {
    localStorage.setItem('shici.theme.v2', preference);
  } catch {
    // ignore storage errors
  }
}

export function App() {
  const [tab, setTab] = useState<NavTab>('today');
  const [manifest, setManifest] = useState<VocabManifest | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [progressList, setProgressList] = useState<WordProgress[]>([]);
  const [vocabBookList, setVocabBookList] = useState<VocabBookEntry[]>([]);
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [senseProgressList, setSenseProgressList] = useState<SenseProgressRecord[]>([]);
  const [reviewEvents, setReviewEvents] = useState<ReviewEventRecord[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [qaMeaningPool, setQaMeaningPool] = useState<QaDistractorEntry[]>([]);
  const [deferredDueCount, setDeferredDueCount] = useState(0);
  const [newCountThrottled, setNewCountThrottled] = useState(false);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [appNotice, setAppNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [studyingInToday, setStudyingInToday] = useState(false);
  const [inActiveRoleplay, setInActiveRoleplay] = useState(false);
  const [roleplayFromStudy, setRoleplayFromStudy] = useState(false);
  const [roleplaySeedWords, setRoleplaySeedWords] = useState<string[]>([]);
  const [detailWord, setDetailWord] = useState<VocabWord | null>(null);
  const [quizSession, setQuizSession] = useState<{
    items: QueueItem[];
    title: string;
    distractorPool: string[];
  } | null>(null);

  // Supabase Auth & Sync state
  const [authOpen, setAuthOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const syncingRef = useRef(false);
  const pendingSyncUidRef = useRef<string | null>(null);

  const progressMap = useMemo(() => {
    const m = new Map<string, WordProgress>();
    for (const p of progressList) m.set(p.wordId, p);
    return m;
  }, [progressList]);

  const vocabBookMap = useMemo(() => {
    const m = new Map<string, VocabBookEntry>();
    for (const v of vocabBookList) m.set(v.wordId, v);
    return m;
  }, [vocabBookList]);

  const favoriteIds = useMemo(() => {
    const s = new Set<string>();
    for (const v of vocabBookList) if (v.isFavorite) s.add(v.wordId);
    return s;
  }, [vocabBookList]);

  const activeBook: BookMeta | null = useMemo(() => {
    if (!manifest) return null;
    return manifest.books.find((b) => b.id === settings.activeBookId) ?? manifest.books[0] ?? null;
  }, [manifest, settings.activeBookId]);

  const examModes = useMemo(
    () => (activeBook ? getExamModesForBook(activeBook) : [DEFAULT_EXAM_MODE]),
    [activeBook]
  );

  const activeExamMode = useMemo(
    () => (activeBook ? resolveExamMode(activeBook, settings.activeExamMode) : DEFAULT_EXAM_MODE),
    [activeBook, settings.activeExamMode]
  );

  const refreshLocalState = useCallback(async () => {
    const [p, v, l, s, senses, events] = await Promise.all([
      db.wordProgress.toArray(),
      db.vocabBook.toArray(),
      db.studyLogs.toArray(),
      getSettings(),
      db.senseProgress.toArray(),
      db.reviewEvents.toArray()
    ]);
    setProgressList(p);
    setVocabBookList(v);
    setLogs(l);
    setSettings(s);
    setSenseProgressList(senses);
    setReviewEvents(events);
    applyTheme(s.theme);
    return { p, v, l, s };
  }, []);

  const triggerSync = useCallback(
    async (uid: string | null = userId) => {
      if (!isSupabaseConfigured || !uid) return;
      if (syncingRef.current) {
        pendingSyncUidRef.current = uid;
        return;
      }
      const client = await getSupabase();
      if (!client) return;
      syncingRef.current = true;
      setSyncing(true);
      try {
        const res = await syncWithSupabase(client, uid);
        setSyncResult(res);
        if (res.status === 'synced' && res.pulled > 0) {
          await refreshLocalState();
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
        const queuedUid = pendingSyncUidRef.current;
        if (queuedUid) {
          pendingSyncUidRef.current = null;
          void triggerSync(queuedUid);
        }
      }
    },
    [refreshLocalState, userId]
  );

  const scheduleBackgroundSync = useCallback(() => {
    if (!isSupabaseConfigured || !userId) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      void triggerSync(userId);
    }, 1500);
  }, [triggerSync, userId]);

  const bootApp = useCallback(async () => {
    setManifestError(null);
    await migrateLegacyV1IfNeeded();
    const [m] = await Promise.all([
      loadManifest().catch(() => {
        setManifestError('词书目录加载失败，请检查网络或刷新重试。');
        return null;
      }),
      refreshLocalState()
    ]);
    if (m) setManifest(m);
  }, [refreshLocalState]);

  // Initial boot: migrate legacy v1 localStorage if present, load manifest & local Dexie state
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!cancelled) await bootApp();
    })();
    return () => {
      cancelled = true;
    };
  }, [bootApp]);

  // Track online/offline connectivity and automatically resume sync on reconnect (SEC-05)
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (isSupabaseConfigured && userId) {
        scheduleBackgroundSync();
      }
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [scheduleBackgroundSync, userId]);

  // Always reset scroll position when switching top-level tabs (Freshman UX #9)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab]);

  // Listen to system theme changes when preference is 'system'
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = () => {
      if (settings.theme === 'system') applyTheme('system');
    };
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [settings.theme]);

  // Clean expired/failed Supabase email redirect fragments & surface helpful message
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || (!hash.includes('error_code=') && !hash.includes('error='))) return;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const code = params.get('error_code') || '';
    const desc = params.get('error_description') || '';
    if (code || desc) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      setSyncResult({
        status: 'error',
        pushed: 0,
        pulled: 0,
        syncedAt: null,
        error: formatAuthError(`${code} ${desc}`)
      });
      setTab('stats');
      setAuthOpen(true);
    }
  }, []);

  // Supabase auth session listener (lazy-loaded only if configured & active session or auth modal opened)
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    if (!hasStoredSupabaseSession() && !authOpen) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void getSupabase().then((client) => {
      if (!active || !client) return;
      void client.auth.getSession().then(({ data }) => {
        if (!active) return;
        const user = data.session?.user;
        if (user) {
          setUserId(user.id);
          setUserEmail(user.email ?? null);
          void prepareLocalStoreForUser(user.id).then(async (action) => {
            if (action === 'switched_account') await refreshLocalState();
            await triggerSync(user.id);
            const { syncRoleplayApiConfigFromCloud } = await import('./lib/roleplayConfig');
            await syncRoleplayApiConfigFromCloud(client, user.id);
          });
        }
      });
      const { data: sub } = client.auth.onAuthStateChange((event, session) => {
        const user = session?.user ?? null;
        setUserId(user?.id ?? null);
        setUserEmail(user?.email ?? null);
        if (event === 'SIGNED_IN' && user) {
          void prepareLocalStoreForUser(user.id).then(async (action) => {
            if (action === 'switched_account') await refreshLocalState();
            await triggerSync(user.id);
            const { syncRoleplayApiConfigFromCloud } = await import('./lib/roleplayConfig');
            await syncRoleplayApiConfigFromCloud(client, user.id);
          });
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [authOpen, triggerSync]);

  // Build today's study queue lazily (loads only needed unit shards into Dexie!)
  const buildTodayQueue = useCallback(
    async (
      book: BookMeta,
      currentProgress: WordProgress[],
      goal: number,
      reviewCap: number,
      examModeId: string = 'all',
      extraOnly = false,
      gradeLevel: GradeLevel = 'all'
    ) => {
      setLoadingQueue(true);
      try {
        const now = new Date();
        const mode = resolveExamMode(book, examModeId);
        const gradeActive = isGradeEnabled(gradeLevel);
        const progById = new Map<string, WordProgress>();
        for (const p of currentProgress) progById.set(p.wordId, p);

        const items: QueueItem[] = [];
        const usedIds = new Set<string>();
        const needFullIndex = mode.kind === 'priority' || gradeActive;
        let searchIdx: Awaited<ReturnType<typeof loadSearchIndex>> = [];
        let bookIds = new Set<string>();
        if (needFullIndex) {
          try {
            searchIdx = await loadSearchIndex(book);
            bookIds = new Set(searchIdx.map((tuple) => tuple[0]));
          } catch {
            bookIds = new Set();
          }
        }

        const baseNewCap = extraOnly ? 10 : Math.min(goal, 20);
        let maxNewWords = baseNewCap;
        let targetCount = baseNewCap;
        setNewCountThrottled(false);

        // Expression packs (作文词组句型 / 作文名句)
        if (mode.kind === 'expression' && mode.packKey) {
          const packWords = await loadExamExpressionPack(mode.packKey, book.subject);
          const packById = new Map(packWords.map((w) => [w.id, w]));

          if (!extraOnly) {
            const exprProgress = currentProgress.filter((p) => packById.has(p.wordId));
            const { selected: dueExpr, deferredCount } = selectDailyReviews(exprProgress, reviewCap, now);
            setDeferredDueCount(deferredCount);
            for (const p of dueExpr) {
              const word = packById.get(p.wordId);
              if (word && !usedIds.has(word.id)) {
                usedIds.add(word.id);
                items.push({ word, progress: p, kind: 'review' });
              }
            }
          } else {
            setDeferredDueCount(0);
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

          setQaMeaningPool(
            packWords
              .filter((w) => Boolean(w.meanings[0]))
              .map((w) => ({ word: w.word, meaning: w.meanings[0], pos: w.pos }))
          );
          setQueue(items);
          return;
        }

        const loadedWordById = new Map<string, VocabWord>();

        let secondarySet: Set<string> | undefined;
        const needSecondary =
          (mode.kind === 'priority' && mode.useSecondaryBoost) ||
          (gradeActive && book.subject === 'english' && (gradeLevel === 'g3a' || gradeLevel === 'g3b'));
        if (needSecondary) {
          try {
            const secMap = await loadSecondaryMeaningsMap();
            secondarySet = new Set(Object.keys(secMap));
          } catch {
            secondarySet = undefined;
          }
        }

        let wordBandMap: Record<string, number> | undefined;
        if (gradeActive) {
          try {
            const bands = await loadVocabBands();
            wordBandMap =
              book.subject === 'wenyan' ? bands?.wenyan.wordBand : bands?.english.wordBand;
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
          setDeferredDueCount(deferredCount);

          if (!extraOnly) {
            const throttle = computeDailyNewLimit(
              Math.min(goal, 20),
              dueProgress.length,
              deferredCount,
              reviewCap
            );
            maxNewWords = throttle.targetNewCount;
            targetCount = Math.max(dueProgress.length + maxNewWords, Math.min(goal, 20));
            setNewCountThrottled(throttle.throttled);
          }

          const dueWords: { word: VocabWord; progress: WordProgress; gradeMatch?: boolean }[] = [];
          for (const p of dueProgress) {
            const word = await findWordById(book, p.wordId);
            if (word) {
              loadedWordById.set(word.id, word);
              const gradeMatch = gradeActive
                ? evaluateWordForGrade({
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

        // 2. Fill remaining slots with unseen words (respecting backlog throttling maxNewWords):
        //    - If a grade/semester is selected, mix ~1:1 (selected grade : rest of book)
        //    - Otherwise follow exam-mode priority or default book order
        if (gradeActive && items.length < targetCount && newAdded < maxNewWords && searchIdx.length > 0) {
          const unseenTuples = searchIdx.filter(([id]) => !usedIds.has(id) && !progById.has(id));
          let examPriorityBonus: Map<string, number> | undefined;
          if (mode.kind === 'priority') {
            const rankedExam = getPriorityCandidateTuples(searchIdx, mode, secondarySet);
            examPriorityBonus = new Map<string, number>();
            rankedExam.slice(0, 120).forEach(([id], idx) => {
              examPriorityBonus!.set(id, Math.max(4, 24 - Math.floor(idx / 6)));
            });
          }

          const selected = selectGradeOrderedTuples({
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
            const shard = await loadUnitShard(book, uid);
            for (const w of shard.words) {
              loadedWordById.set(w.id, w);
            }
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
            const shard = await loadUnitShard(book, uid);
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
          const shard = await loadUnitShard(book, u.id);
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

        if (searchIdx.length > 0) {
          const richPool: QaDistractorEntry[] = [];
          for (const [id, wordText, , meaning] of searchIdx) {
            const loaded = loadedWordById.get(id);
            if (meaning) {
              richPool.push({ word: wordText, meaning, pos: loaded?.pos });
            }
            if (loaded && loaded.coreMeanings[1] && loaded.coreMeanings[1] !== meaning) {
              richPool.push({
                word: loaded.word,
                meaning: loaded.coreMeanings[1],
                pos: loaded.pos
              });
            }
          }
          setQaMeaningPool(richPool);
        } else {
          const poolWords = loadedWordById.size > 0 ? Array.from(loadedWordById.values()) : items.map((it) => it.word);
          setQaMeaningPool(
            poolWords
              .filter((w) => Boolean(w.coreMeanings[0] || w.meanings[0]))
              .map((w) => ({
                word: w.word,
                meaning: w.coreMeanings[0] || w.meanings[0],
                pos: w.pos
              }))
          );
        }

        setQueue(items);
      } finally {
        setLoadingQueue(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeBook) return;
    void buildTodayQueue(
      activeBook,
      progressList,
      settings.dailyGoal,
      settings.dailyReviewCap,
      settings.activeExamMode ?? 'all',
      false,
      settings.gradeLevel ?? 'all'
    );
    // Rebuild queue when switching book, exam mode, grade, goal, or daily review cap
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeBook?.id,
    settings.activeExamMode,
    settings.gradeLevel,
    settings.dailyGoal,
    settings.dailyReviewCap
  ]);

  const todayDone = useMemo(() => {
    const todayLog = logs.find((l) => l.dateKey === toDateKey());
    return todayLog ? todayLog.learnedCount + todayLog.reviewedCount : 0;
  }, [logs]);

  async function handleUpdateSettings(patch: Partial<UserSettings>) {
    if (patch.gradeLevel !== undefined && patch.gradeLevel !== settings.gradeLevel && activeBook) {
      clearSavedSession(activeBook.id, settings.activeExamMode ?? 'all');
    }
    const next = await saveSettings(patch);
    setSettings(next);
    applyTheme(next.theme);
  }

  async function handleSwitchBook(bookId: string) {
    await handleUpdateSettings({ activeBookId: bookId, activeExamMode: 'all' });
  }

  async function handleSwitchExamMode(modeId: string) {
    await handleUpdateSettings({ activeExamMode: modeId });
  }

  async function handleRate(
    wordId: string,
    rating: ReviewRating,
    seconds: number,
    senseTarget?: { senseIndex: number; meaning: string }
  ): Promise<{ progress: WordProgress; undo: ReviewUndoSnapshot } | null> {
    if (!activeBook) return null;
    const res = await recordReviewWithUndo(wordId, activeBook.id, rating, seconds, db, new Date(), senseTarget);
    await refreshLocalState();
    scheduleBackgroundSync();
    return res;
  }

  async function handleRevertRate(undo: ReviewUndoSnapshot) {
    await revertReview(undo);
    await refreshLocalState();
    scheduleBackgroundSync();
  }

  async function handleQuizRate(wordId: string, rating: ReviewRating, seconds: number) {
    await handleRate(wordId, rating, seconds);
  }

  async function handleToggleFavorite(wordId: string) {
    if (!activeBook) return;
    await toggleFavorite(wordId, activeBook.id);
    await refreshLocalState();
    scheduleBackgroundSync();
  }

  async function handleAuthSuccess() {
    const client = await getSupabase();
    if (!client) return;
    const { data } = await client.auth.getUser();
    const uid = data.user?.id ?? null;
    setUserId(uid);
    setUserEmail(data.user?.email ?? null);
    if (!uid) return;
    // Account isolation guard (SEC-01): merge ONLY genuine guest rows; wipe if switching accounts
    const action = await prepareLocalStoreForUser(uid);
    if (action === 'switched_account') {
      clearAllSavedSessions();
      try {
        const { clearRoleplayApiConfig } = await import('./lib/roleplayConfig');
        clearRoleplayApiConfig();
      } catch {
        // ignore
      }
      await refreshLocalState();
    }
    await triggerSync(uid);
    try {
      const { syncRoleplayApiConfigFromCloud } = await import('./lib/roleplayConfig');
      await syncRoleplayApiConfigFromCloud(client, uid);
    } catch {
      // ignore
    }
  }

  async function handleSignOut() {
    const client = await getSupabase();
    if (!client) return;
    // Flush any remaining dirty changes & roleplay API config before signing out if online
    if (userId && isOnline) {
      try {
        await syncWithSupabase(client, userId);
      } catch {
        // Proceed with sign-out even if flush fails
      }
      try {
        const { loadRoleplayApiConfig, pushRoleplayApiConfigToCloud } = await import('./lib/roleplayConfig');
        await pushRoleplayApiConfigToCloud(client, userId, loadRoleplayApiConfig());
      } catch {
        // ignore
      }
    }
    await client.auth.signOut();
    // Wipe user-owned local tables & secrets to prevent cross-account leakage on shared devices (SEC-01 & SEC-03)
    await clearUserStateTables();
    clearAllSavedSessions();
    try {
      const { clearRoleplayApiConfig } = await import('./lib/roleplayConfig');
      clearRoleplayApiConfig();
    } catch {
      // ignore
    }
    setUserId(null);
    setUserEmail(null);
    setSyncResult(null);
    const latest = await refreshLocalState();
    if (activeBook) {
      await buildTodayQueue(
        activeBook,
        latest.p,
        latest.s.dailyGoal,
        latest.s.dailyReviewCap,
        latest.s.activeExamMode ?? 'all',
        false,
        latest.s.gradeLevel ?? 'all'
      );
    }
  }

  function handleStudySingle(word: VocabWord) {
    if (activeBook) {
      clearSavedSession(activeBook.id, settings.activeExamMode ?? 'all');
    }
    setQuizSession(null);
    setQueue((prev) => {
      const filtered = prev.filter((item) => item.word.id !== word.id);
      return [{ word, progress: progressMap.get(word.id) ?? null, kind: progressMap.has(word.id) ? 'review' : 'new' }, ...filtered];
    });
    setTab('today');
  }

  async function handleStartQuizFromQueue(items: QueueItem[], title: string) {
    if (!activeBook) return;
    setAppNotice(null);
    const eligibleItems =
      activeBook.subject === 'wenyan'
        ? items.filter((it) => isWordWenyanQuizEligible(it.word))
        : items;

    if (eligibleItems.length === 0) {
      setAppNotice('当前所选文言词条均处于「待审核」状态，暂不计入测验；你可以继续翻卡浏览，或切换至「文言精讲 120」核心词书测验。');
      return;
    }
    if (eligibleItems.length < items.length) {
      setAppNotice(`已自动跳过 ${items.length - eligibleItems.length} 个「待审核」文言词条，仅对已审核义项计分测验。`);
    }

    let distractorPool: string[] = [];
    if (activeBook.subject === 'wenyan') {
      try {
        const idx = await loadSearchIndex(activeBook);
        distractorPool = idx.map((tuple) => tuple[3]).filter(Boolean);
      } catch {
        distractorPool = eligibleItems.flatMap((it) => it.word.meanings);
      }
    }
    setQuizSession({ items: eligibleItems, title, distractorPool });
  }

  async function handleStartQuizFromWords(words: VocabWord[], title: string) {
    const items: QueueItem[] = words.map((word) => ({
      word,
      progress: progressMap.get(word.id) ?? null,
      kind: progressMap.has(word.id) ? 'review' : 'new'
    }));
    await handleStartQuizFromQueue(items, title);
  }

  const roleplayChallengeWords = useMemo(() => {
    const picked: string[] = [];
    const addWord = (raw: string | undefined) => {
      if (!raw) return;
      const w = raw.trim();
      if (/^[a-zA-Z]{4,16}$/.test(w) && !picked.includes(w)) picked.push(w);
    };

    // 1. Prioritize words from the just-completed study round
    for (const w of roleplaySeedWords) {
      addWord(w);
      if (picked.length >= 4) return picked;
    }

    // 2. Prioritize mistake / recently reviewed English words in local progress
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
      if (picked.length >= 4) return picked;
    }

    // 3. Fall back to today's English queue
    for (const item of queue) {
      if (item.word.subject === 'english') addWord(item.word.word);
      if (picked.length >= 4) break;
    }
    return picked;
  }, [progressList, queue, roleplaySeedWords, vocabBookMap]);

  const daysSinceLastStudy = useMemo(() => {
    const todayKey = toDateKey(new Date());
    const pastKeys = logs
      .filter((l) => l.dateKey < todayKey && l.learnedCount + l.reviewedCount > 0)
      .map((l) => l.dateKey)
      .sort();
    const lastKey = pastKeys[pastKeys.length - 1];
    if (!lastKey) return null;
    const diffMs = Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${lastKey}T00:00:00Z`);
    const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    return days >= 2 ? days : null;
  }, [logs]);

  const navItems: { id: NavTab; label: string; mobileLabel: string; icon: typeof Layers }[] = [
    { id: 'today', label: '今日背词', mobileLabel: '背词', icon: Layers },
    { id: 'roleplay', label: '情景口语', mobileLabel: '口语', icon: Mic },
    { id: 'library', label: '词书与生词本', mobileLabel: '词书', icon: BookOpen },
    { id: 'stats', label: '统计与设置', mobileLabel: '统计', icon: BarChart3 }
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] md:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:flex md:w-56 md:flex-col md:border-r md:border-[var(--line)] md:bg-[var(--surface)] md:px-4 md:py-6">
        <div className="flex items-center gap-2.5 px-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] font-serif-display text-base font-semibold text-[var(--bg)]">
            拾
          </span>
          <div className="text-base font-semibold tracking-tight text-[var(--ink)]">拾词</div>
        </div>

        <nav className="mt-8 flex-1 space-y-1" aria-label="主导航">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setQuizSession(null);
                  setRoleplayFromStudy(false);
                  setTab(item.id);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.985] ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)]">
          <div className="flex items-center justify-between px-2">
            <span>今日进度</span>
            <span className="font-medium text-[var(--ink)] tabular-nums">
              {todayDone} / {settings.dailyGoal}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg)]/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--ink)] font-serif-display text-sm font-semibold text-[var(--bg)]">
            拾
          </span>
          <span className="text-sm font-semibold text-[var(--ink)]">拾词</span>
        </div>
        <span className="text-xs text-[var(--muted)] tabular-nums">
          今日 {todayDone} / {settings.dailyGoal} 词
        </span>
      </header>

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 md:ml-56 md:pb-12 md:pt-10">
        {!isOnline && (
          <div
            role="status"
            className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--ink-soft)]"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[var(--amber)]" aria-hidden="true" />
            <span>离线模式 · 已缓存词书与背词记录均可正常使用，联网后自动同步</span>
          </div>
        )}

        {syncResult?.status === 'error' && userId && syncResult.error && (
          <div
            role="alert"
            className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2 text-xs text-[var(--warn)]"
          >
            <span>云同步失败：{syncResult.error}（本地记录已安全保存）</span>
            <button
              type="button"
              onClick={() => void triggerSync(userId)}
              className="shrink-0 font-medium underline"
            >
              重试
            </button>
          </div>
        )}

        {appNotice && (
          <div
            role="status"
            className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2 text-xs text-[var(--amber)]"
          >
            <span>{appNotice}</span>
            <button
              type="button"
              onClick={() => setAppNotice(null)}
              className="shrink-0 font-medium underline"
            >
              知道了
            </button>
          </div>
        )}

        <Suspense
          fallback={
            <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
                <span>正在加载页面…</span>
              </div>
            </div>
          }
        >
        {quizSession ? (
          <QuizSession
            items={quizSession.items}
            distractorPool={quizSession.distractorPool}
            title={quizSession.title}
            settings={settings}
            favoriteIds={favoriteIds}
            onRate={handleQuizRate}
            onToggleFavorite={handleToggleFavorite}
            onExit={() => setQuizSession(null)}
          />
        ) : (
          <>
            {!activeBook && tab !== 'stats' && tab !== 'roleplay' && (
              <div
                role="status"
                aria-live="polite"
                className="mx-auto max-w-3xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 shadow-[var(--shadow-card)] sm:p-10"
              >
                {manifestError ? (
                  <div className="space-y-3">
                    <p className="text-sm text-[var(--warn)]">{manifestError}</p>
                    <button
                      type="button"
                      onClick={() => void bootApp()}
                      className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)]"
                    >
                      重试加载词书
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
                    <span>正在加载词书…</span>
                  </div>
                )}
              </div>
            )}

            {activeBook && tab === 'today' && (
              <TodayPage
                activeBook={activeBook}
                books={manifest?.books ?? []}
                examModes={examModes}
                activeExamMode={activeExamMode}
                settings={settings}
                queue={queue}
                qaMeaningPool={qaMeaningPool}
                senseProgressList={senseProgressList}
                deferredDueCount={deferredDueCount}
                newCountThrottled={newCountThrottled}
                daysSinceLastStudy={daysSinceLastStudy}
                todayDone={todayDone}
                favoriteIds={favoriteIds}
                loading={loadingQueue}
                onSwitchBook={(id) => void handleSwitchBook(id)}
                onSwitchExamMode={(modeId) => void handleSwitchExamMode(modeId)}
                onSwitchStudyMode={(mode) => void handleUpdateSettings({ studyMode: mode })}
                onSwitchGrade={(grade) => void handleUpdateSettings({ gradeLevel: grade })}
                onOpenLibrary={() => setTab('library')}
                onStudyingChange={setStudyingInToday}
                onRate={handleRate}
                onRevertRate={handleRevertRate}
                onToggleFavorite={handleToggleFavorite}
                onLoadMoreNew={async () => {
                  const latest = await refreshLocalState();
                  await buildTodayQueue(
                    activeBook,
                    latest.p,
                    settings.dailyGoal,
                    settings.dailyReviewCap,
                    settings.activeExamMode ?? 'all',
                    true,
                    settings.gradeLevel ?? 'all'
                  );
                }}
                onSessionComplete={async () => {
                  const latest = await refreshLocalState();
                  await buildTodayQueue(
                    activeBook,
                    latest.p,
                    settings.dailyGoal,
                    settings.dailyReviewCap,
                    settings.activeExamMode ?? 'all',
                    false,
                    settings.gradeLevel ?? 'all'
                  );
                }}
                onStartQuiz={(items, title) => void handleStartQuizFromQueue(items, title)}
                onOpenRoleplay={(words) => {
                  setRoleplaySeedWords(words.map((w) => w.word));
                  setRoleplayFromStudy(true);
                  setStudyingInToday(false);
                  setTab('roleplay');
                }}
              />
            )}

            {tab === 'roleplay' && (
              <RoleplayPage
                challengeWords={roleplayChallengeWords}
                preferVocabBonus={roleplayFromStudy}
                onActiveSessionChange={setInActiveRoleplay}
                onBackToStudy={() => {
                  setRoleplayFromStudy(false);
                  setTab('today');
                }}
              />
            )}

            {activeBook && tab === 'library' && (
              <LibraryPage
                books={manifest?.books ?? []}
                activeBook={activeBook}
                progressMap={progressMap}
                vocabBookMap={vocabBookMap}
                onSwitchBook={(id) => void handleSwitchBook(id)}
                onGoToToday={() => setTab('today')}
                onToggleFavorite={handleToggleFavorite}
                onOpenWord={setDetailWord}
                onStartQuiz={(words, title) => void handleStartQuizFromWords(words, title)}
              />
            )}

            {tab === 'stats' && (
              <StatsSettingsPage
                settings={settings}
                logs={logs}
                progressList={progressList}
                reviewEvents={reviewEvents}
                userEmail={userEmail}
                syncResult={syncResult}
                syncing={syncing}
                onUpdateSettings={handleUpdateSettings}
                onOpenAuth={() => setAuthOpen(true)}
                onSignOut={handleSignOut}
                onManualSync={() => triggerSync(userId)}
                onDataImported={async () => {
                  clearAllSavedSessions();
                  const latest = await refreshLocalState();
                  if (activeBook) {
                    await buildTodayQueue(
                      activeBook,
                      latest.p,
                      latest.s.dailyGoal,
                      latest.s.dailyReviewCap,
                      latest.s.activeExamMode ?? 'all',
                      false,
                      latest.s.gradeLevel ?? 'all'
                    );
                  }
                }}
                onClearLocalData={async () => {
                  await deleteAllLocalUserData();
                  clearAllSavedSessions();
                  const latest = await refreshLocalState();
                  if (activeBook) {
                    await buildTodayQueue(
                      activeBook,
                      latest.p,
                      latest.s.dailyGoal,
                      latest.s.dailyReviewCap,
                      latest.s.activeExamMode ?? 'all',
                      false,
                      latest.s.gradeLevel ?? 'all'
                    );
                  }
                }}
                onDeleteAccount={async () => {
                  const client = await getSupabase();
                  const res = await deleteCloudUserDataAndAccount(client, userId);
                  if (client) {
                    try {
                      await client.auth.signOut();
                    } catch {
                      // ignore
                    }
                  }
                  await deleteAllLocalUserData();
                  clearAllSavedSessions();
                  setUserId(null);
                  setUserEmail(null);
                  setSyncResult(null);
                  const latest = await refreshLocalState();
                  if (activeBook) {
                    await buildTodayQueue(
                      activeBook,
                      latest.p,
                      latest.s.dailyGoal,
                      latest.s.dailyReviewCap,
                      latest.s.activeExamMode ?? 'all',
                      false,
                      latest.s.gradeLevel ?? 'all'
                    );
                  }
                  return res.error ?? null;
                }}
              />
            )}
          </>
        )}
        </Suspense>
      </main>

      {/* Mobile Bottom 4-Tab Navigation (hidden while actively studying or chatting in a roleplay room) */}
      {!(tab === 'today' && studyingInToday) && !(tab === 'roleplay' && inActiveRoleplay) && (
      <nav
        aria-label="移动端导航"
        className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/95 p-1 shadow-[var(--shadow-card)] backdrop-blur md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setQuizSession(null);
                setTab(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-medium transition-[transform,background-color,color] duration-150 ease-out active:scale-95 ${
                active
                  ? 'bg-[var(--raised)] text-[var(--ink)]'
                  : 'text-[var(--muted)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
      )}

      <Suspense fallback={null}>
        {authOpen && (
          <AuthModal
            open={authOpen}
            onClose={() => setAuthOpen(false)}
            onSuccess={() => void handleAuthSuccess()}
          />
        )}

        {detailWord && (
          <WordDetailModal
            word={detailWord}
            isFavorite={favoriteIds.has(detailWord.id)}
            onClose={() => setDetailWord(null)}
            onSpeak={(text) => speakWord(text, { gender: settings.voiceGender, rate: settings.voiceRate })}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onStudySingle={handleStudySingle}
          />
        )}
      </Suspense>
    </div>
  );
}
export default App;
