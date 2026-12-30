import { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  Gift,
  Loader2,
  ShieldCheck,
  Sparkles,
  X
} from 'lucide-react';
import { getGuestQuotaSnapshot } from '../lib/hostedRoleplayClient';
import {
  formatMembershipExpiry,
  getPlanLabel,
  MEMBERSHIP_PLANS,
  redeemMembershipCode,
  type MembershipPlanOption,
  type MembershipStatus
} from '../lib/membership';
import {
  fetchAppleIapProducts,
  getFallbackAppleProducts,
  openAppleManageSubscriptions,
  presentAppleOfferCodeRedemption,
  purchaseAppleSubscription,
  restoreApplePurchases,
  type AppleIapProductInfo
} from '../lib/iap';
import { isIosNativeApp } from '../lib/nativeBridge';
import { getLegalPageUrl } from '../lib/siteConfig';
import { getSupabase } from '../lib/supabase';
import { trackProductEvent } from '../lib/telemetry';

interface MembershipModalProps {
  open: boolean;
  membership: MembershipStatus;
  userId?: string | null;
  userEmail: string | null;
  highlightReason?: string | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onMembershipChange: (next: MembershipStatus) => void;
}

const SHOP_URL = (() => {
  const raw = (import.meta.env.VITE_PAYMENT_SHOP_URL || '').trim();
  return /^https:\/\//i.test(raw) ? raw : '';
})();

