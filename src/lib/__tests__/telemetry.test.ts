import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearClientErrors,
  computeRetentionSummary,
  getClientErrors,
  recordClientError,
  recordDailyActiveVisit,
  sanitizeTelemetryText
} from '../telemetry';
import type { StudyLog } from '../../types/vocab';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear()
  };
}

function makeLog(dateKey: string, count = 5): StudyLog {
  return {
    dateKey,
    learnedCount: count,
    reviewedCount: 0,
    againCount: 0,
    hardCount: 0,
    goodCount: count,
    easyCount: 0,
    seconds: 30,
    updatedAt: `${dateKey}T12:00:00Z`,
    dirty: 0
  };
}

describe('telemetry error monitor & retention summary', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('redacts emails, API keys, JWT tokens, phone numbers, and ID cards', () => {
    const raw =
      'Failed for student@school.edu phone 13800138000 id 110101199001011234 key sk-abc123456789 token eyJhbGciOi.eyJzdWIiOi.sig1234';
    const clean = sanitizeTelemetryText(raw);
    expect(clean).not.toContain('student@school.edu');
    expect(clean).not.toContain('13800138000');
    expect(clean).not.toContain('110101199001011234');
    expect(clean).not.toContain('sk-abc123456789');
    expect(clean).not.toContain('eyJhbGciOi');
    expect(clean).toContain('[已脱敏邮箱]');
    expect(clean).toContain('[已脱敏密钥]');
    expect(clean).toContain('[已脱敏令牌]');
  });

  it('caps stored error log at 30 entries and clears cleanly', () => {
    for (let i = 0; i < 35; i += 1) {
      recordClientError('test', `Error #${i}`, '/shici/');
    }
    const list = getClientErrors();
    expect(list).toHaveLength(30);
    expect(list[0].message).toBe('Error #34');
    clearClientErrors();
    expect(getClientErrors()).toHaveLength(0);
  });

  it('records daily active visits idempotently', () => {
    recordDailyActiveVisit(new Date('2026-12-01T09:00:00Z'));
    recordDailyActiveVisit(new Date('2026-12-01T21:00:00Z'));
    const store = recordDailyActiveVisit(new Date('2026-12-02T09:00:00Z'));
    expect(store.activeDates).toHaveLength(2);
    expect(store.firstSeenDate).toBe(store.activeDates[0]);
  });

  it('computes Day 1 / Day 7 / Day 28 retention accurately across pending, retained, and missed states', () => {
    // Day 0: all pending
    const d0 = computeRetentionSummary(['2026-12-01'], [], new Date('2026-12-01T10:00:00Z'));
    expect(d0.day1Status).toBe('pending');
    expect(d0.day7Status).toBe('pending');
    expect(d0.day28Status).toBe('pending');

    // Day 1 retained
    const d1Retained = computeRetentionSummary(
      ['2026-12-01', '2026-12-02'],
      [],
      new Date('2026-12-02T10:00:00Z')
    );
    expect(d1Retained.day1Status).toBe('retained');
    expect(d1Retained.day7Status).toBe('pending');

    // Day 2 without Day 1 -> Day 1 missed
    const d1Missed = computeRetentionSummary(
      ['2026-12-01', '2026-12-03'],
      [],
      new Date('2026-12-03T10:00:00Z')
    );
    expect(d1Missed.day1Status).toBe('missed');

    // Day 32 with Day 7 retained via studyLog and Day 28 missed (past [27, 30] window)
    const d32 = computeRetentionSummary(
      ['2026-12-01'],
      [makeLog('2026-12-08', 10), makeLog('2026-12-10', 0)],
      new Date('2027-01-02T10:00:00Z')
    );
    expect(d32.day1Status).toBe('missed');
    expect(d32.day7Status).toBe('retained');
    expect(d32.day28Status).toBe('missed');
    expect(d32.totalActiveDays).toBe(2);
    expect(d32.activeLast28Days).toBe(1);
  });
});
