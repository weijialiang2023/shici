/**
 * 拾词词库质检核心规则引擎（纯函数，便于 CLI 与 Vitest 复用）
 *
 * 检查范围（针对 data/books/*.json）：
 *  1. 缺字段（id / word / meanings / unit / ipa / example / translation）
 *  2. 重复词条（同词书内重复 id 或重复标准化词头）
 *  3. 例句中未包含目标词（英语支持规则/不规则词形变化、合成词尾变形、英美拼写与短语占位）
 *  4. 译文为空
 *  5. 拼音或音标格式异常
 *  6. 明显的抓取污染（COLLOINEXA、未闭合方括号/英文括注漏入文言等）
 *
 * 输出严格分为两类：
 *  - errors：确定错误（CI 失败）
 *  - warnings：待人工核对（仅记录报告，不导致 CI 失败）
 */

import { inspectWenyanEntry } from './wenyan-validator.mjs';

export const ENGLISH_BOOKS = new Set([
  'gaokao',
  'zhongkao',
  'cambridge_pet',
  'cambridge_ielts',
  'cet4',
  'cet6',
  'ielts',
  'toefl'
]);

export const WENYAN_BOOKS = new Set(['curated', 'zhongkao_wenyan', 'wenyan']);

const IRREGULAR_FORMS = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'],
  do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone', 'going'],
  say: ['says', 'said', 'saying'],
  make: ['makes', 'made', 'making'],
  take: ['takes', 'took', 'taken', 'taking'],
  come: ['comes', 'came', 'coming'],
  see: ['sees', 'saw', 'seen', 'seeing'],
  know: ['knows', 'knew', 'known', 'knowing'],
  get: ['gets', 'got', 'gotten', 'getting'],
  give: ['gives', 'gave', 'given', 'giving'],
  find: ['finds', 'found', 'finding'],
  think: ['thinks', 'thought', 'thinking'],
  tell: ['tells', 'told', 'telling'],
  become: ['becomes', 'became', 'becoming'],
  show: ['shows', 'showed', 'shown', 'showing'],
  leave: ['leaves', 'left', 'leaving'],
  feel: ['feels', 'felt', 'feeling'],
  put: ['puts', 'putting'],
  bring: ['brings', 'brought', 'bringing'],
  begin: ['begins', 'began', 'begun', 'beginning'],
  keep: ['keeps', 'kept', 'keeping'],
  hold: ['holds', 'held', 'holding'],
  write: ['writes', 'wrote', 'written', 'writing'],
  stand: ['stands', 'stood', 'standing'],
  hear: ['hears', 'heard', 'hearing'],
  let: ['lets', 'letting'],
  mean: ['means', 'meant', 'meaning'],
  set: ['sets', 'setting'],
  meet: ['meets', 'met', 'meeting'],
  run: ['runs', 'ran', 'running'],
  pay: ['pays', 'paid', 'paying'],
  sit: ['sits', 'sat', 'sitting'],
  speak: ['speaks', 'spoke', 'spoken', 'speaking'],
  lie: ['lies', 'lay', 'lain', 'lied', 'lying'],
  lead: ['leads', 'led', 'leading'],
  read: ['reads', 'reading'],
  grow: ['grows', 'grew', 'grown', 'growing'],
  lose: ['loses', 'lost', 'losing'],
  fall: ['falls', 'fell', 'fallen', 'falling'],
  send: ['sends', 'sent', 'sending'],
  build: ['builds', 'built', 'building'],
  understand: ['understands', 'understood', 'understanding'],
  draw: ['draws', 'drew', 'drawn', 'drawing'],
  break: ['breaks', 'broke', 'broken', 'breaking'],
  spend: ['spends', 'spent', 'spending'],
  cut: ['cuts', 'cutting'],
  rise: ['rises', 'rose', 'risen', 'rising'],
  drive: ['drives', 'drove', 'driven', 'driving'],
  buy: ['buys', 'bought', 'buying'],
  wear: ['wears', 'wore', 'worn', 'wearing'],
  choose: ['chooses', 'chose', 'chosen', 'choosing'],
  eat: ['eats', 'ate', 'eaten', 'eating'],
  drink: ['drinks', 'drank', 'drunk', 'drinking'],
  sing: ['sings', 'sang', 'sung', 'singing'],
  swim: ['swims', 'swam', 'swum', 'swimming'],
  fly: ['flies', 'flew', 'flown', 'flying'],
  throw: ['throws', 'threw', 'thrown', 'throwing'],
  catch: ['catches', 'caught', 'catching'],
  teach: ['teaches', 'taught', 'teaching'],
  fight: ['fights', 'fought', 'fighting'],
  seek: ['seeks', 'sought', 'seeking'],
  sell: ['sells', 'sold', 'selling'],
  sleep: ['sleeps', 'slept', 'sleeping'],
  sweep: ['sweeps', 'swept', 'sweeping'],
  weep: ['weeps', 'wept', 'weeping'],
  creep: ['creeps', 'crept', 'creeping'],
  win: ['wins', 'won', 'winning'],
  beat: ['beats', 'beaten', 'beating'],
  shoot: ['shoots', 'shot', 'shooting'],
  shut: ['shuts', 'shutting'],
  hit: ['hits', 'hitting'],
  hurt: ['hurts', 'hurting'],
  cost: ['costs', 'costing'],
  bite: ['bites', 'bit', 'bitten', 'biting'],
  hide: ['hides', 'hid', 'hidden', 'hiding'],
  ride: ['rides', 'rode', 'ridden', 'riding'],
  wake: ['wakes', 'woke', 'woken', 'waking'],
  shake: ['shakes', 'shook', 'shaken', 'shaking'],
  steal: ['steals', 'stole', 'stolen', 'stealing'],
  freeze: ['freezes', 'froze', 'frozen', 'freezing'],
  tear: ['tears', 'tore', 'torn', 'tearing'],
  bear: ['bears', 'bore', 'borne', 'born', 'bearing'],
  swear: ['swears', 'swore', 'sworn', 'swearing'],
  strike: ['strikes', 'struck', 'stricken', 'striking'],
  stick: ['sticks', 'stuck', 'sticking'],
  dig: ['digs', 'dug', 'digging'],
  hang: ['hangs', 'hung', 'hanged', 'hanging'],
  ring: ['rings', 'rang', 'rung', 'ringing'],
  sink: ['sinks', 'sank', 'sunk', 'sinking'],
  shrink: ['shrinks', 'shrank', 'shrunk', 'shrinking'],
  spring: ['springs', 'sprang', 'sprung', 'springing'],
  blow: ['blows', 'blew', 'blown', 'blowing'],
  forget: ['forgets', 'forgot', 'forgotten', 'forgetting'],
  forgive: ['forgives', 'forgave', 'forgiven', 'forgiving'],
  forbid: ['forbids', 'forbade', 'forbidden', 'forbidding'],
  arise: ['arises', 'arose', 'arisen', 'arising'],
  awake: ['awakes', 'awoke', 'awoken', 'awaking'],
  bend: ['bends', 'bent', 'bending'],
  lend: ['lends', 'lent', 'lending'],
  bind: ['binds', 'bound', 'binding'],
  wind: ['winds', 'wound', 'winding'],
  bleed: ['bleeds', 'bled', 'bleeding'],
  breed: ['breeds', 'bred', 'breeding'],
  feed: ['feeds', 'fed', 'feeding'],
  flee: ['flees', 'fled', 'fleeing'],
  burn: ['burns', 'burnt', 'burned', 'burning'],
  learn: ['learns', 'learnt', 'learned', 'learning'],
  dream: ['dreams', 'dreamt', 'dreamed', 'dreaming'],
  deal: ['deals', 'dealt', 'dealing'],
  lay: ['lays', 'laid', 'laying'],
  light: ['lights', 'lit', 'lighted', 'lighting'],
  slide: ['slides', 'slid', 'sliding'],
  shine: ['shines', 'shone', 'shining'],
  spin: ['spins', 'spun', 'spinning'],
  split: ['splits', 'splitting'],
  spread: ['spreads', 'spreading'],
  swing: ['swings', 'swung', 'swinging'],
  weave: ['weaves', 'wove', 'woven', 'weaving'],
  sow: ['sows', 'sowed', 'sown', 'sowing'],
  sew: ['sews', 'sewed', 'sewn', 'sewing'],
  prove: ['proves', 'proved', 'proven', 'proving'],
  smell: ['smells', 'smelt', 'smelled', 'smelling'],
  spell: ['spells', 'spelt', 'spelled', 'spelling'],
  spill: ['spills', 'spilt', 'spilled', 'spilling'],
  spoil: ['spoils', 'spoilt', 'spoiled', 'spoiling'],
  leap: ['leaps', 'leapt', 'leaped', 'leaping'],
  kneel: ['kneels', 'knelt', 'kneeled', 'kneeling'],
  lean: ['leans', 'leant', 'leaned', 'leaning'],
  good: ['better', 'best'],
  well: ['better', 'best'],
  bad: ['worse', 'worst'],
  ill: ['worse', 'worst'],
  far: ['farther', 'farthest', 'further', 'furthest'],
  little: ['less', 'least'],
  much: ['more', 'most'],
  many: ['more', 'most'],
  old: ['older', 'oldest', 'elder', 'eldest'],
  man: ['men'],
  woman: ['women'],
  child: ['children'],
  foot: ['feet'],
  tooth: ['teeth'],
  goose: ['geese'],
  mouse: ['mice'],
  person: ['people', 'persons'],
  ox: ['oxen'],
  sheep: ['sheep'],
  deer: ['deer'],
  knife: ['knives'],
  wife: ['wives'],
  life: ['lives'],
  leaf: ['leaves'],
  wolf: ['wolves'],
  half: ['halves'],
  self: ['selves'],
  shelf: ['shelves'],
  thief: ['thieves'],
  loaf: ['loaves'],
  calf: ['calves'],
  criterion: ['criteria'],
  phenomenon: ['phenomena'],
  datum: ['data'],
  medium: ['media', 'mediums'],
  analysis: ['analyses'],
  basis: ['bases'],
  crisis: ['crises'],
  thesis: ['theses'],
  hypothesis: ['hypotheses'],
  diagnosis: ['diagnoses'],
  emphasis: ['emphases'],
  oasis: ['oases'],
  axis: ['axes'],
  index: ['indices', 'indexes'],
  appendix: ['appendices', 'appendixes'],
  curriculum: ['curricula', 'curriculums'],
  stimulus: ['stimuli'],
  radius: ['radii'],
  focus: ['foci', 'focuses'],
  cactus: ['cacti', 'cactuses'],
  fungus: ['fungi'],
  nucleus: ['nuclei'],
  die: ['dies', 'died', 'dying'],
  tie: ['ties', 'tied', 'tying'],
  can: ['could'],
  may: ['might'],
  will: ['would'],
  shall: ['should'],
  ok: ['okay'],
  okay: ['ok'],
  i: ['me', 'my', 'mine', 'myself'],
  we: ['us', 'our', 'ours', 'ourselves'],
  you: ['your', 'yours', 'yourself', 'yourselves'],
  he: ['him', 'his', 'himself'],
  she: ['her', 'hers', 'herself'],
  it: ['its', 'itself'],
  they: ['them', 'their', 'theirs', 'themselves'],
  this: ['these'],
  that: ['those'],
  who: ['whom', 'whose']
};

