import type { SupabaseClient } from '@supabase/supabase-js';
import type { SubscriptionTier } from './entitlements';
import { isSupabaseConfigured } from './supabase';

export type MembershipPlanId = 'free' | 'pro_monthly' | 'pro_semester' | 'pro_yearly' | 'school_class';

export interface MembershipPlanOption {
  id: Exclude<MembershipPlanId, 'free' | 'school_class'>;
  name: string;
  priceYuan: number;
  unitLabel: string;
  durationDays: number;
  badge?: string;
  perks: string[];
}

export const MEMBERSHIP_PLANS: readonly MembershipPlanOption[] = [
  {
    id: 'pro_monthly',
    name: 'Pro 月卡',
    priceYuan: 19,
    unitLabel: '/ 月',
    durationDays: 30,
    perks: ['每日 150 轮 AI 情景对话（免配密钥）', '真人声线语音朗读与原声听写评估', 'A4 可打印考前错词诊断报告']
  },
  {
    id: 'pro_semester',
    name: 'Pro 学期卡',
    priceYuan: 69,
    unitLabel: '/ 180 天',
    durationDays: 180,
    badge: '最划算 · 约 ¥11.5/月',
    perks: ['涵盖完整一学期考前冲刺', '每日 150 轮 AI 情景对话（免配密钥）', 'A4 可打印考前错词诊断与周报', '优先体验国内低延迟实时语音']
  },
  {
    id: 'pro_yearly',
    name: 'Pro 年卡',
    priceYuan: 119,
    unitLabel: '/ 365 天',
    durationDays: 365,
    badge: '立省 ¥109',
    perks: ['全年无忧冲刺高考 / 雅思', '每日 150 轮 AI 情景对话（免配密钥）', 'A4 可打印考前错词诊断与周报', '全部后续新场景与新功能抢先用']
  }
];

export interface MembershipStatus {
  tier: SubscriptionTier;
  planId: MembershipPlanId;
  status: 'active' | 'expired' | 'cancelled';
  expiresAt: string | null;
  isPro: boolean;
  dailyVoiceUsed: number;
  dailyVoiceLimit: number;
  dailyChatUsed: number;
  dailyChatLimit: number;
}

export const MEMBERSHIP_CACHE_KEY = 'shici.membership.v1';
export const MEMBERSHIP_UPDATED_EVENT = 'shici:membership-updated';

export const DEFAULT_FREE_MEMBERSHIP: MembershipStatus = {
  tier: 'free',
  planId: 'free',
  status: 'active',
  expiresAt: null,
  isPro: false,
  dailyVoiceUsed: 0,
  dailyVoiceLimit: 2,
  dailyChatUsed: 0,
  dailyChatLimit: 15
};

export function getHostedChatProxyUrl(): string {
  const explicit = (import.meta.env.VITE_ROLEPLAY_CHAT_PROXY_URL || '').trim().replace(/\/+$/, '');
  if (explicit && /^https:\/\//i.test(explicit)) return explicit;
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (supabaseUrl && /^https:\/\//i.test(supabaseUrl)) {
    return `${supabaseUrl}/functions/v1/roleplay-chat`;
  }
  return '';
}

export function isHostedAiAvailable(): boolean {
  return Boolean(getHostedChatProxyUrl());
}

export function loadCachedMembership(): MembershipStatus {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_FREE_MEMBERSHIP;
    const raw = localStorage.getItem(MEMBERSHIP_CACHE_KEY);
    if (!raw) return DEFAULT_FREE_MEMBERSHIP;
    const parsed = JSON.parse(raw) as Partial<MembershipStatus>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_FREE_MEMBERSHIP;
    const isExpired =
      typeof parsed.expiresAt === 'string' &&
      parsed.expiresAt.length > 0 &&
      Date.parse(parsed.expiresAt) <= Date.now();
    const isPro = !isExpired && Boolean(parsed.isPro) && (parsed.tier === 'pro' || parsed.tier === 'school_class');
    return {
      tier: isPro ? (parsed.tier as SubscriptionTier) : 'free',
      planId: isPro && parsed.planId ? parsed.planId : 'free',
      status: isExpired ? 'expired' : parsed.status ?? 'active',
      expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
      isPro,
      dailyVoiceUsed: Math.max(0, Number(parsed.dailyVoiceUsed) || 0),
      dailyVoiceLimit: isPro ? Math.max(1, Number(parsed.dailyVoiceLimit) || 15) : 2,
      dailyChatUsed: Math.max(0, Number(parsed.dailyChatUsed) || 0),
      dailyChatLimit: isPro ? Math.max(1, Number(parsed.dailyChatLimit) || 150) : 15
    };
  } catch {
    return DEFAULT_FREE_MEMBERSHIP;
  }
}

