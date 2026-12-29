import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Eye,
  Headphones,
  Star,
  Volume2,
  XCircle
} from 'lucide-react';
import type { ReviewRating, SecondaryMeaningEntry, VocabWord } from '../types/vocab';
import type { AdaptivePromptType, KeyWordReason } from '../lib/studyProgression';
import {
  buildEnglishContextQuestion,
  buildWenyanContextQuestion,
  checkChineseTranslationMatch,
  promptTypeLabel
} from '../lib/studyProgression';
import { buildQaOptions, type QaDistractorInput } from '../lib/qaStudy';
import { getSecondaryMeaning } from '../lib/secondaryMeanings';
import { highlightWordInText } from '../lib/highlight';

interface AdaptiveRecallCardProps {
  word: VocabWord;
  promptType: Exclude<AdaptivePromptType, 'en-meaning'>;
  keyWordReason?: KeyWordReason;
  targetSenseIndex: number;
  pool: QaDistractorInput[];
  isFavorite: boolean;
  isReview: boolean;
  bookLabel?: string;
  modeLabel?: string;
  answered: boolean;
  passed: boolean;
  nextIntervalLabel: string | null;
  onComplete: (passed: boolean, ratingOverride?: ReviewRating) => void;
  onOverridePass?: () => void;
  onNext: () => void;
  onSpeak: (rateOverride?: number) => void;
  onToggleFavorite: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export function AdaptiveRecallCard({
  word,
  promptType,
  keyWordReason,
  targetSenseIndex,
  pool,
  isFavorite,
  isReview,
  bookLabel,
  modeLabel,
  answered,
  passed,
  nextIntervalLabel,
  onComplete,
  onOverridePass,
  onNext,
  onSpeak,
  onToggleFavorite
}: AdaptiveRecallCardProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [typedChecked, setTypedChecked] = useState(false);
  const [selfReveal, setSelfReveal] = useState(false);
  const [peekWord, setPeekWord] = useState(false);
  const [secondaryEntry, setSecondaryEntry] = useState<SecondaryMeaningEntry | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
    setTyped('');
    setTypedChecked(false);
    setSelfReveal(false);
    setPeekWord(false);
    setSecondaryEntry(null);
    if (promptType === 'en-translate') {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [promptType, targetSenseIndex, word.id]);

  useEffect(() => {
    if (word.subject !== 'english') return;
    let cancelled = false;
    void getSecondaryMeaning(word.word).then((entry) => {
      if (!cancelled) setSecondaryEntry(entry);
    });
    return () => {
      cancelled = true;
    };
  }, [word.subject, word.word]);

  const contextQuestion = useMemo(() => {
    if (promptType !== 'en-context-meaning') return null;
    return buildEnglishContextQuestion(word, targetSenseIndex, pool);
    // Fix options for current word/sense
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptType, targetSenseIndex, word.id]);

  const listenQuestion = useMemo(() => {
    if (promptType !== 'en-listen-meaning') return null;
    const rawTarget =
      word.coreMeanings[targetSenseIndex] ||
      word.meanings[targetSenseIndex] ||
      word.coreMeanings[0] ||
      word.meanings[0] ||
      '';
    const qa = buildQaOptions(
      {
        ...word,
        coreMeanings: [rawTarget || word.meanings[0] || ''],
        meanings: word.meanings.length > 0 ? word.meanings : [rawTarget]
      },
      pool
    );
    const options = qa.options.slice(0, 4);
    let correctIndex = qa.correctIndices[0] ?? 0;
    if (correctIndex >= options.length) {
      const targetText = qa.correctAnswers[0] || rawTarget;
      options[0] = targetText;
      correctIndex = 0;
    }
    return { options, correctIndex };
    // Fix options for current word/sense
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptType, targetSenseIndex, word.id]);

  const wenyanQuestion = useMemo(() => {
    if (promptType !== 'wenyan-context') return null;
    return buildWenyanContextQuestion(word, targetSenseIndex, pool);
    // Fix options for current character/sense
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptType, targetSenseIndex, word.id]);

  const isWenyan = word.subject === 'wenyan';
  const isExpression = word.category === 'expression';
  const primaryMeanings =
    word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2);
  const fullMeaningsText =
    word.meanings.length > 0 ? word.meanings.join('；') : primaryMeanings.join('；');