// Compound word suffixes whose irregular root still inflects (e.g. grandchild -> grandchildren, undo -> undone)
const COMPOUND_SUFFIX_ROOTS = [
  'child',
  'woman',
  'man',
  'foot',
  'tooth',
  'mouse',
  'person',
  'knife',
  'wife',
  'life',
  'leaf',
  'self',
  'do',
  'go',
  'come',
  'take',
  'make',
  'give',
  'get',
  'draw',
  'grow',
  'hold',
  'keep',
  'stand',
  'write',
  'run',
  'see',
  'set',
  'put',
  'tell',
  'think',
  'wear',
  'win',
  'pay',
  'lay',
  'lead',
  'feed',
  'meet',
  'sit',
  'send',
  'spend',
  'build',
  'leave',
  'sleep',
  'break',
  'choose',
  'speak',
  'wake',
  'bear',
  'tear',
  'throw',
  'know',
  'blow',
  'fly',
  'rise',
  'drive',
  'strike',
  'fall',
  'eat',
  'cast',
  'cut',
  'bid',
  'bind',
  'wind'
];

const NEUTRAL_TONE_PINYIN = new Set([
  'a',
  'ba',
  'de',
  'e',
  'ge',
  'guo',
  'la',
  'le',
  'ma',
  'me',
  'men',
  'na',
  'ne',
  'o',
  'wa',
  'ya',
  'yo',
  'zhe',
  'zi'
]);

