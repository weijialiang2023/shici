import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RotateCcw, Volume2, XCircle } from 'lucide-react';
import type { ReviewRating, UserSettings } from '../types/vocab';
import type { QueueItem } from '../pages/TodayPage';
import {
  buildWenyanQuizOptions,
  computeSpellingDiff,
  maskWordInExample,
  normalizeSpelling
} from '../lib/quiz';
import { highlightWordInText } from '../lib/highlight';
import { speakWord, stopSpeaking } from '../lib/tts';
import { EnglishCard } from './EnglishCard';
import { WenyanCard } from './WenyanCard';

interface QuizSessionProps {
  items: QueueItem[];
  distractorPool: string[];
  title: string;
  settings: UserSettings;
  favoriteIds: Set<string>;
  onRate: (wordId: string, rating: ReviewRating, seconds: number) => Promise<void>;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onExit: () => void;
}

function isEditableTarget(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export function QuizSession({
  items,
  distractorPool,
  title,
  settings,
  favoriteIds,
  onRate,
  onToggleFavorite,
  onExit
}: QuizSessionProps) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [done, setDone] = useState(false);

  // Per-question state
  const [typed, setTyped] = useState('');
  const [hintChars, setHintChars] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const shownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const spokenKeyRef = useRef<string>('');

  const currentItem = !done ? items[index] ?? null : null;
  const word = currentItem?.word ?? null;

  const maskedExample = useMemo(() => {
    if (!word || word.subject !== 'english' || !word.example) {
      return { masked: '', found: false };
    }
    return maskWordInExample(word.example, word.word);
  }, [word]);

  const wenyanQuestion = useMemo(() => {
    if (!word || word.subject !== 'wenyan') return null;
    return buildWenyanQuizOptions(word, distractorPool);
  }, [distractorPool, word]);

  const spellingDiff = useMemo(() => {
    if (!word || word.subject !== 'english' || !submitted) return [];
    return computeSpellingDiff(typed, word.word);
  }, [submitted, typed, word]);

  // Reset per-question UI cleanly when index or queue changes
  useEffect(() => {
    setTyped('');
    setHintChars(0);
    setSelectedOption(null);
    setSubmitted(false);
    setIsCorrect(false);
    shownAtRef.current = Date.now();
    if (word?.subject === 'english') {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [index, word?.id, word?.subject]);

  // Auto-speak English prompt only for listening-dictation items (no cloze example); suppress on cloze spelling
  useEffect(() => {
    if (!word || word.subject !== 'english' || !settings.autoSpeak || done || maskedExample.found) {
      stopSpeaking();
      return;
    }
    const key = `quiz:${index}:${word.id}`;
    if (spokenKeyRef.current === key) return;
    spokenKeyRef.current = key;
    speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
  }, [done, index, maskedExample.found, settings.autoSpeak, settings.voiceGender, settings.voiceRate, word]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const recordOutcome = useCallback(
    async (passed: boolean) => {
      if (!word) return;
      const seconds = Math.max(1, Math.round((Date.now() - shownAtRef.current) / 1000));
      setSubmitted(true);
      setIsCorrect(passed);
      if (passed) {
        setCorrectCount((c) => c + 1);
      } else {
        setWrongCount((c) => c + 1);
      }
      await onRate(word.id, passed ? 3 : 1, seconds);
    },
    [onRate, word]
  );

  const handleSubmitSpelling = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      if (!word || word.subject !== 'english' || submitted) return;
      const cleanTyped = normalizeSpelling(typed);
      const cleanTarget = normalizeSpelling(word.word);
      await recordOutcome(cleanTyped.length > 0 && cleanTyped === cleanTarget);
    },
    [recordOutcome, submitted, typed, word]
  );

  const handleSelectOption = useCallback(
    async (optIdx: number) => {
      if (!word || word.subject !== 'wenyan' || !wenyanQuestion || submitted) return;
      setSelectedOption(optIdx);
      await recordOutcome(optIdx === wenyanQuestion.correctIndex);
    },
    [recordOutcome, submitted, wenyanQuestion, word]
  );

  const handleNext = useCallback(() => {
    if (index + 1 >= items.length) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, items.length]);

  const handleRestart = useCallback(() => {
    setIndex(0);
    setCorrectCount(0);
    setWrongCount(0);
    setDone(false);
    spokenKeyRef.current = '';
  }, []);

  // Keyboard shortcuts isolated safely away from inputs
  useEffect(() => {
    if (done || !word) return;
    function onKeyDown(e: KeyboardEvent) {
      const insideInput = isEditableTarget(e.target) || isEditableTarget(document.activeElement);
      if (insideInput) {
        // Allow Enter inside spelling input ONLY after submission to advance cleanly
        if (e.key === 'Enter' && submitted) {
          e.preventDefault();
          handleNext();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'r') {
        if (word!.subject === 'english' && maskedExample.found && !submitted) {
          return;
        }
        e.preventDefault();
        speakWord(word!.word, { gender: settings.voiceGender, rate: settings.voiceRate });
        return;
      }

      if (word!.subject === 'wenyan' && !submitted && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void handleSelectOption(Number(e.key) - 1);
        return;
      }

      if (submitted && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNext();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [done, handleNext, handleSelectOption, maskedExample.found, settings.voiceGender, settings.voiceRate, submitted, word]);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center">
        <h2 className="text-xl font-semibold text-[var(--ink)]">暂无可测验的词条</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">请先切换有待学或收藏/错词记录的词书。</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)]"
        >
          返回
        </button>
      </div>
    );
  }

  if (done) {
    const total = correctCount + wrongCount;
    const acc = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--ok)]" />
        <h2 className="mt-4 text-2xl font-semibold text-[var(--ink)]">测验完成</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)] tabular-nums">
          共作答 {total} 题 · 答对 {correctCount} 题 · 正确率 {acc}%
        </p>
        {wrongCount > 0 && (
          <p className="mt-1.5 text-xs text-[var(--warn)]">
            答错的 {wrongCount} 个词条已自动记入错词本，并安排稍后优先复习。
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            返回
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            再测一轮
          </button>
        </div>
      </div>
    );
  }

  if (!word) return null;

  const pct = Math.round((index / Math.max(1, items.length)) * 100);
  const revealedPrefix = hintChars > 0 ? word.word.slice(0, hintChars) : '';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          ← 退出测验
        </button>
        <div className="flex items-center gap-3 text-xs text-[var(--muted)] tabular-nums">
          <span>{title}</span>
          <span>
            <strong className="text-[var(--ink)]">{index + 1}</strong> / {items.length}
          </span>
        </div>
      </div>

      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--line)]">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Prompt Card */}
      <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        {word.subject === 'english' ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                {maskedExample.found ? '例句挖空拼写' : '看释义与听音拼写'}
              </span>
              {(!maskedExample.found || submitted) && (
                <button
                  type="button"
                  onClick={() => speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  朗读 (R)
                </button>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
                <span>释义提示</span>
                {word.pos && (
                  <span className="rounded border border-[var(--line)] bg-[var(--raised)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                    {word.pos}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-lg font-medium text-[var(--ink)]">
                {(word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2)).join('；')}
              </p>
            </div>

            {maskedExample.found && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
                <p className="text-[15px] leading-relaxed text-[var(--ink)]">{maskedExample.masked}</p>
                {word.translation && (
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">{word.translation}</p>
                )}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitSpelling(e)} className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  value={typed}
                  disabled={submitted}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label="拼写单词"
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={
                    revealedPrefix
                      ? `提示：${revealedPrefix}${'_'.repeat(Math.max(1, word.word.length - hintChars))}`
                      : '输入完整单词并按 Enter 提交…'
                  }
                  className="min-w-0 flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-3 font-mono text-base text-[var(--ink)] placeholder:text-[var(--muted)] disabled:opacity-75"
                />
                {!submitted && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setHintChars((h) => Math.min(Math.max(1, Math.floor(word.word.length / 2)), h + 1))
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      首字母提示
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:opacity-90"
                    >
                      提交
                    </button>
                  </div>
                )}
              </div>

              {revealedPrefix && !submitted && (
                <p className="text-xs text-[var(--accent)]">
                  提示前缀：<span className="font-mono font-semibold">{revealedPrefix}</span>（共 {word.word.length} 个字母）
                </p>
              )}
            </form>

            {submitted && (
              <div
                className={`rounded-xl border p-4 ${
                  isCorrect
                    ? 'border-[var(--ok)]/40 bg-[var(--ok)]/10'
                    : 'border-[var(--warn)]/40 bg-[var(--warn)]/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[var(--ok)]" />
                        <span className="text-[var(--ok)]">拼写正确，已按「认识」记录进度</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[var(--warn)]" />
                        <span className="text-[var(--warn)]">拼写有误，已记入错词本</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-ink)]"
                  >
                    {index + 1 >= items.length ? '查看结果' : '下一题'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {!isCorrect && (
                  <div className="mt-3 flex flex-wrap items-baseline gap-4 text-xs">
                    <div>
                      <span className="text-[var(--muted)]">拼写对照：</span>
                      <span className="font-mono text-sm tracking-wide">
                        {spellingDiff.map((item, i) => (
                          <span
                            key={i}
                            className={
                              item.status === 'match'
                                ? 'text-[var(--ok)]'
                                : item.status === 'wrong'
                                  ? 'font-semibold text-[var(--warn)] underline decoration-wavy'
                                  : 'text-[var(--amber)]'
                            }
                          >
                            {item.status === 'missing' ? '_' : item.char}
                          </span>
                        ))}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--muted)]">正确拼写：</span>
                      <span className="font-mono text-sm font-semibold text-[var(--ink)]">{word.word}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--muted)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--amber)]" />
                文言实词语境 4 选 1
              </span>
              <span className="font-mono text-xs text-[var(--muted)]">按 1–4 快捷选择</span>
            </div>

            <div>
              <div className="text-xs text-[var(--muted)]">
                请选择句中「<strong className="text-[var(--ink)]">{word.word}</strong>」在当前语境下的确切义项：
              </div>
              <div className="mt-2.5 rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
                <p className="font-serif-display text-lg leading-relaxed text-[var(--ink)]">
                  {highlightWordInText(word.example || word.word, word.word)}
                </p>
                {word.collocations.length > 0 && (
                  <p className="mt-1.5 text-xs text-[var(--muted)]">{word.collocations.join(' / ')}</p>
                )}
              </div>
            </div>

            {wenyanQuestion && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {wenyanQuestion.options.map((option, optIdx) => {
                  const chosen = selectedOption === optIdx;
                  const isAnswer = optIdx === wenyanQuestion.correctIndex;
                  let style = 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]';
                  if (submitted) {
                    if (isAnswer) {
                      style = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ok)]';
                    } else if (chosen) {
                      style = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                    } else {
                      style = 'border-[var(--line)] bg-[var(--surface)] opacity-60';
                    }
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => void handleSelectOption(optIdx)}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${style}`}
                    >
                      <span className="min-w-0 flex-1 font-medium">{option}</span>
                      <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:inline-block">
                        {optIdx + 1}
                      </kbd>
                    </button>
                  );
                })}
              </div>
            )}

            {submitted && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                    isCorrect ? 'text-[var(--ok)]' : 'text-[var(--warn)]'
                  }`}
                >
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      判断正确，已按「认识」记录进度
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" />
                      选择有误，已记入错词本，请查看下方完整解析
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)]"
                >
                  {index + 1 >= items.length ? '查看结果' : '下一题'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </article>

      {/* Expand full explanation card immediately on incorrect answer for instant correction */}
      {submitted && !isCorrect && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--muted)]">完整词卡解析</div>
          {word.subject === 'wenyan' ? (
            <WenyanCard
              key={`quiz-fix-${word.id}`}
              word={word}
              revealed={true}
              isFavorite={favoriteIds.has(word.id)}
              isReview={true}
              onReveal={() => {}}
              onSpeak={() => speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
              onToggleFavorite={() => void onToggleFavorite(word.id)}
            />
          ) : (
            <EnglishCard
              key={`quiz-fix-${word.id}`}
              word={word}
              revealed={true}
              isFavorite={favoriteIds.has(word.id)}
              isReview={true}
              onReveal={() => {}}
              onSpeak={() => speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
              onToggleFavorite={() => void onToggleFavorite(word.id)}
            />
          )}
        </div>
      )}
    </div>
  );
}
