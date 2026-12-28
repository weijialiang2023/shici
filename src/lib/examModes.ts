import { db, type ShiciDatabase } from '../db/database';
import type {
  BookMeta,
  ExamModeDefinition,
  ExamPackItem,
  SearchTuple,
  Subject,
  VocabWord
} from '../types/vocab';

const CACHE_META_KEY = 'examPacksCache_v1';

let packMemCache: Record<string, ExamPackItem[]> | null = null;
let packLoadPromise: Promise<Record<string, ExamPackItem[]>> | null = null;

function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relPath.replace(/^\.?\//, '');
  return `${normalizedBase}${cleanRel}`;
}

export const DEFAULT_EXAM_MODE: ExamModeDefinition = {
  id: 'all',
  label: '综合',
  kind: 'all'
};

export function getExamModesForBook(book: BookMeta): ExamModeDefinition[] {
  switch (book.id) {
    case 'gaokao':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'cloze',
          label: '完形填空',
          kind: 'priority',
          priorityListKey: 'gaokao_cloze',
          useSecondaryBoost: true,
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'reading',
          label: '阅读理解',
          kind: 'priority',
          priorityListKey: 'gaokao_reading',
          useSecondaryBoost: true,
          posHints: ['v.', 'n.', 'adj.']
        },
        {
          id: 'writing',
          label: '作文词组句型',
          kind: 'expression',
          packKey: 'gaokao_writing'
        }
      ];

    case 'zhongkao':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'cloze',
          label: '完形填空',
          kind: 'priority',
          priorityListKey: 'zhongkao_cloze',
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'grammar_fill',
          label: '语法填空',
          kind: 'priority',
          priorityListKey: 'zhongkao_grammar',
          posHints: ['adj.', 'adv.', 'v.', 'pron.', 'prep.']
        },
        {
          id: 'writing',
          label: '作文词组句型',
          kind: 'expression',
          packKey: 'zhongkao_writing'
        }
      ];

    case 'curated':
    case 'wenyan':
    case 'zhongkao_wenyan':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'translation',
          label: '文言翻译',
          kind: 'priority',
          priorityListKey: 'wenyan_translation',
          grammarFilter: 'huoyong'
        },
        {
          id: 'tongjia',
          label: '通假与多音',
          kind: 'priority',
          priorityListKey: 'wenyan_tongjia',
          grammarFilter: 'tongjia'
        },
        {
          id: 'quote_writing',
          label: '作文名句',
          kind: 'expression',
          packKey: 'wenyan_quotes'
        }
      ];

    case 'cambridge_pet':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'reading_cloze',
          label: '阅读完形',
          kind: 'priority',
          priorityListKey: 'cambridge_pet_reading',
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'listening',
          label: '听力场景',
          kind: 'priority',
          priorityListKey: 'cambridge_pet_listening',
          posHints: ['n.', 'v.']
        },
        {
          id: 'writing_speaking',
          label: '写作口语',
          kind: 'expression',
          packKey: 'cambridge_pet_writing'
        }
      ];

    case 'cambridge_ielts':
    case 'ielts':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'reading',
          label: '阅读同义替换',
          kind: 'priority',
          priorityListKey: 'academic_reading_synonyms',
          posHints: ['v.', 'adj.', 'n.']
        },
        {
          id: 'listening',
          label: '听力考点',
          kind: 'priority',
          priorityListKey: 'ielts_listening',
          posHints: ['n.', 'v.', 'adj.']
        },
        {
          id: 'writing',
          label: '大作文表达',
          kind: 'expression',
          packKey: 'ielts_writing'
        }
      ];

    case 'toefl':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'reading',
          label: '阅读学术词',
          kind: 'priority',
          priorityListKey: 'academic_reading_synonyms',
          posHints: ['v.', 'adj.', 'n.']
        },
        {
          id: 'listening',
          label: '听力讲座',
          kind: 'priority',
          priorityListKey: 'toefl_listening',
          posHints: ['n.', 'v.', 'adj.']
        },
        {
          id: 'writing',
          label: '写作口语',
          kind: 'expression',
          packKey: 'toefl_writing'
        }
      ];

    case 'cet4':
    case 'cet6':
      return [
        DEFAULT_EXAM_MODE,
        {
          id: 'reading',
          label: '阅读选词',
          kind: 'priority',
          priorityListKey: 'academic_reading_synonyms',
          posHints: ['v.', 'adj.', 'adv.', 'n.']
        },
        {
          id: 'translation',
          label: '汉译英高频',
          kind: 'priority',
          priorityListKey: 'cet_translation',
          posHints: ['n.', 'v.', 'adj.']
        },
        {
          id: 'writing',
          label: '作文句型',
          kind: 'expression',
          packKey: 'cet_writing'
        }
      ];

    default:
      return [DEFAULT_EXAM_MODE];
  }
}


let priorityListsCache: Record<string, readonly string[]> | null = null;

/**
 * Dynamically loads the heavy priority word-list chunk only when a user
 * selects a question-type priority mode (keeping initial bundle lean).
 */
export async function hydrateExamModePriority(
  mode: ExamModeDefinition
): Promise<ExamModeDefinition> {
  if (mode.kind !== 'priority') return mode;
  if (mode.priorityWords && mode.priorityWords.length > 0) return mode;
  if (!mode.priorityListKey) return mode;
  if (!priorityListsCache) {
    const mod = await import('./examPriorityWords');
    priorityListsCache = mod.EXAM_PRIORITY_LISTS;
  }
  const words = priorityListsCache[mode.priorityListKey];
  return {
    ...mode,
    priorityWords: words ? [...words] : []
  };
}

