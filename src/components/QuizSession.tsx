import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  Headphones,
  RotateCcw,
  Volume2,
  XCircle
} from 'lucide-react';
import type { ReviewRating, SecondaryMeaningEntry, UserSettings } from '../types/vocab';
import type { QueueItem } from '../pages/TodayPage';
import { buildWenyanQuizOptions } from '../lib/quiz';
import { buildQaOptions, type QaDistractorInput } from '../lib/qaStudy';
import {
  buildEnglishContextQuestion,
  checkChineseTranslationMatch,
  evaluateKeyEnglishWord,
  promptTypeLabel,
  resolveAdaptivePromptType
} from '../lib/studyProgression';
import { getSecondaryMeaning } from '../lib/secondaryMeanings';
import { highlightWordInText } from '../lib/highlight';
import { speakWord, stopSpeaking } from '../lib/tts';
import { EnglishCard } from './EnglishCard';
import { WenyanCard } from './WenyanCard';

interface QuizSessionProps {
  items: QueueItem[];
  distractorPool: QaDistractorInput[];
  title: string;
  settings: UserSettings;
  favoriteIds: Set<string>;
  mistakeWordIds?: Set<string>;
  secondaryKeySet?: Set<string>;
  priorityWordSet?: Set<string>;
  onRate: (wordId: string, rating: ReviewRating, seconds: number) => Promise<void>;
  onToggleFavorite: (wordId: string) => Promise<void>;
  onExit: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function isEditableTarget(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

export function QuizSession({
  items,
  distractorPool,
  title,
  settings,
  favoriteIds,
  mistakeWordIds,
  secondaryKeySet,
  priorityWordSet,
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
  const [selfReveal, setSelfReveal] = useState(false);
  const [peekWord, setPeekWord] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [secondaryEntry, setSecondaryEntry] = useState<SecondaryMeaningEntry | null>(null);

  const shownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const spokenKeyRef = useRef<string>('');

  const currentItem = !done ? items[index] ?? null : null;
  const word = currentItem?.word ?? null;

  const keyInfo = useMemo(() => {
    if (!word || !currentItem) return { isKey: false as const };
    return evaluateKeyEnglishWord(word, {
      isFavorite: favoriteIds.has(word.id),
      isMistake: mistakeWordIds?.has(word.id) ?? false,
      progress: currentItem.progress,
      secondaryKeySet,
      priorityWordSet
    });
  }, [currentItem, favoriteIds, mistakeWordIds, priorityWordSet, secondaryKeySet, word]);

  const promptType = useMemo(() => {
    if (!word || !currentItem) return 'en-meaning' as const;
    return resolveAdaptivePromptType(word, currentItem.progress, {
      index,
      isKeyWord: keyInfo.isKey
    });
  }, [currentItem, index, keyInfo.isKey, word]);

  const wenyanStringPool = useMemo(
    () => distractorPool.map((d) => (typeof d === 'string' ? d : d.meaning)).filter(Boolean),
    [distractorPool]
  );

  const englishChoiceQuestion = useMemo(() => {
    if (!word || word.subject !== 'english' || promptType === 'en-translate') return null;
    if (promptType === 'en-context-meaning') {
      const q = buildEnglishContextQuestion(word, 0, distractorPool);
      return { options: q.options, correctIndex: q.correctIndex };
    }
    const qa = buildQaOptions(
      {
        ...word,
        coreMeanings: [word.coreMeanings[0] || word.meanings[0] || ''],
        meanings: word.meanings.length > 0 ? word.meanings : ['']
      },
      distractorPool
    );
    const options = qa.options.slice(0, 4);
    let correctIndex = qa.correctIndices[0] ?? 0;
    if (correctIndex >= options.length) {
      options[0] = qa.correctAnswers[0] || word.coreMeanings[0] || word.meanings[0] || '';
      correctIndex = 0;
    }
    return { options, correctIndex };
    // Lock options per card index
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, promptType, word?.id]);

  const wenyanQuestion = useMemo(() => {
    if (!word || word.subject !== 'wenyan') return null;
    return buildWenyanQuizOptions(word, wenyanStringPool);
  }, [wenyanStringPool, word]);

  // Reset per-question UI cleanly when index or word changes
  useEffect(() => {
    setTyped('');
    setSelfReveal(false);
    setPeekWord(false);
    setSelectedOption(null);
    setSubmitted(false);
    setIsCorrect(false);
    setSecondaryEntry(null);
    shownAtRef.current = Date.now();
    if (word?.subject === 'english' && promptType === 'en-translate') {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [index, promptType, word?.id, word?.subject]);

  useEffect(() => {
    if (!word || word.subject !== 'english') return;
    let cancelled = false;
    void getSecondaryMeaning(word.word).then((entry) => {
      if (!cancelled) setSecondaryEntry(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [word]);

  // Auto-speak English prompt (always for listening prompts; otherwise follows user preference)
  useEffect(() => {
    if (!word || word.subject !== 'english' || done) {
      stopSpeaking();
      return;
    }
    if (promptType !== 'en-listen-meaning' && !settings.autoSpeak) {
      stopSpeaking();
      return;
    }
    const key = `quiz:${index}:${word.id}`;
    if (spokenKeyRef.current === key) return;
    spokenKeyRef.current = key;
    speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate });
  }, [done, index, promptType, settings.autoSpeak, settings.voiceGender, settings.voiceRate, word]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const recordOutcome = useCallback(
    async (passed: boolean, ratingOverride?: ReviewRating) => {
      if (!word || submitted) return;
      const seconds = Math.max(1, Math.round((Date.now() - shownAtRef.current) / 1000));
      setSubmitted(true);
      setIsCorrect(passed);
      if (passed) setCorrectCount((c) => c + 1);
      else setWrongCount((c) => c + 1);
      await onRate(word.id, ratingOverride ?? (passed ? 3 : 1), seconds);
    },
    [onRate, submitted, word]
  );

  const handleSubmitTranslation = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      if (!word || word.subject !== 'english' || submitted) return;
      if (!typed.trim()) {
        setSelfReveal(true);
        return;
      }
      const match = checkChineseTranslationMatch(typed, word, secondaryEntry);
      await recordOutcome(match.matched, match.matched ? 3 : 1);
    },
    [recordOutcome, secondaryEntry, submitted, typed, word]
  );

  const handleSelectOption = useCallback(
    async (optIdx: number) => {
      if (!word || submitted) return;
      if (word.subject === 'wenyan' && wenyanQuestion) {
        setSelectedOption(optIdx);
        await recordOutcome(optIdx === wenyanQuestion.correctIndex);
      } else if (word.subject === 'english' && englishChoiceQuestion) {
        setSelectedOption(optIdx);
        await recordOutcome(optIdx === englishChoiceQuestion.correctIndex);
      }
    },
    [englishChoiceQuestion, recordOutcome, submitted, wenyanQuestion, word]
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
        if (e.key === 'Enter' && submitted) {
          e.preventDefault();
          handleNext();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'r' && word!.subject === 'english') {
        e.preventDefault();
        speakWord(word!.word, { gender: settings.voiceGender, rate: settings.voiceRate });
        return;
      }

      const canPickByNumber =
        !submitted &&
        (word!.subject === 'wenyan' || promptType !== 'en-translate') &&
        ['1', '2', '3', '4'].includes(e.key);
      if (canPickByNumber) {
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
  }, [done, handleNext, handleSelectOption, promptType, settings.voiceGender, settings.voiceRate, submitted, word]);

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
  const fullMeaningsText = (word.meanings.length > 0 ? word.meanings : word.coreMeanings).join('；');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] text-sm text-[var(--ink-soft)] hover:text-[var(--ink)]"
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
      <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-8">
        {word.subject === 'english' ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--muted)]">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent)]">
                  {promptTypeLabel(promptType)}
                </span>
                {promptType === 'en-translate' && keyInfo.reason && (
                  <span className="rounded-md border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[11px] text-[var(--amber)]">
                    {keyInfo.reason}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => speakWord(word.word, { gender: settings.voiceGender, rate: settings.voiceRate })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                朗读 (R)
              </button>
            </div>

            {promptType === 'en-translate' ? (
              <div className="space-y-4">
                <div>
                  <div className="text-xs text-[var(--muted)]">重点词 · 英译中</div>
                  <h2 className="font-serif-display mt-1 text-3xl font-semibold text-[var(--ink)] sm:text-4xl">
                    {word.word}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
                    {word.ipa && <span className="font-mono">{word.ipa}</span>}
                    {word.pos && (
                      <span className="rounded border border-[var(--line)] bg-[var(--raised)] px-1.5 py-0.5">
                        {word.pos}
                      </span>
                    )}
                  </div>
                </div>

                {word.example && (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
                    <p className="text-[15px] leading-relaxed text-[var(--ink)]">
                      {highlightWordInText(word.example, word.word)}
                    </p>
                    {(submitted || selfReveal) && word.translation && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">
                        {word.translation}
                      </p>
                    )}
                  </div>
                )}

                {!submitted && !selfReveal && (
                  <div className="space-y-2.5">
                    <form onSubmit={(e) => void handleSubmitTranslation(e)} className="flex flex-col gap-2 sm:flex-row">
                      <input
                        ref={inputRef}
                        type="text"
                        value={typed}
                        autoComplete="off"
                        aria-label="输入中文意思"
                        onChange={(e) => setTyped(e.target.value)}
                        placeholder="输入中文意思回车核对，或点下方直接核对"
                        className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="submit"
                        className="min-h-[46px] rounded-xl bg-[var(--cta-bg)] px-5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
                      >
                        核对
                      </button>
                    </form>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelfReveal(true)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                      >
                        <Eye className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        直接核对释义
                      </button>
                      <button
                        type="button"
                        onClick={() => void recordOutcome(false, 1)}
                        className="min-h-[44px] rounded-xl px-3 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                      >
                        没想出，看答案
                      </button>
                    </div>
                  </div>
                )}

                {selfReveal && !submitted && (
                  <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
                    <div className="text-xs text-[var(--muted)]">标准中文释义</div>
                    <p className="text-base font-medium text-[var(--ink)]">{fullMeaningsText}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void recordOutcome(false, 1)}
                        className="min-h-[46px] rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 text-sm font-medium text-[var(--warn)]"
                      >
                        没想出
                      </button>
                      <button
                        type="button"
                        onClick={() => void recordOutcome(true, 3)}
                        className="min-h-[46px] rounded-xl border border-[var(--ok)]/40 bg-[var(--ok)]/10 text-sm font-medium text-[var(--ok)]"
                      >
                        想对了
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : promptType === 'en-listen-meaning' ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-5 text-center">
                {submitted || peekWord ? (
                  <h2 className="font-serif-display text-3xl font-semibold text-[var(--ink)]">{word.word}</h2>
                ) : (
                  <div className="space-y-2">
                    <Headphones className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
                    <div className="text-sm font-medium text-[var(--ink)]">听发音，选出中文意思</div>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakWord(word.word, { gender: settings.voiceGender, rate: 0.75 })}
                    className="min-h-[40px] rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    慢速再听
                  </button>
                  {!submitted && !peekWord && (
                    <button
                      type="button"
                      onClick={() => setPeekWord(true)}
                      className="min-h-[40px] rounded-xl border border-[var(--line)] px-3 text-xs text-[var(--ink-soft)] hover:bg-[var(--surface)]"
                    >
                      看一眼词形
                    </button>
                  )}
                </div>
              </div>
            ) : promptType === 'en-context-meaning' ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
                <div className="text-xs text-[var(--muted)]">结合语境，选出「{word.word}」的中文意思</div>
                <p className="mt-2 text-lg leading-relaxed text-[var(--ink)]">
                  {highlightWordInText(word.example || word.word, word.word)}
                </p>
                {submitted && word.translation && (
                  <p className="mt-2 text-xs text-[var(--ink-soft)]">{word.translation}</p>
                )}
              </div>
            ) : (
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[var(--ink)] sm:text-4xl">
                  {word.word}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-soft)]">
                  {word.ipa && <span className="font-mono">{word.ipa}</span>}
                  {word.pos && (
                    <span className="rounded border border-[var(--line)] bg-[var(--raised)] px-1.5 py-0.5">
                      {word.pos}
                    </span>
                  )}
                </div>
              </div>
            )}

            {englishChoiceQuestion && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {englishChoiceQuestion.options.map((opt, optIdx) => {
                  const chosen = selectedOption === optIdx;
                  const isAnswer = optIdx === englishChoiceQuestion.correctIndex;
                  let style = 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]';
                  if (submitted) {
                    if (isAnswer) style = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ok)]';
                    else if (chosen) style = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                    else style = 'border-[var(--line)] bg-[var(--surface)] opacity-60';
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => void handleSelectOption(optIdx)}
                      className={`flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${style}`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--line-strong)] font-mono text-xs text-[var(--muted)]">
                          {OPTION_KEYS[optIdx]}
                        </span>
                        <span className="font-medium leading-snug">{opt}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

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
                        <span className="text-[var(--ok)]">答对，已按「认识」记录进度</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-[var(--warn)]" />
                        <span className="text-[var(--warn)]">答错，已记入错词本</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-4 py-1.5 text-xs font-medium text-[var(--cta-ink)]"
                  >
                    {index + 1 >= items.length ? '查看结果' : '下一题'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                {promptType === 'en-translate' && (
                  <p className="mt-2 text-xs text-[var(--ink-soft)]">
                    标准释义：<strong className="text-[var(--ink)]">{fullMeaningsText}</strong>
                  </p>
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
                      className={`flex min-h-[48px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${style}`}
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
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)]"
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
