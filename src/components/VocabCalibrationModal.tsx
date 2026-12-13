import { useCallback, useEffect, useMemo, useState } from 'react';
import { HelpCircle, Volume2, X } from 'lucide-react';
import type {
  CalibrationPoolTuple,
  CalibrationSample,
  Subject,
  UserSettings,
  VocabBandsData,
  WordProgress
} from '../types/vocab';
import { saveCalibrationSamples } from '../db/database';
import { speakWord } from '../lib/tts';

interface VocabCalibrationModalProps {
  open: boolean;
  subject: Subject;
  bandsData: VocabBandsData;
  progressList: WordProgress[];
  settings: UserSettings;
  onClose: () => void;
  onCalibrated: (samples: CalibrationSample[]) => Promise<void>;
}

interface CalibrationQuestion {
  wordId: string;
  word: string;
  ipa: string;
  band: number;
  bandLabel: string;
  options: string[];
  correctIndex: number;
}

const ENGLISH_BAND_LABELS: Record<number, string> = {
  1: '高考核心',
  2: '高考进阶 / 四级',
  3: '六级学术',
  4: '雅思高阶'
};

const WENYAN_BAND_LABELS: Record<number, string> = {
  1: '核心 120',
  2: '教材精讲 80',
  3: '经典拓展 1000'
};

function shuffle<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestions(
  subject: Subject,
  bandsData: VocabBandsData,
  progressList: WordProgress[]
): CalibrationQuestion[] {
  const learnedIds = new Set(progressList.map((p) => p.wordId));
  const pools =
    subject === 'english' ? bandsData.english.calibrationPools : bandsData.wenyan.calibrationPools;
  const bandKeys = subject === 'english' ? (['1', '2', '3', '4'] as const) : (['1', '2', '3'] as const);
  const labels = subject === 'english' ? ENGLISH_BAND_LABELS : WENYAN_BAND_LABELS;

  const allMeanings: string[] = [];
  for (const bk of bandKeys) {
    for (const tuple of (pools as Record<string, CalibrationPoolTuple[]>)[bk] || []) {
      if (tuple[3]) allMeanings.push(tuple[3]);
    }
  }

  const questions: CalibrationQuestion[] = [];
  for (const bk of bandKeys) {
    const bandNum = Number(bk);
    const pool = (pools as Record<string, CalibrationPoolTuple[]>)[bk] || [];
    const unseen = shuffle(pool.filter((t) => !learnedIds.has(t[0])));
    const seen = shuffle(pool.filter((t) => learnedIds.has(t[0])));
    const picked = [...unseen, ...seen].slice(0, 5);

    for (const [wordId, word, ipa, correctMeaning] of picked) {
      const distractors: string[] = [];
      const used = new Set<string>([correctMeaning]);
      for (const m of shuffle(allMeanings)) {
        if (distractors.length >= 3) break;
        if (!used.has(m)) {
          used.add(m);
          distractors.push(m);
        }
      }
      const options = shuffle([correctMeaning, ...distractors]);
      questions.push({
        wordId,
        word,
        ipa,
        band: bandNum,
        bandLabel: labels[bandNum] || `层级 ${bandNum}`,
        options,
        correctIndex: options.indexOf(correctMeaning)
      });
    }
  }

  // Interleave difficulty bands gently (1, 2, 3, 4, 1, 2, 3, 4...) for smooth pacing
  const interleaved: CalibrationQuestion[] = [];
  const perBand = 5;
  const numBands = bandKeys.length;
  for (let round = 0; round < perBand; round += 1) {
    for (let b = 0; b < numBands; b += 1) {
      const item = questions[b * perBand + round];
      if (item) interleaved.push(item);
    }
  }
  return interleaved;
}

export function VocabCalibrationModal({
  open,
  subject,
  bandsData,
  progressList,
  settings,
  onClose,
  onCalibrated
}: VocabCalibrationModalProps) {
  const [questions, setQuestions] = useState<CalibrationQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<CalibrationSample[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuestions(buildQuestions(subject, bandsData, progressList));
    setIndex(0);
    setAnswers([]);
    setSaving(false);
    // Only regenerate fresh random sample set when opening modal or changing subject
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject]);

  const current = useMemo(() => questions[index] ?? null, [index, questions]);

  const handleAnswer = useCallback(
    async (known: boolean) => {
      if (!current || saving) return;
      const sample: CalibrationSample = {
        wordId: current.wordId,
        subject,
        band: current.band,
        known,
        testedAt: Date.now()
      };
      const nextAnswers = [...answers, sample];
      setAnswers(nextAnswers);

      if (index + 1 >= questions.length) {
        setSaving(true);
        try {
          const merged = await saveCalibrationSamples(nextAnswers);
          await onCalibrated(merged);
          onClose();
        } finally {
          setSaving(false);
        }
      } else {
        setIndex((i) => i + 1);
      }
    },
    [answers, current, index, onCalibrated, onClose, questions.length, saving, subject]
  );

  // Keyboard shortcuts: 1-4 pick option, Space / 0 marks "不认识"
  useEffect(() => {
    if (!open || !current || saving) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < current!.options.length) {
          e.preventDefault();
          void handleAnswer(idx === current!.correctIndex);
        }
        return;
      }
      if (e.key === '0' || e.key === ' ') {
        e.preventDefault();
        void handleAnswer(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, handleAnswer, open, saving]);

  if (!open || !current) return null;

  const pct = Math.round(((index + 1) / Math.max(1, questions.length)) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calib-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="calib-modal-title" className="text-base font-semibold text-[var(--ink)]">
              {subject === 'english' ? '英语词汇量精准校准' : '文言实词量精准校准'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              按难度分层抽样 · 不确定请直接点「不认识」以保证预测最准
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
          <span className="rounded-md border border-[var(--line)] bg-[var(--raised)] px-2 py-0.5 text-[11px] text-[var(--ink-soft)]">
            {current.bandLabel}
          </span>
          <span>
            <strong className="text-[var(--ink)]">{index + 1}</strong> / {questions.length}
          </span>
        </div>
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--raised)]">
          <div className="h-full bg-[var(--accent)] transition-all duration-200" style={{ width: `${pct}%` }} />
        </div>

        {/* Target Word */}
        <div className="my-5 flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-4">
          <div className="min-w-0">
            <div className="font-serif-display truncate text-3xl font-semibold text-[var(--ink)]">
              {current.word}
            </div>
            {current.ipa && (
              <div className="mt-1 font-mono text-xs text-[var(--muted)]">{current.ipa}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              speakWord(current.word, { gender: settings.voiceGender, rate: settings.voiceRate })
            }
            aria-label="朗读"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:bg-[var(--raised)]"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {/* 4 choices */}
        <div className="grid gap-2">
          {current.options.map((opt, i) => (
            <button
              key={i}
              type="button"
              disabled={saving}
              onClick={() => void handleAnswer(i === current.correctIndex)}
              className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-left text-sm text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--raised)] disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">{opt}</span>
              <kbd className="hidden rounded border border-[var(--line-strong)] bg-[var(--raised)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:inline-block">
                {i + 1}
              </kbd>
            </button>
          ))}
        </div>

        {/* Explicit Unfamiliar button to prevent guessing inflation */}
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleAnswer(false)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--raised)]/60 py-2.5 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          不认识 / 跳过不猜（快捷键 Space）
        </button>
      </div>
    </div>
  );
}
