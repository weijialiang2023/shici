import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  BookMeta,
  ExamModeDefinition,
  GradeLevel,
  ReviewRating,
  ReviewUndoSnapshot,
  SenseProgressRecord,
  StudyMode,
  UserSettings,
  VocabWord,
  WordProgress
} from '../types/vocab';
import { previewIntervals } from '../lib/srs';
import { buildQaOptions, evaluateQaOutcome, type QaDistractorInput } from '../lib/qaStudy';
import { getGradeOption, isGradeEnabled } from '../lib/gradeOptions';
import {
  clearSavedSession,
  computeResumeIndex,
  loadSavedSession,
  saveStudySession,
  type SavedStudySession
} from '../lib/studySession';
import {
  evaluateKeyEnglishWord,
  gradeForAdaptiveOutcome,
  insertRequeueWithGap,
  resolveAdaptivePromptType,
  shouldAutoSpeakStudyCard,
  shouldSuppressAudioForPrompt
} from '../lib/studyProgression';
import { loadSecondaryMeaningsMap } from '../lib/secondaryMeanings';
import { pickTargetSenseIndex } from '../db/database';
import { isWordWenyanQuizEligible } from '../lib/wenyanReview';
import { triggerHaptic } from '../lib/nativeBridge';
import { speakWord, stopSpeaking } from '../lib/tts';
import { TodayHome } from '../components/study/TodayHome';

const loadStudySessionView = () =>
  import('../components/study/StudySessionView').then((m) => ({ default: m.StudySessionView }));
const StudySessionView = lazy(loadStudySessionView);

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
  senseProgressList: SenseProgressRecord[];
  deferredDueCount: number;
  newCountThrottled: boolean;
  daysSinceLastStudy?: number | null;
  todayDone: number;
  isNewUser?: boolean;
  favoriteIds: Set<string>;
  mistakeWordIds?: Set<string>;
  loading: boolean;
  queueError?: string | null;
  onRetryQueue?: () => void;
  onSwitchBook: (bookId: string) => void;
  onSwitchExamMode: (modeId: string) => void;
  onSwitchStudyMode: (mode: StudyMode) => void;
  onSwitchGrade: (grade: GradeLevel) => void;
  onOpenLibrary: () => void;
  onStudyingChange?: (studying: boolean) => void;
  onRate: (
    wordId: string,
    rating: ReviewRating,
    seconds: number,
    senseTarget?: { senseIndex: number; meaning: string }
  ) => Promise<{ progress: WordProgress; undo: ReviewUndoSnapshot } | null>;
  onRevertRate: (undo: ReviewUndoSnapshot) => Promise<void>;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onLoadMoreNew: () => Promise<void>;
  onSessionComplete?: () => Promise<void>;
  onStartQuiz: (items: QueueItem[], title: string) => void;
  onOpenRoleplay?: (words: VocabWord[]) => void;
}

interface UndoEntry {
  undo: ReviewUndoSnapshot;
  prevIndex: number;
  prevQueue: QueueItem[];
  prevRevealed: boolean;
  prevReinsertCounts: Record<string, number>;
  prevMistakeIds: string[];
  prevCompletedCount: number;
}

