import type { ReviewRating, VocabWord } from '../types/vocab';

export interface QaDistractorEntry {
  word: string;
  meaning: string;
  pos?: string;
}

export type QaDistractorInput = string | QaDistractorEntry;

export interface QaQuestion {
  options: string[];
  correctIndices: number[];
  correctAnswers: string[];
  multiSelect: boolean;
}

export interface QaOutcome {
  rating: ReviewRating;
  verdictLabel: string;
  hitCount: number;
  missedCount: number;
  wrongCount: number;
  outcomeKind: 'perfect' | 'partial' | 'wrong';
}

const FALLBACK_DISTRACTORS = [
  '促进，推动',
  '保留，维持',
  '拒绝，推辞',
  '观察，察觉',
  '显著的，突出的',
  '谨慎地，小心地'
];

function stripNoise(raw: string): string {
  return raw
    .replace(/^(?:[a-z]+\.\s*)+/i, '')
    .replace(/(?:（[^）]*）|\([^)]*\))?\s*人名[；;，,]?\s*/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/^(?:同|通)[“"][^”"]+[”"][，,]?\s*/g, '')
    .replace(/^[；;，,\s]+/, '')
    .trim();
}

/**
 * Extract one clean, concise single meaning so every Q&A option shows
 * exactly one clear definition without clutter or length giveaways.
 */
export function extractSingleMeaning(raw: string): string {
  const cleaned = stripNoise(raw);
  if (!cleaned) return '';

  const semiParts = cleaned
    .split(/[；;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  let chosen = semiParts[0] ?? cleaned;

  if (chosen.length > 14) {
    const commaParts = chosen
      .split(/[，,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (commaParts.length > 1 && commaParts[0].length >= 2) {
      chosen = commaParts[0];
    }
  }

  return chosen.replace(/[；;，,。]+$/, '').trim();
}

function tokenizeMeaning(text: string): string[] {
  return text
    .split(/[，,；;、/\s（）()]+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length >= 2);
}

const RARE_TAG_RE = /<[^>]+>|〈[^〉]+〉|【[^】]+】|\[[^\]]+\]/;
const PROPER_OR_INFLECTION_RE =
  /(?:^|[（(）)\s])(?:人名|姓氏|牌名|商标)(?:$|[；;，,\s])|\([A-Za-z]+\)\s*人名|(?:的复数|复数形式|过去式|过去分词|现在分词)[）)]?$/;
const ENGLISH_NICHE_DOMAIN_RE =
  /^[（(](?:法律|医学|化学|物理|生物|植物|动物|矿物|数学|天文|音乐|体育|军事|宗教|航海|航空|船、飞机|建筑|计算机|电学|农业|财政|会计|语言学|语法|古|旧|俚|方|罕|贬|美|英|澳|苏格兰|英格兰|爱尔兰|美国[^）)]*|英国[^）)]*)[）)]/;
const ENGLISH_LONG_PAREN_RE = /[（(][^）)]{6,}[）)]/;

/**
 * Identify rare, slang, proper-noun, inflectional, or niche-domain glosses that should
 * not be tested as multi-select choices or distractors. Evaluated on the raw string
 * before tags like `<俚>` are stripped.
 */
export function isRareOrObscureMeaning(
  raw: string,
  subject: 'english' | 'wenyan' = 'english'
): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (RARE_TAG_RE.test(trimmed)) return true;
  if (PROPER_OR_INFLECTION_RE.test(trimmed)) return true;
  if (subject === 'english') {
    if (ENGLISH_NICHE_DOMAIN_RE.test(trimmed)) return true;
    if (ENGLISH_LONG_PAREN_RE.test(trimmed)) return true;
  }
  return false;
}

/**
 * Extract up to `maxCount` common, distinct, non-overlapping meanings for a word.
 * Restricts multi-select options to `coreMeanings` (never `extendedMeanings`), falling
 * back to `meanings.slice(0, 2)` only when `coreMeanings` is empty, and skips rare/obscure senses.
 */