  const polysemyTag =
    word.meanings.length >= 2
      ? `义项 ${targetSenseIndex + 1}/${Math.min(word.meanings.length, 4)}`
      : null;

  function handleOptionClick(idx: number) {
    if (answered) return;
    setSelectedIdx(idx);
    if (promptType === 'en-context-meaning' && contextQuestion) {
      onComplete(idx === contextQuestion.correctIndex);
    } else if (promptType === 'en-listen-meaning' && listenQuestion) {
      onComplete(idx === listenQuestion.correctIndex);
    } else if (promptType === 'wenyan-context' && wenyanQuestion) {
      onComplete(idx === wenyanQuestion.correctIndex);
    }
  }

  function handleTranslateSubmit(e: FormEvent) {
    e.preventDefault();
    if (answered) {
      onNext();
      return;
    }
    if (selfReveal) return;
    if (!typed.trim()) {
      setSelfReveal(true);
      return;
    }
    setTypedChecked(true);
    const res = checkChineseTranslationMatch(typed, word, secondaryEntry);
    onComplete(res.matched, res.matched ? 3 : 1);
  }

  // Keyboard 1-4 selection for choice-based prompts
  useEffect(() => {
    if (answered) return;
    const activeOpts =
      promptType === 'en-context-meaning'
        ? contextQuestion?.options
        : promptType === 'en-listen-meaning'
          ? listenQuestion?.options
          : promptType === 'wenyan-context'
            ? wenyanQuestion?.options
            : undefined;
    if (!activeOpts || activeOpts.length === 0) return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < activeOpts!.length) {
          e.preventDefault();
          handleOptionClick(idx);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
          <span>
            {bookLabel || (isWenyan ? '文言实词' : '英语')}
            {modeLabel ? ` · ${modeLabel}` : ''} · {isReview ? '复习' : '新词'}
          </span>
          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
            {promptTypeLabel(promptType)}
          </span>
          {promptType === 'en-translate' && keyWordReason && (
            <span className="rounded-md border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-1.5 py-0.5 text-[11px] text-[var(--amber)]">
              {keyWordReason}
            </span>
          )}
          {polysemyTag && (
            <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11px] text-[var(--ink-soft)]">
              {polysemyTag}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSpeak()}
            aria-label={isWenyan ? '朗读字词' : '朗读单词'}
            title="朗读 (R)"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--line)] text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? '取消收藏' : '收藏'}
            aria-pressed={isFavorite}
            title="收藏 (S)"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
              isFavorite
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
            }`}
          >
            <Star className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 1. Wenyan Context */}
      {promptType === 'wenyan-context' && wenyanQuestion && (
        <div className="mt-5 space-y-4">
          <div className="flex items-baseline gap-3">
            <h2 className="font-serif-display text-4xl font-semibold text-[var(--ink)] sm:text-5xl">
              {word.word}
            </h2>
            {word.ipa && <span className="font-mono text-sm text-[var(--ink-soft)]">{word.ipa}</span>}
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              <span>语境例句</span>
              {wenyanQuestion.source && <span>· {wenyanQuestion.source}</span>}
            </div>
            <p className="font-serif-display mt-2 text-lg leading-relaxed text-[var(--ink)]">
              {highlightWordInText(wenyanQuestion.sentence, word.word)}
            </p>
            {answered && (wenyanQuestion.translation || word.translation) && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                {wenyanQuestion.translation || word.translation}
              </p>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {wenyanQuestion.options.map((opt, idx) => {
              const isCorrectOpt = idx === wenyanQuestion.correctIndex;
              const isPicked = selectedIdx === idx;
              let tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--raised)]';
              if (answered) {
                if (isCorrectOpt) tone = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ink)] font-medium';
                else if (isPicked) tone = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                else tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] opacity-60';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleOptionClick(idx)}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${tone}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--line-strong)] font-mono text-xs text-[var(--muted)]">
                    {OPTION_KEYS[idx]}
                  </span>
                  <span className="flex-1 leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. English Key Word: 英译中 (active recall + optional Chinese input or 1-tap self-check) */}
      {promptType === 'en-translate' && (
        <div className="mt-5 space-y-4">
          <div className="py-2">
            <div className="text-xs font-medium text-[var(--muted)]">重点词 · 英译中</div>
            <h2
              className={`font-serif-display mt-1.5 text-balance break-words font-semibold tracking-tight text-[var(--ink)] ${
                isExpression ? 'text-2xl leading-snug sm:text-3xl' : 'text-[38px] leading-[1.12] sm:text-5xl'
              }`}
            >
              {word.word}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {word.ipa && <span className="font-mono text-sm text-[var(--ink-soft)]">{word.ipa}</span>}
              {word.pos && (
                <span className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
                  {word.pos}
                </span>
              )}
            </div>
          </div>

          {word.example && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
              <div className="text-xs font-medium text-[var(--muted)]">语境参考 · 先英译中</div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--ink)]">
                {highlightWordInText(word.example, word.word)}
              </p>
              {(answered || selfReveal) && word.translation && (
                <p className="mt-2 border-t border-[var(--line)] pt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                  {word.translation}
                </p>
              )}
            </div>
          )}

          {!answered && !selfReveal && (
            <div className="space-y-2.5">
              <form onSubmit={handleTranslateSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="输入中文意思回车核对，或点下方直接核对"
                  aria-label="输入中文意思"
                  className="min-h-[46px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="min-h-[46px] shrink-0 rounded-xl bg-[var(--cta-bg)] px-5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
                >
                  核对
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelfReveal(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                >
                  <Eye className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  已想出中文，核对释义
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(false, 1)}
                  className="min-h-[44px] rounded-xl px-3 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                >
                  没想出，看答案
                </button>
              </div>
            </div>
          )}

          {selfReveal && !answered && (
            <div className="animate-card-reveal space-y-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              {secondaryEntry && (
                <div className="rounded-lg border border-[var(--amber)]/35 bg-[var(--amber)]/10 p-3 text-xs">
                  <div className="font-semibold text-[var(--amber)]">高频熟词生义</div>
                  <div className="mt-1 text-[var(--ink)]">
                    熟义：{secondaryEntry.commonMeaning} · <strong>考场生义：{secondaryEntry.secondaryMeaning}</strong>
                  </div>
                </div>
              )}
              <div>
                <div className="text-xs font-medium text-[var(--muted)]">标准中文释义</div>
                <p className="mt-1 text-lg font-medium leading-relaxed text-[var(--ink)]">
                  {fullMeaningsText}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onComplete(false, 1)}
                  className="min-h-[48px] rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 text-sm font-medium text-[var(--warn)] hover:opacity-90"
                >
                  没想出
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(true, 2)}
                  className="min-h-[48px] rounded-xl border border-[var(--amber)]/40 bg-[var(--amber)]/10 text-sm font-medium text-[var(--amber)] hover:opacity-90"
                >
                  有点模糊
                </button>
                <button
                  type="button"
                  onClick={() => onComplete(true, 3)}
                  className="min-h-[48px] rounded-xl border border-[var(--ok)]/40 bg-[var(--ok)]/10 text-sm font-medium text-[var(--ok)] hover:opacity-90"
                >
                  想对了
                </button>
              </div>
            </div>
          )}

          {answered && (
            <div className="animate-card-reveal space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              {secondaryEntry && (
                <div className="rounded-lg border border-[var(--amber)]/35 bg-[var(--amber)]/10 p-3 text-xs">
                  <div className="font-semibold text-[var(--amber)]">高频熟词生义</div>
                  <div className="mt-1 text-[var(--ink)]">
                    熟义：{secondaryEntry.commonMeaning} · <strong>考场生义：{secondaryEntry.secondaryMeaning}</strong>
                  </div>
                </div>
              )}
              <div>
                <div className="text-xs font-medium text-[var(--muted)]">标准中文释义</div>
                <p className="mt-1 text-base font-medium leading-relaxed text-[var(--ink)]">
                  {fullMeaningsText}
                </p>
              </div>
              {typedChecked && typed.trim() && (
                <p className="text-xs text-[var(--ink-soft)]">
                  你的作答：<span className="font-medium text-[var(--ink)]">{typed}</span>
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. English Context -> Chinese meaning */}
      {promptType === 'en-context-meaning' && contextQuestion && (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
              <span>结合语境，选出「{word.word}」的中文意思</span>
              {word.pos && (
                <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink-soft)]">
                  {word.pos}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-lg leading-relaxed text-[var(--ink)]">
              {highlightWordInText(contextQuestion.sentence, word.word)}
            </p>
            {answered && word.translation && (
              <p className="mt-2 border-t border-[var(--line)] pt-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                {word.translation}
              </p>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {contextQuestion.options.map((opt, idx) => {
              const isCorrectOpt = idx === contextQuestion.correctIndex;
              const isPicked = selectedIdx === idx;
              let tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--raised)]';
              if (answered) {
                if (isCorrectOpt) tone = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ink)] font-medium';
                else if (isPicked) tone = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                else tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] opacity-60';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleOptionClick(idx)}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${tone}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--line-strong)] font-mono text-xs text-[var(--muted)]">
                    {OPTION_KEYS[idx]}
                  </span>
                  <span className="flex-1 leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. English Listen -> Chinese meaning */}
      {promptType === 'en-listen-meaning' && listenQuestion && (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-5 text-center">
            {answered || peekWord ? (
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[var(--ink)] sm:text-4xl">
                  {word.word}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--ink-soft)]">
                  {word.ipa && <span className="font-mono">{word.ipa}</span>}
                  {word.pos && (
                    <span className="rounded bg-[var(--surface)] px-1.5 py-0.5">{word.pos}</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Headphones className="mx-auto h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
                <div className="text-sm font-medium text-[var(--ink)]">听发音，选出对应中文意思</div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onSpeak()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                播放读音 (R)
              </button>
              <button
                type="button"
                onClick={() => onSpeak(0.75)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                慢速再听
              </button>
              {!answered && !peekWord && (
                <button
                  type="button"
                  onClick={() => setPeekWord(true)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--line)] px-3 text-xs text-[var(--ink-soft)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  看一眼词形
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {listenQuestion.options.map((opt, idx) => {
              const isCorrectOpt = idx === listenQuestion.correctIndex;
              const isPicked = selectedIdx === idx;
              let tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--raised)]';
              if (answered) {
                if (isCorrectOpt) tone = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ink)] font-medium';
                else if (isPicked) tone = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                else tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] opacity-60';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleOptionClick(idx)}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${tone}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--line-strong)] font-mono text-xs text-[var(--muted)]">
                    {OPTION_KEYS[idx]}
                  </span>
                  <span className="flex-1 leading-snug">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Post-answer footer */}
      {answered && (
        <div className="animate-card-reveal mt-5 space-y-3 border-t border-[var(--line)] pt-4">
          {promptType !== 'en-translate' && word.meanings.length > 1 && (
            <div className="text-xs text-[var(--ink-soft)]">
              <span className="text-[var(--muted)]">完整释义：</span>
              {word.meanings.join('；')}
            </div>
          )}

          {promptType === 'en-listen-meaning' && word.example && (
            <div className="rounded-xl bg-[var(--raised)] p-3 text-xs leading-relaxed text-[var(--ink-soft)]">
              <div className="text-[var(--ink)]">{highlightWordInText(word.example, word.word)}</div>
              {word.translation && <div className="mt-1">{word.translation}</div>}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {passed ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ok)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  回答正确
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--warn)]">
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  已加入错词，稍后再练
                </span>
              )}
              {nextIntervalLabel && (
                <span className="text-xs text-[var(--muted)]">· {nextIntervalLabel}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {promptType === 'en-translate' &&
                typedChecked &&
                typed.trim().length > 0 &&
                !passed &&
                onOverridePass && (
                  <button
                    type="button"
                    onClick={onOverridePass}
                    className="min-h-[42px] rounded-xl border border-[var(--line-strong)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
                  >
                    意思相近，算我想对了
                  </button>
                )}
              <button
                type="button"
                onClick={onNext}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                下一题
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
