import type { QueueItem } from '../pages/TodayPage';

export interface SavedStudySession {
  bookId: string;
  examModeId: string;
  sprintMode: boolean;
  index: number;
  items: QueueItem[];
  updatedAt: number;
}

export const STUDY_SESSION_STORAGE_KEY = 'shici_saved_sessions_v1';
export const STUDY_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_SAVED_SESSIONS = 12;

function getSessionKey(bookId: string, examModeId: string): string {
  return `${bookId}:${examModeId || 'all'}`;
}

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readAllSessions(now = Date.now()): Record<string, SavedStudySession> {
  const storage = safeGetStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(STUDY_SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const valid: Record<string, SavedStudySession> = {};
    for (const [key, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object') continue;
      const s = entry as SavedStudySession;
      if (
        typeof s.bookId !== 'string' ||
        typeof s.examModeId !== 'string' ||
        typeof s.index !== 'number' ||
        typeof s.updatedAt !== 'number' ||
        !Array.isArray(s.items) ||
        s.items.length === 0
      ) {
        continue;
      }
      if (s.index <= 0 || s.index >= s.items.length) continue;
      if (now - s.updatedAt > STUDY_SESSION_TTL_MS) continue;
      valid[key] = {
        bookId: s.bookId,
        examModeId: s.examModeId,
        sprintMode: Boolean(s.sprintMode),
        index: s.index,
        items: s.items,
        updatedAt: s.updatedAt
      };
    }
    return valid;
  } catch {
    return {};
  }
}

function writeAllSessions(map: Record<string, SavedStudySession>): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_SAVED_SESSIONS);
    if (entries.length === 0) {
      storage.removeItem(STUDY_SESSION_STORAGE_KEY);
    } else {
      storage.setItem(STUDY_SESSION_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    }
  } catch {
    // Ignore quota or storage write failures gracefully
  }
}

/**
 * Determine which 0-based index should be restored on resume:
 * - Returns `null` if no progress was made (effective <= 0) or round is complete (effective >= total).
 * - If the current card was already answered/graded before exiting, resume at `index + 1`.
 */
export function computeResumeIndex(
  index: number,
  total: number,
  currentAlreadyAnswered: boolean
): number | null {
  const effective = currentAlreadyAnswered ? index + 1 : index;
  if (effective <= 0 || effective >= total) {
    return null;
  }
  return effective;
}

export function loadSavedSession(
  bookId: string,
  examModeId: string,
  now = Date.now()
): SavedStudySession | null {
  const all = readAllSessions(now);
  return all[getSessionKey(bookId, examModeId)] ?? null;
}

export function saveStudySession(session: SavedStudySession): void {
  if (!Array.isArray(session.items) || session.items.length === 0) return;
  if (session.index <= 0 || session.index >= session.items.length) return;
  const now = typeof session.updatedAt === 'number' ? session.updatedAt : Date.now();
  const all = readAllSessions(now);
  all[getSessionKey(session.bookId, session.examModeId)] = {
    ...session,
    updatedAt: now
  };
  writeAllSessions(all);
}

export function clearSavedSession(bookId: string, examModeId: string): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    const raw = storage.getItem(STUDY_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, SavedStudySession>;
    const key = getSessionKey(bookId, examModeId);
    if (!(key in parsed)) return;
    delete parsed[key];
    writeAllSessions(parsed);
  } catch {
    // Ignore parse/storage errors
  }
}

export function clearAllSavedSessions(): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.removeItem(STUDY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