export function extractDistinctMeanings(word: VocabWord, maxCount = 3): string[] {
  const candidates =
    word.coreMeanings.length > 0 ? word.coreMeanings : word.meanings.slice(0, 2);
  const kept: string[] = [];
  const keptNormalized = new Set<string>();
  const keptTokens: string[] = [];

  for (const raw of candidates) {
    if (!raw || isRareOrObscureMeaning(raw, word.subject)) continue;
    const single = extractSingleMeaning(raw);
    if (!single) continue;
    const lower = single.toLowerCase();
    if (keptNormalized.has(lower)) continue;

    const tokens = tokenizeMeaning(single);
    const overlaps =
      tokens.some((t) =>
        keptTokens.some((kt) => kt === t || kt.includes(t) || t.includes(kt))
      ) ||
      keptNormalized.has(lower);
    if (overlaps) continue;

    kept.push(single);
    keptNormalized.add(lower);
    for (const t of tokens) keptTokens.push(t);
    if (kept.length >= maxCount) break;
  }

  if (kept.length === 0) {
    const fallback = word.coreMeanings[0] || word.meanings[0] || '暂无释义';
    return [extractSingleMeaning(fallback) || fallback.trim() || '暂无释义'];
  }
  return kept;
}

function buildForbiddenTokenSet(word: VocabWord): Set<string> {
  const tokens = new Set<string>();
  const allSenses = [...word.meanings, ...(word.obscureMeanings ?? [])];
  for (const m of allSenses) {
    const single = extractSingleMeaning(m);
    if (single) tokens.add(single.toLowerCase());
    for (const p of tokenizeMeaning(m)) {
      tokens.add(p);
    }
  }
  return tokens;
}

function hasOverlapWithForbidden(candidate: string, forbidden: Set<string>): boolean {
  const lower = candidate.toLowerCase();
  if (forbidden.has(lower)) return true;
  for (const tok of forbidden) {
    if (tok.length >= 2 && (lower.includes(tok) || tok.includes(lower))) {
      return true;
    }
  }
  return false;
}

type GlossPos = 'adj' | 'adv' | 'prep' | 'interrog' | 'verb' | 'noun' | 'other';

const INTERROG_RE = /怎么|哪里|为什么|什么|为何|何尝|何以/;
const PREP_RE = /^(?:在|向|从|到|往|关于|超过|通过|随着|沿着|除了|为了|按照|根据)/;
const ADJ_GLOSS_RE = /的(?:$|[，,])/;
const ADV_GLOSS_RE = /地(?:$|[，,])/;
const CONCRETE_OR_ABSTRACT_NOUN_SUFFIX_RE =
  /(?:品|物|器|机|具|剂|药|学|论|家|师|员|者|人|方|室|馆|店|场|院|站|桥|路|门|报|刊|图|表|币|费|税|金|钱|餐|饭|菜|果|肉|水|酒|茶|衣|帽|鞋|车|船|架|桌|椅|床|词|句|文|语|音|色|声|光|电|性|度|率|感|权|制|会|团|队|军|部|科|业|界|力|心|精神|能力|制度|方法|方式|状态|现象|条件|环境|社会|国家|家庭|组织|机构|问题|结果|原因|目的|作用|意义|过程|关系|态度|意见|计划|历史|文化|自然|生活|工作)$/;
const VERB_GLOSS_START_RE =
  /^(?:使|让|令|把|被|表|授予|给予|取消|废除|废止|吸收|吸引|采取|采用|适应|调整|调节|校准|承认|允许|准许|放弃|遗弃|抛弃|拒绝|维持|保留|促进|推动|观察|察觉|陪伴|伴随|产生|引起|提供|解决|处理|改变|增加|减少|提高|降低|控制|管理|禁止|阻止|避免|防止|帮助|支持|反对|赞美|批评|鼓励|劝|说|讲|谈|问|答|读|写|看|听|想|记|忘|学|教|跑|走|跳|飞|游|停|留|来|去|进|出|回|到|离|开|始|完|胜|败|崇拜|爱慕|钦佩|宣布|宣告|介绍|影响|保护|建设|发现|发明|实现|发展)/;

