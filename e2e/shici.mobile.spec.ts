import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  assertCleanRuntime,
  attachTestGuards,
  goToMobileTab,
  readIndexedDbSnapshot,
  revealAndRate,
  wipeAllLocalData
} from './helpers';

test.describe('拾词 375px 移动端核心流程与防丢验证', () => {
  test.beforeEach(async ({ page }) => {
    // Enforce exact 375px mobile width
    expect(page.viewportSize()?.width).toBe(375);
  });

  test('1. 开始背词与四档评分（不认识/模糊/认识/很熟），刷新后学习记录不丢失', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    // Home renders due/new counts and starts cleanly
    const startBtn = page.locator('button:has-text("开始背词"):visible').first();
    await expect(startBtn).toBeVisible();
    await expect(page.getByText('待复习')).toBeVisible();
    await expect(page.getByText('今日新词')).toBeVisible();

    // Start studying
    await startBtn.click();

    // Card front should show word and reveal button without exposing answer prematurely
    const revealBtn = page.locator('button:has-text("显示释义"):visible').first();
    await expect(revealBtn).toBeVisible();
    await expect(page.getByText('高频释义')).toBeHidden();

    // Rate 4 distinct words using all 4 grades
    const againWord = await revealAndRate(page, '不认识');
    const hardWord = await revealAndRate(page, '模糊');
    const goodWord = await revealAndRate(page, '认识');
    const easyWord = await revealAndRate(page, '很熟');

    // Ensure 4 different words were rated
    expect(new Set([againWord, hardWord, goodWord, easyWord]).size).toBe(4);

    // Top bar progress updates to 4 / 20
    await expect(page.locator('header').getByText('今日 4 / 20 词')).toBeVisible();

    // Wait for IndexedDB writes to settle and inspect persistence
    await expect
      .poll(async () => (await readIndexedDbSnapshot(page)).wordProgress.length)
      .toBe(4);

    const snapBeforeReload = await readIndexedDbSnapshot(page);
    expect(snapBeforeReload.wordProgress).toHaveLength(4);
    expect(snapBeforeReload.studyLogs).toHaveLength(1);
    expect(snapBeforeReload.studyLogs[0].learnedCount).toBe(4);
    expect(snapBeforeReload.studyLogs[0].againCount).toBe(1);
    expect(snapBeforeReload.studyLogs[0].hardCount).toBe(1);
    expect(snapBeforeReload.studyLogs[0].goodCount).toBe(1);
    expect(snapBeforeReload.studyLogs[0].easyCount).toBe(1);
    expect(snapBeforeReload.reviewEvents).toHaveLength(4);

    // Verify all 4 ratings produced distinct/expected SRS outcomes
    const byRating = snapBeforeReload.reviewEvents.map((e) => e.rating);
    expect(byRating).toEqual([1, 2, 3, 4]);

    const againProgress = snapBeforeReload.wordProgress.find(
      (p) => p.wordId === snapBeforeReload.reviewEvents[0].wordId
    );
    const hardProgress = snapBeforeReload.wordProgress.find(
      (p) => p.wordId === snapBeforeReload.reviewEvents[1].wordId
    );
    const goodProgress = snapBeforeReload.wordProgress.find(
      (p) => p.wordId === snapBeforeReload.reviewEvents[2].wordId
    );
    const easyProgress = snapBeforeReload.wordProgress.find(
      (p) => p.wordId === snapBeforeReload.reviewEvents[3].wordId
    );

    expect(againProgress?.lapses).toBe(1);
    expect(hardProgress?.reps).toBe(1);
    expect(goodProgress?.reps).toBe(1);
    expect(easyProgress?.reps).toBe(1);
    expect(easyProgress!.intervalDays).toBeGreaterThan(goodProgress!.intervalDays);

    // Word rated "不认识" must be recorded in vocabBook as mistake
    const mistakeEntry = snapBeforeReload.vocabBook.find(
      (v) => v.wordId === againProgress!.wordId
    );
    expect(mistakeEntry?.isMistake).toBe(true);
    expect(mistakeEntry?.mistakeCount).toBeGreaterThanOrEqual(1);

    // Word rated "不认识" should reappear later in this round (next card after gap=4 is index 5)
    const fifthCardWord = (await page.locator('article h2').first().innerText()).trim();
    expect(fifthCardWord).toBe(againWord);

    // Reload page and confirm ZERO learning records were lost
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('header').getByText('今日 4 / 20 词')).toBeVisible();

    const snapAfterReload = await readIndexedDbSnapshot(page);
    expect(snapAfterReload.wordProgress).toEqual(snapBeforeReload.wordProgress);
    expect(snapAfterReload.vocabBook).toEqual(snapBeforeReload.vocabBook);
    expect(snapAfterReload.studyLogs).toEqual(snapBeforeReload.studyLogs);
    expect(snapAfterReload.reviewEvents.length).toBe(4);

    // Check 错词本 in Library shows the word rated "不认识"
    await goToMobileTab(page, '词书');
    const mistakeTab = page.locator('button:has-text("错词本 (1)")');
    await expect(mistakeTab).toBeVisible();
    await mistakeTab.click();
    await expect(page.getByText(againWord, { exact: true }).first()).toBeVisible();

    assertCleanRuntime(monitor);
  });

  test('2. 中断续背：主动返回与强制刷新均从原词位恢复且已学记录不丢失', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    await page.locator('button:has-text("开始背词"):visible').first().click();

    // Study 3 words cleanly (grades 3, 2, 4) -> advances to card 4/20
    await revealAndRate(page, '认识');
    await revealAndRate(page, '模糊');
    await revealAndRate(page, '很熟');

    await expect(page.getByText('4 / 20')).toBeVisible();
    const fourthWord = (await page.locator('article h2').first().innerText()).trim();

    // Case A: Exit back to Home via "← 返回"
    await page.locator('button:has-text("← 返回")').click();
    const resumeBtnA = page.locator('button:has-text("继续背词（第 4/20 词）")');
    await expect(resumeBtnA).toBeVisible();

    // Tap Resume -> must land directly on card 4 with the exact same word
    await resumeBtnA.click();
    await expect(page.getByText('4 / 20')).toBeVisible();
    await expect(page.locator('article h2').first()).toHaveText(fourthWord);

    // Case B: Rate card 4 -> reaches card 5/20 -> hard reload page mid-session
    await revealAndRate(page, '认识');
    await expect(page.getByText('5 / 20')).toBeVisible();
    const fifthWord = (await page.locator('article h2').first().innerText()).trim();

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('header').getByText('今日 4 / 20 词')).toBeVisible();

    const resumeBtnB = page.locator('button:has-text("继续背词（第 5/20 词）")');
    await expect(resumeBtnB).toBeVisible();
    await resumeBtnB.click();

    await expect(page.getByText('5 / 20')).toBeVisible();
    await expect(page.locator('article h2').first()).toHaveText(fifthWord);

    // Confirm all 4 prior rated words remain intact in IndexedDB
    const snap = await readIndexedDbSnapshot(page);
    expect(snap.wordProgress).toHaveLength(4);
    expect(snap.studyLogs[0]?.learnedCount).toBe(4);

    assertCleanRuntime(monitor);
  });

  test('3. 收藏与取消收藏：刷新后收藏状态与学习记录均持久保留', async ({ context, page }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    await page.locator('button:has-text("开始背词"):visible').first().click();

    const wordText = (await page.locator('article h2').first().innerText()).trim();
    const favBtn = page.locator('button[aria-label="收藏"]:visible').first();
    await expect(favBtn).toBeVisible();
    await favBtn.click();

    const unfavBtn = page.locator('button[aria-label="取消收藏"]:visible').first();
    await expect(unfavBtn).toHaveAttribute('aria-pressed', 'true');

    // Rate this word so it also has study progress
    await revealAndRate(page, '认识');

    // Exit to Home -> Library -> 收藏本
    await page.locator('button:has-text("← 返回")').click();
    await goToMobileTab(page, '词书');

    const favTab = page.locator('button:has-text("收藏本 (1)")');
    await expect(favTab).toBeVisible();
    await favTab.click();
    await expect(page.getByText(wordText, { exact: true }).first()).toBeVisible();

    // Reload browser and verify favorite & learning record survive
    await page.reload({ waitUntil: 'networkidle' });
    await goToMobileTab(page, '词书');
    await expect(page.locator('button:has-text("收藏本 (1)")')).toBeVisible();
    await page.locator('button:has-text("收藏本 (1)")').click();
    await expect(page.getByText(wordText, { exact: true }).first()).toBeVisible();

    const snapFav = await readIndexedDbSnapshot(page);
    expect(snapFav.vocabBook.some((v) => v.isFavorite)).toBe(true);
    expect(snapFav.wordProgress).toHaveLength(1);

    // Unfavorite from 收藏本 -> reload -> verify unfavorite persisted without losing wordProgress
    const listUnfavBtn = page.locator('button[aria-label="取消收藏"]:visible').first();
    await listUnfavBtn.click();
    await expect(page.locator('button:has-text("收藏本 (0)")')).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await goToMobileTab(page, '词书');
    await expect(page.locator('button:has-text("收藏本 (0)")')).toBeVisible();

    const snapAfterUnfav = await readIndexedDbSnapshot(page);
    expect(snapAfterUnfav.vocabBook.filter((v) => v.isFavorite)).toHaveLength(0);
    expect(snapAfterUnfav.wordProgress).toHaveLength(1);

    assertCleanRuntime(monitor);
  });

  test('4. 断网使用：离线刷新可正常启动、背词、收藏并保存本地记录', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });
    await expect(page.locator('button:has-text("开始背词"):visible').first()).toBeVisible();

    // Wait for PWA Service Worker to activate and take control of the page
    const swControlled = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active) return false;
      if (navigator.serviceWorker.controller) return true;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 2500);
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
      return Boolean(navigator.serviceWorker.controller);
    });
    expect(swControlled).toBe(true);

    // Go completely offline and reload the app
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });

    // Offline banner must show, and study CTA must still work from cached PWA + IndexedDB
    await expect(page.getByText('离线模式')).toBeVisible();
    const startOfflineBtn = page.locator('button:has-text("开始背词"):visible').first();
    await expect(startOfflineBtn).toBeVisible();

    // Study, favorite, and rate 2 words while offline
    await startOfflineBtn.click();
    await page.locator('button[aria-label="收藏"]:visible').first().click();
    await revealAndRate(page, '不认识');
    await revealAndRate(page, '认识');

    await expect(page.locator('header').getByText('今日 2 / 20 词')).toBeVisible();

    // Reload a SECOND time while STILL offline -> verify offline records & resume state persisted!
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('离线模式')).toBeVisible();
    await expect(page.locator('header').getByText('今日 2 / 20 词')).toBeVisible();
    await expect(page.locator('button:has-text("继续背词（第 3/21 词）")')).toBeVisible();

    const offlineSnap = await readIndexedDbSnapshot(page);
    expect(offlineSnap.wordProgress).toHaveLength(2);
    expect(offlineSnap.vocabBook.some((v) => v.isFavorite)).toBe(true);
    expect(offlineSnap.vocabBook.some((v) => v.isMistake)).toBe(true);
    expect(offlineSnap.studyLogs[0]?.learnedCount).toBe(2);

    await context.setOffline(false);
    assertCleanRuntime(monitor);
  });

  test('5. JSON 导出再导入（纯本地模式）：清空数据后恢复所有学习记录、收藏、错词与设置', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    // Verify we are running in pure local mode (zero live Supabase connection)
    await goToMobileTab(page, '统计');
    await expect(page.getByText('当前运行在纯本地模式')).toBeVisible();

    // Change a user setting (dailyGoal = 30) to confirm settings also survive round-trip
    await page.locator('button', { hasText: /^30$/ }).first().click();
    await expect(page.getByText('30 词 / 天')).toBeVisible();

    // Generate rich study data: favorite + all 4 ratings (creates mistakes, progress, logs, events)
    await goToMobileTab(page, '背词');
    await page.locator('button:has-text("开始背词"):visible').first().click();

    const favWord = (await page.locator('article h2').first().innerText()).trim();
    await page.locator('button[aria-label="收藏"]:visible').first().click();

    await revealAndRate(page, '不认识');
    await revealAndRate(page, '模糊');
    await revealAndRate(page, '认识');
    await revealAndRate(page, '很熟');

    await expect
      .poll(async () => (await readIndexedDbSnapshot(page)).wordProgress.length)
      .toBe(4);
    const snapshotBeforeExport = await readIndexedDbSnapshot(page);

    // Exit study and export JSON backup via UI
    await page.locator('button:has-text("← 返回")').click();
    await goToMobileTab(page, '统计');

    const downloadPromise = page.waitForEvent('download');
    await page.locator('button:has-text("导出 JSON")').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^shici-backup-\d{4}-\d{2}-\d{2}\.json$/);

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const exportedRaw = await fs.readFile(downloadPath!, 'utf-8');
    const exportedJson = JSON.parse(exportedRaw) as {
      schemaVersion: number;
      wordProgress: unknown[];
      vocabBook: unknown[];
      studyLogs: unknown[];
      reviewEvents?: unknown[];
      settings?: { dailyGoal?: number };
    };

    expect(exportedJson.schemaVersion).toBe(2);
    expect(exportedJson.wordProgress).toHaveLength(4);
    expect(exportedJson.vocabBook.length).toBeGreaterThanOrEqual(1);
    expect(exportedJson.studyLogs).toHaveLength(1);
    expect(exportedJson.reviewEvents).toHaveLength(4);
    expect(exportedJson.settings?.dailyGoal).toBe(30);

    // Wipe ALL local browser storage (IndexedDB + localStorage) to simulate new device / data loss
    await wipeAllLocalData(page);
    await page.reload({ waitUntil: 'networkidle' });

    await expect(page.locator('header').getByText('今日 0 / 20 词')).toBeVisible();
    const wipedSnap = await readIndexedDbSnapshot(page);
    expect(wipedSnap.wordProgress).toHaveLength(0);
    expect(wipedSnap.vocabBook).toHaveLength(0);
    expect(wipedSnap.studyLogs).toHaveLength(0);

    // Import the exported JSON backup via the real file input
    await goToMobileTab(page, '统计');
    const fileInput = page.locator('input[type="file"][accept*="json"]');
    await fileInput.setInputFiles(downloadPath!);

    await expect(page.getByText(/导入成功：4 条进度/)).toBeVisible();

    // Reload to verify restored records are truly persisted in IndexedDB
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('header').getByText('今日 4 / 30 词')).toBeVisible();

    const restoredSnap = await readIndexedDbSnapshot(page);
    expect(restoredSnap.wordProgress).toEqual(snapshotBeforeExport.wordProgress);
    expect(restoredSnap.vocabBook).toEqual(snapshotBeforeExport.vocabBook);
    expect(restoredSnap.studyLogs).toEqual(snapshotBeforeExport.studyLogs);
    expect(restoredSnap.senseProgress).toEqual(snapshotBeforeExport.senseProgress);
    expect(restoredSnap.reviewEvents.length).toBe(snapshotBeforeExport.reviewEvents.length);
    expect(restoredSnap.settings?.dailyGoal).toBe(30);

    // Verify restored favorite and mistake appear in Library UI
    await goToMobileTab(page, '词书');
    await expect(page.locator('button:has-text("收藏本 (1)")')).toBeVisible();
    await expect(page.locator('button:has-text("错词本 (1)")')).toBeVisible();
    await page.locator('button:has-text("收藏本 (1)")').click();
    await expect(page.getByText(favWord, { exact: true }).first()).toBeVisible();

    // Re-importing the exact same backup file must be idempotent (must not duplicate reviewEvents!)
    await goToMobileTab(page, '统计');
    await page.locator('input[type="file"][accept*="json"]').setInputFiles(downloadPath!);
    await expect(page.getByText(/导入成功：4 条进度/)).toBeVisible();

    const snapAfterReimport = await readIndexedDbSnapshot(page);
    expect(snapAfterReimport.wordProgress).toEqual(snapshotBeforeExport.wordProgress);
    expect(snapAfterReimport.studyLogs).toEqual(snapshotBeforeExport.studyLogs);
    expect(
      snapAfterReimport.reviewEvents.length,
      '重复导入同一份备份不应产生重复的 reviewEvents 记录'
    ).toBe(snapshotBeforeExport.reviewEvents.length);

    assertCleanRuntime(monitor);
  });

  test('6. 情景口语防剧透、免 API 密钥与拾词 Pro 会员弹窗及 A4 报告入口', async ({ context, page }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    // Open 情景口语 tab: verify ZERO user-facing API key UI exists
    await goToMobileTab(page, '口语');
    await expect(page.getByRole('heading', { name: '情景口语' })).toBeVisible();
    await expect(page.getByText('配置 AI API')).toBeHidden();
    await expect(page.getByRole('button', { name: /^API$/ })).toBeHidden();

    // Enter first scenario (机场入境与盘问应对)
    await page.locator('button:has-text("开始实战")').first().click();

    // 1. Before starting call: pre-call card shows, opening line MUST NOT be spoiled, coping buttons disabled
    await expect(page.getByText('边检官员已就位，准备开始对话')).toBeVisible();
    await expect(page.getByText('Good afternoon. Passport, please.')).toBeHidden();
    await expect(page.locator('button:has-text("请放慢")')).toBeDisabled();
    await expect(page.locator('button:has-text("卡壳求助")')).toBeDisabled();
    await expect(page.getByRole('button', { name: /^API$/ })).toBeHidden();

    // 2. Open 拾词 Pro 会员 modal from RoleplayHeader quota pill; confirm 3 plans & zero horizontal overflow
    await page.locator('button:has-text("额度")').first().click();
    const proDialog = page.getByRole('dialog', { name: '拾词 Pro 会员' });
    await expect(proDialog).toBeVisible();
    await expect(proDialog.getByText('¥19', { exact: true })).toBeVisible();
    await expect(proDialog.getByText('¥69', { exact: true })).toBeVisible();
    await expect(proDialog.getByText('¥119', { exact: true })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow, '拾词 Pro 弹窗在 375px 下不应横向溢出').toBe(false);
    await proDialog.locator('button[aria-label="关闭"]').click();
    await expect(proDialog).toBeHidden();

    // 3. Switching to text mode explicitly reveals opening line and unlocks coping actions
    await page.locator('button:has-text("改用打字")').click();
    await expect(page.getByText(/Good afternoon\. Passport, please\./)).toBeVisible();
    await expect(page.locator('button:has-text("请放慢")')).toBeEnabled();
    await expect(page.locator('button:has-text("卡壳求助")')).toBeEnabled();

    // 4. Stats tab renders Pro membership card & A4 report button cleanly
    await page.locator('button:has-text("← 场景列表")').click();
    await goToMobileTab(page, '统计');
    await expect(page.getByText('拾词 Pro 会员与考前诊断')).toBeVisible();
    await expect(page.locator('button:has-text("生成 A4 考前错词卷")')).toBeVisible();

    assertCleanRuntime(monitor);
  });

  test('7. 多样测练（无中译英）：多形式英译中轮换与重点词英译中及专项英译中测验', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);
    await page.goto('./#app', { waitUntil: 'networkidle' });

    // Switch to 多样测练 mode and start session
    await page.locator('button:has-text("多样测练")').click();
    await page.locator('button:has-text("开始背词"):visible').first().click();

    const seenFormats = new Set<string>();

    for (let step = 0; step < 5; step += 1) {
      await expect(page.locator('article').first()).toBeVisible();
      // Zero 中译英 / spelling prompts allowed anywhere
      await expect(page.getByText('看义想词')).toBeHidden();
      await expect(page.getByText('语境拼写')).toBeHidden();
      await expect(page.locator('input[placeholder*="输入英文拼写"]')).toBeHidden();

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(hasOverflow, `多样测练第 ${step + 1} 题不应横向溢出`).toBe(false);

      const isTranslate = (await page.locator('article').getByText('重点英译中', { exact: true }).count()) > 0;
      const isContext = (await page.locator('article').getByText('语境判义', { exact: true }).count()) > 0;
      const isListen = (await page.locator('article').getByText('听音辨义', { exact: true }).count()) > 0;

      if (isTranslate) {
        seenFormats.add('en-translate');
        await page.locator('button:has-text("已想出中文，核对释义")').click();
        await page.locator('button:has-text("想对了")').click();
      } else if (isContext) {
        seenFormats.add('en-context-meaning');
        await page.locator('article button', { hasText: /^[ABCD]/ }).first().click();
      } else if (isListen) {
        seenFormats.add('en-listen-meaning');
        await page.locator('article button', { hasText: /^[ABCD]/ }).first().click();
      } else {
        seenFormats.add('en-meaning');
        const multiSubmit = page.locator('button:has-text("确认答案")');
        await page.locator('div[aria-label="词义选项"] button').first().click();
        if (await multiSubmit.isVisible().catch(() => false)) {
          await multiSubmit.click();
        }
      }

      const nextBtn = page.locator('button:has-text("下一题")');
      await expect(nextBtn).toBeVisible();
      await nextBtn.click();
    }

    expect(
      seenFormats.size,
      `5 题内应出现多种不同的英→中形式，实际出现：${[...seenFormats].join(', ')}`
    ).toBeGreaterThanOrEqual(2);

    // Exit back to home and open 专项英译中测验
    await page.locator('button:has-text("← 返回")').click();
    await page.locator('button:has-text("题型筛选与专项练习")').click();
    const quizBtn = page.locator('button:has-text("专项英译中测验")');
    await expect(quizBtn).toBeVisible();
    await expect(page.getByText('专项拼写测验')).toBeHidden();
    await quizBtn.click();
    await expect(page.getByText(/英译中测验/)).toBeVisible();
    await expect(page.locator('input[placeholder*="输入英文拼写"]')).toBeHidden();
    await expect(page.getByText('例句挖空拼写')).toBeHidden();

    assertCleanRuntime(monitor);
  });

  test('8. 官网介绍页（桌面 1280px 与手机 375px）：交互词卡、仅 iOS 定位、进入网页版与返回官网', async ({
    context,
    page
  }) => {
    const monitor = await attachTestGuards(context, page);

    // Desktop 1280x800 verification
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./', { waitUntil: 'networkidle' });

    const heroHeading = page.getByRole('heading', { level: 1 });
    await expect(heroHeading).toBeVisible();
    const h1Box = await heroHeading.boundingBox();
    expect(h1Box, 'Hero H1 应在首屏 1280x800 内可见').toBeTruthy();
    expect(h1Box!.y + h1Box!.height).toBeLessThan(800);

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(desktopOverflow, '官网在 1280x800 下不应横向溢出').toBe(false);

    // Strictly iOS + Web positioning (zero Android mentions)
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/Android|安卓/i);

    // Flip English interactive specimen card
    await expect(page.locator('article h2', { hasText: 'address' })).toBeVisible();
    await page.locator('article button:has-text("显示释义")').click();
    await expect(page.getByText('考场生义')).toBeVisible();

    // Switch to Wenyan interactive specimen card and flip
    await page.getByRole('tab', { name: '文言实词卡' }).click();
    await expect(page.locator('article h2', { hasText: '兵' })).toBeVisible();
    await page.locator('article button:has-text("显示释义")').click();
    await expect(page.getByText('士兵、军队')).toBeVisible();

    // Enter web app -> lands on #app and persists across reload
    await page.locator('header button:has-text("打开网页版")').click();
    await expect(page).toHaveURL(/#app$/);
    await expect(page.locator('button:has-text("开始背词"):visible').first()).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/#app$/);
    await expect(page.locator('button:has-text("开始背词"):visible').first()).toBeVisible();

    // Return to landing page from desktop sidebar
    await page.locator('aside button:has-text("官网与 iOS App")').click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).not.toHaveURL(/#app$/);

    // Mobile 375x812 verification
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(mobileOverflow, '官网在 375x812 下不应横向溢出').toBe(false);

    await page.locator('main button:has-text("打开网页版")').first().click();
    await expect(page).toHaveURL(/#app$/);
    await expect(page.locator('button:has-text("开始背词"):visible').first()).toBeVisible();

    assertCleanRuntime(monitor);
  });
});