export function MembershipModal({
  open,
  membership,
  userId = null,
  userEmail,
  highlightReason,
  onClose,
  onOpenAuth,
  onMembershipChange
}: MembershipModalProps) {
  const isIos = isIosNativeApp();
  const [selectedPlan, setSelectedPlan] = useState<MembershipPlanOption['id']>('pro_semester');
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [appleProducts, setAppleProducts] = useState<AppleIapProductInfo[]>(() =>
    getFallbackAppleProducts()
  );
  const [iapBusy, setIapBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRedeemMsg(null);
    if (isIos) {
      let cancelled = false;
      void fetchAppleIapProducts().then((list) => {
        if (!cancelled) setAppleProducts(list);
      });
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        cancelled = true;
        window.removeEventListener('keydown', onKeyDown);
      };
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isIos, open, onClose]);

  if (!open) return null;

  const guestQuota = getGuestQuotaSnapshot();
  const chatUsed = userEmail ? membership.dailyChatUsed : guestQuota.used;
  const chatLimit = userEmail ? membership.dailyChatLimit : guestQuota.limit;
  const chatRemaining = Math.max(0, chatLimit - chatUsed);
  const activePlan = MEMBERSHIP_PLANS.find((p) => p.id === selectedPlan) ?? MEMBERSHIP_PLANS[1];
  const activeAppleProduct = appleProducts.find((p) => p.planId === selectedPlan);
  const activeDisplayPrice = activeAppleProduct?.displayPrice || `¥${activePlan.priceYuan}`;

  async function handleApplePurchase() {
    if (iapBusy) return;
    if (!userEmail) {
      onOpenAuth();
      return;
    }
    setIapBusy(true);
    setRedeemMsg(null);
    try {
      const client = await getSupabase();
      const res = await purchaseAppleSubscription(selectedPlan, userId, client);
      if (!res.cancelled) {
        setRedeemMsg({ ok: res.ok, text: res.message });
      }
      if (res.ok && res.status) onMembershipChange(res.status);
    } finally {
      setIapBusy(false);
    }
  }

  async function handleRestorePurchases() {
    if (iapBusy) return;
    if (!userEmail) {
      onOpenAuth();
      return;
    }
    setIapBusy(true);
    setRedeemMsg(null);
    try {
      const client = await getSupabase();
      const res = await restoreApplePurchases(client);
      setRedeemMsg({ ok: res.ok, text: res.message });
      if (res.ok && res.status) onMembershipChange(res.status);
    } finally {
      setIapBusy(false);
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (redeeming) return;
    if (!userEmail) {
      onOpenAuth();
      return;
    }
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setRedeemMsg({ ok: false, text: '请输入激活码（例如 SHICI-XXXX-XXXX）。' });
      return;
    }
    setRedeeming(true);
    setRedeemMsg(null);
    try {
      const client = await getSupabase();
      const res = await redeemMembershipCode(client, clean);
      setRedeemMsg({ ok: res.ok, text: res.message });
      if (res.ok && res.status) {
        onMembershipChange(res.status);
        setCode('');
      }
    } finally {
      setRedeeming(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="拾词 Pro 会员"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2.5 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Crown className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-semibold text-[var(--ink)]">拾词 Pro 会员</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              全套 11 本词书与核心背词永久免费 · Pro 专注考前提分与免配密钥 AI 口语实训
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Highlight Banner when opened from quota limit */}
        {highlightReason && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--amber)]/35 bg-[var(--amber)]/10 px-3.5 py-2.5 text-xs text-[var(--amber)]"
          >
            <span className="flex-1 leading-relaxed">{highlightReason}</span>
            {!userEmail && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[36px] shrink-0 rounded-lg bg-[var(--cta-bg)] px-3 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
              >
                登录免费升至 3 轮/天
              </button>
            )}
          </div>
        )}

        {/* Current Status Strip */}
        <section className="mt-4 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 sm:grid-cols-3 sm:gap-3">
          <div>
            <div className="text-[11px] text-[var(--muted)]">当前身份</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--ink)]">
              {membership.isPro ? (
                <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {getPlanLabel(membership.planId)}
                </span>
              ) : userEmail ? (
                '免费版'
              ) : (
                '免登录体验'
              )}
            </div>
            {membership.isPro && membership.expiresAt && (
              <div className="mt-0.5 text-[11px] text-[var(--muted)] tabular-nums">
                有效期至 {formatMembershipExpiry(membership.expiresAt)}
              </div>
            )}
          </div>

          <div>
            <div className="text-[11px] text-[var(--muted)]">今日 AI 口语额度</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--ink)] tabular-nums">
              剩 {chatRemaining} / {chatLimit} 轮
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--raised)]">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.min(100, Math.round((chatUsed / Math.max(1, chatLimit)) * 100))}%` }}
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[var(--muted)]">今日实时语音</div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--ink)] tabular-nums">
              {membership.isPro
                ? `${Math.max(0, membership.dailyVoiceLimit - membership.dailyVoiceUsed)} / ${membership.dailyVoiceLimit} 次`
                : '登录享 2 次/天'}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--muted)]">每日零点自动重置</div>
          </div>
        </section>

        {/* 3-Tier Plans */}
        <section className="mt-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            {MEMBERSHIP_PLANS.map((plan) => {
              const selected = selectedPlan === plan.id;
              const iosPrice = isIos
                ? appleProducts.find((p) => p.planId === plan.id)?.displayPrice || `¥${plan.priceYuan}`
                : `¥${plan.priceYuan}`;
              return (
                <button
                  key={plan.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`flex flex-col rounded-xl border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 ring-1 ring-[var(--accent)]'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--raised)]/60'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[var(--ink)]">{plan.name}</span>
                    {plan.badge && (
                      <span className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-ink)]">
                        {plan.id === 'pro_semester' ? '推荐' : '省心'}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1 tabular-nums">
                    <span className="text-2xl font-semibold text-[var(--ink)]">{iosPrice}</span>
                    <span className="text-[11px] text-[var(--muted)]">{plan.unitLabel}</span>
                  </div>
                  {plan.badge && (
                    <div className="mt-0.5 text-[11px] font-medium text-[var(--accent)]">{plan.badge}</div>
                  )}
                  <ul className="mt-2.5 space-y-1.5 text-[11px] text-[var(--ink-soft)]">
                    {plan.perks.slice(0, 3).map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {isIos ? (
            <div className="mt-3 space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <button
                type="button"
                disabled={iapBusy}
                onClick={() => {
                  trackProductEvent('pro_checkout_click', { channel: 'apple_iap', planId: selectedPlan });
                  void handleApplePurchase();
                }}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-5 text-sm font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-50"
              >
                {iapBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {userEmail ? `通过 Apple 订阅 · ${activeDisplayPrice}` : '登录并开通 Apple 订阅'}
              </button>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
                <button
                  type="button"
                  disabled={iapBusy}
                  onClick={() => void handleRestorePurchases()}
                  className="min-h-[36px] font-medium text-[var(--accent)] hover:underline"
                >
                  恢复购买
                </button>
                <button
                  type="button"
                  onClick={() => void presentAppleOfferCodeRedemption()}
                  className="min-h-[36px] text-[var(--ink-soft)] hover:underline"
                >
                  兑换 Apple 优惠码
                </button>
                <button
                  type="button"
                  onClick={() => void openAppleManageSubscriptions()}
                  className="min-h-[36px] text-[var(--ink-soft)] hover:underline"
                >
                  管理订阅
                </button>
              </div>
              {redeemMsg && (
                <p
                  role={redeemMsg.ok ? 'status' : 'alert'}
                  className={`text-center text-xs ${redeemMsg.ok ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}`}
                >
                  {redeemMsg.text}
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                订阅将通过您的 Apple ID 账户扣款；除非在当前订阅期结束前至少 24 小时关闭自动续期，否则订阅将自动续订。您可随时在 iPhone「设置 → Apple ID → 订阅」中管理或取消。
                {' '}
                <a
                  href={getLegalPageUrl('privacy')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  隐私政策
                </a>
                {' · '}
                <a
                  href={getLegalPageUrl('terms')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  使用条款与 EULA
                </a>
              </p>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--ink-soft)]">
                已选 <strong className="text-[var(--ink)]">{activePlan.name}</strong>（¥{activePlan.priceYuan} / {activePlan.durationDays} 天）
              </span>
              {SHOP_URL ? (
                <a
                  href={SHOP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackProductEvent('pro_checkout_click', { channel: 'web_shop', planId: selectedPlan })
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
                >
                  前往获取激活码
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <span className="text-[11px] text-[var(--muted)]">
                  支持面包多 / 爱发电 / 微信购买激活码，在下方输入即可秒开通
                </span>
              )}
            </div>
          )}
        </section>

        {/* Activation Code Redemption (Web / Desktop only — hidden on iOS App Store builds per Guideline 3.1.1) */}
        {!isIos && (
          <section className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
              <Gift className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              激活码兑换
            </div>

            {!userEmail ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--ink-soft)]">
                  登录后即可兑换激活码，并将 Pro 权益绑定到云端账号（多端同步）。
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[44px] shrink-0 rounded-xl bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90"
                >
                  立即登录 / 注册
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleRedeem(e)} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="输入激活码，例如 SHICI-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] px-3 font-mono text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={redeeming || !code.trim()}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-5 text-xs font-medium text-[var(--cta-ink)] hover:opacity-90 disabled:opacity-45"
                >
                  {redeeming && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  {redeeming ? '兑换中…' : '立即兑换'}
                </button>
              </form>
            )}

            {redeemMsg && (
              <p
                role={redeemMsg.ok ? 'status' : 'alert'}
                className={`mt-2 text-xs ${redeemMsg.ok ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}`}
              >
                {redeemMsg.text}
              </p>
            )}
          </section>
        )}

        {/* Compact Free vs Pro Comparison */}
        <section className="mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg)] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">功能</th>
                <th className="px-3 py-2 font-medium">免费版</th>
                <th className="px-3 py-2 font-medium text-[var(--accent)]">拾词 Pro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] text-[var(--ink-soft)]">
              <tr>
                <td className="px-3 py-2 text-[var(--ink)]">全部 11 本词书 / 16,572 词与离线包</td>
                <td className="px-3 py-2 text-[var(--ok)]">永久不限</td>
                <td className="px-3 py-2 text-[var(--ok)]">永久不限</td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-[var(--ink)]">SM-2 复习、文言字源、熟词生义、备份</td>
                <td className="px-3 py-2 text-[var(--ok)]">永久免费</td>
                <td className="px-3 py-2 text-[var(--ok)]">永久免费</td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-[var(--ink)]">免配密钥 AI 情景口语</td>
                <td className="px-3 py-2 tabular-nums">3 轮/天（游客 1 轮）</td>
                <td className="px-3 py-2 font-medium text-[var(--accent)] tabular-nums">50 轮/天 + AI 真人声线</td>
              </tr>
              <tr>
                <td className="px-3 py-2 text-[var(--ink)]">A4 可打印考前错词诊断卷</td>
                <td className="px-3 py-2">预览前 5 词</td>
                <td className="px-3 py-2 font-medium text-[var(--accent)]">完整版无限导出</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Footer compliance note */}
        <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--muted)]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>未满 18 周岁请在监护人知情同意下开通；数字权益一经激活暂不支持无理由退款。</span>
        </p>
      </div>
    </div>
  );
}
