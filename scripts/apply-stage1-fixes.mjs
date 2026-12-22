#!/usr/bin/env node
/**
 * Stage 1 source data curation runner:
 * Modifies primary source files in data/books/ and verified etymology entries,
 * preserving 100% of existing canonical word IDs so no user SRS/vocab records break.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_WORD_PATCHES } from './patches/en-fixes.mjs';
import { EN_CET_PATCHES } from './patches/en-fixes-cet.mjs';
import {
  WY_CARD_OVERRIDES,
  WY_ETYMOLOGY_BRANCH_FIXES,
  WY_VERIFIED_SENSES
} from './patches/wy-fixes.mjs';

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

function splitGluedWenyanMeaning(m) {
  const s = String(m || '').trim();
  if (!s || /[（()）]/.test(s)) return s;
  // Pattern from Xinhua dump where short gloss + phrase example were concatenated without separator:
  // e.g. "到，往由京之川" or "做，干事在人为" or "拿，把，用，将以礼相待" -> keep intact unless clear prefix+4-char idiom
  // Only split cleanly when trailing Chinese example contains the exact headword or is a classic 4-char idiom after comma-separated 1-2 char glosses
  const match = s.match(/^((?:[\u4e00-\u9fff]{1,3}[，,、]){1,4}[\u4e00-\u9fff]{1,3})([\u4e00-\u9fff]{4,})$/);
  if (match && match[1].length <= 10 && match[2].length <= 8) {
    return `${match[1]}（如：${match[2]}）`;
  }
  return s;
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

function splitEtymologyQuote(rawExample) {
  const s = String(rawExample || '').trim();
  const srcMatch = s.match(/(《[^》]+》)\s*$/);
  if (!srcMatch) return null;
  const source = srcMatch[1];
  const quote = s.slice(0, srcMatch.index).trim();
  if (!quote || /（.*(?:同理|常见|古注|古史|亦用|今)/.test(quote)) return null;
  return { example: quote, source };
}

function senseMatches(meaning, branchMeaning) {
  const a = String(meaning || '').replace(/[，,、；;（）()\s“”"']/g, '');
  const b = String(branchMeaning || '').replace(/[，,、；;（）()\s“”"']/g, '');
  if (!a || !b) return false;
  // Split into short Chinese gloss tokens
  const tokensA = String(meaning).split(/[，,、；;（）()/\s]+/).filter((t) => t.length >= 1);
  const tokensB = String(branchMeaning).split(/[，,、；;（）()/\s]+/).filter((t) => t.length >= 1);
  for (const ta of tokensA) {
    if (ta.length >= 2 && b.includes(ta)) return true;
  }
  for (const tb of tokensB) {
    if (tb.length >= 2 && a.includes(tb)) return true;
  }
  // Single-char core gloss match when exact token match (e.g. "借", "走", "跑")
  for (const ta of tokensA) {
    if (ta.length === 1 && tokensB.includes(ta)) return true;
  }
  return false;
}

function buildSenseExamplesForWenyan(word, etymMap) {
  const meanings = Array.isArray(word.meanings) ? word.meanings : [];
  if (meanings.length === 0) return undefined;

  const manual = WY_VERIFIED_SENSES[word.word];
  if (manual) {
    return meanings.map((m, idx) => {
      const hit = manual[idx];
      if (hit && hit.example && hit.example !== '待人工核对') {
        return {
          meaning: m,
          example: hit.example,
          source: hit.source
        };
      }
      return {
        meaning: m,
        example: '',
        source: '待人工核对'
      };
    });
  }

  // Only match verified branches from cleaned etymology map + main card example
  const etymEntry = etymMap[word.word];
  const branches = Array.isArray(etymEntry?.branches) ? etymEntry.branches : [];
  const mainEx = String(word.example || '').trim();
  const mainSrc = String(word.collocations?.[0] || '').trim();

  const candidates = [];
  for (const b of branches) {
    const parsed = splitEtymologyQuote(b.example);
    if (parsed && parsed.example.includes(word.word)) {
      candidates.push({ meaningText: b.meaning, example: parsed.example, source: parsed.source });
    }
  }

  // Track which meaning best fits mainEx if none matched from etymology
  const assigned = meanings.map((m) => {
    for (const c of candidates) {
      if (senseMatches(m, c.meaningText)) {
        return { meaning: m, example: c.example, source: c.source };
      }
    }
    return null;
  });

  // Ensure main card example (if verified containing char + source) covers at least one matching or primary sense
  if (mainEx && mainEx.includes(word.word) && mainSrc) {
    const alreadyUsed = assigned.some((a) => a && a.example.includes(mainEx.slice(0, 4)));
    if (!alreadyUsed) {
      const firstEmpty = assigned.findIndex((a) => a === null);
      if (firstEmpty !== -1) {
        assigned[firstEmpty] = { meaning: meanings[firstEmpty], example: mainEx, source: mainSrc };
      }
    }
  }

  return meanings.map((m, idx) => {
    const hit = assigned[idx];
    if (hit) return hit;
    return { meaning: m, example: '', source: '待人工核对' };
  });
}

function main() {
  // 1. Clean wenyan-etymology.json first so downstream matching uses clean branches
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

  // 3. Apply Wenyan fixes (curated.json + wenyan.json)
  const curPath = path.join(BOOKS_DIR, 'curated.json');
  const curRaw = JSON.parse(fs.readFileSync(curPath, 'utf8'));
  let curFixed = 0;
  const curWords = (curRaw.words || []).map((w) => {
    const next = { ...w, ...(WY_CARD_OVERRIDES[w.word] || {}) };
    next.senseExamples = buildSenseExamplesForWenyan(next, etymMap);
    curFixed += 1;
    return next;
  });
  fs.writeFileSync(curPath, JSON.stringify({ ...curRaw, words: curWords }, null, 2));

  const wyPath = path.join(BOOKS_DIR, 'wenyan.json');
  const wyRaw = JSON.parse(fs.readFileSync(wyPath, 'utf8'));
  let wyFixed = 0;
  const wyWords = (wyRaw.words || []).map((w) => {
    const next = { ...w, ...(WY_CARD_OVERRIDES[w.word] || {}) };
    if (next.unit <= 8) {
      next.senseExamples = buildSenseExamplesForWenyan(next, etymMap);
      wyFixed += 1;
    } else if (Array.isArray(next.meanings)) {
      const cleaned = next.meanings.map(splitGluedWenyanMeaning);
      if (JSON.stringify(cleaned) !== JSON.stringify(next.meanings)) {
        next.meanings = cleaned;
        wyFixed += 1;
      }
    }
    return next;
  });
  fs.writeFileSync(wyPath, JSON.stringify({ ...wyRaw, words: wyWords }, null, 2));

  console.log('Stage 1 curation complete:', {
    etymFixed,
    enResults,
    curFixed,
    wyFixed
  });
}

main();
