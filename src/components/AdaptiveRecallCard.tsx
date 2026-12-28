import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BookMarked, CheckCircle2, HelpCircle, Star, Volume2, XCircle } from 'lucide-react';
import type { VocabWord } from '../types/vocab';
import type { AdaptivePromptType } from '../lib/studyProgression';
import {
  buildRecallWordOptions,
  buildWenyanContextQuestion,
  promptTypeLabel,
  shouldSuppressAudioForPrompt
} from '../lib/studyProgression';
import type { QaDistractorInput } from '../lib/qaStudy';
import { computeSpellingDiff, maskWordInExample, normalizeSpelling } from '../lib/quiz';
import { highlightWordInText } from '../lib/highlight';

interface AdaptiveRecallCardProps {
  word: VocabWord;
  promptType: Exclude<AdaptivePromptType, 'en-meaning'>;
  targetSenseIndex: number;
  pool: QaDistractorInput[];
  isFavorite: boolean;
  isReview: boolean;
  bookLabel?: string;
  modeLabel?: string;
  answered: boolean;
  passed: boolean;
  nextIntervalLabel: string | null;
  onComplete: (passed: boolean) => void;
  onNext: () => void;
  onSpeak: () => void;
  onToggleFavorite: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export function AdaptiveRecallCard({
  word,
  promptType,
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
  onNext,
  onSpeak,
  onToggleFavorite
}: AdaptiveRecallCardProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [hintChars, setHintChars] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
    setTyped('');
    setHintChars(0);
    if (promptType === 'en-spelling') {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [promptType, targetSenseIndex, word.id]);

  const recallQuestion = useMemo(() => {
    if (promptType !== 'en-recall-word') return null;
    return buildRecallWordOptions(word, pool, targetSenseIndex);
    // Fix options for current word/sense
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptType, targetSenseIndex, word.id]);

  const wenyanQuestion = useMemo(() => {
    if (promptType !== 'wenyan-context') return null;
    return buildWenyanContextQuestion(word, targetSenseIndex, pool);
    // Fix options for current character/sense
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptType, targetSenseIndex, word.id]);

  const maskedExample = useMemo(() => {
    if (word.subject !== 'english' || !word.example) {
      return { masked: '', found: false };
    }
    return maskWordInExample(word.example, word.word);
  }, [word]);

  const spellingDiff = useMemo(() => {
    if (!answered || promptType !== 'en-spelling') return [];
    return computeSpellingDiff(typed, word.word);
  }, [answered, promptType, typed, word.word]);

  const targetChineseMeaning =
    word.meanings[targetSenseIndex] || word.coreMeanings[0] || word.meanings[0] || '';

  const polysemyTag =
    word.meanings.length >= 2
      ? `义项 ${targetSenseIndex + 1}/${Math.min(word.meanings.length, 4)}`
      : null;

  function handleOptionClick(idx: number) {
    if (answered) return;
    setSelectedIdx(idx);
    if (promptType === 'en-recall-word' && recallQuestion) {
      onComplete(idx === recallQuestion.correctIndex);
    } else if (promptType === 'wenyan-context' && wenyanQuestion) {
      onComplete(idx === wenyanQuestion.correctIndex);
    }
  }

  function handleSpellingSubmit(e: FormEvent) {
    e.preventDefault();
    if (answered) {
      onNext();
      return;
    }
    const clean = normalizeSpelling(typed);
    if (!clean) return;
    onComplete(clean === normalizeSpelling(word.word));
  }

  const isWenyan = word.subject === 'wenyan';
  const showSpeakButton = !shouldSuppressAudioForPrompt(promptType);

  return (
    <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-7">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--muted)]">
          <span>
            {bookLabel || (isWenyan ? '文言实词' : '英语')}
            {modeLabel ? ` · ${modeLabel}` : ''} · {isReview ? '复习' : '新词'}
          </span>
          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-[var(--accent)]">
            {promptTypeLabel(promptType)}
          </span>
          {polysemyTag && (
            <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-[11px] text-[var(--ink-soft)]">
              {polysemyTag}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showSpeakButton && (
            <button
              type="button"
              onClick={onSpeak}
              aria-label={isWenyan ? '朗读字词' : '朗读单词'}
              title="朗读 (R)"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--line)] text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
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

      {/* Prompt Body: NEVER leaks target word or answer before submission */}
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

      {promptType === 'en-recall-word' && recallQuestion && (
        <div className="mt-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">根据释义与语境选出目标词</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {word.pos && (
                <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
                  {word.pos}
                </span>
              )}
              <span className="text-xl font-semibold text-[var(--ink)]">{recallQuestion.targetMeaning}</span>
            </div>
          </div>

          {((answered && word.example) || maskedExample.found) && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4 text-sm leading-relaxed text-[var(--ink)]">
              {answered ? highlightWordInText(word.example, word.word) : maskedExample.masked}
              {answered && word.translation && (
                <p className="mt-1.5 text-xs text-[var(--ink-soft)]">{word.translation}</p>
              )}
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {recallQuestion.options.map((opt, idx) => {
              const isCorrectOpt = idx === recallQuestion.correctIndex;
              const isPicked = selectedIdx === idx;
              let tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] hover:bg-[var(--raised)]';
              if (answered) {
                if (isCorrectOpt) tone = 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ink)] font-semibold';
                else if (isPicked) tone = 'border-[var(--warn)] bg-[var(--warn)]/10 text-[var(--warn)]';
                else tone = 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] opacity-60';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleOptionClick(idx)}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-4 py-3 text-left font-serif-display text-lg transition-colors ${tone}`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--line-strong)] font-mono text-xs text-[var(--muted)]">
                    {OPTION_KEYS[idx]}
                  </span>
                  <span className="flex-1">{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {promptType === 'en-spelling' && (
        <div className="mt-5 space-y-4">
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">例句填空拼写（先回忆再输入）</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {word.pos && (
                <span className="rounded-md bg-[var(--raised)] px-2 py-0.5 text-xs text-[var(--ink-soft)]">
                  {word.pos}
                </span>
              )}
              <span className="text-xl font-semibold text-[var(--ink)]">{targetChineseMeaning}</span>
            </div>
          </div>

          {((answered && word.example) || maskedExample.found) && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--raised)] p-4 text-sm leading-relaxed text-[var(--ink)]">
              {answered ? highlightWordInText(word.example, word.word) : maskedExample.masked}
              {answered && word.translation && (
                <p className="mt-1.5 text-xs text-[var(--ink-soft)]">{word.translation}</p>
              )}
            </div>
          )}

          <form onSubmit={handleSpellingSubmit} className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                ref={inputRef}
                type="text"
                disabled={answered}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={
                  hintChars > 0
                    ? `提示：${word.word.slice(0, hintChars)}...`
                    : '输入英文拼写后回车提交'
                }
                className="min-h-[46px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-2.5 font-mono text-base text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              {!answered && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setHintChars((n) => Math.min(word.word.length, n + 1))}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl border border-[var(--line-strong)] px-3.5 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    提示
                  </button>
                  <button
                    type="submit"
                    disabled={!typed.trim()}
                    className="min-h-[46px] rounded-xl bg-[var(--cta-bg)] px-5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-40"
                  >
                    确认
                  </button>
                </div>
              )}
            </div>
          </form>

          {answered && !passed && (
            <div className="rounded-xl border border-[var(--warn)]/30 bg-[var(--warn)]/10 px-4 py-3 text-sm">
              <div className="text-xs text-[var(--muted)]">正确拼写</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-serif-display text-xl font-semibold text-[var(--ink)]">{word.word}</span>
                {word.ipa && <span className="font-mono text-xs text-[var(--ink-soft)]">{word.ipa}</span>}
              </div>
              {spellingDiff.length > 0 && (
                <div className="mt-2 font-mono text-xs tracking-wider">
                  {spellingDiff.map((c, i) => (
                    <span
                      key={i}
                      className={
                        c.status === 'match'
                          ? 'text-[var(--ok)]'
                          : c.status === 'wrong'
                            ? 'text-[var(--warn)] underline'
                            : 'text-[var(--muted)]'
                      }
                    >
                      {c.char}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Post-answer feedback & Next */}
      {answered && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            {passed ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[var(--ok)]" aria-hidden="true" />
                <span className="text-[var(--ok)]">提取成功</span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-[var(--warn)]" aria-hidden="true" />
                <span className="text-[var(--warn)]">已加入错词并将在本轮稍后重现</span>
              </>
            )}
            {nextIntervalLabel && (
              <span className="text-xs font-normal text-[var(--muted)]">· 下次 {nextIntervalLabel}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onNext}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 py-2.5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90"
          >
            下一题
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  );
}