/** Generate acceptable English inflected / spelling-variant word forms for matching inside examples. */
export function buildEnglishWordForms(rawWord) {
  const w = String(rawWord || '')
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!w) return [];

  const set = new Set([w]);
  if (IRREGULAR_FORMS[w]) {
    for (const f of IRREGULAR_FORMS[w]) set.add(f);
  }

  // Handle prefixed compounds of irregular words (e.g., grandchild, undo, overcome, undertake, withdraw)
  for (const suffix of COMPOUND_SUFFIX_ROOTS) {
    if (w.length > suffix.length + 1 && w.endsWith(suffix)) {
      const prefix = w.slice(0, w.length - suffix.length);
      const suffixForms = IRREGULAR_FORMS[suffix] || [];
      for (const f of suffixForms) {
        set.add(prefix + f);
      }
    }
  }

  // Common US / UK spelling variants
  if (w.endsWith('our')) set.add(`${w.slice(0, -3)}or`);
  if (w.endsWith('or') && w.length > 3) set.add(`${w.slice(0, -2)}our`);
  if (w.endsWith('ise') && w.length > 4) set.add(`${w.slice(0, -3)}ize`);
  if (w.endsWith('ize') && w.length > 4) set.add(`${w.slice(0, -3)}ise`);
  if (w.endsWith('re') && w.length > 4) set.add(`${w.slice(0, -2)}er`);
  if (w.endsWith('ogue')) set.add(`${w.slice(0, -4)}og`);
  if (w.endsWith('ence')) set.add(`${w.slice(0, -4)}ense`);
  if (w.endsWith('ense')) set.add(`${w.slice(0, -4)}ence`);
  if (w.endsWith('l') && w.length > 3) {
    set.add(`${w}led`);
    set.add(`${w}ling`);
    set.add(`${w}ler`);
  }

  const bases = [...set];
  for (const b of bases) {
    set.add(`${b}s`);
    set.add(`${b}es`);
    set.add(`${b}ed`);
    set.add(`${b}d`);
    set.add(`${b}ing`);
    set.add(`${b}er`);
    set.add(`${b}est`);
    set.add(`${b}r`);
    set.add(`${b}st`);

    if (b.endsWith('y') && b.length > 2) {
      const stem = b.slice(0, -1);
      set.add(`${stem}ies`);
      set.add(`${stem}ied`);
      set.add(`${stem}ier`);
      set.add(`${stem}iest`);
      set.add(`${stem}ily`);
    }
    if (b.endsWith('e') && b.length > 2) {
      const stem = b.slice(0, -1);
      set.add(`${stem}ing`);
      set.add(`${stem}ed`);
      set.add(`${stem}er`);
      set.add(`${stem}est`);
      if (b.endsWith('ie')) {
        set.add(`${b.slice(0, -2)}ying`);
      }
    }
    if (b.endsWith('c')) {
      set.add(`${b}king`);
      set.add(`${b}ked`);
    }
    const last = b[b.length - 1];
    if (/[bcdfghjklmnpqrstvwxz]/.test(last)) {
      set.add(`${b}${last}ed`);
      set.add(`${b}${last}ing`);
      set.add(`${b}${last}er`);
      set.add(`${b}${last}est`);
    }
    if (b.endsWith('f')) set.add(`${b.slice(0, -1)}ves`);
    if (b.endsWith('fe')) set.add(`${b.slice(0, -2)}ves`);
  }

  return [...set];
}

