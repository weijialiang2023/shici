import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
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
import { loadManifest, loadSearchIndex } from './lib/vocab';
import { DEFAULT_EXAM_MODE, getExamModesForBook, resolveExamMode } from './lib/examModes';
import {
  buildTodayQueueData,
  computeDaysSinceLastStudy,
  pickRoleplayChallengeWords,
  type QueueItem
} from './lib/queueBuilder';
import { toDateKey } from './lib/srs';
import type { QaDistractorEntry } from './lib/qaStudy';
import { clearAllSavedSessions, clearSavedSession } from './lib/studySession';
import { getSupabase, hasStoredSupabaseSession, isSupabaseConfigured } from './lib/supabase';
import {
  clearCachedMembership,
  DEFAULT_FREE_MEMBERSHIP,
  fetchMembershipStatus,
  loadCachedMembership,
  MEMBERSHIP_UPDATED_EVENT,
  type MembershipStatus
} from './lib/membership';
import { applyTheme } from './lib/theme';
import { trackProductEvent } from './lib/telemetry';
import { speakWord } from './lib/tts';
import { isWordWenyanQuizEligible } from './lib/wenyanReview';
import type { SyncResult } from './lib/sync';
import type {
  BookMeta,
  GradeLevel,
  ReviewEventRecord,
  ReviewRating,
  ReviewUndoSnapshot,
  SenseProgressRecord,
  StudyLog,
  UserSettings,
  VocabBookEntry,
  VocabManifest,
  VocabWord,
  WordProgress
} from './types/vocab';
import { AppShell, type NavTab } from './components/AppShell';
import { TodayPage } from './pages/TodayPage';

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
const MembershipModal = lazy(() =>
  import('./components/MembershipModal').then((m) => ({ default: m.MembershipModal }))
);
const StudyReportModal = lazy(() =>
  import('./components/StudyReportModal').then((m) => ({ default: m.StudyReportModal }))
);

export interface AppProps {
  onBackToLanding?: () => void;
}

