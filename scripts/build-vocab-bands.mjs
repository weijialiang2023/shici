import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BOOKS_DIR = path.join(ROOT, 'data/books');
const OUT_FILE = path.join(ROOT, 'public/data/vocab-bands.json');

function loadWords(fileName) {
  const raw = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, fileName), 'utf8'));
  return Array.isArray(raw) ? raw : raw.words || [];
}

function primaryMeaning(w) {
  if (Array.isArray(w.coreMeanings) && w.coreMeanings.length > 0) {
    return String(w.coreMeanings[0]).trim();
  }
  if (Array.isArray(w.meanings) && w.meanings.length > 0) {
    return String(w.meanings[0]).trim();
  }
  return '';
}

function samplePool(items, count) {
  const clean = items.filter((item) => item[1] && item[3] && item[3].length >= 1 && item[3].length <= 36);
  if (clean.length <= count) return clean;
  const out = [];
  const step = clean.length / count;
  for (let i = 0; i < count; i += 1) {
    out.push(clean[Math.min(clean.length - 1, Math.floor(i * step))]);
  }
  return out;
}

const gaokaoWords = loadWords('gaokao.json');
const cet4Words = loadWords('cet4.json');
const cet6Words = loadWords('cet6.json');
const ieltsWords = loadWords('ielts.json');
const wenyanWords = loadWords('wenyan.json');

const gkSet = new Set(gaokaoWords.map((w) => String(w.id)));
const c4Set = new Set(cet4Words.map((w) => String(w.id)));
const c6Set = new Set(cet6Words.map((w) => String(w.id)));
const ieSet = new Set(ieltsWords.map((w) => String(w.id)));

const englishById = new Map();
for (const list of [gaokaoWords, cet4Words, cet6Words, ieltsWords]) {
  for (const w of list) {
    const id = String(w.id);
    if (!englishById.has(id)) englishById.set(id, w);
  }
}

const enWordBand = {};
const enBandSizes = { '1': 0, '2': 0, '3': 0, '4': 0 };
const enPoolCandidates = { '1': [], '2': [], '3': [], '4': [] };

for (const [id, w] of englishById.entries()) {
  const inGk = gkSet.has(id);
  const inC4 = c4Set.has(id);
  const inC6 = c6Set.has(id);
  const inIe = ieSet.has(id);

  let band = 4;
  if (inGk && !inC4 && !inC6 && !inIe) {
    band = 1;
  } else if (inGk || inC4) {
    band = 2;
  } else if (inC6) {
    band = 3;
  } else {
    band = 4;
  }

  const key = String(band);
  enWordBand[id] = band;
  enBandSizes[key] += 1;
  enPoolCandidates[key].push([id, String(w.word), String(w.ipa || ''), primaryMeaning(w)]);
}

const wyWordBand = {};
const wyBandSizes = { '1': 0, '2': 0, '3': 0 };
const wyPoolCandidates = { '1': [], '2': [], '3': [] };

for (const w of wenyanWords) {
  const id = String(w.id);
  const lvl = Number(w.level) || 1;
  // Map Wenyan curriculum difficulty: level 3 (core 120) -> Band 1, level 2 (textbook 80) -> Band 2, level 1 (1000) -> Band 3
  const band = lvl === 3 ? 1 : lvl === 2 ? 2 : 3;
  const key = String(band);
  wyWordBand[id] = band;
  wyBandSizes[key] += 1;
  wyPoolCandidates[key].push([id, String(w.word), String(w.ipa || ''), primaryMeaning(w)]);
}

const output = {
  version: '1.0',
  english: {
    foundationSize: 1500,
    bandSizes: enBandSizes,
    wordBand: enWordBand,
    calibrationPools: {
      '1': samplePool(enPoolCandidates['1'], 30),
      '2': samplePool(enPoolCandidates['2'], 30),
      '3': samplePool(enPoolCandidates['3'], 30),
      '4': samplePool(enPoolCandidates['4'], 30)
    }
  },
  wenyan: {
    bandSizes: wyBandSizes,
    wordBand: wyWordBand,
    calibrationPools: {
      '1': samplePool(wyPoolCandidates['1'], 20),
      '2': samplePool(wyPoolCandidates['2'], 20),
      '3': samplePool(wyPoolCandidates['3'], 20)
    }
  }
};

fs.writeFileSync(OUT_FILE, JSON.stringify(output), 'utf8');
console.log('Generated vocab-bands.json:', {
  englishWords: Object.keys(enWordBand).length,
  enBandSizes,
  wenyanWords: Object.keys(wyWordBand).length,
  wyBandSizes,
  bytes: fs.statSync(OUT_FILE).size
});
