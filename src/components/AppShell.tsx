import type { ReactNode } from 'react';
import { BarChart3, BookOpen, Crown, Layers, Mic, WifiOff } from 'lucide-react';
import { formatMembershipExpiry, type MembershipStatus } from '../lib/membership';

export type NavTab = 'today' | 'roleplay' | 'library' | 'stats';

export const APP_NAV_ITEMS: { id: NavTab; label: string; mobileLabel: string; icon: typeof Layers }[] = [
  { id: 'today', label: '今日背词', mobileLabel: '背词', icon: Layers },
  { id: 'roleplay', label: '情景口语', mobileLabel: '口语', icon: Mic },
  { id: 'library', label: '词书与生词本', mobileLabel: '词书', icon: BookOpen },
  { id: 'stats', label: '统计与设置', mobileLabel: '统计', icon: BarChart3 }
];

interface AppShellProps {
  tab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  todayDone: number;
  dailyGoal: number;
  isOnline: boolean;
  syncError: string | null;
  onRetrySync: () => void;
  appNotice: string | null;
  onDismissNotice: () => void;
  hideMobileNav: boolean;
  membership?: MembershipStatus;
  onOpenProModal?: () => void;
  onBackToLanding?: () => void;
  children: ReactNode;
}

export function AppShell({
  tab,
  onSelectTab,
  todayDone,
  dailyGoal,
  isOnline,
  syncError,
  onRetrySync,
  appNotice,
  onDismissNotice,
  hideMobileNav,
  membership,
  onOpenProModal,
  onBackToLanding,
  children
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-[var(--cta-bg)] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-[var(--cta-ink)] focus:shadow-lg"
      >
        跳到主要内容
      </a>

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:flex md:w-56 md:flex-col md:border-r md:border-[var(--line)] md:bg-[var(--surface)] md:px-4 md:py-6">
        {onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            className="flex items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-[var(--raised)]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] font-serif-display text-base font-semibold text-[var(--bg)]">
              拾
            </span>
            <div className="text-base font-semibold tracking-tight text-[var(--ink)]">拾词</div>
          </button>
        ) : (
          <div className="flex items-center gap-2.5 px-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] font-serif-display text-base font-semibold text-[var(--bg)]">
              拾
            </span>
            <div className="text-base font-semibold tracking-tight text-[var(--ink)]">拾词</div>
          </div>
        )}

        <nav className="mt-8 flex-1 space-y-1" aria-label="主导航">
          {APP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.985] ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-[var(--line)] pt-4 text-xs text-[var(--muted)]">
          {onOpenProModal && (
            <button
              type="button"
              onClick={onOpenProModal}
              className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                membership?.isPro
                  ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--raised)] hover:text-[var(--ink)]'
              }`}
            >
              <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {membership?.isPro
                  ? `Pro · ${formatMembershipExpiry(membership.expiresAt)}`
                  : '升级拾词 Pro'}
              </span>
            </button>
          )}
          <div className="flex items-center justify-between px-2">
            <span>今日进度</span>
            <span className="font-medium text-[var(--ink)] tabular-nums">
              {todayDone} / {dailyGoal}
            </span>
          </div>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="flex w-full items-center rounded-lg px-2 py-1.5 text-left text-xs text-[var(--muted)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)]"
            >
              官网与 iOS App
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg)]/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--ink)] font-serif-display text-sm font-semibold text-[var(--bg)]">
            拾
          </span>
          <span className="text-sm font-semibold text-[var(--ink)]">拾词</span>
        </div>
        <span className="text-xs text-[var(--muted)] tabular-nums">
          今日 {todayDone} / {dailyGoal} 词
        </span>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 outline-none sm:px-8 md:ml-56 md:pb-12 md:pt-10"
      >
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="mx-auto mb-4 flex max-w-3xl items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs text-[var(--ink-soft)]"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-[var(--amber)]" aria-hidden="true" />
            <span>离线模式 · 已缓存词书与背词记录均可正常使用，联网后自动同步</span>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            aria-live="assertive"
            className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2 rounded-xl border border-[var(--warn)]/35 bg-[var(--warn)]/10 px-3.5 py-2 text-xs text-[var(--warn)]"
          >
            <span>云同步失败：{syncError}（本地记录已安全保存）</span>
            <button
              type="button"
              onClick={onRetrySync}
              className="min-h-[36px] shrink-0 px-1 font-medium underline"
            >
              重试
            </button>
          </div>
        )}

        {appNotice && (
          <div
            role="status"
            aria-live="polite"
            className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2 text-xs text-[var(--amber)]"
          >
            <span>{appNotice}</span>
            <button
              type="button"
              onClick={onDismissNotice}
              className="min-h-[36px] shrink-0 px-1 font-medium underline"
            >
              知道了
            </button>
          </div>
        )}

        {children}
      </main>

      {/* Mobile Bottom 4-Tab Navigation */}
      {!hideMobileNav && (
        <nav
          aria-label="移动端导航"
          className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/95 p-1 shadow-[var(--shadow-card)] backdrop-blur md:hidden"
        >
          {APP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[11px] font-medium transition-[transform,background-color,color] duration-150 ease-out active:scale-95 ${
                  active ? 'bg-[var(--raised)] text-[var(--ink)]' : 'text-[var(--muted)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
