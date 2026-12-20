import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Loader2, RotateCcw } from 'lucide-react';
import type {
  BookMeta,
  ExamModeDefinition,
  GradeLevel,
  ReviewRating,
  StudyMode,
  UserSettings,
  VocabWord,
  WordProgress
} from '../types/vocab';
import { previewIntervals } from '../lib/srs';
import { buildQaOptions, evaluateQaOutcome, type QaDistractorInput } from '../lib/qaStudy';
import { getGradeOption, GRADE_OPTIONS, isGradeEnabled } from '../lib/gradeOrder';
import {
  clearSavedSession,
  computeResumeIndex,
  loadSavedSession,
  saveStudySession,
  type SavedStudySession
} from '../lib/studySession';
import { speakWord } from '../lib/tts';
import { EnglishCard } from '../components/EnglishCard';
import { WenyanCard } from '../components/WenyanCard';
import { QaStudyCard } from '../components/QaStudyCard';

export interface QueueItem {
  word: VocabWord;
  progress: WordProgress | null;
  kind: 'review' | 'new';
  gradeMatch?: boolean;
}

interface TodayPageProps {
  activeBook: BookMeta;
  books: BookMeta[];
  examModes: ExamModeDefinition[];
  activeExamMode: ExamModeDefinition;
  settings: UserSettings;
  queue: QueueItem[];
  qaMeaningPool: QaDistractorInput[];
  dueCount: number;
  deferredDueCount: number;
  todayDone: number;
  favoriteIds: Set<string>;
  loading: boolean;
  onSwitchBook: (bookId: string) => void;
  onSwitchExamMode: (modeId: string) => void;
  onSwitchStudyMode: (mode: StudyMode) => void;
  onSwitchGrade: (grade: GradeLevel) => void;
  onOpenLibrary: () => void;
  onRate: (wordId: string, rating: ReviewRating, seconds: number) => Promise<void>;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onLoadMoreNew: () => Promise<void>;
  onSessionComplete?: () => Promise<void>;
  onStartQuiz: (items: QueueItem[], title: string) => void;
}

const RATING_META: { grade: ReviewRating; label: string; key: string; tone: string }[] = [
  { grade: 1, label: '不认识', key: '1', tone: 'hover:border-[var(--warn)]' },
  { grade: 2, label: '模糊', key: '2', tone: 'hover:border-[var(--amber)]' },
  { grade: 3, label: '认识', key: '3', tone: 'hover:border-[var(--accent)]' },
  { grade: 4, label: '很熟', key: '4', tone: 'border-[var(--accent)]/60 hover:border-[var(--accent)]' }
];