export function App({ onBackToLanding }: AppProps = {}) {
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
  const [queueError, setQueueError] = useState<string | null>(null);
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
    distractorPool: QaDistractorEntry[];
    secondaryKeySet: Set<string>;
    priorityWordSet: Set<string>;
  } | null>(null);

  // Supabase Auth, Sync & Commercial Membership state
  const [authOpen, setAuthOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [proHighlightReason, setProHighlightReason] = useState<string | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [membership, setMembership] = useState<MembershipStatus>(() => loadCachedMembership());
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const syncingRef = useRef(false);
  const pendingSyncUidRef = useRef<string | null>(null);

  const openProModal = useCallback((reason?: string) => {
    trackProductEvent('pro_modal_open', { hasReason: Boolean(reason) });
    setProHighlightReason(reason ?? null);
    setProModalOpen(true);
  }, []);

  useEffect(() => {
    const onMembershipUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<MembershipStatus>).detail;
      setMembership(detail ?? loadCachedMembership());
    };
    window.addEventListener(MEMBERSHIP_UPDATED_EVENT, onMembershipUpdated);
    return () => {
      window.removeEventListener(MEMBERSHIP_UPDATED_EVENT, onMembershipUpdated);
    };
  }, []);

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

  const mistakeWordIds = useMemo(() => {
    const s = new Set<string>();
    for (const v of vocabBookList) if (v.isMistake) s.add(v.wordId);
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
        const { syncWithSupabase } = await import('./lib/sync');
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

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!cancelled) await bootApp();
    })();
    return () => {
      cancelled = true;
    };
  }, [bootApp]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (isSupabaseConfigured && userId) scheduleBackgroundSync();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [scheduleBackgroundSync, userId]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [tab]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = () => {
      if (settings.theme === 'system') applyTheme('system');
    };
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, [settings.theme]);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || (!hash.includes('error_code=') && !hash.includes('error='))) return;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const code = params.get('error_code') || '';
    const desc = params.get('error_description') || '';
    if (code || desc) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      void import('./lib/auth').then(({ formatAuthError }) => {
        setSyncResult({
          status: 'error',
          pushed: 0,
          pulled: 0,
          syncedAt: null,
          error: formatAuthError(`${code} ${desc}`)
        });
      });
      setTab('stats');
      setAuthOpen(true);
    }
  }, []);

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
          void import('./lib/sync').then(({ prepareLocalStoreForUser }) =>
            prepareLocalStoreForUser(user.id).then(async (action) => {
              if (action === 'switched_account') await refreshLocalState();
              await triggerSync(user.id);
              const nextMembership = await fetchMembershipStatus(client);
              if (active) setMembership(nextMembership);
            })
          );
        }
      });
      const { data: sub } = client.auth.onAuthStateChange((event, session) => {
        const user = session?.user ?? null;
        setUserId(user?.id ?? null);
        setUserEmail(user?.email ?? null);
        if (event === 'SIGNED_IN' && user) {
          void import('./lib/sync').then(({ prepareLocalStoreForUser }) =>
            prepareLocalStoreForUser(user.id).then(async (action) => {
              if (action === 'switched_account') await refreshLocalState();
              await triggerSync(user.id);
              const nextMembership = await fetchMembershipStatus(client);
              if (active) setMembership(nextMembership);
            })
          );
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [authOpen, refreshLocalState, triggerSync]);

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
      setQueueError(null);
      try {
        const result = await buildTodayQueueData({
          book,
          currentProgress,
          goal,
          reviewCap,
          examModeId,
          extraOnly,
          gradeLevel
        });
        setQueue(result.items);
        setQaMeaningPool(result.qaMeaningPool);
        setDeferredDueCount(result.deferredDueCount);
        setNewCountThrottled(result.newCountThrottled);
      } catch (err) {
        const msg = err instanceof Error && err.name === 'AbortError'
          ? '加载词书分片超时，请检查网络后重试。'
          : '词书分片加载失败，请检查网络或稍后重试。';
        setQueueError(msg);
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

  // Silent best-effort prefetch of active book's search index + first 3 units for instant offline resilience
  useEffect(() => {
    if (!activeBook) return;
    const timer = window.setTimeout(() => {
      void import('./lib/offlinePacks').then(({ prefetchActiveBookEssentials }) =>
        prefetchActiveBookEssentials(activeBook)
      );
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [activeBook?.id]);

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
    const { prepareLocalStoreForUser } = await import('./lib/sync');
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
    const nextMembership = await fetchMembershipStatus(client);
    setMembership(nextMembership);
  }

  async function handleSignOut() {
    const client = await getSupabase();
    if (!client) return;
    if (userId && isOnline) {
      try {
        const { syncWithSupabase } = await import('./lib/sync');
        await syncWithSupabase(client, userId);
      } catch {
        // Proceed with sign-out even if flush fails
      }
    }
    await client.auth.signOut();
    await clearUserStateTables();
    clearAllSavedSessions();
    clearCachedMembership();
    setMembership(DEFAULT_FREE_MEMBERSHIP);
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
      return [
        { word, progress: progressMap.get(word.id) ?? null, kind: progressMap.has(word.id) ? 'review' : 'new' },
        ...filtered
      ];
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

    let distractorPool: QaDistractorEntry[] = [];
    let secondaryKeySet = new Set<string>();
    let priorityWordSet = new Set<string>();

    try {
      const idx = await loadSearchIndex(activeBook);
      distractorPool = idx
        .filter((tuple) => Boolean(tuple[3]))
        .map((tuple) => ({ word: tuple[1], meaning: tuple[3] }));
    } catch {
      distractorPool = eligibleItems.flatMap((it) =>
        it.word.meanings.map((meaning) => ({ word: it.word.word, meaning }))
      );
    }

    if (activeBook.subject === 'english') {
      try {
        const [{ loadSecondaryMeaningsMap }, { EXAM_PRIORITY_LISTS }] = await Promise.all([
          import('./lib/secondaryMeanings'),
          import('./lib/examPriorityWords')
        ]);
        const secMap = await loadSecondaryMeaningsMap();
        secondaryKeySet = new Set(Object.keys(secMap).map((k) => k.toLowerCase()));
        const keysByBook: Record<string, (keyof typeof EXAM_PRIORITY_LISTS)[]> = {
          gaokao: ['gaokao_cloze', 'gaokao_reading'],
          zhongkao: ['zhongkao_cloze', 'zhongkao_grammar'],
          cambridge_pet: ['cambridge_pet_reading', 'cambridge_pet_listening'],
          ielts: ['academic_reading_synonyms', 'ielts_listening'],
          toefl: ['academic_reading_synonyms', 'toefl_listening'],
          cet4: ['cet_translation', 'academic_reading_synonyms'],
          cet6: ['cet_translation', 'academic_reading_synonyms']
        };
        const merged = new Set<string>();
        for (const k of keysByBook[activeBook.id] ?? ['gaokao_cloze']) {
          for (const w of EXAM_PRIORITY_LISTS[k] ?? []) merged.add(w.toLowerCase());
        }
        priorityWordSet = merged;
      } catch {
        // non-fatal
      }
    }

    setQuizSession({ items: eligibleItems, title, distractorPool, secondaryKeySet, priorityWordSet });
  }

  async function handleStartQuizFromWords(words: VocabWord[], title: string) {
    const items: QueueItem[] = words.map((word) => ({
      word,
      progress: progressMap.get(word.id) ?? null,
      kind: progressMap.has(word.id) ? 'review' : 'new'
    }));
    await handleStartQuizFromQueue(items, title);
  }

  const roleplayChallengeWords = useMemo(
    () =>
      pickRoleplayChallengeWords({
        seedWords: roleplaySeedWords,
        progressList,
        vocabBookMap,
        queue
      }),
    [progressList, queue, roleplaySeedWords, vocabBookMap]
  );

  const daysSinceLastStudy = useMemo(() => computeDaysSinceLastStudy(logs), [logs]);

  const rebuildActiveQueue = useCallback(
    async (extraOnly = false) => {
      const latest = await refreshLocalState();
      if (!activeBook) return;
      await buildTodayQueue(
        activeBook,
        latest.p,
        latest.s.dailyGoal,
        latest.s.dailyReviewCap,
        latest.s.activeExamMode ?? 'all',
        extraOnly,
        latest.s.gradeLevel ?? 'all'
      );
    },
    [activeBook, buildTodayQueue, refreshLocalState]
  );

  return (
    <AppShell
      tab={tab}
      onSelectTab={(nextTab) => {
        setQuizSession(null);
        if (nextTab !== 'roleplay') setRoleplayFromStudy(false);
        setTab(nextTab);
      }}
      todayDone={todayDone}
      dailyGoal={settings.dailyGoal}
      isOnline={isOnline}
      syncError={syncResult?.status === 'error' && userId ? syncResult.error ?? null : null}
      onRetrySync={() => void triggerSync(userId)}
      appNotice={appNotice}
      onDismissNotice={() => setAppNotice(null)}
      hideMobileNav={(tab === 'today' && studyingInToday) || (tab === 'roleplay' && inActiveRoleplay)}
      membership={membership}
      onOpenProModal={() => openProModal()}
      onBackToLanding={onBackToLanding}
    >
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="mx-auto max-w-3xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 shadow-[var(--shadow-card)]"
          >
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
            mistakeWordIds={mistakeWordIds}
            secondaryKeySet={quizSession.secondaryKeySet}
            priorityWordSet={quizSession.priorityWordSet}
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
                isNewUser={progressList.length === 0 && todayDone === 0}
                favoriteIds={favoriteIds}
                mistakeWordIds={mistakeWordIds}
                loading={loadingQueue}
                queueError={queueError}
                onRetryQueue={() => void rebuildActiveQueue(false)}
                onSwitchBook={(id) => void handleSwitchBook(id)}
                onSwitchExamMode={(modeId) => void handleSwitchExamMode(modeId)}
                onSwitchStudyMode={(mode) => void handleUpdateSettings({ studyMode: mode })}
                onSwitchGrade={(grade) => void handleUpdateSettings({ gradeLevel: grade })}
                onOpenLibrary={() => setTab('library')}
                onStudyingChange={setStudyingInToday}
                onRate={handleRate}
                onRevertRate={handleRevertRate}
                onToggleFavorite={handleToggleFavorite}
                onLoadMoreNew={() => rebuildActiveQueue(true)}
                onSessionComplete={() => rebuildActiveQueue(false)}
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
                membership={membership}
                userEmail={userEmail}
                onOpenProModal={openProModal}
                onOpenAuth={() => setAuthOpen(true)}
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
                books={manifest?.books ?? []}
                settings={settings}
                logs={logs}
                progressList={progressList}
                reviewEvents={reviewEvents}
                userEmail={userEmail}
                membership={membership}
                syncResult={syncResult}
                syncing={syncing}
                onUpdateSettings={handleUpdateSettings}
                onOpenAuth={() => setAuthOpen(true)}
                onOpenProModal={openProModal}
                onOpenReportModal={() => setReportModalOpen(true)}
                onSignOut={handleSignOut}
                onManualSync={() => triggerSync(userId)}
                onDataImported={async () => {
                  clearAllSavedSessions();
                  await rebuildActiveQueue(false);
                }}
                onClearLocalData={async () => {
                  await deleteAllLocalUserData();
                  clearAllSavedSessions();
                  await rebuildActiveQueue(false);
                }}
                onDeleteAccount={async () => {
                  const client = await getSupabase();
                  const { deleteCloudUserDataAndAccount } = await import('./lib/sync');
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
                  clearCachedMembership();
                  setMembership(DEFAULT_FREE_MEMBERSHIP);
                  setUserId(null);
                  setUserEmail(null);
                  setSyncResult(null);
                  await rebuildActiveQueue(false);
                  return res.error ?? null;
                }}
              />
            )}
          </>
        )}
      </Suspense>

      <Suspense fallback={null}>
        {authOpen && (
          <AuthModal
            open={authOpen}
            onClose={() => setAuthOpen(false)}
            onSuccess={() => void handleAuthSuccess()}
          />
        )}

        {proModalOpen && (
          <MembershipModal
            open={proModalOpen}
            membership={membership}
            userId={userId}
            userEmail={userEmail}
            highlightReason={proHighlightReason}
            onClose={() => setProModalOpen(false)}
            onOpenAuth={() => {
              setProModalOpen(false);
              setAuthOpen(true);
            }}
            onMembershipChange={(next) => setMembership(next)}
          />
        )}

        {reportModalOpen && (
          <StudyReportModal
            open={reportModalOpen}
            isPro={membership.isPro}
            books={manifest?.books ?? []}
            activeBookId={activeBook?.id ?? settings.activeBookId}
            progressList={progressList}
            reviewEvents={reviewEvents}
            logs={logs}
            onClose={() => setReportModalOpen(false)}
            onOpenPro={(reason) => {
              setReportModalOpen(false);
              openProModal(reason);
            }}
          />
        )}

        {detailWord && (
          <WordDetailModal
            word={detailWord}
            isFavorite={favoriteIds.has(detailWord.id)}
            onClose={() => setDetailWord(null)}
            onSpeak={(text) =>
              speakWord(text, { gender: settings.voiceGender, rate: settings.voiceRate })
            }
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onStudySingle={handleStudySingle}
          />
        )}
      </Suspense>
    </AppShell>
  );
}

export default App;
