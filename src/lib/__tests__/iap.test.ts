import { describe, expect, it } from 'vitest';
import {
  APPLE_IAP_PRODUCTS,
  fetchAppleIapProducts,
  getFallbackAppleProducts,
  purchaseAppleSubscription,
  restoreApplePurchases
} from '../iap';
import { isIosNativeApp, isNativeApp } from '../nativeBridge';

describe('Apple StoreKit 2 IAP & native bridge', () => {
  it('maps all 3 commercial plans to valid bundle-prefixed App Store Product IDs', () => {
    expect(APPLE_IAP_PRODUCTS.pro_monthly).toBe('com.shici.ios.pro.monthly');
    expect(APPLE_IAP_PRODUCTS.pro_semester).toBe('com.shici.ios.pro.semester');
    expect(APPLE_IAP_PRODUCTS.pro_yearly).toBe('com.shici.ios.pro.yearly');

    const fallback = getFallbackAppleProducts();
    expect(fallback).toHaveLength(3);
    expect(fallback.map((p) => p.productId)).toEqual([
      APPLE_IAP_PRODUCTS.pro_monthly,
      APPLE_IAP_PRODUCTS.pro_semester,
      APPLE_IAP_PRODUCTS.pro_yearly
    ]);
  });

  it('reports non-native safely on web/jsdom and degrades IAP actions cleanly', async () => {
    expect(isNativeApp()).toBe(false);
    expect(isIosNativeApp()).toBe(false);

    const products = await fetchAppleIapProducts();
    expect(products).toHaveLength(3);

    const buyRes = await purchaseAppleSubscription('pro_semester', null, null);
    expect(buyRes.ok).toBe(false);
    expect(buyRes.message).toContain('iOS App Store');

    const restoreRes = await restoreApplePurchases(null);
    expect(restoreRes.ok).toBe(false);
    expect(restoreRes.restoredCount).toBe(0);
  });
});