const DOMAIN_RULES: [string, RegExp][] = [
  ['emotion', /爱|喜|欢|恶|恨|怒|恐|怕|惧|忧|愁|悲|哀|乐|怜|惜|怨|愧|羞|惊|慕|钦|佩|敬|崇|鄙|厌|烦|忍|慰|勉|励|焦|虑|快|感/],
  ['speech_cog', /说|言|语|辞|词|话|谈|讲|论|议|述|告|诉|问|答|诺|许|劝|谏|责|骂|讽|赞|誉|夸|欺|骗|明|察|知|识|懂|悟|思|想|念|谋|计|疑|信|认|证|考|查|学|教|示|表|显|称|宣/],
  ['action_ctrl', /弃|废|止|除|去|消|灭|禁|阻|拒|推|收|纳|取|得|持|握|执|守|保|存|留|放|置|设|立|建|造|作|制|治|理|管|控|调|整|改|变|修|补|破|坏|毁|损|伤|救|助|帮|扶|成|完|办|行|做|为|吸|引|采|纳|适|应/],
  ['movement', /走|跑|步|行|趋|奔|逃|追|逐|进|退|登|上|下|升|降|落|沉|浮|入|出|归|返|回|来|往|去|到|达|至|临|过|越|渡|乘|驾|移|动|迁|徙|转|绕|游|飞|漂|流|离|赴/],
  ['society_war', /兵|军|战|斗|争|伐|攻|守|胜|败|官|职|爵|位|封|赏|罚|罪|刑|狱|法|律|政|治|朝|廷|国|邦|民|众|族|邑|城|乡|市|礼|仪|盟|约|税|赋|财|产|费|价|权|势/],
  ['time_logic', /早|晚|朝|夕|晨|暮|昼|夜|年|岁|时|期|曾|常|恒|久|暂|忽|顿|渐|终|竟|遂|即|便|则|若|如|果|诚|实|虽|然|却|反|乃|固|本|原|初|始|末/],
  ['quality', /好|善|美|佳|良|优|劣|恶|丑|陋|真|假|虚|实|空|满|足|缺|乏|贫|富|贵|贱|尊|卑|强|弱|盛|衰|兴|亡|安|危|乱|清|明|暗|高|低|长|短|大|小|多|少|重|轻|新|旧|古|今|同|异|常|变|奇|怪|正|邪|急|缓|难|易|简|繁/]
];

const FUNCTION_CHARS = new Set(
  '的地得在有无人不非使让被把为于之而以与和或表同通大小多少上下中外前后出入事意成作可能自相互很极常分重长高一二三几半全着了过这那其所者们么'.split('')
);

function parsePosTokens(pos?: string): { hasNoun: boolean; hasVerb: boolean; hasAdj: boolean; hasAdv: boolean; hasPrep: boolean } {
  const lower = (pos ?? '').toLowerCase();
  return {
    hasNoun: /\bn\./.test(lower),
    hasVerb: /\bv[ti]?\./.test(lower),
    hasAdj: /\badj\./.test(lower),
    hasAdv: /\badv\./.test(lower),
    hasPrep: /\bprep\./.test(lower)
  };
}

