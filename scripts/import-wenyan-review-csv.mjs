#!/usr/bin/env node
/**
 * 导入语文老师审校完成后的文言实词 CSV，严格校验通过后回写三本文言词书源并同步分片。
 *
 * 用法：
 *   node scripts/import-wenyan-review-csv.mjs [csvPath]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyReviewCsvToWords, parseCsvRows } from './lib/wenyan-csv.mjs';
import { inspectWenyanEntry } from './lib/wenyan-validator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');
const defaultCsv = path.join(ROOT, 'data', 'review', 'wenyan-top120-review.csv');
const csvPath = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : defaultCsv;

if (!fs.existsSync(csvPath)) {
  console.error(`[wenyan:import-csv] 未找到 CSV 文件：${csvPath}`);
  process.exit(1);
}

const csvText = fs.readFileSync(csvPath, 'utf8');
const rows = parseCsvRows(csvText);
if (rows.length === 0) {
  console.error('[wenyan:import-csv] CSV 文件为空。');
  process.exit(1);
}

const curPath = path.join(BOOKS_DIR, 'curated.json');
const curRaw = JSON.parse(fs.readFileSync(curPath, 'utf8'));
const applied = applyReviewCsvToWords(curRaw.words || [], rows);

if (applied.errors.length > 0) {
  console.error('[wenyan:import-csv] 检测到格式或逻辑错误，已拒绝写入：');
  for (const e of applied.errors) console.error(`  - ${e}`);
  process.exit(1);
}

// Strict validator check BEFORE touching any file on disk
const validationErrors = [];
for (const w of applied.words) {
  const res = inspectWenyanEntry('curated', 'data/books/curated.json', w);
  validationErrors.push(...res.errors);
}

if (validationErrors.length > 0) {
  console.error('[wenyan:import-csv] 回导后的词条未通过文言校验，已拒绝写入：');
  for (const e of validationErrors) {
    console.error(`  - [${e.id} ${e.word}] ${e.rule}: ${e.reason}`);
  }
  process.exit(1);
}

// Persist curated.json and propagate matching IDs to wenyan.json & zhongkao_wenyan.json
const curatedById = new Map(applied.words.map((w) => [w.id, w]));
fs.writeFileSync(curPath, JSON.stringify({ ...curRaw, words: applied.words }, null, 2));

for (const file of ['wenyan.json', 'zhongkao_wenyan.json']) {
  const p = path.join(BOOKS_DIR, file);
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const updated = (raw.words || []).map((w) => {
    const c = curatedById.get(w.id);
    if (!c) return w;
    return { ...c, unit: w.unit };
  });
  fs.writeFileSync(p, JSON.stringify({ ...raw, words: updated }, null, 2));
}

console.log('[wenyan:import-csv] 回导成功：', {
  appliedCount: applied.appliedCount,
  humanVerifiedCount: applied.humanVerifiedCount,
  rejectedCount: applied.rejectedCount
});

execFileSync(process.execPath, [path.join(__dirname, 'migrate-vocab.mjs')], { cwd: ROOT, stdio: 'inherit' });
execFileSync(process.execPath, [path.join(__dirname, 'qc-vocab.mjs')], { cwd: ROOT, stdio: 'inherit' });
