import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  clearCachedMembership,
  DEFAULT_FREE_MEMBERSHIP,
  formatMembershipExpiry,
  getPlanLabel,
  loadCachedMembership,
  MEMBERSHIP_PLANS,
  redeemMembershipCode,
  saveCachedMembership
} from '../membership';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear()
  };
}

describe('membership SDK & redemption flow', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('defines 3 commercial plans with increasing duration & value', () => {
    expect(MEMBERSHIP_PLANS.map((p) => p.id)).toEqual([
      'pro_monthly',
      'pro_semester',
      'pro_yearly'
    ]);
    expect(MEMBERSHIP_PLANS[0].priceYuan).toBeLessThan(MEMBERSHIP_PLANS[1].priceYuan);
    expect(MEMBERSHIP_PLANS[1].priceYuan).toBeLessThan(MEMBERSHIP_PLANS[2].priceYuan);
    expect(getPlanLabel('pro_semester')).toBe('Pro 学期卡');
    expect(formatMembershipExpiry('2027-06-30T00:00:00Z')).toBe('2027-06-30');
  });

  it('downgrades expired cached Pro status back to free automatically', () => {
    saveCachedMembership({
      ...DEFAULT_FREE_MEMBERSHIP,
      tier: 'pro',
      planId: 'pro_monthly',
      isPro: true,
      expiresAt: '2020-01-01T00:00:00Z',
      dailyChatLimit: 150
    });
    const loaded = loadCachedMembership();
    expect(loaded.isPro).toBe(false);
    expect(loaded.tier).toBe('free');
    expect(loaded.dailyChatLimit).toBe(15);

    saveCachedMembership({
      ...DEFAULT_FREE_MEMBERSHIP,
      tier: 'pro',
      planId: 'pro_semester',
      isPro: true,
      expiresAt: '2099-01-01T00:00:00Z',
      dailyChatLimit: 150
    });
    expect(loadCachedMembership().isPro).toBe(true);
    clearCachedMembership();
    expect(loadCachedMembership().isPro).toBe(false);
  });

  it('validates code format and handles redeem_membership_code RPC responses cleanly', async () => {
    const badFormat = await redeemMembershipCode(null, '123');
    expect(badFormat.ok).toBe(false);

    const mockClient = {
      rpc: vi.fn(async (name: string) => {
        if (name === 'redeem_membership_code') {
          return {
            data: {
              ok: true,
              duration_days: 180,
              expires_at: '2027-06-27T00:00:00Z'
            },
            error: null
          };
        }
        return {
          data: {
            tier: 'pro',
            plan_id: 'pro_semester',
            status: 'active',
            expires_at: '2027-06-27T00:00:00Z',
            is_pro: true,
            daily_voice_used: 0,
            daily_voice_limit: 15,
            daily_chat_used: 0,
            daily_chat_limit: 150
          },
          error: null
        };
      })
    } as unknown as SupabaseClient;

    const res = await redeemMembershipCode(mockClient, 'shici-abcd-efgh');
    expect(res.ok).toBe(true);
    expect(res.message).toContain('180 天');
    expect(res.status?.isPro).toBe(true);
    expect(mockClient.rpc).toHaveBeenCalledWith('redeem_membership_code', {
      p_code: 'SHICI-ABCD-EFGH'
    });
  });
});
