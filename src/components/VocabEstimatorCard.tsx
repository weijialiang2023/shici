import { useEffect, useMemo, useState } from 'react';
import { Crosshair, Sparkles, Trash2 } from 'lucide-react';
import type { CalibrationSample, Subject, UserSettings, VocabBandsData, WordProgress } from '../types/vocab';
import { clearCalibrationSamples, getCalibrationSamples } from '../db/database';
import { estimateVocabulary, loadVocabBands } from '../lib/vocabEstimator';
import { VocabCalibrationModal } from './VocabCalibrationModal';

interface VocabEstimatorCardProps {
  progressList: WordProgress[];
  settings: UserSettings;
}

export function VocabEstimatorCard({ progressList, settings }: VocabEstimatorCardProps) {
  const [subject, setSubject] = useState<Subject>(
    settings.activeBookId === 'wenyan' ||
      settings.activeBookId === 'curated' ||
      settings.activeBookId === 'zhongkao_wenyan'
      ? 'wenyan'
      : 'english'
  );
  const [bandsData, setBandsData] = useState<VocabBandsData | null>(null);
  const [calibrationSamples, setCalibrationSamples] = useState<CalibrationSample[]>([]);
  const [calibOpen, setCalibOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([loadVocabBands(), getCalibrationSamples()]).then(([bands, samples]) => {
      if (cancelled) return;
      setBandsData(bands);
      setCalibrationSamples(samples);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const estimate = useMemo(() => {
    if (!bandsData) return null;
    return estimateVocabulary({
      subject,
      progressList,
      calibrationSamples,
      bandsData
    });
  }, [bandsData, calibrationSamples, progressList, subject]);

  const subjectCalibCount = useMemo(
    () => calibrationSamples.filter((s) => s.subject === subject).length,
    [calibrationSamples, subject]
  );

  async function handleClearCalibration() {
    await clearCalibrationSamples();
    setCalibrationSamples([]);
  }

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--ink)]">词汇量预测</h2>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
          {([
            ['english', '英语词汇量'],
            ['wenyan', '文言实词量']
          ] as [Subject, string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSubject(val)}
              className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                subject === val
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!estimate ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl bg-[var(--raised)]" />
      ) : estimate.sampleCount === 0 ? (
        <div className="mt-4 flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--raised)]/50 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-medium text-[var(--ink)]">
              暂无{subject === 'english' ? '英语' : '文言实词'}学习样本
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
              日常背词越多，遗忘曲线与分层模型推测越准确；也可先做 1 分钟分层抽样测出初始基线。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCalibOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:opacity-90"
          >
            <Crosshair className="h-3.5 w-3.5" />
            1 分钟测出初始词汇量
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-3xl font-semibold tracking-tight text-[var(--ink)] tabular-nums sm:text-4xl">
                  {estimate.estimatedTotal.toLocaleString()}
                </span>
                <span className="text-sm text-[var(--muted)]">词</span>
                <span className="rounded-md border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
                  {estimate.levelLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-soft)] tabular-nums">
                置信区间：{estimate.rangeLow.toLocaleString()} – {estimate.rangeHigh.toLocaleString()} 词（误差 ±
                {estimate.marginOfError.toLocaleString()} 词）
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {subjectCalibCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearCalibration()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清除校准
                </button>
              )}
              <button
                type="button"
                onClick={() => setCalibOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                <Crosshair className="h-3.5 w-3.5 text-[var(--accent)]" />
                {subjectCalibCount > 0 ? '重新精准校准' : '精准校准（20 词）'}
              </button>
            </div>
          </div>

          {/* Precision / Confidence bar */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ink-soft)]">
                推测准确度 <strong className="text-[var(--ink)] tabular-nums">{estimate.confidencePct}%</strong>
              </span>
              <span className="text-[var(--muted)] tabular-nums">
                有效样本 {estimate.sampleCount} 词（实证掌握 {estimate.measuredKnown} 词）
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
              <div
                className="h-full rounded-full bg-[var(--ok)] transition-all duration-300"
                style={{ width: `${estimate.confidencePct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">{estimate.accuracyTip}</p>
          </div>

          {/* Stratified per-band mastery */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {estimate.bands.map((b) => (
              <div key={b.band} className="rounded-xl border border-[var(--line)] px-3 py-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--ink)]">{b.label}</span>
                  <span className="text-[var(--ink-soft)] tabular-nums">
                    {b.masteryPct}% · 约 {b.estimatedKnown}/{b.totalInBand}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${Math.max(b.masteryPct > 0 ? 3 : 0, b.masteryPct)}%` }}
                  />
                </div>
                <div className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                  已采样 {b.observedCount} / {b.totalInBand} 词
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {bandsData && (
        <VocabCalibrationModal
          open={calibOpen}
          subject={subject}
          bandsData={bandsData}
          progressList={progressList}
          settings={settings}
          onClose={() => setCalibOpen(false)}
          onCalibrated={async (merged) => {
            setCalibrationSamples(merged);
          }}
        />
      )}
    </section>
  );
}
