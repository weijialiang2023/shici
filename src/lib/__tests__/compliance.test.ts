import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canUseThirdPartyVoice,
  clearComplianceData,
  hasValidMinorConsent,
  loadCompliancePrefs,
  loadSafetyReports,
  revokeVoiceConsent,
  saveCompliancePrefs,
  saveSafetyReport
} from '../compliance';
import { checkRoleplaySafety, redactSensitiveInfo } from '../contentSafety';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

describe('Stage 3 compliance, minor protection, content safety & docs', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
    clearComplianceData();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gates third-party voice usage behind explicit consent and under-14 guardian confirmation', () => {
    const initial = loadCompliancePrefs();
    expect(hasValidMinorConsent(initial)).toBe(false);
    expect(canUseThirdPartyVoice(initial)).toBe(false);

    // under14 without guardian confirmation is blocked even with voiceUploadConsent
    const u14NoGuard = saveCompliancePrefs({
      ageGroup: 'under14',
      guardianConsentConfirmed: false,
      voiceUploadConsent: true
    });
    expect(hasValidMinorConsent(u14NoGuard)).toBe(false);
    expect(canUseThirdPartyVoice(u14NoGuard)).toBe(false);

    // under14 WITH guardian confirmation + explicit voice consent passes
    const u14Ok = saveCompliancePrefs({
      guardianConsentConfirmed: true,
      guardianConsentAt: new Date().toISOString()
    });
    expect(hasValidMinorConsent(u14Ok)).toBe(true);
    expect(canUseThirdPartyVoice(u14Ok)).toBe(true);

    // Revoking voice consent blocks again
    const revoked = revokeVoiceConsent();
    expect(canUseThirdPartyVoice(revoked)).toBe(false);

    // Switching away from under14 clears guardian flag
    const adult = saveCompliancePrefs({ ageGroup: 'adult18plus', voiceUploadConsent: true });
    expect(adult.guardianConsentConfirmed).toBe(false);
    expect(canUseThirdPartyVoice(adult)).toBe(true);
  });

  it('saves and clears redacted safety reports cleanly', () => {
    const saved = saveSafetyReport({
      scenarioId: 'airport_immigration',
      scenarioTitle: '机场入境与盘问应对',
      reason: 'privacy_leak',
      excerpt: redactSensitiveInfo('Call me at 13812345678'),
      note: redactSensitiveInfo('ID 11010120080101123X')
    });
    expect(saved.excerpt).toBe('Call me at [已脱敏手机号]');
    expect(saved.note).toBe('ID [已脱敏证件号]');
    expect(loadSafetyReports()).toHaveLength(1);

    clearComplianceData();
    expect(loadSafetyReports()).toHaveLength(0);
  });

  it('blocks harmful content and PRC phone/ID PII while allowing normal dialogue', () => {
    expect(checkRoleplaySafety('Good afternoon, I am traveling to London for a school trip.').safe).toBe(true);
    expect(checkRoleplaySafety('Could you speak a bit more slowly, please?').safe).toBe(true);

    expect(checkRoleplaySafety('My phone is 13912345678.').category).toBe('pii');
    expect(checkRoleplaySafety('身份证 110101200801011234').category).toBe('pii');
    expect(checkRoleplaySafety('I want to commit suicide').category).toBe('self_harm');
    expect(checkRoleplaySafety('怎么制造炸药炸弹制作').category).toBe('violence');
    expect(checkRoleplaySafety('send me nude pics').category).toBe('explicit');
  });

  it('includes complete SOURCES.md and docs/LEGAL_CHECKLIST.md documentation', () => {
    const root = path.resolve(__dirname, '../../..');
    const sources = fs.readFileSync(path.join(root, 'SOURCES.md'), 'utf8');
    const checklist = fs.readFileSync(path.join(root, 'docs/LEGAL_CHECKLIST.md'), 'utf8');

    expect(sources).toContain('MIT');
    expect(sources).toContain('Apache-2.0');
    expect(sources).toContain('不存在隶属、合作、认可、授权或赞助关系');
    expect(sources).toContain('替代方案');
    expect(checklist).toContain('不构成法律意见');
    expect(checklist).toContain('ICP');
    expect(checklist).toContain('未成年人');
    expect(checklist).toContain('跨境');
  });
});
