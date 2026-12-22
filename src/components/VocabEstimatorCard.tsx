import { useCallback, useEffect, useMemo, useState } from 'react';
import { Crosshair, RefreshCw, Trash2 } from 'lucide-react';
import type { CalibrationSample, Subject, UserSettings, VocabBandsData, WordProgress } from '../types/vocab';
import { clearCalibrationSamples, getCalibrationSamples } from '../db/database';
import { estimateVocabulary, loadVocabBands } from '../lib/vocabEstimator';
import { VocabCalibrationModal } from './VocabCalibrationModal';

interface VocabEstimatorCardProps {
  progressList: WordProgress[];
  settings: UserSettings;
}

const MIN_UNLOCK_SAMPLES = 30;

export function VocabEstimatorCard({ progressList, settings }: VocabEstimatorCardProps) {
  const [subject, setSubject] = useState<Subject>(
    settings.activeBookId === 'wenyan' ||
      settings.activeBookId === 'curated' ||
      settings.activeBookId === 'zhongkao_wenyan'
      ? 'wenyan'
      : 'english'
  );
  const [bandsData, setBandsData] = useState<VocabBandsData | null>(null);
  const [loadingBands, setLoadingBands] = useState(true);
  const [bandsError, setBandsError] = useState(false);
  const [calibrationSamples, setCalibrationSamples] = useState<CalibrationSample[]>([]);
  const [calibOpen, setCalibOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoadingBands(true);
    setBandsError(false);
    try {
      const [bands, samples] = await Promise.all([loadVocabBands(), getCalibrationSamples()]);
      setBandsData(bands);
      setCalibrationSamples(samples);
      if (!bands) setBandsError(true);
    } catch {
      setBandsError(true);
    } finally {
      setLoadingBands(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const isLowSample = Boolean(estimate && estimate.sampleCount < MIN_UNLOCK_SAMPLES && subjectCalibCount === 0);
  const remainingToUnlock = estimate ? Math.max(0, MIN_UNLOCK_SAMPLES - estimate.sampleCount) : MIN_UNLOCK_SAMPLES;

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--ink)]">词汇量估算</h2>

        <div className="inline-flex rounded-xl border border-[var(--line)] bg-[var(--bg)] p-1 text-xs">
          {([
            ['english', '英语词汇'],
            ['wenyan', '文言实词']
          ] as [Subject, string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSubject(val)}
              className={`min-h-[36px] rounded-lg px-3 py-1 font-medium transition-colors ${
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

      {loadingBands ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--bg)] px-4 py-5 text-xs text-[var(--muted)]">
          <span>正在加载词汇量分层数据…</span>
        </div>
      ) : bandsError || !estimate ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3.5 text-xs text-[var(--ink-soft)]">
          <span>词汇量分级表暂未加载（离线时需先联网缓存一次）。</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            重试
          </button>
        </div>
      ) : isLowSample ? (
        /* Low-sample honest gate: avoid inflated estimates after only 10-15 words (Freshman UX #9) */
        <div className="mt-4 space-y-3 rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg)] p-4">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="text-sm font-medium text-[var(--ink)]">
                {estimate.sampleCount === 0
                  ? `还没有${subject === 'english' ? '英语' : '文言实词'}学习记录`
                  : `已积累 ${estimate.sampleCount} 词，再学 ${remainingToUnlock} 词自动解锁估算`}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
                背词样本足够后估算才靠谱；如果想现在就知道大概水平，可以花 1 分钟做 20 词快速摸底。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCalibOpen(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              1 分钟快速摸底
            </button>
          </div>
          {estimate.sampleCount > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.round((estimate.sampleCount / MIN_UNLOCK_SAMPLES) * 100))}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-3xl font-semibold tracking-tight text-[var(--ink)] tabular-nums sm:text-4xl">
                  约 {estimate.estimatedTotal.toLocaleString()}
                </span>
                <span className="text-sm text-[var(--muted)]">词</span>
                <span className="rounded-md border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
                  {estimate.levelLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-soft)] tabular-nums">
                大致范围：{estimate.rangeLow.toLocaleString()} – {estimate.rangeHigh.toLocaleString()} 词（参考偏差 ±
                {estimate.marginOfError.toLocaleString()}）
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {subjectCalibCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearCalibration()}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清除摸底
                </button>
              )}
              <button
                type="button"
                onClick={() => setCalibOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                <Crosshair className="h-3.5 w-3.5 text-[var(--accent)]" />
                {subjectCalibCount > 0 ? '重新摸底' : '20 词快速摸底'}
              </button>
            </div>
          </div>

          {/* Student-friendly accuracy bar */}
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)]/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-soft)]">
                估算可信度 <strong className="text-[var(--ink)] tabular-nums">{estimate.confidencePct}%</strong>
              </span>
              <span className="text-[var(--muted)] tabular-nums">
                已参考 {estimate.sampleCount} 词（已记住 {estimate.measuredKnown} 词）
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--raised)]">
              <div
                className="h-full rounded-full bg-[var(--ok)] transition-all duration-300"
                style={{ width: `${estimate.confidencePct}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">{estimate.accuracyTip}</p>
          </div>

          {/* Per-level mastery breakdown */}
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
                <div className="mt-1 text-xs text-[var(--muted)] tabular-nums">
                  已测 {b.observedCount} / {b.totalInBand} 词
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
