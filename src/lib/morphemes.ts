export interface MorphemePart {
  text: string;
  kind: 'prefix' | 'root' | 'suffix' | 'stem';
  meaning: string;
}

export interface MorphemeAnalysis {
  word: string;
  parts: MorphemePart[];
  hasMatch: boolean;
}

// Ordered longest-first inside each group so greedier accurate morphemes match before short ones
const PREFIXES: ReadonlyArray<readonly [string, string]> = [
  ['inter', '在…之间，相互'],
  ['trans', '跨越，转移'],
  ['super', '超级，在…之上'],
  ['multi', '多，多种'],
  ['under', '在…之下，不足'],
  ['micro', '微小'],
  ['macro', '宏观，大'],
  ['anti', '反对，抵抗'],
  ['auto', '自动，自身'],
  ['over', '过度，在…之上'],
  ['semi', '半'],
  ['tele', '远程，远距离'],
  ['sub', '在…下，次'],
  ['pre', '预先，在…前'],
  ['pro', '向前，支持'],
  ['post', '在…之后'],
  ['dis', '不，否定，分开'],
  ['mis', '错误，不当'],
  ['non', '非，不'],
  ['out', '超出，向外'],
  ['bio', '生命，生物'],
  ['geo', '地球，地理'],
  ['com', '共同，一起'],
  ['con', '共同，一起'],
  ['co', '共同，一起'],
  ['de', '去除，向下，否定'],
  ['ex', '向外，前任'],
  ['im', '不，向内'],
  ['in', '不，向内'],
  ['re', '再，重新，回'],
  ['un', '不，相反']
];

const SUFFIXES: ReadonlyArray<readonly [string, string]> = [
  ['ation', '行为/状态（名词）'],
  ['ition', '行为/状态（名词）'],
  ['ization', '…化（名词）'],
  ['ising', '正在…化'],
  ['izing', '正在…化'],
  ['ment', '结果/状态（名词）'],
  ['ness', '性质/状态（名词）'],
  ['able', '能够…的（形容词）'],
  ['ible', '能够…的（形容词）'],
  ['tion', '行为/状态（名词）'],
  ['sion', '行为/状态（名词）'],
  ['ship', '关系/身份（名词）'],
  ['hood', '时期/状态（名词）'],
  ['ward', '朝…方向'],
  ['wise', '以…方式'],
  ['less', '无…的（形容词）'],
  ['ious', '具有…的（形容词）'],
  ['ous', '充满…的（形容词）'],
  ['ive', '具有…倾向的（形容词）'],
  ['ity', '性质/程度（名词）'],
  ['ize', '使…化（动词）'],
  ['ise', '使…化（动词）'],
  ['ify', '使成为（动词）'],
  ['ful', '充满…的（形容词）'],
  ['ist', '从事…的人'],
  ['ism', '主义/现象'],
  ['ate', '使…（动词/形容词）'],
  ['al', '…的（形容词/名词）'],
  ['er', '…的人/物'],
  ['or', '…的人/物'],
  ['ty', '性质/状态（名词）'],
  ['ly', '…地（副词）']
];