export function resolveExamMode(book: BookMeta, modeId?: string): ExamModeDefinition {
  const modes = getExamModesForBook(book);
  if (!modeId) return modes[0] ?? DEFAULT_EXAM_MODE;
  return modes.find((m) => m.id === modeId) ?? modes[0] ?? DEFAULT_EXAM_MODE;
}

export async function loadAllExamPacks(
  database: ShiciDatabase = db
): Promise<Record<string, ExamPackItem[]>> {
  if (packMemCache) return packMemCache;
  if (packLoadPromise) return packLoadPromise;

  packLoadPromise = (async () => {
    try {
      const cached = await database.appMeta.get(CACHE_META_KEY);
      if (cached?.value && typeof cached.value === 'object') {
        const map = cached.value as Record<string, ExamPackItem[]>;
        if (Object.keys(map).length > 0) {
          packMemCache = map;
          return map;
        }
      }
    } catch {
      // ignore cache failure
    }

    try {
      const res = await fetch(assetUrl('data/exam-packs.json'));
      if (!res.ok) return {};
      const data = (await res.json()) as Record<string, ExamPackItem[]>;
      if (data && typeof data === 'object') {
        packMemCache = data;
        try {
          await database.appMeta.put({ key: CACHE_META_KEY, value: data });
        } catch {
          // non-fatal
        }
        return data;
      }
      return {};
    } catch {
      return {};
    } finally {
      packLoadPromise = null;
    }
  })();

  return packLoadPromise;
}

export function convertPackItemToVocabWord(item: ExamPackItem, subject: Subject): VocabWord {
  return {
    id: item.id,
    word: item.expression,
    subject,
    ipa: '',
    pos: item.usageTag,
    meanings: [item.meaning],
    coreMeanings: [item.meaning],
    extendedMeanings: [],
    unit: 1,
    example: item.example,
    translation: item.translation,
    collocations: item.collocations ?? [],
    family: '',
    tip: item.upgradeTip ?? '',
    level: 2,
    category: 'expression',
    grammarTags: item.usageTag ? [item.usageTag] : undefined
  };
}

export async function loadExamExpressionPack(
  packKey: string,
  subject: Subject,
  database: ShiciDatabase = db
): Promise<VocabWord[]> {
  const packs = await loadAllExamPacks(database);
  const items = packs[packKey] ?? [];
  return items.map((item) => convertPackItemToVocabWord(item, subject));
}

function buildPriorityLookup(list?: string[]): Map<string, number> {
  const map = new Map<string, number>();
  if (!list) return map;
  for (let i = 0; i < list.length; i += 1) {
    const key = list[i].toLowerCase().trim();
    if (!map.has(key)) map.set(key, i);
  }
  return map;
}

function scoreVocabWord(
  w: VocabWord,
  mode: ExamModeDefinition,
  priorityLookup: Map<string, number>,
  secondarySet?: Set<string>
): number {
  const normalized = w.word.toLowerCase().trim();
  let score = 0;

  const listRank = priorityLookup.get(normalized);
  if (listRank !== undefined) {
    // High base priority + slight preference for earlier curated order
    score += 120 - Math.min(20, listRank / 60);
  }

  if (mode.useSecondaryBoost && secondarySet?.has(normalized)) {
    score += 45;
  }

  if (w.subject === 'wenyan') {
    const tags = w.grammarTags ?? [];
    if (mode.grammarFilter === 'tongjia') {
      if (tags.includes('通假字')) score += 60;
      if (w.ipa.includes('/')) score += 45;
      if (tags.includes('古今异义')) score += 20;
    } else if (mode.grammarFilter === 'huoyong') {
      if (tags.includes('词类活用')) score += 40;
      if (tags.includes('一词多义')) score += 30;
      if (tags.includes('古今异义')) score += 25;
    }
    if (w.meanings.length >= 3) score += 8;
  } else {
    if (mode.posHints && mode.posHints.some((hint) => w.pos.toLowerCase().includes(hint))) {
      score += 15;
    }
    if (w.collocations.length > 0) score += 8;
    if (w.level >= 2) score += 5;
  }

  return score;
}

export function rankBookWordsForExamMode(
  words: VocabWord[],
  mode: ExamModeDefinition,
  secondarySet?: Set<string>
): VocabWord[] {
  if (mode.kind !== 'priority') return words.slice();
  const priorityLookup = buildPriorityLookup(mode.priorityWords);
  return words
    .map((word, originalIndex) => ({
      word,
      originalIndex,
      score: scoreVocabWord(word, mode, priorityLookup, secondarySet)
    }))
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex)
    .map((entry) => entry.word);
}

/**
 * Fast search-index pre-ranking so App.tsx only needs to load unit shards
 * that actually contain top exam-mode words rather than scanning every shard.
 */
export function getPriorityCandidateTuples(
  searchIndex: SearchTuple[],
  mode: ExamModeDefinition,
  secondarySet?: Set<string>
): SearchTuple[] {
  if (mode.kind !== 'priority') return searchIndex.slice();
  const priorityLookup = buildPriorityLookup(mode.priorityWords);

  return searchIndex
    .map((tuple, originalIndex) => {
      const normalized = tuple[1].toLowerCase().trim();
      const ipa = tuple[2] ?? '';
      const meaning = tuple[3] ?? '';
      let score = 0;

      const listRank = priorityLookup.get(normalized);
      if (listRank !== undefined) {
        score += 120 - Math.min(20, listRank / 60);
      }
      if (mode.useSecondaryBoost && secondarySet?.has(normalized)) {
        score += 45;
      }
      if (mode.grammarFilter === 'tongjia') {
        if (ipa.includes('/')) score += 50;
        if (meaning.includes('同“') || meaning.includes('通“')) score += 45;
      }
      return { tuple, originalIndex, score };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex)
    .map((item) => item.tuple);
}
