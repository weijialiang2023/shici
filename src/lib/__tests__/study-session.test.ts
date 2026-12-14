import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllSavedSessions,
  clearSavedSession,
  computeResumeIndex,
  loadSavedSession,
  MAX_SAVED_SESSIONS,
  saveStudySession,
  STUDY_SESSION_TTL_MS
} from '../studySession';
import type { QueueItem } from '../../pages/TodayPage';

function makeQueue(count: number): QueueItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    kind: 'new',
    progress: null,
    word: {
      id: `word_${idx}`,
      word: `word${idx}`,
      subject: 'english',
      ipa: '',
      pos: 'n.',
      meanings: [`释义${idx}`],
      coreMeanings: [`释义${idx}`],
      extendedMeanings: [],
      unit: 1,
      example: '',
      translation: '',
      collocations: [],
      family: '',
      tip: '',
      level: 1,
      category: ''
    }
  }));
}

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

describe('study session auto-save and resume', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true
    });
  });

  it('computeResumeIndex handles unanswered start, Q&A post-answer exit, mid-round, and completion', () => {
    expect(computeResumeIndex(0, 10, false)).toBeNull();
    expect(computeResumeIndex(0, 10, true)).toBe(1);
    expect(computeResumeIndex(3, 10, false)).toBe(3);
    expect(computeResumeIndex(3, 10, true)).toBe(4);
    expect(computeResumeIndex(9, 10, true)).toBeNull();
    expect(computeResumeIndex(10, 10, false)).toBeNull();
  });

  it('persists sessions per book and examMode without cross-talk', () => {
    const itemsA = makeQueue(10);
    const itemsB = makeQueue(8);
    const now = 1_700_000_000_000;

    saveStudySession({
      bookId: 'gaokao',
      examModeId: 'all',
      sprintMode: false,
      index: 3,
      items: itemsA,
      updatedAt: now
    });
    saveStudySession({
      bookId: 'gaokao',
      examModeId: 'cloze',
      sprintMode: true,
      index: 5,
      items: itemsB,
      updatedAt: now + 100
    });

    const loadedA = loadSavedSession('gaokao', 'all', now + 500);
    const loadedB = loadSavedSession('gaokao', 'cloze', now + 500);
    expect(loadedA?.index).toBe(3);
    expect(loadedA?.items.length).toBe(10);
    expect(loadedB?.index).toBe(5);
    expect(loadedB?.sprintMode).toBe(true);

    clearSavedSession('gaokao', 'all');
    expect(loadSavedSession('gaokao', 'all', now + 500)).toBeNull();
    expect(loadSavedSession('gaokao', 'cloze', now + 500)?.index).toBe(5);

    clearAllSavedSessions();
    expect(loadSavedSession('gaokao', 'cloze', now + 500)).toBeNull();
  });

  it('expires stale sessions past TTL and prunes oldest entries beyond MAX_SAVED_SESSIONS', () => {
    const items = makeQueue(6);
    const baseTime = 1_700_000_000_000;

    saveStudySession({
      bookId: 'curated',
      examModeId: 'all',
      sprintMode: false,
      index: 2,
      items,
      updatedAt: baseTime
    });
    expect(loadSavedSession('curated', 'all', baseTime + STUDY_SESSION_TTL_MS - 1000)?.index).toBe(2);
    expect(loadSavedSession('curated', 'all', baseTime + STUDY_SESSION_TTL_MS + 1000)).toBeNull();

    for (let i = 0; i < MAX_SAVED_SESSIONS + 3; i += 1) {
      saveStudySession({
        bookId: `book_${i}`,
        examModeId: 'all',
        sprintMode: false,
        index: 1,
        items,
        updatedAt: baseTime + STUDY_SESSION_TTL_MS + 2000 + i * 10
      });
    }

    const checkTime = baseTime + STUDY_SESSION_TTL_MS + 5000;
    // Oldest 3 entries should have been pruned
    expect(loadSavedSession('book_0', 'all', checkTime)).toBeNull();
    expect(loadSavedSession('book_2', 'all', checkTime)).toBeNull();
    expect(loadSavedSession(`book_${MAX_SAVED_SESSIONS + 2}`, 'all', checkTime)?.index).toBe(1);
  });
});