export function saveCachedMembership(status: MembershipStatus): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MEMBERSHIP_CACHE_KEY, JSON.stringify(status));
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(MEMBERSHIP_UPDATED_EVENT, { detail: status }));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearCachedMembership(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MEMBERSHIP_CACHE_KEY);
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(MEMBERSHIP_UPDATED_EVENT, { detail: DEFAULT_FREE_MEMBERSHIP })
      );
    }
  } catch {
    // ignore storage errors
  }
}

export async function fetchMembershipStatus(
  client: SupabaseClient | null
): Promise<MembershipStatus> {
  if (!isSupabaseConfigured || !client) return DEFAULT_FREE_MEMBERSHIP;
  try {
    const { data, error } = await client.rpc('get_my_membership_status');
    if (error || !data || typeof data !== 'object') {
      return loadCachedMembership();
    }
    const row = data as Record<string, unknown>;
    const tier: SubscriptionTier =
      row.tier === 'pro' || row.tier === 'school_class' ? row.tier : 'free';
    const next: MembershipStatus = {
      tier,
      planId: (typeof row.plan_id === 'string' ? row.plan_id : 'free') as MembershipPlanId,
      status:
        row.status === 'expired' || row.status === 'cancelled' ? row.status : 'active',
      expiresAt: typeof row.expires_at === 'string' ? row.expires_at : null,
      isPro: Boolean(row.is_pro),
      dailyVoiceUsed: Math.max(0, Number(row.daily_voice_used) || 0),
      dailyVoiceLimit: Math.max(1, Number(row.daily_voice_limit) || (row.is_pro ? 15 : 2)),
      dailyChatUsed: Math.max(0, Number(row.daily_chat_used) || 0),
      dailyChatLimit: Math.max(1, Number(row.daily_chat_limit) || (row.is_pro ? 150 : 15))
    };
    saveCachedMembership(next);
    return next;
  } catch {
    return loadCachedMembership();
  }
}

export interface RedeemResult {
  ok: boolean;
  message: string;
  status?: MembershipStatus;
}

export async function redeemMembershipCode(
  client: SupabaseClient | null,
  rawCode: string
): Promise<RedeemResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length < 6) {
    return { ok: false, message: '请输入正确的激活码（例如 SHICI-XXXX-XXXX）。' };
  }
  if (!client) {
    return { ok: false, message: '请先登录账号后再兑换会员激活码。' };
  }
  try {
    const { data, error } = await client.rpc('redeem_membership_code', { p_code: code });
    if (error) {
      return { ok: false, message: error.message || '兑换失败，请稍后再试。' };
    }
    const payload = (data || {}) as {
      ok?: boolean;
      error?: string;
      duration_days?: number;
      expires_at?: string;
    };
    if (!payload.ok) {
      return { ok: false, message: payload.error || '激活码无效或已被使用。' };
    }
    const refreshed = await fetchMembershipStatus(client);
    const expiryLabel = formatMembershipExpiry(payload.expires_at || refreshed.expiresAt);
    return {
      ok: true,
      message: `兑换成功！已增加 ${payload.duration_days ?? 30} 天 Pro 权益，有效期至 ${expiryLabel}。`,
      status: refreshed
    };
  } catch {
    return { ok: false, message: '网络异常，请稍后重试。' };
  }
}

export function formatMembershipExpiry(iso: string | null): string {
  if (!iso) return '长期有效';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPlanLabel(planId: MembershipPlanId): string {
  switch (planId) {
    case 'pro_monthly':
      return 'Pro 月卡';
    case 'pro_semester':
      return 'Pro 学期卡';
    case 'pro_yearly':
      return 'Pro 年卡';
    case 'school_class':
      return '学校 / 班级版';
    default:
      return '免费版';
  }
}
