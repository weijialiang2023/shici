export type AgeGroup = 'unset' | 'under14' | 'teen14to17' | 'adult18plus';

export interface CompliancePreferences {
  ageGroup: AgeGroup;
  guardianConsentConfirmed: boolean;
  guardianConsentAt: string | null;
  voiceUploadConsent: boolean;
  voiceUploadConsentAt: string | null;
  voiceConsentProvider: string | null;
}

export type SafetyReportReason =
  | 'inappropriate'
  | 'minor_unsafe'
  | 'fact_error'
  | 'privacy_leak'
  | 'other';

export interface SafetyReportRecord {
  id: string;
  createdAt: string;
  scenarioId: string;
  scenarioTitle: string;
  reason: SafetyReportReason;
  excerpt: string;
  note: string;
}

const COMPLIANCE_KEY = 'shici.compliance.v1';
const REPORTS_KEY = 'shici.safety.reports.v1';
const MAX_REPORTS = 50;

export const DEFAULT_COMPLIANCE_PREFS: CompliancePreferences = {
  ageGroup: 'unset',
  guardianConsentConfirmed: false,
  guardianConsentAt: null,
  voiceUploadConsent: false,
  voiceUploadConsentAt: null,
  voiceConsentProvider: null
};

export function loadCompliancePrefs(): CompliancePreferences {
  try {
    const raw = localStorage.getItem(COMPLIANCE_KEY);
    if (!raw) return { ...DEFAULT_COMPLIANCE_PREFS };
    const parsed = JSON.parse(raw) as Partial<CompliancePreferences>;
    const ageGroup: AgeGroup =
      parsed.ageGroup === 'under14' ||
      parsed.ageGroup === 'teen14to17' ||
      parsed.ageGroup === 'adult18plus'
        ? parsed.ageGroup
        : 'unset';
    return {
      ageGroup,
      guardianConsentConfirmed: Boolean(parsed.guardianConsentConfirmed),
      guardianConsentAt: typeof parsed.guardianConsentAt === 'string' ? parsed.guardianConsentAt : null,
      voiceUploadConsent: Boolean(parsed.voiceUploadConsent),
      voiceUploadConsentAt:
        typeof parsed.voiceUploadConsentAt === 'string' ? parsed.voiceUploadConsentAt : null,
      voiceConsentProvider:
        typeof parsed.voiceConsentProvider === 'string' ? parsed.voiceConsentProvider : null
    };
  } catch {
    return { ...DEFAULT_COMPLIANCE_PREFS };
  }
}

export function saveCompliancePrefs(
  patch: Partial<CompliancePreferences>
): CompliancePreferences {
  const prev = loadCompliancePrefs();
  const next: CompliancePreferences = { ...prev, ...patch };
  // Automatically reset guardian consent if switching away from under14
  if (patch.ageGroup && patch.ageGroup !== 'under14' && patch.guardianConsentConfirmed === undefined) {
    next.guardianConsentConfirmed = false;
    next.guardianConsentAt = null;
  }
  try {
    localStorage.setItem(COMPLIANCE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota/private mode errors
  }
  return next;
}

export function hasValidMinorConsent(prefs: CompliancePreferences): boolean {
  if (prefs.ageGroup === 'adult18plus' || prefs.ageGroup === 'teen14to17') {
    return true;
  }
  if (prefs.ageGroup === 'under14') {
    return Boolean(prefs.guardianConsentConfirmed);
  }
  return false;
}

export function canUseThirdPartyVoice(prefs: CompliancePreferences): boolean {
  return Boolean(prefs.voiceUploadConsent) && hasValidMinorConsent(prefs);
}

export function revokeVoiceConsent(): CompliancePreferences {
  return saveCompliancePrefs({
    voiceUploadConsent: false,
    voiceUploadConsentAt: null,
    voiceConsentProvider: null
  });
}

export function loadSafetyReports(): SafetyReportRecord[] {
  try {
    const raw = localStorage.getItem(REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SafetyReportRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSafetyReport(
  record: Omit<SafetyReportRecord, 'id' | 'createdAt'>
): SafetyReportRecord {
  const full: SafetyReportRecord = {
    ...record,
    id: `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString()
  };
  const existing = loadSafetyReports();
  const next = [full, ...existing].slice(0, MAX_REPORTS);
  try {
    localStorage.setItem(REPORTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return full;
}

export function clearComplianceData(): void {
  try {
    localStorage.removeItem(COMPLIANCE_KEY);
    localStorage.removeItem(REPORTS_KEY);
  } catch {
    // ignore
  }
}

export function ageGroupLabel(ageGroup: AgeGroup): string {
  switch (ageGroup) {
    case 'under14':
      return '未满 14 周岁';
    case 'teen14to17':
      return '14–17 周岁';
    case 'adult18plus':
      return '18 周岁及以上';
    default:
      return '未设置';
  }
}
