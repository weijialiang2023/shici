import { expect, type BrowserContext, type Page } from '@playwright/test';

export interface IndexedDbSnapshot {
  wordProgress: Array<{
    wordId: string;
    bookId: string;
    state: string;
    reps: number;
    lapses: number;
    easeFactor: number;
    intervalDays: number;
    dueAt: string;
    lastReviewedAt: string | null;
  }>;
  vocabBook: Array<{
    wordId: string;
    bookId: string;
    isFavorite: boolean;
    isMistake: boolean;
    mistakeCount: number;
  }>;
  studyLogs: Array<{
    dateKey: string;
    learnedCount: number;
    reviewedCount: number;
    againCount: number;
    hardCount: number;
    goodCount: number;
    easyCount: number;
    seconds: number;
  }>;
  senseProgress: Array<{
    key: string;
    wordId: string;
    senseIndex: number;
    reps: number;
    lapses: number;
  }>;
  reviewEvents: Array<{
    wordId: string;
    bookId: string;
    rating: number;
    dateKey: string;
  }>;
  settings: Record<string, unknown> | null;
}

export interface RuntimeMonitor {
  pageErrors: string[];
  consoleErrors: string[];
  blockedExternalRequests: string[];
  http404s: string[];
}

/**
 * Guard against any accidental live Supabase or external network calls during E2E tests,
 * and collect runtime console/page errors and 404 responses.
 */
export async function attachTestGuards(context: BrowserContext, page: Page): Promise<RuntimeMonitor> {
  const monitor: RuntimeMonitor = {
    pageErrors: [],
    consoleErrors: [],
    blockedExternalRequests: [],
    http404s: []
  };

  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (
      url.startsWith('http://127.0.0.1:') ||
      url.startsWith('http://localhost:') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      await route.continue();
      return;
    }
    monitor.blockedExternalRequests.push(url);
    await route.abort('blockedbyclient');
  });

  page.on('pageerror', (err) => {
    monitor.pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      monitor.consoleErrors.push(msg.text());
    }
  });

  page.on('response', (res) => {
    if (res.status() === 404) {
      monitor.http404s.push(res.url());
    }
  });

  return monitor;
}

export function assertCleanRuntime(monitor: RuntimeMonitor): void {
  expect(monitor.blockedExternalRequests, 'E2E tests must never call external/Supabase APIs').toEqual([]);
  expect(monitor.http404s, 'No 404 responses expected').toEqual([]);
  expect(monitor.pageErrors, 'No uncaught page errors expected').toEqual([]);
  expect(monitor.consoleErrors, 'No console errors expected').toEqual([]);
}

/** Read all user-learning tables directly from Dexie IndexedDB (`shici_v2`). */
export async function readIndexedDbSnapshot(page: Page): Promise<IndexedDbSnapshot> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('shici_v2');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });

    const readStore = <T,>(storeName: string): Promise<T[]> =>
      new Promise((resolve, reject) => {
        if (!db.objectStoreNames.contains(storeName)) {
          resolve([]);
          return;
        }
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve((req.result ?? []) as T[]);
      });

    const [wordProgress, vocabBook, studyLogs, senseProgress, reviewEvents, appMeta] =
      await Promise.all([
        readStore<IndexedDbSnapshot['wordProgress'][number]>('wordProgress'),
        readStore<IndexedDbSnapshot['vocabBook'][number]>('vocabBook'),
        readStore<IndexedDbSnapshot['studyLogs'][number]>('studyLogs'),
        readStore<IndexedDbSnapshot['senseProgress'][number]>('senseProgress'),
        readStore<IndexedDbSnapshot['reviewEvents'][number]>('reviewEvents'),
        readStore<{ key: string; value: unknown }>('appMeta')
      ]);

    db.close();

    const settingsEntry = appMeta.find((m) => m.key === 'settings');
    return {
      wordProgress: wordProgress.sort((a, b) => a.wordId.localeCompare(b.wordId)),
      vocabBook: vocabBook.sort((a, b) => a.wordId.localeCompare(b.wordId)),
      studyLogs: studyLogs.sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
      senseProgress: senseProgress.sort((a, b) => a.key.localeCompare(b.key)),
      reviewEvents,
      settings: (settingsEntry?.value as Record<string, unknown>) ?? null
    };
  });
}

/** Completely clear IndexedDB (`shici_v2`) and localStorage to simulate a brand-new device. */
export async function wipeAllLocalData(page: Page): Promise<void> {
  await page.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('shici_v2');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  });
}

/** Reveal the current flashcard, click one of the four rating buttons, and wait for the card to advance. */
export async function revealAndRate(
  page: Page,
  gradeLabel: '不认识' | '模糊' | '认识' | '很熟'
): Promise<string> {
  const revealBtn = page.locator('button:has-text("显示释义"):visible').first();
  await expect(revealBtn).toBeVisible();

  const wordHeading = page.locator('article h2').first();
  await expect(wordHeading).toBeVisible();
  const wordText = (await wordHeading.innerText()).trim();

  await revealBtn.click();

  const rateBtn = page
    .locator('button:visible')
    .filter({ hasText: new RegExp(`^${gradeLabel}`) })
    .first();
  await expect(rateBtn).toBeVisible();
  await rateBtn.click();

  // Wait for rating buttons to disappear (card advanced to next front or session finished)
  await expect(rateBtn).toBeHidden();

  return wordText;
}

/** Open the mobile bottom tab bar item (`背词`, `口语`, `词书`, `统计`). */
export async function goToMobileTab(
  page: Page,
  tabLabel: '背词' | '口语' | '词书' | '统计'
): Promise<void> {
  const navBtn = page.locator(`nav[aria-label="移动端导航"] button:has-text("${tabLabel}")`);
  await expect(navBtn).toBeVisible();
  await navBtn.click();
}
