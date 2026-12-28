#!/usr/bin/env node
/**
 * 导出文言实词逐条校对 CSV（UTF-8 BOM，Excel / Numbers 可直接打开）
 *
 * 用法：
 *   node scripts/export-wenyan-review-csv.mjs         # 默认导出核心 120 词 -> data/review/wenyan-top120-review.csv
 *   node scripts/export-wenyan-review-csv.mjs --all   # 导出全部 1200 词 -> data/review/wenyan-all-review.csv
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeWenyanReviewCsv } from './lib/wenyan-csv.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REVIEW_DIR = path.join(ROOT, 'data', 'review');

const exportAll = process.argv.includes('--all');
const srcPath = path.join(ROOT, 'data', 'books', exportAll ? 'wenyan.json' : 'curated.json');
const outPath = path.join(REVIEW_DIR, exportAll ? 'wenyan-all-review.csv' : 'wenyan-top120-review.csv');

const raw = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
const words = raw.words || [];
const csv = serializeWenyanReviewCsv(words, { sortUnreviewedFirst: true });

fs.mkdirSync(REVIEW_DIR, { recursive: true });
fs.writeFileSync(outPath, csv, 'utf8');

const rowCount = csv.trim().split(/\r?\n/).length - 1;
console.log(`[wenyan:export-csv] Exported ${words.length} words (${rowCount} sense rows) -> ${path.relative(ROOT, outPath)}`);
