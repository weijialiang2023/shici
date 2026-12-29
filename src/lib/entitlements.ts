import {
  CORE_FEATURE_KEYS,
  getFeatureFlags,
  isFeatureEnabled,
  type FeatureFlagKey
} from './featureFlags';

export type SubscriptionTier = 'free' | 'pro' | 'school_class';

export interface TierPolicy {
  tier: SubscriptionTier;
  label: string;
  description: string;
  /** Always true during open beta so zero existing features are locked */
  allExistingFeaturesOpen: boolean;
  /** Indicative daily hosted voice sessions (BYOK remains unlimited) */
  hostedVoiceSessionsPerDay: number;
  supportsPdfReports: boolean;
  supportsClassDashboard: boolean;
}

export const TIER_POLICIES: Readonly<Record<SubscriptionTier, TierPolicy>> = {
  free: {
    tier: 'free',
    label: '基础免费版（公测全开）',
    description: '11 本词书、SRS、文言脉络、自定义助记图、自备 API 口语与本地备份永久免费开放。',
    allExistingFeaturesOpen: true,
    hostedVoiceSessionsPerDay: 2,
    supportsPdfReports: true,
    supportsClassDashboard: true
  },
  pro: {
    tier: 'pro',
    label: '个人增强版（规划中）',
    description: '面向考前冲刺学生，拟提供托管低延迟 AI 口语时长包与深度学情 PDF 周报。',
    allExistingFeaturesOpen: true,
    hostedVoiceSessionsPerDay: 15,
    supportsPdfReports: true,
    supportsClassDashboard: false
  },
  school_class: {
    tier: 'school_class',
    label: '学校 / 班级版（规划中）',
    description: '面向语文与英语教研组，拟提供匿名学号任务布置、高频易错词看板与审核表协作。',
    allExistingFeaturesOpen: true,
    hostedVoiceSessionsPerDay: 10,
    supportsPdfReports: true,
    supportsClassDashboard: true
  }
};

const CORE_SET = new Set<FeatureFlagKey>(CORE_FEATURE_KEYS);

export function getCurrentTier(): SubscriptionTier {
  try {
    if (typeof localStorage === 'undefined') return 'free';
    const raw = localStorage.getItem('shici.membership.v1');
    if (!raw) return 'free';
    const parsed = JSON.parse(raw) as { tier?: string; isPro?: boolean; expiresAt?: string | null };
    if (!parsed?.isPro) return 'free';
    if (parsed.expiresAt && Date.parse(parsed.expiresAt) <= Date.now()) return 'free';
    if (parsed.tier === 'pro' || parsed.tier === 'school_class') return parsed.tier;
    return 'free';
  } catch {
    return 'free';
  }
}

export interface FeatureAccessDecision {
  allowed: boolean;
  tier: SubscriptionTier;
  reason?: string;
}

/**
 * Check whether a feature is usable under the active tier and feature flags.
 * During open beta, ALL existing features and enabled add-on flags return allowed: true.
 */
export function canUseFeature(
  key: FeatureFlagKey,
  tier: SubscriptionTier = getCurrentTier()
): FeatureAccessDecision {
  if (CORE_SET.has(key)) {
    return { allowed: true, tier };
  }
  if (!isFeatureEnabled(key)) {
    return {
      allowed: false,
      tier,
      reason: '该实验或增值开关当前已通过本地配置关闭。'
    };
  }
  return { allowed: true, tier };
}

export interface EntitlementSnapshot {
  tier: SubscriptionTier;
  policy: TierPolicy;
  flags: Record<FeatureFlagKey, boolean>;
  openBetaAllUnlocked: boolean;
}

export function getEntitlementSnapshot(
  tier: SubscriptionTier = getCurrentTier()
): EntitlementSnapshot {
  const flags = getFeatureFlags();
  return {
    tier,
    policy: TIER_POLICIES[tier],
    flags,
    openBetaAllUnlocked: Object.values(flags).every(Boolean)
  };
}
