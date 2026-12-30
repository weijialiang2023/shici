import { redactSensitiveInfo } from './contentSafety';
import { toDateKey } from './srs';
import type { StudyLog } from '../types/vocab';

const ERRORS_STORAGE_KEY = 'shici.telemetry.errors.v1';
const USAGE_STORAGE_KEY = 'shici.telemetry.usage.v1';
const MAX_ERROR_ENTRIES = 30;
const MAX_ACTIVE_DAYS = 180;

export interface ClientErrorEntry {
  id: string;
  source: string;
  message: string;
  route: string;
  at: string;
}

export interface LocalUsageStore {
  firstSeenDate: string | null;
  activeDates: string[];
  sessionsStarted: number;
}

export type RetentionStatus = 'retained' | 'pending' | 'missed';

export interface RetentionSummary {
  firstActiveDate: string | null;
  daysSinceFirstActive: number;
  totalActiveDays: number;
  activeLast7Days: number;
  activeLast28Days: number;
  /** Retained if user was active on day +1 relative to firstActiveDate */
  day1Status: RetentionStatus;
  /** Retained if user was active on any day in window [+6, +8] relative to firstActiveDate */
  day7Status: RetentionStatus;
  /** Retained if user was active on any day in window [+27, +30] relative to firstActiveDate */
  day28Status: RetentionStatus;
}

let monitorInstalled = false;

/**
 * Redact emails, API keys, JWTs, PRC mobile numbers and ID numbers before saving error logs.
 */
