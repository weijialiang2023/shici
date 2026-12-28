export type FeatureFlagKey =
  // Core existing capabilities (ALWAYS open by default — never locked)
  | 'vocab_all_11_books'
  | 'adaptive_srs_study'
  | 'wenyan_etymology_graph'
  | 'word_media_and_custom_upload'
  | 'vocab_estimator'
  | 'cloud_sync_and_backup'
  | 'roleplay_byok'
  | 'roleplay_random_scenarios'
  // Future commercial/pilot add-on switches (open in current open-beta build)
  | 'roleplay_hosted_voice'
  | 'detailed_pdf_reports'
  | 'teacher_class_dashboard'
  | 'licensed_dictionary_pack';

export const CORE_FEATURE_KEYS: readonly FeatureFlagKey[] = [
  'vocab_all_11_books',
  'adaptive_srs_study',
  'wenyan_etymology_graph',
  'word_media_and_custom_upload',
  'vocab_estimator',
  'cloud_sync_and_backup',
  'roleplay_byok',
  'roleplay_random_scenarios'
] as const;

export const ADDON_FEATURE_KEYS: readonly FeatureFlagKey[] = [
  'roleplay_hosted_voice',
  'detailed_pdf_reports',
  'teacher_class_dashboard',
  'licensed_dictionary_pack'
] as const;

export const DEFAULT_FEATURE_FLAGS: Readonly<Record<FeatureFlagKey, boolean>> = {
  vocab_all_11_books: true,
  adaptive_srs_study: true,
  wenyan_etymology_graph: true,
  word_media_and_custom_upload: true,
  vocab_estimator: true,
  cloud_sync_and_backup: true,
  roleplay_byok: true,
  roleplay_random_scenarios: true,
  roleplay_hosted_voice: true,
  detailed_pdf_reports: true,
  teacher_class_dashboard: true,
  licensed_dictionary_pack: true
};

const OVERRIDE_STORAGE_KEY = 'shici.featureFlags.override.v1';

function readOverrides(): Partial<Record<FeatureFlagKey, boolean>> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Partial<Record<FeatureFlagKey, boolean>> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (k in DEFAULT_FEATURE_FLAGS && typeof v === 'boolean') {
        clean[k as FeatureFlagKey] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function getFeatureFlags(): Record<FeatureFlagKey, boolean> {
  return { ...DEFAULT_FEATURE_FLAGS, ...readOverrides() };
}

export function isFeatureEnabled(key: FeatureFlagKey): boolean {
  const flags = getFeatureFlags();
  return Boolean(flags[key]);
}

export function setFeatureFlagOverride(key: FeatureFlagKey, enabled: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const next = { ...readOverrides(), [key]: enabled };
    localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal in private mode or quota exhaustion
  }
}

export function resetFeatureFlagOverrides(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(OVERRIDE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
