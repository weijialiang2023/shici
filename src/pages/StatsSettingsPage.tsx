import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cloud,
  CloudOff,
  Crown,
  Download,
  FileText,
  HardDriveDownload,
  Keyboard,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Volume2
} from 'lucide-react';
import type {
  BookMeta,
  GradeLevel,
  ReviewEventRecord,
  StudyLog,
  ThemePreference,
  UserSettings,
  WordProgress
} from '../types/vocab';
import { GRADE_OPTIONS } from '../lib/gradeOptions';
import type { SyncResult } from '../lib/sync';
import { isSupabaseConfigured } from '../lib/supabase';
import { getGuestQuotaSnapshot } from '../lib/hostedRoleplayClient';
import {
  DEFAULT_FREE_MEMBERSHIP,
  formatMembershipExpiry,
  getPlanLabel,
  type MembershipStatus
} from '../lib/membership';
import { exportBackupJson, importBackupJson } from '../lib/backup';
import { computeRetentionMetrics, toDateKey } from '../lib/srs';
import { speakWord } from '../lib/tts';
import { ageGroupLabel, loadCompliancePrefs } from '../lib/compliance';
import {
  clearClientErrors,
  computeRetentionSummary,
  getClientErrors,
  getLocalUsageStore,
  type RetentionStatus
} from '../lib/telemetry';
import {
  downloadAllBooksOffline,
  getAllBooksOfflineStatus
} from '../lib/offlinePacks';
import type { ComplianceTab } from '../components/ComplianceModal';

const VocabEstimatorCard = lazy(() =>
  import('../components/VocabEstimatorCard').then((m) => ({ default: m.VocabEstimatorCard }))
);
const ComplianceModal = lazy(() =>
  import('../components/ComplianceModal').then((m) => ({ default: m.ComplianceModal }))
);

interface StatsSettingsPageProps {
  books?: BookMeta[];
  settings: UserSettings;
  logs: StudyLog[];
  progressList: WordProgress[];
  reviewEvents: ReviewEventRecord[];
  userEmail: string | null;
  membership?: MembershipStatus;
  syncResult: SyncResult | null;
  syncing: boolean;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onOpenAuth: () => void;
  onOpenProModal?: (reason?: string) => void;
  onOpenReportModal?: () => void;
  onSignOut: () => Promise<void>;
  onManualSync: () => Promise<void>;
  onDataImported: () => Promise<void>;
  onClearLocalData?: () => Promise<void>;
  onDeleteAccount?: () => Promise<string | null>;
}