const ROOTS: ReadonlyArray<readonly [string, string]> = [
  ['script', '写，记录'],
  ['struct', '建造，结构'],
  ['press', '压，按'],
  ['tract', '拉，引'],
  ['spect', '看，观察'],
  ['graph', '写，画，图'],
  ['scrib', '写'],
  ['gress', '步，走'],
  ['meter', '测量'],
  ['morph', '形状，形态'],
  ['chron', '时间'],
  ['hydro', '水'],
  ['photo', '光'],
  ['therm', '热'],
  ['junct', '连接'],
  ['fract', '破，碎'],
  ['sequ', '跟随'],
  ['secut', '跟随'],
  ['string', '拉紧'],
  ['strict', '拉紧，约束'],
  ['termin', '界限，结束'],
  ['solut', '解开，解决'],
  ['simil', '相似'],
  ['simul', '相似，同时'],
  ['volut', '卷，转'],
  ['forest', '森林'],
  ['nation', '国家，民族'],
  ['port', '运送，携带'],
  ['dict', '说，言'],
  ['duct', '引导'],
  ['spic', '看'],
  ['spec', '看，种类'],
  ['miss', '送，发'],
  ['ject', '投，掷'],
  ['pens', '悬挂，衡量'],
  ['pend', '悬挂，支付'],
  ['vert', '转，变'],
  ['vers', '转，变'],
  ['grad', '步，级'],
  ['cept', '拿，取'],
  ['fect', '做，制造'],
  ['vent', '来'],
  ['cess', '走，让步'],
  ['curs', '跑，流'],
  ['gram', '写，图'],
  ['logy', '学科，研究'],
  ['path', '感受，疾病'],
  ['puls', '推，驱动'],
  ['rupt', '破，断'],
  ['sent', '感觉'],
  ['sens', '感觉'],
  ['serv', '服务，保持'],
  ['sign', '标记，符号'],
  ['sist', '站立'],
  ['stat', '站立，状态'],
  ['tend', '伸展'],
  ['tens', '伸展，拉紧'],
  ['tain', '保持，拿'],
  ['phon', '声音'],
  ['phil', '爱，喜欢'],
  ['cred', '相信'],
  ['form', '形状，形成'],
  ['fort', '强壮，力量'],
  ['frag', '碎，断'],
  ['lect', '选，读'],
  ['magn', '大'],
  ['medi', '中间'],
  ['metr', '测量'],
  ['plen', '满'],
  ['poli', '城市，政治'],
  ['popul', '人民，大众'],
  ['prim', '第一，首要'],
  ['priv', '私人'],
  ['prob', '测试，证明'],
  ['rect', '直，正'],
  ['sacr', '神圣'],
  ['sect', '切，割'],
  ['solv', '解开，解决'],
  ['spir', '呼吸，精神'],
  ['tact', '接触'],
  ['tang', '接触'],
  ['temp', '时间，调节'],
  ['terr', '土地，地球'],
  ['test', '测试，证明'],
  ['text', '编织，文本'],
  ['tort', '扭转'],
  ['trib', '给予，归因'],
  ['trud', '推，挤'],
  ['trus', '推，挤'],
  ['turb', '搅动，混乱'],
  ['vari', '变化'],
  ['vest', '穿，衣'],
  ['vict', '胜，征服'],
  ['vinc', '胜，征服'],
  ['volv', '卷，转'],
  ['act', '行动，做'],
  ['aud', '听'],
  ['cap', '拿，头'],
  ['ced', '走，让'],
  ['cip', '拿，取'],
  ['cur', '跑，关心'],
  ['duc', '引导'],
  ['equ', '相等'],
  ['fac', '做'],
  ['fer', '带，运'],
  ['fic', '做'],
  ['fin', '结束，界限'],
  ['flu', '流动'],
  ['gen', '产生，种族'],
  ['jud', '判断'],
  ['leg', '法律，读'],
  ['loc', '地方'],
  ['log', '说，逻辑'],
  ['luc', '光，亮'],
  ['lum', '光，亮'],
  ['man', '手'],
  ['mem', '记忆'],
  ['min', '小，少'],
  ['mit', '送，发'],
  ['mob', '动'],
  ['mot', '动'],
  ['mov', '动'],
  ['mut', '变化'],
  ['nat', '出生，自然'],
  ['nom', '名字，规律'],
  ['nov', '新'],
  ['nym', '名字'],
  ['ord', '秩序'],
  ['ped', '脚，儿童'],
  ['pel', '推'],
  ['pod', '脚'],
  ['pon', '放，置'],
  ['pos', '放，置'],
  ['reg', '统治，规则'],
  ['rog', '问，要求'],
  ['san', '健康'],
  ['sat', '满足'],
  ['sci', '知道，科学'],
  ['sol', '单独，太阳'],
  ['son', '声音'],
  ['sum', '总计，取'],
  ['ten', '保持'],
  ['urb', '城市'],
  ['vac', '空'],
  ['val', '价值，强'],
  ['ven', '来'],
  ['ver', '真实'],
  ['via', '路'],
  ['vid', '看'],
  ['vis', '看'],
  ['vit', '生命'],
  ['viv', '活'],
  ['voc', '声音，喊'],
  ['vok', '声音，喊']
];

/**
 * Pure 100% offline morpheme breakdown for English vocabulary cards.
 * Only activates on genuine morphological matches to avoid bogus splits on short/simple words.
 */
export function analyzeWordMorphemes(rawWord: string): MorphemeAnalysis {
  const clean = String(rawWord || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');

  if (clean.length < 5) {
    return { word: clean, parts: [], hasMatch: false };
  }

  let rem = clean;
  let matchedPrefix: MorphemePart | null = null;
  let matchedSuffix: MorphemePart | null = null;

  // 1. Match prefix (leave >= 3 chars for root/stem)
  for (const [p, meaning] of PREFIXES) {
    if (rem.startsWith(p) && rem.length - p.length >= 3) {
      matchedPrefix = { text: `${p}-`, kind: 'prefix', meaning };
      rem = rem.slice(p.length);
      break;
    }
  }

  // 2. Match suffix (leave >= 3 chars for root/stem)
  for (const [s, meaning] of SUFFIXES) {
    if (rem.endsWith(s) && rem.length - s.length >= 3) {
      matchedSuffix = { text: `-${s}`, kind: 'suffix', meaning };
      rem = rem.slice(0, rem.length - s.length);
      break;
    }
  }

  // 3. Check root match on remaining core
  let corePart: MorphemePart | null = null;
  for (const [r, meaning] of ROOTS) {
    if (rem === r) {
      corePart = { text: r, kind: 'root', meaning };
      break;
    }
  }

  // Special common double-suffix pass (e.g., deforestation -> de- + forest + -ation)
  if (!corePart && matchedSuffix) {
    for (const [s2, m2] of SUFFIXES) {
      if (rem.endsWith(s2) && rem.length - s2.length >= 3) {
        const inner = rem.slice(0, rem.length - s2.length);
        const innerRoot = ROOTS.find(([r]) => inner === r);
        if (innerRoot) {
          return {
            word: clean,
            parts: [
              ...(matchedPrefix ? [matchedPrefix] : []),
              { text: innerRoot[0], kind: 'root', meaning: innerRoot[1] },
              { text: `-${s2}`, kind: 'suffix', meaning: m2 },
              matchedSuffix
            ],
            hasMatch: true
          };
        }
      }
    }
  }

  // Require either a confirmed root OR both a prefix and suffix so simple words like "apple" stay untouched
  const isStrongMatch = Boolean(corePart) || Boolean(matchedPrefix && matchedSuffix);
  if (!isStrongMatch) {
    return { word: clean, parts: [], hasMatch: false };
  }

  const parts: MorphemePart[] = [];
  if (matchedPrefix) parts.push(matchedPrefix);
  parts.push(
    corePart ?? {
      text: rem,
      kind: 'stem',
      meaning: '词干'
    }
  );
  if (matchedSuffix) parts.push(matchedSuffix);

  return { word: clean, parts, hasMatch: true };
}