export function TodayPage({
  activeBook,
  books,
  examModes,
  activeExamMode,
  settings,
  queue,
  qaMeaningPool,
  senseProgressList,
  deferredDueCount,
  newCountThrottled,
  daysSinceLastStudy,
  todayDone,
  isNewUser = false,
  favoriteIds,
  mistakeWordIds,
  loading,
  queueError = null,
  onRetryQueue,
  onSwitchBook,
  onSwitchExamMode,
  onSwitchStudyMode,
  onSwitchGrade,
  onOpenLibrary,
  onStudyingChange,
  onRate,
  onRevertRate,
  onToggleFavorite,
  onLoadMoreNew,
  onSessionComplete,
  onStartQuiz,
  onOpenRoleplay
}: TodayPageProps) {
  const [studying, setStudying] = useState(false);
  const [sprintMode, setSprintMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<QueueItem[]>([]);
  const [sessionDone, setSessionDone] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [mistakeIds, setMistakeIds] = useState<string[]>([]);
  const [reinsertCounts, setReinsertCounts] = useState<Record<string, number>>({});
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null);
  const [savedSession, setSavedSession] = useState<SavedStudySession | null>(() =>
    loadSavedSession(activeBook.id, activeExamMode.id)
  );

  // Adaptive / QA state
  const [qaSelectedIndices, setQaSelectedIndices] = useState<number[]>([]);
  const [qaAnswered, setQaAnswered] = useState(false);
  const [qaGaveUp, setQaGaveUp] = useState(false);
  const [qaOutcomeKind, setQaOutcomeKind] = useState<'perfect' | 'partial' | 'wrong' | null>(null);
  const [qaVerdict, setQaVerdict] = useState<string | null>(null);
  const [qaNextInterval, setQaNextInterval] = useState<string | null>(null);
  const [secondaryKeySet, setSecondaryKeySet] = useState<Set<string>>(() => new Set());
  const [priorityWordSet, setPriorityWordSet] = useState<Set<string>>(() => new Set());

  const cardShownAtRef = useRef<number>(Date.now());
  const spokenKeyRef = useRef<string>('');
  const studyMode: StudyMode = settings.studyMode === 'qa' ? 'qa' : 'flashcard';

  // Lazily load key-word dictionaries (Gaokao secondary meanings + book exam high-frequency words)
  useEffect(() => {
    if (activeBook.subject !== 'english') {
      setSecondaryKeySet(new Set());
      setPriorityWordSet(new Set());
      return;
    }
    let cancelled = false;
    void loadSecondaryMeaningsMap().then((map) => {
      if (!cancelled) {
        setSecondaryKeySet(new Set(Object.keys(map).map((k) => k.toLowerCase())));
      }
    });
    void import('../lib/examPriorityWords').then(({ EXAM_PRIORITY_LISTS }) => {
      if (cancelled) return;
      const keysByBook: Record<string, (keyof typeof EXAM_PRIORITY_LISTS)[]> = {
        gaokao: ['gaokao_cloze', 'gaokao_reading'],
        zhongkao: ['zhongkao_cloze', 'zhongkao_grammar'],
        cambridge_pet: ['cambridge_pet_reading', 'cambridge_pet_listening'],
        ielts: ['academic_reading_synonyms', 'ielts_listening'],
        toefl: ['academic_reading_synonyms', 'toefl_listening'],
        cet4: ['cet_translation', 'academic_reading_synonyms'],
        cet6: ['cet_translation', 'academic_reading_synonyms']
      };
      const keys = keysByBook[activeBook.id] ?? ['gaokao_cloze'];
      const merged = new Set<string>();
      for (const k of keys) {
        for (const w of EXAM_PRIORITY_LISTS[k] ?? []) merged.add(w.toLowerCase());
      }
      setPriorityWordSet(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [activeBook.id, activeBook.subject]);

  useEffect(() => {
    onStudyingChange?.(studying && !sessionDone);
  }, [onStudyingChange, sessionDone, studying]);

  const quickBooks = useMemo(() => {
    const defaults = books.filter((b) => ['gaokao', 'curated', 'wenyan'].includes(b.id));
    if (defaults.some((b) => b.id === activeBook.id)) return defaults;
    return [activeBook, ...defaults.slice(0, 2)];
  }, [activeBook, books]);

  const dueInQueue = useMemo(() => queue.filter((q) => q.kind === 'review').length, [queue]);
  const newInQueue = useMemo(() => queue.filter((q) => q.kind === 'new').length, [queue]);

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
    setCompletedCount(0);
    setMistakeIds([]);
    setReinsertCounts({});
    setLastUndo(null);
    resetQaState();
    setSavedSession(loadSavedSession(activeBook.id, activeExamMode.id));
  }, [activeBook.id, activeExamMode.id, settings.gradeLevel, resetQaState]);

  const currentItem = studying && !sessionDone ? sessionQueue[index] ?? null : null;

  const targetSenseIndex = useMemo(() => {
    if (!currentItem) return 0;
    return pickTargetSenseIndex(currentItem.word, senseProgressList);
  }, [currentItem, senseProgressList]);

  const keyWordInfo = useMemo(() => {
    if (!currentItem) return { isKey: false as const };
    return evaluateKeyEnglishWord(currentItem.word, {
      isFavorite: favoriteIds.has(currentItem.word.id),
      isMistake: mistakeWordIds?.has(currentItem.word.id) ?? false,
      progress: currentItem.progress,
      secondaryKeySet,
      priorityWordSet
    });
  }, [currentItem, favoriteIds, mistakeWordIds, priorityWordSet, secondaryKeySet]);

  const adaptivePromptType = useMemo(() => {
    if (!currentItem) return 'en-meaning' as const;
    return resolveAdaptivePromptType(currentItem.word, currentItem.progress, {
      index,
      isKeyWord: keyWordInfo.isKey
    });
  }, [currentItem, index, keyWordInfo.isKey]);

  const intervals = useMemo(
    () => (currentItem ? previewIntervals(currentItem.progress) : null),
    [currentItem]
  );

  const qaQuestion = useMemo(() => {
    if (!currentItem || studyMode !== 'qa' || adaptivePromptType !== 'en-meaning') return null;
    return buildQaOptions(currentItem.word, qaMeaningPool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adaptivePromptType, currentItem?.word.id, index, qaMeaningPool, studyMode]);

  // Auto-pronounce when a new visible English card appears; suppress audio completely on hidden-word recall/spelling cards
  useEffect(() => {
    if (!currentItem) {
      stopSpeaking();
      return;
    }
    if (
      !shouldAutoSpeakStudyCard({
        autoSpeak: settings.autoSpeak,
        subject: currentItem.word.subject,
        studyMode,
        promptType: adaptivePromptType
      })
    ) {
      stopSpeaking();
      return;
    }
    const key = `${index}:${currentItem.word.id}`;
    if (spokenKeyRef.current === key) return;
    spokenKeyRef.current = key;
    speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
  }, [
    adaptivePromptType,
    currentItem,
    index,
    settings.autoSpeak,
    settings.voiceGender,
    settings.voiceRate,
    studyMode
  ]);

  // Prefetch StudySessionView chunk lazily after initial home paint
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(() => void loadStudySessionView(), { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => void loadStudySessionView(), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const startSessionWithItems = useCallback((items: QueueItem[], sprint = false) => {
    setSprintMode(sprint);
    setSessionQueue(items);
    setIndex(0);
    setRevealed(false);
    setCompletedCount(0);
    setMistakeIds([]);
    setReinsertCounts({});
    setLastUndo(null);
    resetQaState();
    setSessionDone(false);
    setStudying(true);
    cardShownAtRef.current = Date.now();
    spokenKeyRef.current = '';
  }, [resetQaState]);

  const startSession = useCallback(
    (sprint = false) => {
      if (savedSession && (!sprint || savedSession.sprintMode)) {
        setSprintMode(savedSession.sprintMode);
        setSessionQueue(savedSession.items);
        setIndex(savedSession.index);
        setRevealed(false);
        setCompletedCount(0);
        setMistakeIds([]);
        setReinsertCounts({});
        setLastUndo(null);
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
      startSessionWithItems(sprint ? queue.slice(0, 10) : queue.slice(), sprint);
    },
    [activeBook.id, activeExamMode.id, queue, resetQaState, savedSession, startSessionWithItems]
  );

  const sessionMistakes = useMemo(() => {
    const byId = new Map<string, VocabWord>();
    for (const item of sessionQueue) byId.set(item.word.id, item.word);
    return mistakeIds.map((id) => byId.get(id)).filter((w): w is VocabWord => Boolean(w));
  }, [mistakeIds, sessionQueue]);

  const handleGrade = useCallback(
    async (grade: ReviewRating) => {
      if (!currentItem || !revealed) return;
      const seconds = Math.max(1, Math.round((Date.now() - cardShownAtRef.current) / 1000));
      const senseTarget =
        currentItem.word.meanings.length >= 2
          ? {
              senseIndex: targetSenseIndex,
              meaning: currentItem.word.meanings[targetSenseIndex] || currentItem.word.meanings[0] || ''
            }
          : undefined;

      const result = await onRate(currentItem.word.id, grade, seconds, senseTarget);
      triggerHaptic(grade === 1 ? 'warning' : grade === 4 ? 'success' : 'light');
      const updatedProgress = result?.progress ?? currentItem.progress;

      if (result?.undo) {
        setLastUndo({
          undo: result.undo,
          prevIndex: index,
          prevQueue: sessionQueue,
          prevRevealed: revealed,
          prevReinsertCounts: reinsertCounts,
          prevMistakeIds: mistakeIds,
          prevCompletedCount: completedCount
        });
      }

      let nextQueue = sessionQueue;
      let nextCounts = reinsertCounts;
      let nextMistakes = mistakeIds;

      if (grade === 1) {
        if (!mistakeIds.includes(currentItem.word.id)) {
          nextMistakes = [...mistakeIds, currentItem.word.id];
          setMistakeIds(nextMistakes);
        }
        const requeue = insertRequeueWithGap(sessionQueue, index, updatedProgress, reinsertCounts, 4);
        if (requeue.inserted) {
          nextQueue = requeue.nextQueue;
          nextCounts = requeue.nextCounts;
          setSessionQueue(nextQueue);
          setReinsertCounts(nextCounts);
        }
      }

      setCompletedCount((c) => c + 1);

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
      completedCount,
      currentItem,
      index,
      mistakeIds,
      onRate,
      onSessionComplete,
      reinsertCounts,
      revealed,
      sessionQueue,
      sprintMode,
      syncSavedProgress,
      targetSenseIndex
    ]
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo) return;
    await onRevertRate(lastUndo.undo);
    setSessionQueue(lastUndo.prevQueue);
    setIndex(lastUndo.prevIndex);
    setRevealed(lastUndo.prevRevealed);
    setReinsertCounts(lastUndo.prevReinsertCounts);
    setMistakeIds(lastUndo.prevMistakeIds);
    setCompletedCount(lastUndo.prevCompletedCount);
    setSessionDone(false);
    setStudying(true);
    resetQaState();
    syncSavedProgress(lastUndo.prevIndex, lastUndo.prevQueue, sprintMode, false);
    setLastUndo(null);
    cardShownAtRef.current = Date.now();
  }, [lastUndo, onRevertRate, resetQaState, sprintMode, syncSavedProgress]);

  const applyInteractiveOutcome = useCallback(
    async (rating: ReviewRating, outcomeKind: 'perfect' | 'partial' | 'wrong', verdictLabel: string, elapsedSec: number) => {
      if (!currentItem) return;
      const senseTarget =
        currentItem.word.meanings.length >= 2
          ? {
              senseIndex: targetSenseIndex,
              meaning: currentItem.word.meanings[targetSenseIndex] || currentItem.word.meanings[0] || ''
            }
          : undefined;
      const result = await onRate(currentItem.word.id, rating, Math.max(1, Math.round(elapsedSec)), senseTarget);
      triggerHaptic(rating === 1 ? 'warning' : rating >= 3 ? 'success' : 'light');
      const updatedProgress = result?.progress ?? currentItem.progress;

      if (result?.undo) {
        setLastUndo({
          undo: result.undo,
          prevIndex: index,
          prevQueue: sessionQueue,
          prevRevealed: false,
          prevReinsertCounts: reinsertCounts,
          prevMistakeIds: mistakeIds,
          prevCompletedCount: completedCount
        });
      }

      let nextQueue = sessionQueue;
      if (rating === 1) {
        if (!mistakeIds.includes(currentItem.word.id)) {
          setMistakeIds((prev) => [...prev, currentItem.word.id]);
        }
        const requeue = insertRequeueWithGap(sessionQueue, index, updatedProgress, reinsertCounts, 4);
        if (requeue.inserted) {
          nextQueue = requeue.nextQueue;
          setSessionQueue(nextQueue);
          setReinsertCounts(requeue.nextCounts);
        }
      }

      setCompletedCount((c) => c + 1);
      setQaAnswered(true);
      setQaOutcomeKind(outcomeKind);
      setQaVerdict(verdictLabel);
      setQaNextInterval(previewIntervals(currentItem.progress)[rating]);
      syncSavedProgress(index, nextQueue, sprintMode, true);
    },
    [
      completedCount,
      currentItem,
      index,
      mistakeIds,
      onRate,
      reinsertCounts,
      sessionQueue,
      sprintMode,
      syncSavedProgress,
      targetSenseIndex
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
      setQaSelectedIndices(picked);
      setQaGaveUp(gaveUp);
      await applyInteractiveOutcome(rating, outcomeKind, verdictLabel, elapsedSec);
    },
    [applyInteractiveOutcome, currentItem, qaAnswered, qaQuestion]
  );

  const handleAdaptiveComplete = useCallback(
    async (passed: boolean, ratingOverride?: ReviewRating) => {
      if (!currentItem || qaAnswered) return;
      const elapsedSec = Math.max(1, Math.round((Date.now() - cardShownAtRef.current) / 1000));
      const rating = ratingOverride ?? gradeForAdaptiveOutcome(passed, adaptivePromptType, elapsedSec);
      const outcomeKind = rating === 1 ? 'wrong' : rating === 2 ? 'partial' : 'perfect';
      const verdictLabel =
        rating === 1
          ? '已加入错词，稍后再练'
          : rating === 2
            ? '有点模糊，已缩短复习间隔'
            : adaptivePromptType === 'en-translate'
              ? '英译中过关'
              : '回答正确';
      await applyInteractiveOutcome(rating, outcomeKind, verdictLabel, elapsedSec);
    },
    [adaptivePromptType, applyInteractiveOutcome, currentItem, qaAnswered]
  );

  const handleOverrideAdaptivePass = useCallback(async () => {
    if (!currentItem || !lastUndo) return;
    await onRevertRate(lastUndo.undo);
    setSessionQueue(lastUndo.prevQueue);
    setReinsertCounts(lastUndo.prevReinsertCounts);
    setMistakeIds(lastUndo.prevMistakeIds);
    setCompletedCount(lastUndo.prevCompletedCount);

    const senseTarget =
      currentItem.word.meanings.length >= 2
        ? {
            senseIndex: targetSenseIndex,
            meaning: currentItem.word.meanings[targetSenseIndex] || currentItem.word.meanings[0] || ''
          }
        : undefined;
    const elapsedSec = Math.max(1, Math.round((Date.now() - cardShownAtRef.current) / 1000));
    const result = await onRate(currentItem.word.id, 3, elapsedSec, senseTarget);
    if (result?.undo) {
      setLastUndo({
        undo: result.undo,
        prevIndex: index,
        prevQueue: lastUndo.prevQueue,
        prevRevealed: false,
        prevReinsertCounts: lastUndo.prevReinsertCounts,
        prevMistakeIds: lastUndo.prevMistakeIds,
        prevCompletedCount: lastUndo.prevCompletedCount
      });
    }
    setCompletedCount(lastUndo.prevCompletedCount + 1);
    setQaOutcomeKind('perfect');
    setQaVerdict('已按「认识」记录');
    setQaNextInterval(previewIntervals(currentItem.progress)[3]);
    syncSavedProgress(index, lastUndo.prevQueue, sprintMode, true);
  }, [currentItem, index, lastUndo, onRate, onRevertRate, sprintMode, syncSavedProgress, targetSenseIndex]);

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
    if (!qaAnswered) return;
    if (index + 1 >= sessionQueue.length) {
      clearSavedSession(activeBook.id, activeExamMode.id);
      setSavedSession(null);
      setSessionDone(true);
      resetQaState();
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
    qaAnswered,
    resetQaState,
    sessionQueue,
    sprintMode,
    syncSavedProgress
  ]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    if (!studying || sessionDone || !currentItem) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const lower = e.key.toLowerCase();

      if (lower === 'z' && !e.metaKey && !e.ctrlKey && lastUndo) {
        e.preventDefault();
        void handleUndo();
        return;
      }

      if (lower === 'r') {
        if (studyMode === 'qa' && shouldSuppressAudioForPrompt(adaptivePromptType)) {
          return;
        }
        e.preventDefault();
        speakWord(currentItem!.word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
        return;
      }
      if (lower === 's') {
        e.preventDefault();
        void onToggleFavorite(currentItem!.word.id);
        return;
      }

      const qaActiveForCurrent =
        studyMode === 'qa' &&
        (currentItem!.word.subject !== 'wenyan' || isWordWenyanQuizEligible(currentItem!.word));

      if (qaActiveForCurrent) {
        if (qaAnswered && (e.code === 'Space' || e.key === 'Enter')) {
          e.preventDefault();
          handleQaNext();
        } else if (
          adaptivePromptType === 'en-meaning' &&
          qaQuestion &&
          !qaAnswered
        ) {
          if (['1', '2', '3', '4', '5'].includes(e.key)) {
            const optIdx = Number(e.key) - 1;
            if (optIdx < qaQuestion.options.length) {
              e.preventDefault();
              handleQaToggleOption(optIdx);
            }
          } else if (e.key === 'Enter' && qaQuestion.multiSelect && qaSelectedIndices.length > 0) {
            e.preventDefault();
            void submitQaAnswer(qaSelectedIndices, false);
          } else if (e.code === 'Space') {
            e.preventDefault();
            void submitQaAnswer([], true);
          }
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!revealed) setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as ReviewRating);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    adaptivePromptType,
    currentItem,
    handleGrade,
    handleQaNext,
    handleQaToggleOption,
    handleUndo,
    lastUndo,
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

  const modeSuffix = activeExamMode.id === 'all' ? '' : ` · ${activeExamMode.label}`;
  const activeGrade: GradeLevel = settings.gradeLevel ?? 'all';
  const activeGradeOption = getGradeOption(activeGrade);

  if (studying) {
    const cardModeParts = [
      activeExamMode.id === 'all' ? null : activeExamMode.label,
      currentItem?.gradeMatch && isGradeEnabled(activeGrade) ? activeGradeOption.shortLabel : null
    ].filter(Boolean);
    const cardModeLabel = cardModeParts.length > 0 ? cardModeParts.join(' · ') : undefined;

    return (
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="mx-auto max-w-2xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 shadow-[var(--shadow-card)]"
          >
            <div className="flex items-center gap-2.5 text-sm text-[var(--ink-soft)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>正在准备背词界面…</span>
            </div>
          </div>
        }
      >
      <StudySessionView
        activeBook={activeBook}
        modeSuffix={modeSuffix}
        sprintMode={sprintMode}
        sessionDone={sessionDone}
        sessionQueue={sessionQueue}
        index={index}
        studyMode={studyMode}
        revealed={revealed}
        intervals={intervals}
        favoriteIds={favoriteIds}
        canUndo={Boolean(lastUndo)}
        completedCount={completedCount}
        sessionMistakes={sessionMistakes}
        adaptivePromptType={adaptivePromptType}
        isKeyWord={keyWordInfo.isKey}
        keyWordReason={keyWordInfo.reason}
        targetSenseIndex={targetSenseIndex}
        qaQuestion={qaQuestion}
        qaPool={qaMeaningPool}
        qaSelectedIndices={qaSelectedIndices}
        qaAnswered={qaAnswered}
        qaGaveUp={qaGaveUp}
        qaOutcomeKind={qaOutcomeKind}
        qaVerdict={qaVerdict}
        qaNextInterval={qaNextInterval}
        cardModeLabel={cardModeLabel}
        onExit={() => setStudying(false)}
        onUndo={() => void handleUndo()}
        onReveal={() => setRevealed(true)}
        onGrade={(g) => void handleGrade(g)}
        onSpeak={(txt, rateOverride) =>
          speakWord(txt, {
            gender: settings.voiceGender,
            rate: rateOverride ?? settings.voiceRate
          })
        }
        onToggleFavorite={(id) => void onToggleFavorite(id)}
        onQaToggleOption={handleQaToggleOption}
        onQaSubmitMulti={() => void submitQaAnswer(qaSelectedIndices, false)}
        onQaGiveUp={() => void submitQaAnswer([], true)}
        onAdaptiveComplete={(passed, ratingOverride) =>
          void handleAdaptiveComplete(passed, ratingOverride)
        }
        onOverrideAdaptivePass={() => void handleOverrideAdaptivePass()}
        onNext={handleQaNext}
        onRestartNextSet={() => {
          setStudying(false);
          setSessionDone(false);
          void onLoadMoreNew();
        }}
        onPracticeMistakes={() => {
          const mistakeItems: QueueItem[] = sessionMistakes.map((word) => ({
            word,
            progress: null,
            kind: 'review'
          }));
          if (mistakeItems.length > 0) startSessionWithItems(mistakeItems, false);
        }}
        onOpenRoleplay={
          onOpenRoleplay
            ? () => {
                const words = sessionQueue.map((q) => q.word);
                onOpenRoleplay(words);
              }
            : undefined
        }
      />
      </Suspense>
    );
  }

  return (
    <TodayHome
      activeBook={activeBook}
      quickBooks={quickBooks}
      examModes={examModes}
      activeExamMode={activeExamMode}
      settings={settings}
      studyMode={studyMode}
      dueInQueue={dueInQueue}
      newInQueue={newInQueue}
      totalQueue={queue.length}
      deferredDueCount={deferredDueCount}
      newCountThrottled={newCountThrottled}
      daysSinceLastStudy={daysSinceLastStudy}
      todayDone={todayDone}
      isNewUser={isNewUser}
      loading={loading}
      queueError={queueError}
      onRetryQueue={onRetryQueue}
      savedSession={savedSession}
      onSwitchBook={onSwitchBook}
      onSwitchExamMode={onSwitchExamMode}
      onSwitchStudyMode={onSwitchStudyMode}
      onSwitchGrade={onSwitchGrade}
      onOpenLibrary={onOpenLibrary}
      onStartSession={(sprint) => startSession(Boolean(sprint))}
      onLoadMoreNew={() => {
        clearSavedSession(activeBook.id, activeExamMode.id);
        setSavedSession(null);
        void onLoadMoreNew();
      }}
      onStartQuiz={() =>
        onStartQuiz(
          queue.slice(0, 15),
          activeBook.subject === 'wenyan'
            ? `${activeBook.shortTitle}${modeSuffix} · 语境测验`
            : `${activeBook.shortTitle}${modeSuffix} · 英译中测验`
        )
      }
    />
  );
}
