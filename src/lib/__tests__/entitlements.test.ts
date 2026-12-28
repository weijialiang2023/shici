import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADDON_FEATURE_KEYS,
  CORE_FEATURE_KEYS,
  DEFAULT_FEATURE_FLAGS,
  getFeatureFlags,
  isFeatureEnabled,
  resetFeatureFlagOverrides,
  setFeatureFlagOverride
} from '../featureFlags';
import { canUseFeature, getCurrentTier, getEntitlementSnapshot, TIER_POLICIES } from '../entitlements';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear()
  };
}

describe('featureFlags and open-by-default entitlements', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('defaults ALL 12 feature flags to open (true) and locks zero existing capabilities', () => {
    const allKeys = Object.keys(DEFAULT_FEATURE_FLAGS);
    expect(allKeys).toHaveLength(12);
    expect(CORE_FEATURE_KEYS.length + ADDON_FEATURE_KEYS.length).toBe(12);

    const flags = getFeatureFlags();
    for (const key of allKeys) {
      expect(flags[key as keyof typeof flags]).toBe(true);
      expect(isFeatureEnabled(key as keyof typeof flags)).toBe(true);
    }

    expect(getCurrentTier()).toBe('free');
    for (const coreKey of CORE_FEATURE_KEYS) {
      expect(canUseFeature(coreKey, 'free').allowed).toBe(true);
    }
    for (const addonKey of ADDON_FEATURE_KEYS) {
      expect(canUseFeature(addonKey, 'free').allowed).toBe(true);
    }
    expect(TIER_POLICIES.free.allExistingFeaturesOpen).toBe(true);
  });

  it('supports temporary local overrides for add-ons while keeping core features always allowed', () => {
    setFeatureFlagOverride('teacher_class_dashboard', false);
    expect(isFeatureEnabled('teacher_class_dashboard')).toBe(false);
    expect(canUseFeature('teacher_class_dashboard', 'free').allowed).toBe(false);

    // Core features must remain allowed even if someone overrides the flag
    setFeatureFlagOverride('vocab_all_11_books', false);
    expect(canUseFeature('vocab_all_11_books', 'free').allowed).toBe(true);

    resetFeatureFlagOverrides();
    expect(isFeatureEnabled('teacher_class_dashboard')).toBe(true);
    expect(getEntitlementSnapshot().openBetaAllUnlocked).toBe(true);
  });
});