export function TodayPage({
  activeBook,
  books,
  examModes,
  activeExamMode,
  settings,
  queue,
  qaMeaningPool,
  dueCount,
  deferredDueCount,
  todayDone,
  favoriteIds,
  loading,
  onSwitchBook,
  onSwitchExamMode,
  onSwitchStudyMode,
  onSwitchGrade,
  onOpenLibrary,
  onRate,
  onToggleFavorite,
  onLoadMoreNew,
  onSessionComplete,
  onStartQuiz
}: TodayPageProps) {
  const [studying, setStudying] = useState(false);
  const [sprintMode, setSprintMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<QueueItem[]>([]);
  const [sessionDone, setSessionDone] = useState(false);
  const [savedSession, setSavedSession] = useState<SavedStudySession | null>(() =>
    loadSavedSession(activeBook.id, activeExamMode.id)
  );
  const [qaSelectedIndices, setQaSelectedIndices] = useState<number[]>([]);
  const [qaAnswered, setQaAnswered] = useState(false);
  const [qaGaveUp, setQaGaveUp] = useState(false);
  const [qaOutcomeKind, setQaOutcomeKind] = useState<'perfect' | 'partial' | 'wrong' | null>(null);
  const [qaVerdict, setQaVerdict] = useState<string | null>(null);
  const [qaNextInterval, setQaNextInterval] = useState<string | null>(null);
  const cardShownAtRef = useRef<number>(Date.now());
  const spokenKeyRef = useRef<string>('');
  const studyMode: StudyMode = settings.studyMode === 'qa' ? 'qa' : 'flashcard';

  const quickBooks = useMemo(() => {
    const defaults = books.filter((b) => ['gaokao', 'curated', 'wenyan'].includes(b.id));
    if (defaults.some((b) => b.id === activeBook.id)) return defaults;
    return [activeBook, ...defaults.slice(0, 2)];
  }, [activeBook, books]);

  const resetQaState = useCallback(() => {
    setQaSelectedIndices([]);
    setQaAnswered(false);
    setQaGaveUp(false);
    setQaOutcomeKind(null);
    setQaVerdict(null);
    setQaNextInterval(null);
  }, []);

  const syncSavedProgress = useCallback(
    (
      nextIndex: number,
      nextItems: QueueItem[],
      nextSprint: boolean,
      currentAlreadyAnswered: boolean
    ) => {
      const resumeIdx = computeResumeIndex(nextIndex, nextItems.length, currentAlreadyAnswered);
      if (resumeIdx === null) {
        if (nextIndex + (currentAlreadyAnswered ? 1 : 0) >= nextItems.length) {
          clearSavedSession(activeBook.id, activeExamMode.id);
          setSavedSession(null);
        }
        return;
      }
      const payload: SavedStudySession = {
        bookId: activeBook.id,
        examModeId: activeExamMode.id,
        sprintMode: nextSprint,
        index: resumeIdx,
        items: nextItems,
        updatedAt: Date.now()
      };
      saveStudySession(payload);
      setSavedSession(payload);
    },
    [activeBook.id, activeExamMode.id]
  );

  // Reset session state and check saved progress if book, exam mode, or grade changes
  useEffect(() => {
    setStudying(false);
    setSprintMode(false);
    setSessionDone(false);
    setIndex(0);
    setRevealed(false);
    resetQaState();
    setSavedSession(loadSavedSession(activeBook.id, activeExamMode.id));
  }, [activeBook.id, activeExamMode.id, settings.gradeLevel, resetQaState]);

  const currentItem = studying && !sessionDone ? sessionQueue[index] ?? null : null;

  const intervals = useMemo(
    () => (currentItem ? previewIntervals(currentItem.progress) : null),
    [currentItem]
  );

  const qaQuestion = useMemo(() => {
    if (!currentItem || studyMode !== 'qa') return null;
    return buildQaOptions(currentItem.word, qaMeaningPool);
    // Keep options fixed for this card position
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem?.word.id, index, qaMeaningPool, studyMode]);

  // Auto-pronounce when a new card appears
  useEffect(() => {
    if (!currentItem || !settings.autoSpeak) return;
    const key = `${index}:${currentItem.word.id}`;
    if (spokenKeyRef.current === key) return;
    spokenKeyRef.current = key;
    speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
  }, [currentItem, index, settings.autoSpeak, settings.voiceGender, settings.voiceRate]);

  const startSession = useCallback(
    (sprint = false) => {
      if (savedSession && (!sprint || savedSession.sprintMode)) {
        setSprintMode(savedSession.sprintMode);
        setSessionQueue(savedSession.items);
        setIndex(savedSession.index);
        setRevealed(false);
        resetQaState();
        setSessionDone(false);
        setStudying(true);
        cardShownAtRef.current = Date.now();
        spokenKeyRef.current = '';
        return;
      }

      if (queue.length === 0) return;
      clearSavedSession(activeBook.id, activeExamMode.id);
      setSavedSession(null);

      const sliced = sprint ? queue.slice(0, 10) : queue.slice();
      setSprintMode(sprint);
      setSessionQueue(sliced);
      setIndex(0);
      setRevealed(false);
      resetQaState();
      setSessionDone(false);
      setStudying(true);
      cardShownAtRef.current = Date.now();
      spokenKeyRef.current = '';
    },
    [activeBook.id, activeExamMode.id, queue, resetQaState, savedSession]
  );

  const handleGrade = useCallback(
    async (grade: ReviewRating) => {
      if (!currentItem || !revealed) return;
      const seconds = Math.max(1, Math.round((Date.now() - cardShownAtRef.current) / 1000));
      await onRate(currentItem.word.id, grade, seconds);

      const nextQueue = sessionQueue.slice();
      // If rated "不认识" (1), re-queue once at end of current round for immediate reinforcement
      if (grade === 1 && !nextQueue.slice(index + 1).some((q) => q.word.id === currentItem.word.id)) {
        nextQueue.push({ ...currentItem, kind: 'review' });
        setSessionQueue(nextQueue);
      }

      if (index + 1 >= nextQueue.length) {
        clearSavedSession(activeBook.id, activeExamMode.id);
        setSavedSession(null);
        setSessionDone(true);
        void onSessionComplete?.();
      } else {
        const nextIndex = index + 1;
        syncSavedProgress(nextIndex, nextQueue, sprintMode, false);
        setIndex(nextIndex);
        setRevealed(false);
        cardShownAtRef.current = Date.now();
      }
    },
    [
      activeBook.id,
      activeExamMode.id,
      currentItem,
      index,
      onRate,
      onSessionComplete,
      revealed,
      sessionQueue,
      sprintMode,
      syncSavedProgress
    ]
  );

  const submitQaAnswer = useCallback(
    async (picked: number[], gaveUp: boolean) => {
      if (!currentItem || !qaQuestion || qaAnswered) return;
      const elapsedSec = Math.max(0.5, Number(((Date.now() - cardShownAtRef.current) / 1000).toFixed(1)));
      const { rating, verdictLabel, outcomeKind } = evaluateQaOutcome({
        selectedIndices: picked,
        correctIndices: qaQuestion.correctIndices,
        gaveUp,
        elapsedSec,
        isReview: currentItem.kind === 'review',
        multiSelect: qaQuestion.multiSelect
      });

      const nextQueue = sessionQueue.slice();
      if (rating === 1 && !nextQueue.slice(index + 1).some((q) => q.word.id === currentItem.word.id)) {
        nextQueue.push({ ...currentItem, kind: 'review' });
        setSessionQueue(nextQueue);
      }

      setQaSelectedIndices(picked);
      setQaAnswered(true);
      setQaGaveUp(gaveUp);
      setQaOutcomeKind(outcomeKind);
      setQaVerdict(verdictLabel);
      setQaNextInterval(previewIntervals(currentItem.progress)[rating]);

      syncSavedProgress(index, nextQueue, sprintMode, true);
      await onRate(currentItem.word.id, rating, Math.max(1, Math.round(elapsedSec)));
    },
    [
      currentItem,
      index,
      onRate,
      qaAnswered,
      qaQuestion,
      sessionQueue,
      sprintMode,
      syncSavedProgress
    ]
  );

  const handleQaToggleOption = useCallback(
    (idx: number) => {
      if (!currentItem || !qaQuestion || qaAnswered) return;
      if (!qaQuestion.multiSelect) {
        void submitQaAnswer([idx], false);
        return;
      }
      setQaSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
      );
    },
    [currentItem, qaAnswered, qaQuestion, submitQaAnswer]
  );

  const handleQaNext = useCallback(() => {
    if (index + 1 >= sessionQueue.length) {
      clearSavedSession(activeBook.id, activeExamMode.id);
      setSavedSession(null);
      setSessionDone(true);
      void onSessionComplete?.();
    } else {
      const nextIndex = index + 1;
      syncSavedProgress(nextIndex, sessionQueue, sprintMode, false);
      setIndex(nextIndex);
      resetQaState();
      cardShownAtRef.current = Date.now();
    }
  }, [
    activeBook.id,
    activeExamMode.id,
    index,
    onSessionComplete,
    resetQaState,
    sessionQueue,
    sprintMode,
    syncSavedProgress
  ]);

  // Desktop keyboard shortcuts: Flashcard (Space flip, 1-4 rate) & Q&A (1-5 option, Enter submit multi / next, Space give up / next)
  useEffect(() => {
    if (!studying || sessionDone || !currentItem) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'r') {
        e.preventDefault();
        speakWord(currentItem!.word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
        return;
      }
      if (lower === 's') {
        e.preventDefault();
        void onToggleFavorite(currentItem!.word.id);
        return;
      }

      if (studyMode === 'qa' && qaQuestion) {
        const optionCount = qaQuestion.options.length;
        if (!qaAnswered && /^[1-5]$/.test(e.key)) {
          const num = Number(e.key);
          if (num <= optionCount) {
            e.preventDefault();
            handleQaToggleOption(num - 1);
            return;
          }
          if (!qaQuestion.multiSelect && e.key === '5') {
            e.preventDefault();
            void submitQaAnswer([], true);
            return;
          }
        }
        if (!qaAnswered && qaQuestion.multiSelect && e.key === 'Enter' && qaSelectedIndices.length > 0) {
          e.preventDefault();
          void submitQaAnswer(qaSelectedIndices, false);
          return;
        }
        if (!qaAnswered && e.key === ' ') {
          e.preventDefault();
          void submitQaAnswer([], true);
          return;
        }
        if (qaAnswered && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleQaNext();
        }
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        if (!revealed) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as ReviewRating);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentItem,
    handleGrade,
    handleQaNext,
    handleQaToggleOption,
    onToggleFavorite,
    qaAnswered,
    qaQuestion,
    qaSelectedIndices,
    revealed,
    sessionDone,
    settings.voiceGender,
    settings.voiceRate,
    studyMode,
    studying,
    submitQaAnswer
  ]);

  const progressPct = Math.min(100, Math.round((todayDone / Math.max(1, settings.dailyGoal)) * 100));

  const modeSuffix = activeExamMode.id === 'all' ? '' : ` · ${activeExamMode.label}`;
  const activeGrade: GradeLevel = settings.gradeLevel ?? 'all';
  const activeGradeOption = getGradeOption(activeGrade);

  // Active study session view
  if (studying && currentItem) {
    const pct = Math.round((index / Math.max(1, sessionQueue.length)) * 100);
    const cardModeParts = [
      activeExamMode.id === 'all' ? null : activeExamMode.label,
      currentItem.gradeMatch && isGradeEnabled(activeGrade) ? activeGradeOption.shortLabel : null
    ].filter(Boolean);
    const cardModeLabel = cardModeParts.length > 0 ? cardModeParts.join(' · ') : undefined;
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setStudying(false)}
            className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ← 返回
          </button>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
            <span>
              {activeBook.shortTitle}
              {modeSuffix}
              {sprintMode ? ' · 速刷' : ''}
            </span>
            <span>
              <strong className="text-[var(--ink)]">{index + 1}</strong> / {sessionQueue.length}
            </span>
          </div>
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--line)]">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {studyMode === 'qa' && qaQuestion ? (
          <QaStudyCard
            key={`qa-${index}-${currentItem.word.id}`}
            word={currentItem.word}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
            modeLabel={cardModeLabel}
            options={qaQuestion.options}
            correctIndices={qaQuestion.correctIndices}
            selectedIndices={qaSelectedIndices}
            multiSelect={qaQuestion.multiSelect}
            answered={qaAnswered}
            gaveUp={qaGaveUp}
            outcomeKind={qaOutcomeKind}
            verdictLabel={qaVerdict}
            nextIntervalLabel={qaNextInterval}
            onToggleOption={handleQaToggleOption}
            onSubmitMulti={() => void submitQaAnswer(qaSelectedIndices, false)}
            onGiveUp={() => void submitQaAnswer([], true)}
            onNext={handleQaNext}
            onSpeak={() => speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
            onToggleFavorite={() => void onToggleFavorite(currentItem.word.id)}
          />
        ) : currentItem.word.subject === 'wenyan' ? (
          <WenyanCard
            key={currentItem.word.id}
            word={currentItem.word}
            revealed={revealed}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
            modeLabel={cardModeLabel}
            onReveal={() => setRevealed(true)}
            onSpeak={() => speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
            onToggleFavorite={() => void onToggleFavorite(currentItem.word.id)}
          />
        ) : (
          <EnglishCard
            key={currentItem.word.id}
            word={currentItem.word}
            revealed={revealed}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
            modeLabel={cardModeLabel}
            onReveal={() => setRevealed(true)}
            onSpeak={() => speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
            onToggleFavorite={() => void onToggleFavorite(currentItem.word.id)}
          />
        )}

        {studyMode === 'flashcard' && revealed && intervals && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {RATING_META.map((item) => (
              <button
                key={item.grade}
                type="button"
                onClick={() => void handleGrade(item.grade)}
                className={`flex flex-col items-start rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-[var(--raised)] active:scale-[0.985] ${item.tone}`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-sm font-medium text-[var(--ink)]">{item.label}</span>
                  <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1.5 py-0.5 font-mono text-xs text-[var(--muted)] sm:inline-block">
                    {item.key}
                  </kbd>
                </div>
                <span className="mt-1 text-xs text-[var(--muted)]">{intervals[item.grade]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Session completion summary
  if (studying && sessionDone) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-card)]">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--ok)]" />
        <h2 className="mt-4 text-2xl font-semibold text-[var(--ink)]">
          {sprintMode ? '速刷完成' : '本轮完成'}
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          已完成 {sessionQueue.length} 条记忆记录。
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setStudying(false)}
            className="rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            返回
          </button>
          <button
            type="button"
            onClick={async () => {
              clearSavedSession(activeBook.id, activeExamMode.id);
              setSavedSession(null);
              await onLoadMoreNew();
              setStudying(false);
              setSprintMode(false);
              setSessionDone(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            {sprintMode ? '再来 10 词' : '再学一组'}
          </button>
        </div>
      </div>
    );
  }

  // Default Today Home: quiet editorial card with book-specific exam modes
  const goalMet = todayDone >= settings.dailyGoal && dueCount === 0;
  const isExpressionMode = activeExamMode.kind === 'expression';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">今日背词</h1>

        {/* Quick subject switcher + link to full shelf */}
        <div className="flex flex-wrap items-center gap-1.5">
          {quickBooks.map((book) => {
            const active = book.id === activeBook.id;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSwitchBook(book.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                }`}
              >
                {book.shortTitle}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[var(--line-strong)] px-2.5 py-1.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            换词书
          </button>
        </div>
      </div>

      {/* Main launch card */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-7 shadow-[var(--shadow-card)] sm:p-10">
        {loading ? (
          <div className="py-8" role="status" aria-live="polite">
            <h2 className="font-serif-display text-balance text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
              {activeBook.title}
            </h2>
            <div className="mt-5 flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>正在加载词书…</span>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="font-serif-display text-balance text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
                  {activeBook.title}
                </h2>
                {goalMet && (
                  <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-xs font-medium text-[var(--ok)]">
                    今日已完成
                  </span>
                )}
                {!goalMet && queue.length === 0 && (
                  <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]">
                    已全部学完
                  </span>
                )}
              </div>

              {/* Compact Grade/Semester Selector for 1:1 curriculum-mixed ordering */}
              {!isExpressionMode && (
                <label
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isGradeEnabled(activeGrade)
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <select
                    aria-label="所在年级"
                    value={activeGrade}
                    onChange={(e) => onSwitchGrade(e.target.value as GradeLevel)}
                    className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-inherit outline-none"
                  >
                    <option value="all">不限年级</option>
                    <optgroup label="高中">
                      {GRADE_OPTIONS.filter((g) => g.group === 'senior').map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.shortLabel}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="初中">
                      {GRADE_OPTIONS.filter((g) => g.group === 'junior').map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.shortLabel}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
              )}
            </div>

            {/* Book-specific Exam Question-Type Selector */}
            {examModes.length > 1 && (
              <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="常考题型分类">
                {examModes.map((mode) => {
                  const active = mode.id === activeExamMode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSwitchExamMode(mode.id)}
                      className={`rounded-xl border px-3.5 py-2 text-sm transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.985] ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                          : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}

            {deferredDueCount > 0 && (
              <p className="mt-4 text-xs text-[var(--muted)]">
                超额复习已按每日上限自动顺延
              </p>
            )}

            {/* Unified Action Row: Primary CTA + Compact 翻卡/问答 switcher right beside it + inline secondaries */}
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              {queue.length > 0 || savedSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => startSession(false)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                  >
                    {savedSession
                      ? isExpressionMode
                        ? '继续背词组句型'
                        : '继续背词'
                      : isExpressionMode
                        ? '开始背词组句型'
                        : '开始背词'}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  {/* Compact study-mode toggle positioned cleanly to the right of 开始背词 / 继续背词 */}
                  <div
                    role="group"
                    aria-label="背词方式"
                    className="inline-flex items-center rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] p-1 text-xs"
                  >
                    <button
                      type="button"
                      aria-pressed={studyMode === 'flashcard'}
                      onClick={() => onSwitchStudyMode('flashcard')}
                      className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                        studyMode === 'flashcard'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      翻卡
                    </button>
                    <button
                      type="button"
                      aria-pressed={studyMode === 'qa'}
                      onClick={() => onSwitchStudyMode('qa')}
                      className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                        studyMode === 'qa'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      问答
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    clearSavedSession(activeBook.id, activeExamMode.id);
                    setSavedSession(null);
                    void onLoadMoreNew();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-6 py-3 text-sm font-medium text-[var(--cta-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985]"
                >
                  追加一组
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              {queue.length > 10 && (
                <button
                  type="button"
                  onClick={() => startSession(true)}
                  className="inline-flex items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-3 text-sm font-medium text-[var(--ink)] transition-[transform,background-color] duration-150 ease-out hover:bg-[var(--raised)] active:scale-[0.985]"
                >
                  速刷 10 词
                </button>
              )}

              {queue.length > 0 && !isExpressionMode && (
                <button
                  type="button"
                  onClick={() =>
                    onStartQuiz(
                      queue.slice(0, 15),
                      `${activeBook.shortTitle}${modeSuffix} · 拼写与语境测验`
                    )
                  }
                  className="inline-flex items-center justify-center rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-3 text-sm font-medium text-[var(--ink)] transition-[transform,background-color] duration-150 ease-out hover:bg-[var(--raised)] active:scale-[0.985]"
                >
                  {activeBook.subject === 'wenyan' ? '语境测验' : '拼写测验'}
                </button>
              )}
            </div>
          </>
        )}

        {/* Quiet progress bar footer */}
        <div className="mt-8 border-t border-[var(--line)] pt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--muted)]">今日进度</span>
            <span className="font-medium text-[var(--ink)] tabular-nums">
              {todayDone} / {settings.dailyGoal} 词
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
