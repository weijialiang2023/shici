import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ClipboardCheck, RotateCcw, Zap } from 'lucide-react';
import type { BookMeta, ReviewRating, UserSettings, VocabWord, WordProgress } from '../types/vocab';
import { previewIntervals } from '../lib/srs';
import { speakWord } from '../lib/tts';
import { EnglishCard } from '../components/EnglishCard';
import { WenyanCard } from '../components/WenyanCard';

export interface QueueItem {
  word: VocabWord;
  progress: WordProgress | null;
  kind: 'review' | 'new';
}

interface TodayPageProps {
  activeBook: BookMeta;
  books: BookMeta[];
  settings: UserSettings;
  queue: QueueItem[];
  dueCount: number;
  deferredDueCount: number;
  todayDone: number;
  favoriteIds: Set<string>;
  loading: boolean;
  onSwitchBook: (bookId: string) => void;
  onOpenLibrary: () => void;
  onRate: (wordId: string, rating: ReviewRating, seconds: number) => Promise<void>;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onLoadMoreNew: () => Promise<void>;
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
  settings,
  queue,
  dueCount,
  deferredDueCount,
  todayDone,
  favoriteIds,
  loading,
  onSwitchBook,
  onOpenLibrary,
  onRate,
  onToggleFavorite,
  onLoadMoreNew,
  onStartQuiz
}: TodayPageProps) {
  const [studying, setStudying] = useState(false);
  const [sprintMode, setSprintMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionQueue, setSessionQueue] = useState<QueueItem[]>([]);
  const [sessionDone, setSessionDone] = useState(false);
  const cardShownAtRef = useRef<number>(Date.now());
  const spokenKeyRef = useRef<string>('');

  const quickBooks = useMemo(() => {
    const defaults = books.filter((b) => ['gaokao', 'curated', 'wenyan'].includes(b.id));
    if (defaults.some((b) => b.id === activeBook.id)) return defaults;
    return [activeBook, ...defaults.slice(0, 2)];
  }, [activeBook, books]);

  // Reset session state if book changes while not studying
  useEffect(() => {
    setStudying(false);
    setSprintMode(false);
    setSessionDone(false);
    setIndex(0);
    setRevealed(false);
  }, [activeBook.id]);

  const currentItem = studying && !sessionDone ? sessionQueue[index] ?? null : null;

  const intervals = useMemo(
    () => (currentItem ? previewIntervals(currentItem.progress) : null),
    [currentItem]
  );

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
      if (queue.length === 0) return;
      const sliced = sprint ? queue.slice(0, 10) : queue.slice();
      setSprintMode(sprint);
      setSessionQueue(sliced);
      setIndex(0);
      setRevealed(false);
      setSessionDone(false);
      setStudying(true);
      cardShownAtRef.current = Date.now();
      spokenKeyRef.current = '';
    },
    [queue]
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
        setSessionDone(true);
      } else {
        setIndex((i) => i + 1);
        setRevealed(false);
        cardShownAtRef.current = Date.now();
      }
    },
    [currentItem, index, onRate, revealed, sessionQueue]
  );

  // Desktop keyboard shortcuts: Space flip, 1-4 rate, R pronounce, S favorite
  useEffect(() => {
    if (!studying || sessionDone || !currentItem) return;
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === ' ' || e.key === 'Enter') {
        if (!revealed) {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }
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
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleGrade(Number(e.key) as ReviewRating);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentItem, handleGrade, onToggleFavorite, revealed, sessionDone, settings.voiceGender, settings.voiceRate, studying]);

  const progressPct = Math.min(100, Math.round((todayDone / Math.max(1, settings.dailyGoal)) * 100));

  // Active study session view
  if (studying && currentItem) {
    const pct = Math.round(((index) / Math.max(1, sessionQueue.length)) * 100);
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setStudying(false)}
            className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            ← 返回今日概览
          </button>
          <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
            <span>{sprintMode ? `${activeBook.shortTitle} · 3 分钟速刷` : activeBook.shortTitle}</span>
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

        {currentItem.word.subject === 'wenyan' ? (
          <WenyanCard
            key={currentItem.word.id}
            word={currentItem.word}
            revealed={revealed}
            isFavorite={favoriteIds.has(currentItem.word.id)}
            isReview={currentItem.kind === 'review'}
            bookLabel={activeBook.shortTitle}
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
            onReveal={() => setRevealed(true)}
            onSpeak={() => speakWord(currentItem.word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
            onToggleFavorite={() => void onToggleFavorite(currentItem.word.id)}
          />
        )}

        {revealed && intervals && (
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
                  <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:inline-block">
                    {item.key}
                  </kbd>
                </div>
                <span className="mt-1 text-xs text-[var(--muted)]">{intervals[item.grade]}</span>
              </button>
            ))}
          </div>
        )}

        <div className="hidden items-center justify-between text-xs text-[var(--muted)] sm:flex">
          <span>
            {currentItem.word.subject === 'wenyan'
              ? '快捷键：Space 翻面 · 1–4 评分 · R 朗读 · S 收藏 · M 脉络图'
              : '快捷键：Space 翻面 · 1–4 评分 · R 朗读 · S 收藏 · I 看图助记 · ⌘V 贴图'}
          </span>
          <span>今日已完成 {todayDone} / {settings.dailyGoal} 词</span>
        </div>
      </div>
    );
  }

  // Session completion summary
  if (studying && sessionDone) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow-card)]">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--ok)]" />
        <h2 className="mt-4 text-2xl font-semibold text-[var(--ink)]">
          {sprintMode ? '3 分钟速刷完成' : '本轮背词完成'}
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          {sprintMode
            ? `已高效完成 ${sessionQueue.length} 词速刷，记忆进度已实时保存。`
            : '所有复习计划已按间隔重复算法写入本地数据库，下次到期自动安排。'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => setStudying(false)}
            className="rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            返回今日概览
          </button>
          <button
            type="button"
            onClick={async () => {
              await onLoadMoreNew();
              setStudying(false);
              setSprintMode(false);
              setSessionDone(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            {sprintMode ? '再来 10 词' : '再学一组'}
          </button>
        </div>
      </div>
    );
  }

  // Default Today Home: crisp launch card, zero redundant hops
  const goalMet = todayDone >= settings.dailyGoal && dueCount === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">今日背词</h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{activeBook.category} · 间隔重复记忆调度</p>
        </div>

        {/* Quick subject switcher + link to full 11-book shelf */}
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
            <BookOpen className="h-3.5 w-3.5" />
            换词书
          </button>
        </div>
      </div>

      {/* Main launch card */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <span>当前词书：{activeBook.title}</span>
          <span className="tabular-nums">共 {activeBook.wordCount} 词</span>
        </div>

        {loading ? (
          <div className="py-10">
            <div className="h-8 w-48 animate-pulse rounded-lg bg-[var(--raised)]" />
            <div className="mt-3 h-4 w-64 animate-pulse rounded bg-[var(--raised)]" />
          </div>
        ) : (
          <>
            <h2 className="text-balance mt-4 text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
              {goalMet
                ? '今日计划已完成'
                : queue.length > 0
                  ? '今日词卡已就绪'
                  : '当前词书已全部学完'}
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-soft)]">
              {queue.length > 0
                ? '按记忆曲线智能编排，先复习巩固再学新词。'
                : '可切换词书，或前往词书与生词本复习错词。'}
            </p>
            {deferredDueCount > 0 && (
              <p className="mt-2 inline-block rounded-lg border border-[var(--line)] bg-[var(--raised)] px-3 py-1.5 text-xs text-[var(--ink-soft)]">
                已按每日上限智能分摊复习量，其余积压自动顺延
              </p>
            )}

            {/* Primary CTA */}
            <div className="mt-6">
              {queue.length > 0 ? (
                <button
                  type="button"
                  onClick={() => startSession(false)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-medium text-[var(--accent-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] sm:w-auto"
                >
                  开始今日背词
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onLoadMoreNew()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3.5 text-sm font-medium text-[var(--accent-ink)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.985] sm:w-auto"
                >
                  追加一组新词
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Secondary optional practice modes with clear differentiation */}
            {queue.length > 0 && (
              <div className="mt-5 border-t border-[var(--line)] pt-4">
                <div className="text-[11px] font-medium text-[var(--muted)]">其他练习方式</div>
                <div className={`mt-2.5 grid gap-2.5 ${queue.length > 10 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                  {queue.length > 10 && (
                    <button
                      type="button"
                      onClick={() => startSession(true)}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:border-[var(--line-strong)] hover:bg-[var(--raised)] active:scale-[0.985]"
                    >
                      <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)]">碎片速刷（10 词）</div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                          时间紧张时先刷 10 个最易忘词，约 3 分钟
                        </p>
                      </div>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartQuiz(queue.slice(0, 15), `${activeBook.shortTitle} · 拼写与语境测验`)}
                    className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:border-[var(--line-strong)] hover:bg-[var(--raised)] active:scale-[0.985]"
                  >
                    <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)]">拼写与语境测验</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-soft)]">
                        {activeBook.subject === 'wenyan'
                          ? '语境 4 选 1 选义，检验真理解'
                          : '例句挖空拼写，检验拼写与词义'}
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Today's progress bar */}
        <div className="mt-8 border-t border-[var(--line)] pt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--muted)]">今日目标进度</span>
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

      {/* Compact status strip */}
      <section className="grid grid-cols-3 divide-x divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] py-4 text-center shadow-[var(--shadow-card)]">
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">今日目标</div>
          <div className="mt-1 text-xl font-semibold text-[var(--ink)] tabular-nums">{settings.dailyGoal}</div>
        </div>
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">今日已背</div>
          <div className="mt-1 text-xl font-semibold text-[var(--ink)] tabular-nums">{todayDone}</div>
        </div>
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">收藏词</div>
          <div className="mt-1 text-xl font-semibold text-[var(--ink)] tabular-nums">{favoriteIds.size}</div>
        </div>
      </section>
    </div>
  );
}