export function StatsSettingsPage({
  books = [],
  settings,
  logs,
  progressList,
  reviewEvents,
  userEmail,
  membership = DEFAULT_FREE_MEMBERSHIP,
  syncResult,
  syncing,
  onUpdateSettings,
  onOpenAuth,
  onOpenProModal,
  onOpenReportModal,
  onSignOut,
  onManualSync,
  onDataImported,
  onClearLocalData,
  onDeleteAccount
}: StatsSettingsPageProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [complianceOpen, setComplianceOpen] = useState(false);
  const [complianceTab, setComplianceTab] = useState<ComplianceTab>('sources');
  const [compliancePrefs, setCompliancePrefs] = useState(() => loadCompliancePrefs());
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [dangerMsg, setDangerMsg] = useState<string | null>(null);
  const [clientErrors, setClientErrors] = useState(() => getClientErrors());
  const [showErrorsList, setShowErrorsList] = useState(false);
  const [cachedBooksCount, setCachedBooksCount] = useState(0);
  const [cachingAll, setCachingAll] = useState(false);
  const [cacheAllProgress, setCacheAllProgress] = useState<string | null>(null);

  useEffect(() => {
    if (books.length === 0) return;
    let cancelled = false;
    void getAllBooksOfflineStatus(books).then((map) => {
      if (cancelled) return;
      setCachedBooksCount(Object.values(map).filter((s) => s.isComplete).length);
    });
    return () => {
      cancelled = true;
    };
  }, [books]);

  async function handleCacheAllBooks() {
    if (cachingAll || books.length === 0) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCacheAllProgress('当前处于离线状态，联网后可一键缓存全部词书。');
      return;
    }
    setCachingAll(true);
    setCacheAllProgress(`准备缓存 0/${books.length} 本…`);
    try {
      const res = await downloadAllBooksOffline(books, (bIdx, bTotal, title, uDone, uTotal) => {
        setCacheAllProgress(`正在缓存（${bIdx}/${bTotal}）${title} · ${uDone}/${uTotal}`);
      });
      const updated = await getAllBooksOfflineStatus(books);
      setCachedBooksCount(Object.values(updated).filter((s) => s.isComplete).length);
      if (res.failedBooks.length === 0) {
        setCacheAllProgress(`全部 ${res.completedBooks} 本词书已完整离线缓存，断网也可随时背词。`);
      } else {
        setCacheAllProgress(`已完成 ${res.completedBooks} 本，未完成：${res.failedBooks.join('、')}`);
      }
    } finally {
      setCachingAll(false);
    }
  }

  const retentionSummary = useMemo(() => {
    const usage = getLocalUsageStore();
    return computeRetentionSummary(usage.activeDates, logs);
  }, [logs]);

  const retentionBadge = (status: RetentionStatus) => {
    if (status === 'retained') {
      return { label: '已留存', cls: 'bg-[var(--ok)]/15 text-[var(--ok)]' };
    }
    if (status === 'missed') {
      return { label: '未打卡', cls: 'bg-[var(--raised)] text-[var(--muted)]' };
    }
    return { label: '观察中', cls: 'bg-[var(--accent-soft)] text-[var(--accent)]' };
  };

  const logMap = useMemo(() => {
    const m = new Map<string, StudyLog>();
    for (const l of logs) m.set(l.dateKey, l);
    return m;
  }, [logs]);

  // 12-week heatmap (84 days)
  const heatmapWeeks = useMemo(() => {
    const today = new Date();
    const mondayOffset = (today.getDay() + 6) % 7;
    const thisMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset);
    const start = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 11 * 7);
    const todayKey = toDateKey(today);

    const weeks: { dateKey: string; count: number; level: number; future: boolean }[][] = [];
    for (let w = 0; w < 12; w += 1) {
      const col: { dateKey: string; count: number; level: number; future: boolean }[] = [];
      for (let d = 0; d < 7; d += 1) {
        const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
        const key = toDateKey(dt);
        const row = logMap.get(key);
        const count = row ? row.learnedCount + row.reviewedCount : 0;
        const level = count === 0 ? 0 : count < 5 ? 1 : count < 15 ? 2 : count < 30 ? 3 : 4;
        col.push({ dateKey: key, count, level, future: key > todayKey });
      }
      weeks.push(col);
    }
    return weeks;
  }, [logMap]);

  // Memory curve / interval distribution
  const distribution = useMemo(() => {
    const buckets = [
      { label: '学习中', count: 0 },
      { label: '1–3 天', count: 0 },
      { label: '4–14 天', count: 0 },
      { label: '15–30 天', count: 0 },
      { label: '已掌握', count: 0 }
    ];
    for (const p of progressList) {
      if (p.state === 'mastered' || p.intervalDays > 30) buckets[4].count += 1;
      else if (p.intervalDays >= 15) buckets[3].count += 1;
      else if (p.intervalDays >= 4) buckets[2].count += 1;
      else if (p.intervalDays >= 1) buckets[1].count += 1;
      else buckets[0].count += 1;
    }
    const max = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / max) * 100) }));
  }, [progressList]);

  const totalLearned = progressList.length;
  const totalMastered = progressList.filter((p) => p.state === 'mastered').length;
  const activeDays = logs.filter((l) => l.learnedCount + l.reviewedCount > 0).length;
  const retention = useMemo(() => computeRetentionMetrics(reviewEvents), [reviewEvents]);
  const guestQuota = getGuestQuotaSnapshot();
  const oralUsed = userEmail ? membership.dailyChatUsed : guestQuota.used;
  const oralLimit = userEmail ? membership.dailyChatLimit : guestQuota.limit;
  const oralRemaining = Math.max(0, oralLimit - oralUsed);

  async function handleExport() {
    try {
      const json = await exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shici-backup-${toDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupMsg('已导出本地学习记录备份文件。');
    } catch {
      setBackupMsg('导出失败，请重试。');
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      await onDataImported();
      setBackupMsg(
        `导入成功：${res.importedProgress} 条进度、${res.importedVocab} 条生词记录${
          res.importedMedia > 0 ? `、${res.importedMedia} 条图片记忆` : ''
        }。`
      );
    } catch (err) {
      setBackupMsg(err instanceof Error ? `导入失败：${err.message}` : '导入失败');
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">统计与设置</h1>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-3 divide-x divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] py-4 text-center shadow-[var(--shadow-card)]">
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">累计学过</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--ink)] tabular-nums">{totalLearned}</div>
        </div>
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">已掌握</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--ok)] tabular-nums">{totalMastered}</div>
        </div>
        <div className="px-3">
          <div className="text-xs text-[var(--muted)]">累计打卡</div>
          <div className="mt-1 text-2xl font-semibold text-[var(--ink)] tabular-nums">{activeDays} 天</div>
        </div>
      </section>

      {/* Vocabulary Size Estimator (Bayesian + IRT with Sample-Driven Precision) */}
      <Suspense fallback={<div className="h-32 rounded-2xl border border-[var(--line)] bg-[var(--surface)]" />}>
        <VocabEstimatorCard progressList={progressList} settings={settings} />
      </Suspense>

      {/* Retention Metrics: Day 1-2 & Day 7+ recall accuracy */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--ink)]">长期记忆留存率</h2>
          <span className="text-xs text-[var(--muted)]">按复习间隔后实际回忆准确率（认识 / 很熟）统计</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <div className="text-xs text-[var(--muted)]">隔天正确率（间隔 1–2 天）</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {retention.day1to2.accuracyPct !== null ? `${retention.day1to2.accuracyPct}%` : '—'}
              </span>
              <span className="text-xs text-[var(--muted)]">
                {retention.day1to2.total > 0
                  ? `${retention.day1to2.passed} / ${retention.day1to2.total} 次回忆`
                  : '隔天复习后自动累计'}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <div className="text-xs text-[var(--muted)]">7 天后正确率（间隔 ≥ 7 天）</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[var(--accent)] tabular-nums">
                {retention.day7plus.accuracyPct !== null ? `${retention.day7plus.accuracyPct}%` : '—'}
              </span>
              <span className="text-xs text-[var(--muted)]">
                {retention.day7plus.total > 0
                  ? `${retention.day7plus.passed} / ${retention.day7plus.total} 次回忆`
                  : '满 7 天再复习后自动统计'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Heatmap & Memory Distribution */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--ink)]">近 12 周学习热力图</h2>
            <div className="flex items-center gap-1 text-[11px] text-[var(--muted)]" aria-label="图例：由少到多">
              <span>少</span>
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--raised)]" />
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]/25" />
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]/55" />
              <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--accent)]" />
              <span>多</span>
            </div>
          </div>
          <div className="mt-4 flex items-start gap-2 overflow-x-auto pb-1">
            <div className="flex shrink-0 flex-col gap-1 text-[10px] leading-[14px] text-[var(--muted)]" aria-hidden="true">
              <span>日</span>
              <span>一</span>
              <span>二</span>
              <span>三</span>
              <span>四</span>
              <span>五</span>
              <span>六</span>
            </div>
            <div className="inline-flex gap-1">
              {heatmapWeeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-1">
                  {week.map((cell) => {
                    const isTodayCell = cell.dateKey === toDateKey(new Date());
                    const bg = cell.future
                      ? 'bg-transparent border border-[var(--line)]'
                      : cell.level === 0
                        ? 'bg-[var(--raised)]'
                        : cell.level === 1
                          ? 'bg-[var(--accent)]/25'
                          : cell.level === 2
                            ? 'bg-[var(--accent)]/50'
                            : cell.level === 3
                              ? 'bg-[var(--accent)]/75'
                              : 'bg-[var(--accent)]';
                    return (
                      <span
                        key={cell.dateKey}
                        title={`${cell.dateKey}${isTodayCell ? '（今天）' : ''} · ${cell.count} 词`}
                        className={`h-3.5 w-3.5 rounded-[3px] ${bg} ${isTodayCell ? 'ring-1 ring-[var(--ink)] ring-offset-1 ring-offset-[var(--surface)]' : ''}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <p className="mt-2 text-[11px] text-[var(--muted)]">带外框方格为今天，悬停可查看当日背词量</p>
        </section>

        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink)]">记忆间隔分布</h2>
            <span className="text-xs text-[var(--muted)]">按复习周期</span>
          </div>
          <div className="mt-4 space-y-2.5">
            {distribution.map((item) => (
              <div key={item.label} className="flex items-center gap-3 text-xs">
                <span className="w-16 shrink-0 text-[var(--ink-soft)]">{item.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--raised)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${item.count > 0 ? Math.max(4, item.pct) : 0}%` }}
                  />
                </div>
                <span className="w-10 text-right font-medium text-[var(--ink)] tabular-nums">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Account & Cloud Sync */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--raised)] text-[var(--accent)]">
              {isSupabaseConfigured ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4 text-[var(--muted)]" />}
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink)]">账号与云端同步</h2>
              {!isSupabaseConfigured ? (
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)]">
                  当前运行在纯本地模式（未配置 <code className="rounded bg-[var(--raised)] px-1">VITE_SUPABASE_URL</code>）。所有进度实时保存在本地 IndexedDB，可使用下方 JSON 备份跨设备迁移。
                </p>
              ) : userEmail ? (
                <p className="mt-1 text-xs text-[var(--ink-soft)]">
                  已登录：<strong className="text-[var(--ink)]">{userEmail}</strong>
                  {syncResult?.syncedAt && (
                    <span className="ml-2 text-[var(--muted)]">
                      上次同步：{new Date(syncResult.syncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-1 text-xs text-[var(--ink-soft)]">
                  当前为本地游客模式。登录账号后，本地进度会自动无损合并至云端并多端增量同步。
                </p>
              )}
              {syncResult?.status === 'error' && syncResult.error && (
                <p className="mt-1 text-xs text-[var(--warn)]">同步异常：{syncResult.error}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isSupabaseConfigured && !userEmail && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                登录 / 注册
              </button>
            )}
            {isSupabaseConfigured && userEmail && (
              <>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void onManualSync()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? '同步中…' : '立即同步'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line)] px-3.5 py-2 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  退出登录
                </button>
              </>
            )}
          </div>
        </div>

        {/* Local JSON Backup */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
          <div className="text-xs text-[var(--ink-soft)]">
            本地数据兜底：支持导出 v2 JSON 备份，并兼容导入旧版拾词记录
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              <Download className="h-3.5 w-3.5" />
              导出 JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              <Upload className="h-3.5 w-3.5" />
              导入备份
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                void handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>
        {backupMsg && <p className="mt-2 text-xs text-[var(--accent)]">{backupMsg}</p>}
      </section>

      {/* Pro Membership & Printable A4 Diagnostic Report */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Crown className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--ink)]">拾词 Pro 会员与考前诊断</h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    membership.isPro
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--raised)] text-[var(--muted)]'
                  }`}
                >
                  {getPlanLabel(membership.planId)}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-soft)] tabular-nums">
                {membership.isPro && membership.expiresAt
                  ? `有效期至 ${formatMembershipExpiry(membership.expiresAt)} · 今日口语额度剩 ${oralRemaining}/${oralLimit} 轮`
                  : `今日口语额度剩 ${oralRemaining}/${oralLimit} 轮 · 全套 11 本词书与核心背词永久免费`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {onOpenReportModal && (
              <button
                type="button"
                onClick={onOpenReportModal}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                生成 A4 考前错词卷
              </button>
            )}
            {onOpenProModal && (
              <button
                type="button"
                onClick={() => onOpenProModal()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                {membership.isPro ? '续费 / 兑换激活码' : '开通 Pro / 兑换激活码'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Preferences: Theme, Goal, Speech, Shortcuts */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">外观主题</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([
                ['system', '跟随系统'],
                ['light', '浅色'],
                ['dark', '深色']
              ] as [ThemePreference, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => void onUpdateSettings({ theme: val })}
                  className={`min-h-[44px] rounded-xl border py-2 text-xs font-medium transition-colors ${
                    settings.theme === val
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--muted)]">每日目标词数</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">{settings.dailyGoal} 词 / 天</span>
            </div>
            <div className="mt-2 flex gap-2">
              {[10, 20, 30, 50].map((goal) => (
                <button
                  key={goal}
                  type="button"
                  onClick={() => void onUpdateSettings({ dailyGoal: goal })}
                  className={`min-h-[44px] flex-1 rounded-xl border py-1.5 text-xs font-medium tabular-nums ${
                    settings.dailyGoal === goal
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--muted)]">每日复习上限</span>
              <span className="font-semibold text-[var(--ink)] tabular-nums">{settings.dailyReviewCap} 词 / 天</span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[30, 60, 90, 120, 150].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => void onUpdateSettings({ dailyReviewCap: cap })}
                  className={`min-h-[44px] flex-1 rounded-xl border py-1.5 text-xs font-medium tabular-nums ${
                    settings.dailyReviewCap === cap
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {cap}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              断档积压时优先安排易忘词，超出部分自动顺延
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--muted)]">所在年级</span>
              <span className="text-[var(--ink-soft)]">
                {(GRADE_OPTIONS.find((g) => g.id === (settings.gradeLevel ?? 'all')) ?? GRADE_OPTIONS[0]).shortLabel}
              </span>
            </div>
            <select
              aria-label="设置所在年级"
              value={settings.gradeLevel ?? 'all'}
              onChange={(e) => void onUpdateSettings({ gradeLevel: e.target.value as GradeLevel })}
              className="mt-2 min-h-[44px] w-full rounded-xl border border-[var(--line-strong)] bg-[var(--bg)] px-3 py-2 text-xs font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            >
              <option value="all">不限年级（按词书默认顺序）</option>
              <optgroup label="高中">
                {GRADE_OPTIONS.filter((g) => g.group === 'senior').map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="初中">
                {GRADE_OPTIONS.filter((g) => g.group === 'junior').map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              本学期词与整本词书按约 1:1 交替推送
            </p>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--muted)]">英语美音朗读</span>
              <button
                type="button"
                onClick={() => speakWord('achievement', { gender: settings.voiceGender, rate: settings.voiceRate })}
                className="-my-2 inline-flex min-h-[44px] items-center gap-1 px-1 text-[var(--accent)] hover:underline"
              >
                <Volume2 className="h-3.5 w-3.5" />
                试听
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(['female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => void onUpdateSettings({ voiceGender: g })}
                  className={`min-h-[44px] rounded-xl border py-1.5 text-xs font-medium ${
                    settings.voiceGender === g
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink-soft)] hover:bg-[var(--raised)]'
                  }`}
                >
                  {g === 'female' ? '美音女声' : '美音男声'}
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center justify-between text-xs text-[var(--ink-soft)]">
              <span>切词自动朗读</span>
              <input
                type="checkbox"
                checked={settings.autoSpeak}
                onChange={(e) => void onUpdateSettings({ autoSpeak: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </div>

          <div className="hidden border-t border-[var(--line)] pt-3 md:block">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <Keyboard className="h-3.5 w-3.5" />
              桌面端快捷键
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-[var(--ink-soft)]">
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">Space</kbd> 翻面</div>
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">1–4</kbd> 评分</div>
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">R</kbd> 朗读</div>
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">S</kbd> 收藏</div>
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">M</kbd> 文言脉络</div>
              <div><kbd className="rounded border border-[var(--line-strong)] px-1 font-mono">I</kbd> 看图助记</div>
            </div>
          </div>
        </div>
      </section>

      {/* Offline Full-Catalog Pack Downloader */}
      {books.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDriveDownload className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--ink)]">离线词库包（无网络也能背）</h2>
            </div>
            <span className="text-xs text-[var(--muted)] tabular-nums">
              已完整缓存 {cachedBooksCount} / {books.length} 本
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
            提前把全部 11 本词书与辅助释义保存到本机 IndexedDB，地铁、教室或飞行模式下无需联网即可零等待背词与搜索。
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={cachingAll}
              onClick={() => void handleCacheAllBooks()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-60"
            >
              {cachingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {cachingAll ? '正在缓存全部词书…' : cachedBooksCount >= books.length ? '校验并更新全部离线包' : '一键缓存全部 11 本离线包'}
            </button>
            {cacheAllProgress && (
              <span role="status" aria-live="polite" className="text-xs text-[var(--ink-soft)] tabular-nums">
                {cacheAllProgress}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Local Anonymous Retention & Error Monitor */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--ink)]">稳定性与留存自检（纯本地匿名）</h2>
          </div>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            近 7 天活跃 {retentionSummary.activeLast7Days} 天 · 近 28 天 {retentionSummary.activeLast28Days} 天
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              ['次日留存', retentionSummary.day1Status],
              ['7 日留存', retentionSummary.day7Status],
              ['28 日留存', retentionSummary.day28Status]
            ] as [string, RetentionStatus][]
          ).map(([label, status]) => {
            const badge = retentionBadge(status);
            return (
              <div
                key={label}
                className="flex flex-col items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2 py-2.5 text-center"
              >
                <span className="text-[11px] text-[var(--muted)]">{label}</span>
                <span className={`mt-1 rounded-md px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-xs">
          <span className="text-[var(--ink-soft)] tabular-nums">
            本机异常监控：{clientErrors.length === 0 ? '运行稳定（0 条异常）' : `已捕获 ${clientErrors.length} 条脱敏异常`}
          </span>
          {clientErrors.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowErrorsList((v) => !v)}
                className="min-h-[36px] rounded-lg border border-[var(--line-strong)] px-2.5 py-1 text-xs text-[var(--ink-soft)] hover:bg-[var(--raised)]"
              >
                {showErrorsList ? '收起详情' : '查看详情'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearClientErrors();
                  setClientErrors([]);
                  setShowErrorsList(false);
                }}
                className="min-h-[36px] rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--warn)] hover:bg-[var(--warn)]/10"
              >
                清空记录
              </button>
            </div>
          )}
        </div>

        {showErrorsList && clientErrors.length > 0 && (
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-[11px] text-[var(--ink-soft)]">
            {clientErrors.map((err) => (
              <li key={err.id} className="break-words border-b border-[var(--line)] pb-1.5 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-[var(--muted)]">
                  <span>{err.source}</span>
                  <span className="tabular-nums">{err.at.slice(0, 19).replace('T', ' ')}</span>
                </div>
                <div className="mt-0.5 text-[var(--ink)]">{err.message}</div>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-2.5 text-[11px] text-[var(--muted)]">
          默认纯本地记录，不收集任何个人身份信息（邮箱、手机号、证件号及密钥均已脱敏），也不自动上传。
        </p>
      </section>

      {/* Compliance, Sources, Privacy & Data Deletion */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--ink)]">隐私、来源与合规</h2>
          </div>
          <span className="text-xs text-[var(--muted)]">
            年龄：{ageGroupLabel(compliancePrefs.ageGroup)} · 语音授权：{compliancePrefs.voiceUploadConsent ? '已开启' : '未开启'}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {([
            ['sources', '来源说明与许可'],
            ['privacy', '隐私政策'],
            ['terms', '用户协议'],
            ['minors', '未成年人与语音授权']
          ] as [ComplianceTab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setComplianceTab(id);
                setComplianceOpen(true);
              }}
              className="min-h-[40px] rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-4">
          <div className="text-xs text-[var(--muted)]">数据管理（操作不可恢复，建议先导出 JSON 备份）</div>
          <div className="flex flex-wrap gap-2">
            {onClearLocalData && (
              !confirmClearLocal ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearLocal(true);
                    setConfirmDeleteCloud(false);
                    setDangerMsg(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--line-strong)] px-3.5 py-2 text-xs text-[var(--warn)] hover:bg-[var(--warn)]/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  清空本地数据
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 px-3 py-2 text-xs">
                  <span className="text-[var(--ink)]">确认清空本机全部进度、收藏与设置？</span>
                  <button
                    type="button"
                    onClick={() => {
                      void onClearLocalData().then(() => {
                        setConfirmClearLocal(false);
                        setCompliancePrefs(loadCompliancePrefs());
                        setDangerMsg('已清空本地全部数据。');
                      });
                    }}
                    className="rounded-lg bg-[var(--warn)] px-2.5 py-1 font-medium text-white"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearLocal(false)}
                    className="rounded-lg border border-[var(--line-strong)] px-2.5 py-1 text-[var(--ink-soft)]"
                  >
                    取消
                  </button>
                </div>
              )
            )}

            {userEmail && onDeleteAccount && (
              !confirmDeleteCloud ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteCloud(true);
                    setConfirmClearLocal(false);
                    setDangerMsg(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--warn)]/40 px-3.5 py-2 text-xs font-medium text-[var(--warn)] hover:bg-[var(--warn)]/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  删除云端数据并注销账号
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 px-3 py-2 text-xs">
                  <span className="text-[var(--ink)]">将永久删除云端进度、API 配置并注销 {userEmail}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void onDeleteAccount().then((msg) => {
                        setConfirmDeleteCloud(false);
                        setCompliancePrefs(loadCompliancePrefs());
                        setDangerMsg(msg || '云端数据已删除，账号已注销。');
                      });
                    }}
                    className="rounded-lg bg-[var(--warn)] px-2.5 py-1 font-medium text-white"
                  >
                    确认注销
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCloud(false)}
                    className="rounded-lg border border-[var(--line-strong)] px-2.5 py-1 text-[var(--ink-soft)]"
                  >
                    取消
                  </button>
                </div>
              )
            )}
          </div>
          {dangerMsg && <p className="text-xs text-[var(--accent)]">{dangerMsg}</p>}
        </div>
      </section>

      <Suspense fallback={null}>
        {complianceOpen && (
          <ComplianceModal
            open={complianceOpen}
            initialTab={complianceTab}
            onClose={() => setComplianceOpen(false)}
            onPrefsChanged={setCompliancePrefs}
          />
        )}
      </Suspense>
    </div>
  );
}
