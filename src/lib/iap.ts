import { registerPlugin } from '@capacitor/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  fetchMembershipStatus,
  MEMBERSHIP_PLANS,
  type MembershipPlanOption,
  type MembershipStatus
} from './membership';
import { isIosNativeApp } from './nativeBridge';

export type AppleIapPlanId = MembershipPlanOption['id'];

export const APPLE_IAP_PRODUCTS: Record<AppleIapPlanId, string> = {
  pro_monthly: 'io.github.weijialiang2023.shici.pro.monthly',
  pro_semester: 'io.github.weijialiang2023.shici.pro.semester',
  pro_yearly: 'io.github.weijialiang2023.shici.pro.yearly'
};

export interface AppleIapProductInfo {
  planId: AppleIapPlanId;
  productId: string;
  displayName: string;
  displayPrice: string;
}

interface AppleStoreKitTransaction {
  productId: string;
  transactionId: string;
  originalTransactionId?: string;
  expiresDate?: string;
  jwsRepresentation?: string;
}

interface ShiciStoreKitPlugin {
  getProducts(options: { productIds: string[] }): Promise<{
    products: Array<{ id: string; displayName: string; displayPrice: string }>;
  }>;
  purchase(options: {
    productId: string;
    appAccountToken?: string;
  }): Promise<
    | ({ status: 'purchased' } & AppleStoreKitTransaction)
    | { status: 'cancelled' | 'pending' }
  >;
  restorePurchases(): Promise<{
    transactions: AppleStoreKitTransaction[];
  }>;
  manageSubscriptions(): Promise<void>;
  redeemOfferCode(): Promise<void>;
}

const ShiciStoreKit = registerPlugin<ShiciStoreKitPlugin>('ShiciStoreKit');

export function getFallbackAppleProducts(): AppleIapProductInfo[] {
  return MEMBERSHIP_PLANS.map((plan) => ({
    planId: plan.id,
    productId: APPLE_IAP_PRODUCTS[plan.id],
    displayName: plan.name,
    displayPrice: `¥${plan.priceYuan}`
  }));
}

export async function fetchAppleIapProducts(): Promise<AppleIapProductInfo[]> {
  const fallback = getFallbackAppleProducts();
  if (!isIosNativeApp()) return fallback;
  try {
    const productIds = Object.values(APPLE_IAP_PRODUCTS);
    const { products } = await ShiciStoreKit.getProducts({ productIds });
    if (!Array.isArray(products) || products.length === 0) return fallback;
    const byId = new Map(products.map((p) => [p.id, p]));
    return fallback.map((item) => {
      const live = byId.get(item.productId);
      return live
        ? {
            ...item,
            displayName: live.displayName || item.displayName,
            displayPrice: live.displayPrice || item.displayPrice
          }
        : item;
    });
  } catch {
    return fallback;
  }
}

function getVerifyAppleIapUrl(): string {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (!supabaseUrl || !/^https:\/\//i.test(supabaseUrl)) return '';
  return `${supabaseUrl}/functions/v1/verify-apple-iap`;
}

async function verifyTransactionWithServer(
  client: SupabaseClient,
  tx: AppleStoreKitTransaction
): Promise<{ ok: boolean; error?: string }> {
  const url = getVerifyAppleIapUrl();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) {
    return { ok: false, error: '服务端订阅校验地址未配置。' };
  }
  const { data: sessionData } = await client.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    return { ok: false, error: '请先登录账号后再同步 Apple 订阅。' };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      productId: tx.productId,
      transactionId: tx.transactionId,
      originalTransactionId: tx.originalTransactionId,
      expiresDate: tx.expiresDate,
      jwsRepresentation: tx.jwsRepresentation
    })
  });

  let payload: { ok?: boolean; error?: string } = {};
  try {
    payload = (await res.json()) as { ok?: boolean; error?: string };
  } catch {
    payload = {};
  }

  if (!res.ok || !payload.ok) {
    return { ok: false, error: payload.error || `订阅校验失败（HTTP ${res.status}）` };
  }
  return { ok: true };
}

export interface ApplePurchaseResult {
  ok: boolean;
  cancelled?: boolean;
  message: string;
  status?: MembershipStatus;
}

export async function purchaseAppleSubscription(
  planId: AppleIapPlanId,
  userId: string | null,
  client: SupabaseClient | null
): Promise<ApplePurchaseResult> {
  if (!isIosNativeApp()) {
    return { ok: false, message: '请在 iOS App Store 版本内发起 Apple 订阅。' };
  }
  if (!client || !userId) {
    return { ok: false, message: '请先登录账号后再开通 Pro，以便多端同步权益。' };
  }
  try {
    const productId = APPLE_IAP_PRODUCTS[planId];
    const result = await ShiciStoreKit.purchase({
      productId,
      appAccountToken: userId
    });
    if (result.status === 'cancelled') {
      return { ok: false, cancelled: true, message: '已取消订阅。' };
    }
    if (result.status !== 'purchased') {
      return { ok: false, message: '付款正在等待 Apple 确认（如家长审批），确认后将自动生效。' };
    }

    const verified = await verifyTransactionWithServer(client, result);
    if (!verified.ok) {
      return { ok: false, message: verified.error || '订阅校验失败，请稍后点「恢复购买」。' };
    }
    const refreshed = await fetchMembershipStatus(client);
    return { ok: true, message: '订阅成功！拾词 Pro 权益已生效。', status: refreshed };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : '发起订阅失败，请稍后重试。'
    };
  }
}

export async function restoreApplePurchases(
  client: SupabaseClient | null
): Promise<{ ok: boolean; restoredCount: number; message: string; status?: MembershipStatus }> {
  if (!isIosNativeApp()) {
    return { ok: false, restoredCount: 0, message: '请在 iOS App Store 版本中使用恢复购买。' };
  }
  if (!client) {
    return { ok: false, restoredCount: 0, message: '请先登录账号后再恢复 Apple 购买记录。' };
  }
  try {
    const { transactions } = await ShiciStoreKit.restorePurchases();
    if (!Array.isArray(transactions) || transactions.length === 0) {
      return { ok: false, restoredCount: 0, message: '未找到当前 Apple ID 下的有效订阅记录。' };
    }

    let restoredCount = 0;
    for (const tx of transactions) {
      const verified = await verifyTransactionWithServer(client, tx);
      if (verified.ok) restoredCount += 1;
    }

    if (restoredCount === 0) {
      return { ok: false, restoredCount: 0, message: '找到历史交易，但均未处于有效订阅期内。' };
    }

    const refreshed = await fetchMembershipStatus(client);
    return {
      ok: true,
      restoredCount,
      message: '已成功恢复您的拾词 Pro 订阅权益。',
      status: refreshed
    };
  } catch (err) {
    return {
      ok: false,
      restoredCount: 0,
      message: err instanceof Error ? err.message : '恢复购买失败，请稍后重试。'
    };
  }
}

export async function openAppleManageSubscriptions(): Promise<void> {
  if (!isIosNativeApp()) return;
  try {
    await ShiciStoreKit.manageSubscriptions();
  } catch {
    if (typeof window !== 'undefined') {
      window.open('https://apps.apple.com/account/subscriptions', '_blank', 'noopener,noreferrer');
    }
  }
}

export async function presentAppleOfferCodeRedemption(): Promise<void> {
  if (!isIosNativeApp()) return;
  try {
    await ShiciStoreKit.redeemOfferCode();
  } catch {
    // ignore if unavailable
  }
}