function inferGlossPos(
  meaning: string,
  pos?: string,
  wordText?: string,
  subject?: 'english' | 'wenyan'
): GlossPos {
  if (INTERROG_RE.test(meaning)) return 'interrog';
  if (PREP_RE.test(meaning)) return 'prep';
  if (ADJ_GLOSS_RE.test(meaning)) return 'adj';
  if (ADV_GLOSS_RE.test(meaning)) return 'adv';

  const parsed = parsePosTokens(pos);
  const onlyNoun = parsed.hasNoun && !parsed.hasVerb && !parsed.hasAdj && !parsed.hasAdv;
  const onlyVerb = parsed.hasVerb && !parsed.hasNoun && !parsed.hasAdj && !parsed.hasAdv;
  const onlyAdj = parsed.hasAdj && !parsed.hasNoun && !parsed.hasVerb && !parsed.hasAdv;
  const onlyAdv = parsed.hasAdv && !parsed.hasNoun && !parsed.hasVerb && !parsed.hasAdj;
  const onlyPrep = parsed.hasPrep && !parsed.hasNoun && !parsed.hasVerb && !parsed.hasAdj;

  if (onlyAdj) return 'adj';
  if (onlyAdv) return 'adv';
  if (onlyPrep) return 'prep';
  if (onlyVerb) return 'verb';
  if (onlyNoun) return 'noun';

  if (VERB_GLOSS_START_RE.test(meaning)) return 'verb';
  if (CONCRETE_OR_ABSTRACT_NOUN_SUFFIX_RE.test(meaning)) return 'noun';

  if (subject !== 'wenyan' && wordText) {
    const w = wordText.toLowerCase();
    if (/ly$/.test(w)) return 'adv';
    if (/(?:tion|sion|ment|ness|ity|ism|ship|ance|ence|ery|ory)$/.test(w)) return 'noun';
    if (/(?:ful|less|ous|ive|able|ible|ical|ic|al)$/.test(w)) return 'adj';
    if (/(?:ize|ise|ify|ate)$/.test(w)) return 'verb';
  }

  if (parsed.hasVerb) return 'verb';
  if (parsed.hasNoun) return 'noun';
  if (parsed.hasAdj) return 'adj';
  return 'other';
}

function getSemanticDomains(meaning: string): Set<string> {
  const domains = new Set<string>();
  for (const [name, re] of DOMAIN_RULES) {
    if (re.test(meaning)) domains.add(name);
  }
  return domains;
}

function normalizeEnglishStem(rawWord: string): string {
  const clean = rawWord.toLowerCase().replace(/[^a-z]/g, '');
  if (clean.length <= 3) return clean;
  return clean.replace(
    /(?:ation|tion|sion|ment|ness|ity|able|ible|ive|ous|ful|less|ance|ence|ant|ent|ing|ied|ies|ed|es|er|or|ly|al|ic|s|e|y)$/,
    ''
  );
}

function isSameEnglishWordFamily(a: string, b: string): boolean {
  const ca = a.toLowerCase().replace(/[^a-z]/g, '');
  const cb = b.toLowerCase().replace(/[^a-z]/g, '');
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  const sa = normalizeEnglishStem(ca);
  const sb = normalizeEnglishStem(cb);
  if (sa.length >= 4 && sb.length >= 4 && sa === sb) return true;
  // Prefix containment for close inflections (e.g. abandon / abandoned)
  const shorter = ca.length <= cb.length ? ca : cb;
  const longer = ca.length <= cb.length ? cb : ca;
  if (shorter.length >= 5 && longer.startsWith(shorter) && longer.length - shorter.length <= 4) {
    return true;
  }
  return false;
}

function computeWordConfusability(target: string, candidate: string): number {
  const a = target.toLowerCase().replace(/[^a-z]/g, '');
  const b = candidate.toLowerCase().replace(/[^a-z]/g, '');
  if (a.length < 3 || b.length < 3) return 0;

  let score = 0;
  let prefixLen = 0;
  const maxPrefix = Math.min(a.length, b.length);
  while (prefixLen < maxPrefix && a[prefixLen] === b[prefixLen]) {
    prefixLen += 1;
  }
  if (prefixLen >= 3) score += 24;
  else if (prefixLen === 2) score += 14;

  let suffixLen = 0;
  while (suffixLen < maxPrefix && a[a.length - 1 - suffixLen] === b[b.length - 1 - suffixLen]) {
    suffixLen += 1;
  }
  if (suffixLen >= 3) score += 10;

  if (Math.abs(a.length - b.length) <= 2) {
    const bigramsA = new Set<string>();
    const bigramsB = new Set<string>();
    for (let i = 0; i < a.length - 1; i += 1) bigramsA.add(a.slice(i, i + 2));
    for (let i = 0; i < b.length - 1; i += 1) bigramsB.add(b.slice(i, i + 2));
    let inter = 0;
    for (const bg of bigramsA) {
      if (bigramsB.has(bg)) inter += 1;
    }
    const union = bigramsA.size + bigramsB.size - inter;
    const jaccard = union > 0 ? inter / union : 0;
    if (jaccard >= 0.32) score += 16;
  }

  return score;
}

