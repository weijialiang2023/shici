import {
  getHostedChatProxyUrl,
  isHostedAiAvailable,
  loadCachedMembership,
  MEMBERSHIP_UPDATED_EVENT,
  saveCachedMembership,
  type MembershipStatus
} from './membership';
import { getSupabase, hasStoredSupabaseSession } from './supabase';

export type QuotaTier = 'guest' | 'free' | 'pro';

export interface HostedQuotaSnapshot {
  tier: QuotaTier;
  used: number;
  limit: number;
  reason?: string;
}

export class QuotaExceededError extends Error {
  readonly code = 'QUOTA_EXCEEDED';
  readonly tier: QuotaTier;
  readonly used: number;
  readonly limit: number;

  constructor(message: string, info: { tier?: QuotaTier; used?: number; limit?: number } = {}) {
    super(message);
    this.name = 'QuotaExceededError';
    this.tier = info.tier ?? 'free';
    this.used = Math.max(0, Number(info.used) || 0);
    this.limit = Math.max(1, Number(info.limit) || (this.tier === 'guest' ? 6 : this.tier === 'pro' ? 150 : 15));
  }
}

export function isQuotaExceededError(err: unknown): err is QuotaExceededError {
  return (
    err instanceof QuotaExceededError ||
    (typeof err === 'object' &&
      err !== null &&
      (err as { code?: string }).code === 'QUOTA_EXCEEDED')
  );
}

export const GUEST_QUOTA_STORAGE_KEY = 'shici.guest_quota.v1';
export const DEFAULT_GUEST_DAILY_LIMIT = 6;

function todayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getGuestQuotaSnapshot(): { used: number; limit: number } {
  const today = todayDateKey();
  try {
    if (typeof localStorage === 'undefined') {
      return { used: 0, limit: DEFAULT_GUEST_DAILY_LIMIT };
    }
    const raw = localStorage.getItem(GUEST_QUOTA_STORAGE_KEY);
    if (!raw) return { used: 0, limit: DEFAULT_GUEST_DAILY_LIMIT };
    const parsed = JSON.parse(raw) as { date?: string; used?: number; limit?: number };
    if (!parsed || parsed.date !== today) {
      return { used: 0, limit: DEFAULT_GUEST_DAILY_LIMIT };
    }
    return {
      used: Math.max(0, Number(parsed.used) || 0),
      limit: Math.max(1, Number(parsed.limit) || DEFAULT_GUEST_DAILY_LIMIT)
    };
  } catch {
    return { used: 0, limit: DEFAULT_GUEST_DAILY_LIMIT };
  }
}

function saveGuestQuotaSnapshot(used: number, limit: number): void {
  const payload = {
    date: todayDateKey(),
    used: Math.max(0, Number(used) || 0),
    limit: Math.max(1, Number(limit) || DEFAULT_GUEST_DAILY_LIMIT)
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GUEST_QUOTA_STORAGE_KEY, JSON.stringify(payload));
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(MEMBERSHIP_UPDATED_EVENT, { detail: loadCachedMembership() }));
    }
  } catch {
    // ignore storage errors
  }
}

export function syncQuotaSnapshotToMembershipCache(quota?: HostedQuotaSnapshot | null): void {
  if (!quota || typeof quota !== 'object') return;
  const used = Math.max(0, Number(quota.used) || 0);
  const limit = Math.max(1, Number(quota.limit) || (quota.tier === 'guest' ? 6 : quota.tier === 'pro' ? 150 : 15));

  if (quota.tier === 'guest') {
    saveGuestQuotaSnapshot(used, limit);
    return;
  }

  const current = loadCachedMembership();
  const next: MembershipStatus = {
    ...current,
    tier: quota.tier === 'pro' ? (current.tier === 'school_class' ? 'school_class' : 'pro') : 'free',
    isPro: quota.tier === 'pro',
    dailyChatUsed: used,
    dailyChatLimit: limit
  };
  saveCachedMembership(next);
}

/**
 * Always sends both `apikey` and `Authorization: Bearer <jwt_or_anon_key>`
 * because Supabase Edge Function gateway rejects requests missing Authorization header.
 */
export async function getHostedAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  let accessToken = '';

  if (hasStoredSupabaseSession()) {
    try {
      const client = await getSupabase();
      if (client) {
        const { data } = await client.auth.getSession();
        accessToken = data.session?.access_token?.trim() || '';
      }
    } catch {
      accessToken = '';
    }
  }

  if (anonKey) {
    headers.apikey = anonKey;
  }
  const bearer = accessToken || anonKey;
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  return headers;
}

function createTimeoutLinkedSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) controller.abort();
    else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  };
}

export async function callHostedRoleplayApi<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  options: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<T> {
  const url = getHostedChatProxyUrl();
  if (!url || !isHostedAiAvailable()) {
    throw new Error('当前为本地演示环境，线上版已内置免密钥 AI 口语服务。');
  }

  const linked = createTimeoutLinkedSignal(options.signal, options.timeoutMs ?? 22_000);
  try {
    const headers = await getHostedAuthHeaders();
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: linked.signal
      });
    } catch (err) {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if ((err as Error)?.name === 'AbortError' || linked.didTimeout()) {
        throw new Error('AI 响应超时，请稍后重试。');
      }
      throw new Error('网络异常，暂时无法连接口语服务，请稍后重试。');
    }

    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }

    if (res.status === 429) {
      const tierRaw = data.tier;
      const tier: QuotaTier =
        tierRaw === 'guest' || tierRaw === 'pro' ? tierRaw : 'free';
      const used = Math.max(0, Number(data.used) || 0);
      const limit = Math.max(1, Number(data.limit) || (tier === 'guest' ? 6 : tier === 'pro' ? 150 : 15));
      syncQuotaSnapshotToMembershipCache({ tier, used, limit, reason: 'quota_exceeded' });
      const msg =
        typeof data.error === 'string' && data.error.trim()
          ? data.error.trim()
          : '今日口语额度已用完，开通拾词 Pro 可享每日 150 轮。';
      throw new QuotaExceededError(msg, { tier, used, limit });
    }

    if (!res.ok) {
      const msg =
        typeof data.error === 'string' && data.error.trim()
          ? data.error.trim()
          : `口语服务暂时不可用（HTTP ${res.status}）`;
      throw new Error(msg);
    }

    if (data.quota && typeof data.quota === 'object') {
      syncQuotaSnapshotToMembershipCache(data.quota as HostedQuotaSnapshot);
    }

    return data as T;
  } finally {
    linked.cleanup();
  }
}