/** Check whether an English example sentence contains the target word (with inflections & variants). */
export function englishExampleHasTarget(wordRaw, example) {
  const ex = String(example || '').trim();
  const target = String(wordRaw || '').trim();
  if (!ex || !target) return false;

  const exLower = ex.toLowerCase();
  const rawTokens = exLower.match(/[a-z]+(?:['’-][a-z]+)*/g) || [];
  const tokenSet = new Set(rawTokens);

  for (const t of rawTokens) {
    if (t.includes('-')) {
      for (const p of t.split('-')) tokenSet.add(p);
    }
    if (t.includes("'") || t.includes('’')) {
      for (const p of t.split(/['’]/)) tokenSet.add(p);
    }
  }

  // Split slash variants (e.g. "centre / center") and strip parenthesized optional parts ("colour(s)")
  const variants = target
    .split(/\s*[\/;]\s*/)
    .map((v) => v.replace(/\([^)]*\)/g, '').trim())
    .filter(Boolean);

  for (const v of variants) {
    const clean = v.replace(/\./g, '').trim();
    if (!clean) continue;
    const parts = clean.split(/[\s\-]+/).filter(Boolean);
    if (parts.length === 1) {
      const forms = buildEnglishWordForms(parts[0]);
      if (forms.some((f) => tokenSet.has(f))) return true;
      // Fallback exact match for dotted/short forms like "a.m.", "p.m.", "U.S."
      const esc = v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^a-z])${esc}($|[^a-z])`, 'i').test(exLower)) return true;
    } else {
      // Multi-word phrase: ignore grammatical placeholders like sb / sth / one's / oneself
      const contentParts = parts.filter((p) => !/^(sb|sth|one'?s|oneself|\.\.\.)$/i.test(p));
      if (
        contentParts.length > 0 &&
        contentParts.every((p) => buildEnglishWordForms(p).some((f) => tokenSet.has(f)))
      ) {
        return true;
      }
    }
  }

  return false;
}

const VALID_EN_IPA_INNER_RE =
  /^[a-zA-Zæɑɒɔəɚɝɜɛɪɨʊʌðθŋʃʒʤʧɾɹɻʔɡɫɱɲɳʁʋçɣχːˑˈˌ.\-()\s,;~̩̯̃ʼ'ʰʷʲ]+$/;

/** Validate English IPA string format. Returns null if valid, or an error reason string. */
export function validateEnglishIpa(ipaRaw) {
  const ipa = String(ipaRaw || '').trim();
  if (!ipa) return '音标字段为空';

  const wrappedSlash = ipa.startsWith('/') && ipa.endsWith('/') && ipa.length > 2;
  const wrappedBracket = ipa.startsWith('[') && ipa.endsWith(']') && ipa.length > 2;
  if (!wrappedSlash && !wrappedBracket) {
    return `英语音标未用 /.../ 或 [...] 正确闭合（当前：${ipa}）`;
  }

  const inner = ipa.slice(1, -1).trim();
  if (!inner) return `英语音标内容为空（当前：${ipa}）`;

  if (/[；，。（）【】]/.test(inner)) {
    return `英语音标混入中文全角标点（当前：${ipa}）`;
  }
  if (/[\u03b5\u03b1\u03b2]/.test(inner)) {
    return `英语音标包含希腊字母误代（如 ε 应为 IPA ɛ，当前：${ipa}）`;
  }
  if (/[!?0-9\u4e00-\u9fff]/.test(inner)) {
    return `英语音标包含非法字符/OCR 乱码（当前：${ipa}）`;
  }
  if (!VALID_EN_IPA_INNER_RE.test(inner)) {
    return `英语音标包含非标准 IPA 字符（当前：${ipa}）`;
  }

  // Check balanced parentheses
  let depth = 0;
  for (const ch of inner) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (depth < 0) return `英语音标括号不匹配（当前：${ipa}）`;
  }
  if (depth !== 0) return `英语音标括号未闭合（当前：${ipa}）`;

  return null;
}

const PINYIN_TOKEN_RE = /^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüêńňǹḿ']+$/i;
const TONE_MARK_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]/i;

/** Validate Wenyan Pinyin format. Returns null if valid, or an error reason string. */
export function validateWenyanPinyin(pinyinRaw) {
  const py = String(pinyinRaw || '').trim();
  if (!py) return '文言拼音字段为空';

  if (/[0-9\[\]\u4e00-\u9fff!?]/.test(py)) {
    return `文言拼音包含数字/方括号/汉字或异常符号（当前：${py}）`;
  }
  if ((py.startsWith('/') && py.endsWith('/')) || py.includes('ˈ') || py.includes('ː')) {
    return `文言拼音误用了英语 IPA 音标格式（当前：${py}）`;
  }

  const readings = py
    .split(/\s*(?:\/|[,，、;；·]|\s+)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (readings.length === 0) {
    return `文言拼音解析结果为空（当前：${py}）`;
  }

  for (const token of readings) {
    if (!PINYIN_TOKEN_RE.test(token)) {
      return `文言拼音包含非法字符「${token}」（当前：${py}）`;
    }
    if (!TONE_MARK_RE.test(token) && !NEUTRAL_TONE_PINYIN.has(token.toLowerCase())) {
      return `文言拼音缺少声调标注「${token}」（当前：${py}）`;
    }
  }

  return null;
}

/**
 * Inspect a single parsed book file and classify all issues into:
 *  - errors (确定错误 -> fails CI)
 *  - warnings (待人工核对 -> reported only, does not fail CI)
 */
export function inspectBookData(bookId, relativeFile, rawData) {
  const errors = [];
  const warnings = [];
  const isEnglish = ENGLISH_BOOKS.has(bookId);
  const isWenyan = WENYAN_BOOKS.has(bookId);

  const pushError = (id, word, rule, reason) => {
    errors.push({ file: relativeFile, bookId, id: id || '(无 id)', word: word || '(无词头)', rule, reason });
  };
  const pushWarning = (id, word, rule, reason) => {
    warnings.push({ file: relativeFile, bookId, id: id || '(无 id)', word: word || '(无词头)', rule, reason });
  };

  if (!rawData || typeof rawData !== 'object' || !Array.isArray(rawData.words)) {
    pushError('(file)', '(top-level)', 'missing_required_field', '词书 JSON 缺少顶层 words 数组');
    return { bookId, file: relativeFile, totalWords: 0, errors, warnings };
  }

  const seenIds = new Map();
  const seenWords = new Map();

  for (let i = 0; i < rawData.words.length; i += 1) {
    const w = rawData.words[i];
    if (!w || typeof w !== 'object') {
      pushError(`#${i}`, '', 'missing_required_field', `第 ${i + 1} 条词条不是合法对象`);
      continue;
    }

    const id = typeof w.id === 'string' ? w.id.trim() : '';
    const word = typeof w.word === 'string' ? w.word.trim() : '';
    const ipa = typeof w.ipa === 'string' ? w.ipa.trim() : '';
    const example = typeof w.example === 'string' ? w.example.trim() : '';
    const translation = typeof w.translation === 'string' ? w.translation.trim() : '';
    const meanings = Array.isArray(w.meanings)
      ? w.meanings.map((m) => (typeof m === 'string' ? m.trim() : '')).filter(Boolean)
      : [];
    const unit = Number(w.unit);
    const isCoreWenyan =
      isWenyan && (bookId === 'curated' || bookId === 'zhongkao_wenyan' || w.category === 'core' || unit <= 8);

    // 1. Required fields
    if (!id) pushError(`#${i}`, word, 'missing_required_field', '缺少非空 id 字段');
    if (!word) pushError(id || `#${i}`, '', 'missing_required_field', '缺少非空 word 词头字段');
    if (meanings.length === 0) {
      pushError(id || `#${i}`, word, 'missing_required_field', '缺少非空 meanings 释义数组');
    }
    if (!Number.isInteger(unit) || unit < 1) {
      pushError(id || `#${i}`, word, 'missing_required_field', `unit 字段无效（当前：${String(w.unit)}）`);
    }

    // 2. Duplicate entries within the same book
    if (id) {
      if (seenIds.has(id)) {
        pushError(id, word, 'duplicate_entry', `词条 id 与第 ${seenIds.get(id) + 1} 条重复`);
      } else {
        seenIds.set(id, i);
      }
    }
    if (word) {
      const normWord = word.toLowerCase();
      if (seenWords.has(normWord)) {
        pushError(
          id || `#${i}`,
          word,
          'duplicate_entry',
          `词头「${word}」与同词书词条 ${seenWords.get(normWord)} 重复`
        );
      } else {
        seenWords.set(normWord, id || `#${i}`);
      }
    }

    // 3. Phonetics (English IPA / Wenyan Pinyin)
    if (isEnglish) {
      const ipaErr = validateEnglishIpa(ipa);
      if (ipaErr) pushError(id || `#${i}`, word, 'malformed_phonetics', ipaErr);
    } else if (isWenyan) {
      const pyErr = validateWenyanPinyin(ipa);
      if (pyErr) pushError(id || `#${i}`, word, 'malformed_phonetics', pyErr);
    }

    // 4. Missing example / empty translation
    if (!example) {
      if (isEnglish || isCoreWenyan) {
        pushError(id || `#${i}`, word, 'missing_required_field', '例句（example）字段为空');
      } else {
        pushWarning(id || `#${i}`, word, 'missing_extension_example', '文言拓展库缺少例句，需查证教材/古籍后补齐');
      }
    }

    if (!translation) {
      if (isEnglish || isCoreWenyan) {
        pushError(id || `#${i}`, word, 'empty_translation', '译文（translation）字段为空');
      } else {
        pushWarning(id || `#${i}`, word, 'empty_extension_translation', '文言拓展库译文为空，待人工核对补译');
      }
    }

    // 5. Corrupted scraper artifacts
    const joinedMeanings = meanings.join(' ');
    if (/COLLOINEXA|[\{\}]/.test(example) || /COLLOINEXA|[\{\}]/.test(joinedMeanings)) {
      pushError(id || `#${i}`, word, 'corrupted_content', `例句或释义包含抓取残余字符（例句：${example.slice(0, 60)}）`);
    }

    // 5b. English quality checks (embedded POS, duplicate meanings, unmatched parens, raw dictionary brackets)
    if (isEnglish) {
      const seenMeaningSet = new Set();
      for (const m of meanings) {
        if (seenMeaningSet.has(m)) {
          pushError(id || `#${i}`, word, 'duplicate_entry', `同词条 meanings 中存在重复释义「${m}」`);
        } else {
          seenMeaningSet.add(m);
        }
        if (/(?:^|\s)(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|abbr)\.\s/.test(m)) {
          pushError(id || `#${i}`, word, 'corrupted_content', `英语释义中混入未拆分的词性标记：「${m}」`);
        }
        const openP = (m.match(/[(（]/g) || []).length;
        const closeP = (m.match(/[)）]/g) || []).length;
        if (openP !== closeP) {
          pushError(id || `#${i}`, word, 'corrupted_content', `英语释义括号不匹配：「${m}」`);
        }
      }
      if (/【|】|◎/.test(translation)) {
        pushError(id || `#${i}`, word, 'corrupted_content', `英语译文包含未清洗的辞书方括号/符号：${translation.slice(0, 60)}`);
      }
      if (Array.isArray(w.collocations)) {
        for (const col of w.collocations) {
          if (/【|】|◎/.test(String(col || ''))) {
            pushError(id || `#${i}`, word, 'corrupted_content', `英语搭配包含未清洗的辞书标签：${String(col).slice(0, 60)}`);
          }
        }
      }
    }

    // 6. Target word presence inside example
    if (example && word) {
      if (isEnglish) {
        if (!englishExampleHasTarget(word, example)) {
          const gluedHint = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(example)
            ? '（疑似漏空格导致目标词与相邻词黏连）'
            : '（例句疑似截断或与目标词不匹配）';
          pushError(
            id || `#${i}`,
            word,
            'missing_target_in_example',
            `英语例句未出现目标词「${word}」及其词形变化${gluedHint}：${example}`
          );
        } else if (/In class, we practiced|Our teacher asked us to use/i.test(example)) {
          pushWarning(id || `#${i}`, word, 'template_example', `例句为通用模板句，建议查证权威语料替换：${example}`);
        } else if (/^\.\.\./.test(example) || !/[.!?。"'’”)]$/.test(example) || example.split(/\s+/).length < 4) {
          pushWarning(id || `#${i}`, word, 'fragment_example', `英语例句偏短或疑似短语片段，待人工核对：${example}`);
        }
      } else if (isWenyan) {
        if (/\[[a-zA-Z\s]+\]/.test(example)) {
          pushError(id || `#${i}`, word, 'corrupted_content', `文言例句混入英文词典括注：${example}`);
        } else if (!example.includes(word)) {
          pushWarning(
            id || `#${i}`,
            word,
            'wenyan_variant_or_missing_target',
            `文言例句未出现简体目标字「${word}」（可能为繁体/异体/通假字或 OCR 误字，需查证出处）：${example}`
          );
        }
      }
    }

    // 7. Wenyan per-sense citation & structured validation rules
    if (isWenyan) {
      const wyRes = inspectWenyanEntry(bookId, relativeFile, w);
      errors.push(...wyRes.errors);
      warnings.push(...wyRes.warnings);

      if (Array.isArray(w.senseExamples)) {
        for (const se of w.senseExamples) {
          if (!se || !se.example || (!se.source && !se.sourceTitle) || se.source === '待人工核对') {
            pushWarning(
              id || `#${i}`,
              word,
              'pending_sense_citation',
              `义项「${se?.meaning || ''}」尚缺课内定本例句或出处`
            );
          }
        }
      }
    }
  }

  return {
    bookId,
    file: relativeFile,
    totalWords: rawData.words.length,
    errors,
    warnings
  };
}