function extractContentChars(text: string): Set<string> {
  const chars = new Set<string>();
  for (const ch of text) {
    if (/[\u4e00-\u9fff]/.test(ch) && !FUNCTION_CHARS.has(ch)) {
      chars.add(ch);
    }
  }
  return chars;
}

function sharesContentChar(candidate: string, targetChars: Set<string>): boolean {
  for (const ch of candidate) {
    if (targetChars.has(ch)) return true;
  }
  return false;
}

function normalizeDistractorEntry(item: QaDistractorInput): QaDistractorEntry | null {
  if (typeof item === 'string') {
    return item ? { word: '', meaning: item } : null;
  }
  if (!item || !item.meaning) return null;
  return item;
}

/**
 * Build single-select (1 meaning -> 4 options) or multi-select (2 meanings -> 4 options,
 * 3 meanings -> 5 options) Q&A choices:
 * - Selects plausible wrong options matching POS, gloss structure, semantic field, and
 *   orthographic confusability (so choices aren't trivial giveaways)
 * - Blocks synonym/polysemy overlap, same-root English cognates, and shared content-char traps
 * - Guarantees at least 2 real distractors even on 3-sense words
 */
export function buildQaOptions(
  word: VocabWord,
  distractorPool: QaDistractorInput[],
  randomFn: () => number = Math.random
): QaQuestion {
  const correctAnswers = extractDistinctMeanings(word, 3);
  const multiSelect = correctAnswers.length > 1;
  const distractorCount = correctAnswers.length <= 1 ? 3 : 2;

  const forbidden = buildForbiddenTokenSet(word);
  const targetContentChars = new Set<string>();
  const targetPosSet = new Set<GlossPos>();
  const targetDomains = new Set<string>();
  let commaPairedCount = 0;

  for (const ans of correctAnswers) {
    forbidden.add(ans.toLowerCase());
    for (const ch of extractContentChars(ans)) {
      targetContentChars.add(ch);
    }
    const inferred = inferGlossPos(ans, word.pos, word.word, word.subject);
    if (inferred !== 'other') targetPosSet.add(inferred);
    for (const d of getSemanticDomains(ans)) {
      targetDomains.add(d);
    }
    if (/[，,]/.test(ans)) commaPairedCount += 1;
  }
  const targetPrefersCommaPair = commaPairedCount >= Math.ceil(correctAnswers.length / 2);

  const targetLen =
    correctAnswers.reduce((sum, ans) => sum + ans.length, 0) / Math.max(1, correctAnswers.length);
  const seenNormalized = new Set<string>(correctAnswers.map((a) => a.toLowerCase()));
  const scoredCandidates: { text: string; score: number; tie: number }[] = [];

  for (let idx = 0; idx < distractorPool.length; idx += 1) {
    const entry = normalizeDistractorEntry(distractorPool[idx]);
    if (!entry) continue;
    const raw = entry.meaning;
    if (!raw || isRareOrObscureMeaning(raw, word.subject)) continue;
    if (word.subject !== 'wenyan' && entry.word && isSameEnglishWordFamily(word.word, entry.word)) {
      continue;
    }

    const single = extractSingleMeaning(raw);
    if (!single || single.length < 2 || single.length > 26) continue;
    const lower = single.toLowerCase();
    if (seenNormalized.has(lower)) continue;
    if (hasOverlapWithForbidden(single, forbidden)) continue;
    if (sharesContentChar(single, targetContentChars)) continue;

    seenNormalized.add(lower);

    let score = 0;
    const candPos = inferGlossPos(single, entry.pos, entry.word, word.subject);
    if ((candPos === 'interrog' || candPos === 'prep') && !targetPosSet.has(candPos)) {
      score -= 30;
    } else if (targetPosSet.size > 0 && candPos !== 'other') {
      if (targetPosSet.has(candPos)) {
        score += 40;
      } else {
        score -= 25;
      }
    }

    if (targetDomains.size > 0) {
      const candDomains = getSemanticDomains(single);
      let matchedDomain = false;
      for (const d of candDomains) {
        if (targetDomains.has(d)) {
          matchedDomain = true;
          break;
        }
      }
      if (matchedDomain) score += 28;
    }

    if (word.subject !== 'wenyan' && entry.word) {
      score += computeWordConfusability(word.word, entry.word);
    }

    const candHasComma = /[，,]/.test(single);
    if (candHasComma === targetPrefersCommaPair) {
      score += 10;
    }

    const lenDiff = Math.abs(single.length - targetLen);
    score += Math.max(0, 10 - lenDiff * 2.5);

    scoredCandidates.push({
      text: single,
      score,
      tie: randomFn()
    });
  }

  // Fallback pass without strict content-character filter if small pool left too few candidates
  if (scoredCandidates.length < distractorCount) {
    for (let idx = 0; idx < distractorPool.length; idx += 1) {
      const entry = normalizeDistractorEntry(distractorPool[idx]);
      if (!entry) continue;
      if (!entry.meaning || isRareOrObscureMeaning(entry.meaning, word.subject)) continue;
      const single = extractSingleMeaning(entry.meaning);
      if (!single || single.length < 2 || single.length > 26) continue;
      const lower = single.toLowerCase();
      if (seenNormalized.has(lower) || hasOverlapWithForbidden(single, forbidden)) continue;
      seenNormalized.add(lower);
      scoredCandidates.push({ text: single, score: -10, tie: randomFn() });
    }
  }

  scoredCandidates.sort((a, b) => b.score - a.score || a.tie - b.tie);
  const bestScore = scoredCandidates[0]?.score ?? 0;
  const topTier = scoredCandidates.filter((c, i) => i < 12 && bestScore - c.score <= 20);
  const candidatePool = topTier.length >= distractorCount ? topTier : scoredCandidates.slice(0, 12);

  // Sample non-overlapping distractors from top plausible tier
  const shuffledTop = candidatePool.slice();
  for (let i = shuffledTop.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [shuffledTop[i], shuffledTop[j]] = [shuffledTop[j], shuffledTop[i]];
  }

  const distractors: string[] = [];
  const chosenDistractorTokens: string[] = [];
  for (const cand of shuffledTop) {
    if (distractors.length >= distractorCount) break;
    const tokens = tokenizeMeaning(cand.text);
    const overlapsChosen = tokens.some((t) =>
      chosenDistractorTokens.some((ct) => ct === t || ct.includes(t) || t.includes(ct))
    );
    if (overlapsChosen) continue;
    distractors.push(cand.text);
    for (const t of tokens) chosenDistractorTokens.push(t);
  }

  // Fill from remaining sorted candidates if overlap skip left fewer than distractorCount
  if (distractors.length < distractorCount) {
    for (const cand of scoredCandidates) {
      if (distractors.length >= distractorCount) break;
      if (!distractors.includes(cand.text)) {
        distractors.push(cand.text);
      }
    }
  }

  for (const fallback of FALLBACK_DISTRACTORS) {
    if (distractors.length >= distractorCount) break;
    const lower = fallback.toLowerCase();
    if (!seenNormalized.has(lower) && !hasOverlapWithForbidden(fallback, forbidden)) {
      seenNormalized.add(lower);
      distractors.push(fallback);
    }
  }

  const options = [...correctAnswers, ...distractors.slice(0, distractorCount)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  const answerSet = new Set(correctAnswers);
  const correctIndices: number[] = [];
  for (let i = 0; i < options.length; i += 1) {
    if (answerSet.has(options[i])) {
      correctIndices.push(i);
    }
  }

  return {
    options,
    correctIndices,
    correctAnswers,
    multiSelect
  };
}

/**
 * Calibrate SRS rating from single/multi-select retrieval accuracy and response latency:
 * - Give-up -> 1 (不认识, re-queued)
 * - Any wrong selection or zero hits -> 1 (不认识, re-queued)
 * - Partial multi-select (0 wrong, missed >=1):
 *   - Severe miss (<50% hit) -> 1 (不认识, re-queued)
 *   - Partial recall (>=50% hit) -> 2 (模糊, shorter interval without full reset)
 * - Full match:
 *   - Slow (>11s multi / >7s single) -> 2 (模糊)
 *   - Fast review (<=4.5s multi / <=2.8s single) -> 4 (很熟)
 *   - Normal correct or fast new word -> 3 (认识; new words stay <=3 for 1d confirmation)
 */
export function evaluateQaOutcome(params: {
  selectedIndices: number[];
  correctIndices: number[];
  gaveUp: boolean;
  elapsedSec: number;
  isReview: boolean;
  multiSelect: boolean;
}): QaOutcome {
  const { selectedIndices, correctIndices, gaveUp, elapsedSec, isReview, multiSelect } = params;
  const correctSet = new Set(correctIndices);
  const pickedSet = new Set(selectedIndices);

  let hitCount = 0;
  let wrongCount = 0;
  for (const idx of pickedSet) {
    if (correctSet.has(idx)) hitCount += 1;
    else wrongCount += 1;
  }
  const missedCount = Math.max(0, correctSet.size - hitCount);

  if (gaveUp) {
    return {
      rating: 1,
      verdictLabel: '已跳过 · 本轮稍后重测',
      hitCount: 0,
      missedCount: correctSet.size,
      wrongCount: 0,
      outcomeKind: 'wrong'
    };
  }

  if (wrongCount > 0 || hitCount === 0) {
    const verdictLabel = !multiSelect
      ? '答错 · 本轮稍后重测'
      : hitCount > 0
        ? `误选 ${wrongCount} 项 · 本轮稍后重测`
        : '选错 · 本轮稍后重测';
    return {
      rating: 1,
      verdictLabel,
      hitCount,
      missedCount,
      wrongCount,
      outcomeKind: 'wrong'
    };
  }

  if (multiSelect && missedCount > 0) {
    if (hitCount * 2 < correctSet.size) {
      return {
        rating: 1,
        verdictLabel: `漏选 ${missedCount} 项 · 本轮稍后重测`,
        hitCount,
        missedCount,
        wrongCount,
        outcomeKind: 'wrong'
      };
    }
    return {
      rating: 2,
      verdictLabel: `漏选 ${missedCount} 项 · 提前巩固`,
      hitCount,
      missedCount,
      wrongCount,
      outcomeKind: 'partial'
    };
  }

  const slowThreshold = multiSelect ? 11 : 7;
  const fastThreshold = multiSelect ? 4.5 : 2.8;

  if (elapsedSec > slowThreshold) {
    return {
      rating: 2,
      verdictLabel: multiSelect ? '全对 · 偏慢，提前巩固' : '答对 · 偏慢，提前巩固',
      hitCount,
      missedCount: 0,
      wrongCount: 0,
      outcomeKind: 'perfect'
    };
  }

  if (isReview && elapsedSec <= fastThreshold) {
    return {
      rating: 4,
      verdictLabel: multiSelect ? '全对 · 记忆牢固' : '秒答 · 记忆牢固',
      hitCount,
      missedCount: 0,
      wrongCount: 0,
      outcomeKind: 'perfect'
    };
  }

  return {
    rating: 3,
    verdictLabel: multiSelect ? '全对' : '答对',
    hitCount,
    missedCount: 0,
    wrongCount: 0,
    outcomeKind: 'perfect'
  };
}
