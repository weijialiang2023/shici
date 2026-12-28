#!/usr/bin/env node
/**
 * Stage 1 source data curation runner:
 * Modifies primary source files in data/books/ and verified etymology entries,
 * preserving 100% of existing canonical word IDs so no user SRS/vocab records break.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_WORD_PATCHES } from './patches/en-fixes.mjs';
import { EN_CET_PATCHES } from './patches/en-fixes-cet.mjs';
import { WY_ETYMOLOGY_BRANCH_FIXES } from './patches/wy-fixes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data', 'books');
const ETYM_PATH = path.join(ROOT, 'public', 'data', 'wenyan-etymology.json');

const ALL_EN_PATCHES = { ...EN_WORD_PATCHES, ...EN_CET_PATCHES };

const PERSON_NAME_RE =
  /[(（](?:[A-Z][a-z]+|[^）)]*人名|(?:英|美|法|德|意|西|日|俄|拉丁|瑞典|荷|挪|葡|波|希|捷|匈|罗|丹|芬|土|阿拉伯|印|韩|澳)(?:[、，,][^）)]*)?)[)）]/;

function cleanEnglishExample(ex) {
  let s = String(ex || '').trim();
  // Trim stray space before terminal punctuation
  s = s.replace(/\s+([.,!?;:])(?:\s|$)/g, '$1 ');
  s = s.replace(/\s+([.,!?;:])$/g, '$1');
  // Remove inline dictionary (= ... ) glosses with broken spaces
  s = s.replace(/\s*\(\s*=\s*[^)]+\)/g, '');
  // Space out unspaced long dashes in prose (keep 2–1 / 17–5 numeric ranges intact)
  s = s.replace(/([a-zA-Z])[–—]([a-zA-Z])/g, '$1 — $2');
  return s.replace(/\s{2,}/g, ' ').trim();
}

function cleanEnglishTranslation(tr) {
  let s = String(tr || '').trim();
  s = s.replace(/([a-zA-Z\u4e00-\u9fff])--?([a-zA-Z\u4e00-\u9fff])/g, '$1——$2');
  return s;
}

function cleanCollocation(col) {
  let s = String(col || '').trim();
  // Normalize raw dictionary domain markers like [医] / ◎[美国英语]
  s = s.replace(/◎\s*/g, '');
  s = s.replace(/\[([^\]]+)\]/g, '（$1）');
  return s.replace(/\s{2,}/g, ' ').trim();
}

function applyEnglishBookFixes(fileName) {
  const fullPath = path.join(BOOKS_DIR, fileName);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const words = Array.isArray(raw) ? raw : raw.words || [];
  let fixedCount = 0;

  const updated = words.map((w) => {
    const next = { ...w };
    let touched = false;

    // 1. Strip dictionary person-name noise from meanings (keeping at least 1 meaning)
    if (Array.isArray(next.meanings) && next.meanings.length > 1) {
      const cleanedMeanings = next.meanings.filter((m) => !PERSON_NAME_RE.test(String(m)));
      if (cleanedMeanings.length > 0 && cleanedMeanings.length < next.meanings.length) {
        next.meanings = cleanedMeanings;
        touched = true;
      }
    }

    // 2. Apply curated word patch by canonical ID
    const patch = ALL_EN_PATCHES[next.id];
    if (patch) {
      Object.assign(next, patch);
      if (patch.meanings) {
        next.coreMeanings = patch.meanings.slice(0, 2);
        next.extendedMeanings = patch.meanings.slice(2);
      }
      if (patch.example && Array.isArray(next.contentFlags)) {
        next.contentFlags = next.contentFlags.filter((f) => f !== 'fallback-example');
      }
      touched = true;
    }

    if (Array.isArray(next.meanings) && next.meanings.length > 0 && !patch?.meanings && next.coreMeanings) {
      const cleanCore = next.coreMeanings.filter((m) => !PERSON_NAME_RE.test(String(m)));
      const cleanExt = Array.isArray(next.extendedMeanings)
        ? next.extendedMeanings.filter((m) => !PERSON_NAME_RE.test(String(m)))
        : [];
      if (cleanCore.length !== next.coreMeanings.length || cleanExt.length !== (next.extendedMeanings || []).length) {
        next.coreMeanings = cleanCore.length ? cleanCore : next.meanings.slice(0, 2);
        next.extendedMeanings = next.meanings.slice(next.coreMeanings.length);
        touched = true;
      }
    }

    // 3. Clean punctuation in example/translation and dictionary tags in collocations
    const exClean = cleanEnglishExample(next.example);
    if (exClean !== next.example) {
      next.example = exClean;
      touched = true;
    }
    const trClean = cleanEnglishTranslation(next.translation);
    if (trClean !== next.translation) {
      next.translation = trClean;
      touched = true;
    }
    if (Array.isArray(next.collocations)) {
      const colsClean = next.collocations.map(cleanCollocation).filter(Boolean);
      if (JSON.stringify(colsClean) !== JSON.stringify(next.collocations)) {
        next.collocations = colsClean;
        touched = true;
      }
    }

    if (touched) fixedCount += 1;
    return next;
  });

  if (Array.isArray(raw)) {
    fs.writeFileSync(fullPath, JSON.stringify(updated, null, 2));
  } else {
    fs.writeFileSync(fullPath, JSON.stringify({ ...raw, words: updated }, null, 2));
  }
  return { fileName, total: updated.length, fixedCount };
}

function main() {
  // 1. Clean wenyan-etymology.json first
  const etymMap = JSON.parse(fs.readFileSync(ETYM_PATH, 'utf8'));
  let etymFixed = 0;
  for (const [ch, branches] of Object.entries(WY_ETYMOLOGY_BRANCH_FIXES)) {
    if (etymMap[ch]) {
      etymMap[ch].branches = branches;
      etymFixed += 1;
    }
  }
  fs.writeFileSync(ETYM_PATH, JSON.stringify(etymMap, null, 2));

  // 2. Apply English book fixes
  const enResults = ['gaokao.json', 'cet4.json', 'cet6.json', 'ielts.json'].map(applyEnglishBookFixes);

  // 3. Delegate Wenyan curation cleanly to scripts/curate-wenyan.mjs
  //    (eliminates broken splitGluedWenyanMeaning regex & un-deduplicated sense matcher)
  execFileSync(process.execPath, [path.join(__dirname, 'curate-wenyan.mjs')], {
    cwd: ROOT,
    stdio: 'inherit'
  });

  console.log('Stage 1 curation complete:', {
    etymFixed,
    enResults
  });
}

main();