export function sanitizeTelemetryText(raw: string): string {
  const base = redactSensitiveInfo(String(raw || ''));
  return base
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[已脱敏邮箱]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AQ\.[A-Za-z0-9._-]{8,})\b/g, '[已脱敏密钥]')
    .replace(/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{4,}\b/g, '[已脱敏令牌]')
    .replace(/Bearer\s+[A-Za-z0-9._-]{10,}/gi, 'Bearer [已脱敏令牌]')
    .slice(0, 240);
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getClientErrors(): ClientErrorEntry[] {
  const list = safeReadJson<ClientErrorEntry[]>(ERRORS_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function recordClientError(
  source: string,
  message: string,
  route = ''
): ClientErrorEntry {
  const entry: ClientErrorEntry = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    source: sanitizeTelemetryText(source).slice(0, 48) || 'runtime',
    message: sanitizeTelemetryText(message) || '未知异常',
    route: sanitizeTelemetryText(route).slice(0, 64),
    at: new Date().toISOString()
  };

  const next = [entry, ...getClientErrors()].slice(0, MAX_ERROR_ENTRIES);
  safeWriteJson(ERRORS_STORAGE_KEY, next);
  return entry;
}

export function clearClientErrors(): void {
  try {
    localStorage.removeItem(ERRORS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function installGlobalErrorMonitor(): void {
  if (monitorInstalled || typeof window === 'undefined') return;
  monitorInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message || 'Script error';
    recordClientError('window.error', msg, window.location?.pathname || '');
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    recordClientError('unhandledrejection', msg, window.location?.pathname || '');
  });
}

export function getLocalUsageStore(): LocalUsageStore {
  const fallback: LocalUsageStore = {
    firstSeenDate: null,
    activeDates: [],
    sessionsStarted: 0
  };
  const parsed = safeReadJson<Partial<LocalUsageStore>>(USAGE_STORAGE_KEY, fallback);
  return {
    firstSeenDate: typeof parsed.firstSeenDate === 'string' ? parsed.firstSeenDate : null,
    activeDates: Array.isArray(parsed.activeDates)
      ? parsed.activeDates.filter((d): d is string => /^\d{4}-\d{2}-\d{2}$/.test(String(d)))
      : [],
    sessionsStarted: typeof parsed.sessionsStarted === 'number' ? parsed.sessionsStarted : 0
  };
}

export function recordDailyActiveVisit(now: Date = new Date()): LocalUsageStore {
  const today = toDateKey(now);
  const store = getLocalUsageStore();
  const dateSet = new Set(store.activeDates);
  dateSet.add(today);
  const sortedDates = Array.from(dateSet).sort().slice(-MAX_ACTIVE_DAYS);
  const next: LocalUsageStore = {
    firstSeenDate: store.firstSeenDate ?? sortedDates[0] ?? today,
    activeDates: sortedDates,
    sessionsStarted: store.sessionsStarted
  };
  safeWriteJson(USAGE_STORAGE_KEY, next);
  return next;
}

function diffDaysUtc(fromDateKey: string, toDateKeyStr: string): number {
  const fromMs = Date.parse(`${fromDateKey}T00:00:00Z`);
  const toMs = Date.parse(`${toDateKeyStr}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

function evalWindowStatus(
  daysSinceFirst: number,
  offsets: Set<number>,
  minDay: number,
  maxDay: number
): RetentionStatus {
  if (daysSinceFirst < minDay) return 'pending';
  for (let d = minDay; d <= maxDay; d += 1) {
    if (offsets.has(d)) return 'retained';
  }
  return daysSinceFirst <= maxDay ? 'pending' : 'missed';
}

/**
 * Pure local anonymous retention summary (Day 1 / Day 7 / Day 28).
 * Merges passive visits (`activeDates`) and non-empty `studyLogs`.
 */
export function computeRetentionSummary(
  activeDates: string[],
  studyLogs: StudyLog[],
  now: Date = new Date()
): RetentionSummary {
  const todayKey = toDateKey(now);
  const merged = new Set<string>();

  for (const d of activeDates) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) merged.add(d);
  }
  for (const log of studyLogs) {
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(log.dateKey) &&
      log.learnedCount + log.reviewedCount > 0
    ) {
      merged.add(log.dateKey);
    }
  }

  const sorted = Array.from(merged).sort();
  if (sorted.length === 0) {
    return {
      firstActiveDate: null,
      daysSinceFirstActive: 0,
      totalActiveDays: 0,
      activeLast7Days: 0,
      activeLast28Days: 0,
      day1Status: 'pending',
      day7Status: 'pending',
      day28Status: 'pending'
    };
  }

  const firstActiveDate = sorted[0];
  const daysSinceFirstActive = Math.max(0, diffDaysUtc(firstActiveDate, todayKey));
  const offsets = new Set(sorted.map((d) => diffDaysUtc(firstActiveDate, d)));

  let activeLast7Days = 0;
  let activeLast28Days = 0;
  for (const d of sorted) {
    const ago = diffDaysUtc(d, todayKey);
    if (ago >= 0 && ago < 7) activeLast7Days += 1;
    if (ago >= 0 && ago < 28) activeLast28Days += 1;
  }

  return {
    firstActiveDate,
    daysSinceFirstActive,
    totalActiveDays: sorted.length,
    activeLast7Days,
    activeLast28Days,
    day1Status: evalWindowStatus(daysSinceFirstActive, offsets, 1, 1),
    day7Status: evalWindowStatus(daysSinceFirstActive, offsets, 6, 8),
    day28Status: evalWindowStatus(daysSinceFirstActive, offsets, 27, 30)
  };
}

export type ProductEventName =
  | 'landing_visit'
  | 'app_enter'
  | 'study_round_complete'
  | 'pro_modal_open'
  | 'pro_checkout_click'
  | 'report_modal_open'
  | 'report_print'
  | 'word_report_submit';

const SESSION_ID_KEY = 'shici.anon_session.v1';
const FEEDBACK_QUEUE_KEY = 'shici.word_feedback_queue.v1';

function getAnonSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_ID_KEY);
    if (existing && existing.length >= 8 && existing.length <= 64) return existing;
    const created = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return `s_ephemeral_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getTelemetryEndpoint(): { url: string; anonKey: string } | null {
  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey || !/^https:\/\//i.test(url)) return null;
  if (typeof window !== 'undefined') {
    const host = (window.location?.hostname || '').toLowerCase();
    // Strictly skip external telemetry requests on localhost / Playwright E2E
    if (host === 'localhost' || host === '127.0.0.1') return null;
  }
  return { url, anonKey };
}

function detectPlatform(): 'web' | 'ios' | 'desktop' {
  if (typeof window === 'undefined') return 'web';
  const protocol = (window.location?.protocol || '').toLowerCase();
  if (protocol === 'capacitor:') return 'ios';
  if (protocol === 'tauri:' || window.location?.hostname === 'tauri.localhost') return 'desktop';
  return 'web';
}

/**
 * Privacy-first anonymous first-party funnel event (zero third-party tracking SDKs).
 * Strictly no-op when unconfigured, offline, or running on localhost / E2E.
 */
export function trackProductEvent(
  eventName: ProductEventName,
  meta: Record<string, unknown> = {}
): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const ep = getTelemetryEndpoint();
    if (!ep) return;
    const payload = {
      session_id: getAnonSessionId(),
      event_name: eventName,
      platform: detectPlatform(),
      meta
    };
    void fetch(`${ep.url}/rest/v1/product_events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: ep.anonKey,
        Authorization: `Bearer ${ep.anonKey}`,
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(() => {});
  } catch {
    // Telemetry must never affect user flow
  }
}

export type WordFeedbackCategory = 'meaning' | 'example' | 'phonetic' | 'other';

export interface WordFeedbackInput {
  wordId: string;
  wordText: string;
  bookId: string;
  subject: 'english' | 'wenyan';
  category: WordFeedbackCategory;
  note: string;
  contact?: string;
}

export async function submitWordFeedback(
  input: WordFeedbackInput
): Promise<{ ok: true; mode: 'cloud' | 'local' }> {
  const cleanPayload = {
    word_id: input.wordId.trim().slice(0, 120),
    word_text: input.wordText.trim().slice(0, 120),
    book_id: (input.bookId || '').trim().slice(0, 80),
    subject: input.subject,
    category: input.category,
    note: sanitizeTelemetryText(input.note || '').slice(0, 500),
    contact: (input.contact || '').trim().slice(0, 120),
    status: 'open' as const
  };

  trackProductEvent('word_report_submit', { subject: input.subject, category: input.category });

  const ep = getTelemetryEndpoint();
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (ep && online) {
    try {
      const res = await fetch(`${ep.url}/rest/v1/word_feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: ep.anonKey,
          Authorization: `Bearer ${ep.anonKey}`,
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(cleanPayload)
      });
      if (res.ok) return { ok: true, mode: 'cloud' };
    } catch {
      // Fall back to local queue cleanly
    }
  }

  const queue = safeReadJson<Array<typeof cleanPayload & { savedAt: string }>>(
    FEEDBACK_QUEUE_KEY,
    []
  );
  queue.unshift({ ...cleanPayload, savedAt: new Date().toISOString() });
  safeWriteJson(FEEDBACK_QUEUE_KEY, queue.slice(0, 50));
  return { ok: true, mode: 'local' };
}
