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

// Curated exam-question high-frequency word lists (never bloated with unrelated filler)
const GAOKAO_CLOZE_WORDS = [
  'abandon', 'absorb', 'abstract', 'absurd', 'accompany', 'accomplish', 'account', 'accumulate',
  'accuse', 'acknowledge', 'acquire', 'adapt', 'adjust', 'admire', 'admit', 'adopt', 'advance',
  'advantage', 'advocate', 'affect', 'afford', 'agenda', 'altogether', 'amaze', 'ambiguous',
  'ambitious', 'amuse', 'annoy', 'anticipate', 'anxious', 'apparent', 'appeal', 'appreciate',
  'approach', 'appropriate', 'approve', 'arise', 'arouse', 'arrange', 'ashamed', 'assign',
  'assist', 'associate', 'assume', 'assure', 'astonish', 'attach', 'attempt', 'attend', 'attract',
  'available', 'avoid', 'award', 'aware', 'awful', 'awkward', 'balance', 'ban', 'barely', 'bargain',
  'bear', 'behave', 'beneficial', 'blame', 'bless', 'blind', 'blossom', 'boast', 'bond', 'bother',
  'brave', 'brief', 'brilliant', 'burden', 'burst', 'bury', 'calm', 'cancel', 'candidate', 'capable',
  'careless', 'casual', 'cautious', 'cease', 'challenge', 'chance', 'charge', 'cheat', 'cheer',
  'cherish', 'circumstance', 'claim', 'clarify', 'clumsy', 'collapse', 'combine', 'comfort',
  'command', 'comment', 'commit', 'communicate', 'compare', 'compensate', 'compete', 'complain',
  'complete', 'complex', 'concentrate', 'concern', 'conclude', 'condemn', 'condition', 'conduct',
  'confess', 'confident', 'confirm', 'conflict', 'confront', 'confuse', 'congratulate', 'connect',
  'consequence', 'consider', 'consist', 'consistent', 'consume', 'contain', 'content', 'continue',
  'contradict', 'contrary', 'contribute', 'control', 'convenient', 'convince', 'cooperate', 'cope',
  'count', 'courage', 'course', 'cover', 'crash', 'create', 'critical', 'criticize', 'crowd',
  'crucial', 'cruel', 'curious', 'damage', 'dare', 'dash', 'deal', 'debate', 'decade', 'deceive',
  'decide', 'declare', 'decline', 'decorate', 'decrease', 'dedicate', 'defeat', 'defend', 'define',
  'delay', 'delicate', 'delight', 'deliver', 'demand', 'deny', 'depend', 'depress', 'deprive',
  'describe', 'desert', 'deserve', 'desire', 'desperate', 'despite', 'destroy', 'determine',
  'develop', 'devote', 'differ', 'digest', 'dignity', 'dilemma', 'direct', 'disappoint', 'discard',
  'discipline', 'discourage', 'discover', 'discriminate', 'dismiss', 'display', 'distinguish',
  'distract', 'distribute', 'disturb', 'divide', 'donate', 'doubt', 'drag', 'dramatic', 'draw',
  'dread', 'drive', 'drop', 'dull', 'eager', 'earn', 'ease', 'efficient', 'effort', 'embarrass',
  'emerge', 'emotion', 'emphasize', 'employ', 'empty', 'enable', 'encounter', 'encourage', 'endure',
  'engage', 'enhance', 'enjoy', 'enlarge', 'ensure', 'enthusiastic', 'envy', 'equal', 'equip',
  'escape', 'essential', 'establish', 'evaluate', 'eventually', 'evident', 'exact', 'examine',
  'exceed', 'excellent', 'except', 'exchange', 'excite', 'exclude', 'excuse', 'exhaust', 'exhibit',
  'exist', 'expand', 'expect', 'expense', 'experience', 'explain', 'explode', 'explore', 'expose',
  'express', 'extend', 'extraordinary', 'extreme', 'fade', 'fail', 'faint', 'faith', 'familiar',
  'fancy', 'fascinate', 'favor', 'fear', 'feature', 'feed', 'figure', 'fine', 'firm', 'fit', 'fix',
  'flee', 'flexible', 'flow', 'focus', 'fold', 'forbid', 'force', 'forecast', 'forgive', 'form',
  'former', 'fortunate', 'fortune', 'forward', 'foster', 'freeze', 'frequent', 'frighten', 'frustrate',
  'fulfill', 'function', 'fundamental', 'furnish', 'gain', 'gather', 'gaze', 'general', 'generous',
  'gentle', 'genuine', 'glance', 'glare', 'glimpse', 'graceful', 'gradual', 'grant', 'grasp',
  'grateful', 'greet', 'grieve', 'guarantee', 'guard', 'guess', 'guilty', 'handle', 'harm',
  'harmony', 'hesitate', 'highlight', 'hinder', 'hint', 'honor', 'hopeful', 'humble', 'humor',
  'ignore', 'illustrate', 'imagine', 'imitate', 'immediate', 'immense', 'impact', 'imply',
  'impress', 'improve', 'incident', 'include', 'indicate', 'indifferent', 'inevitable', 'influence',
  'inform', 'initial', 'injure', 'innocent', 'inquire', 'insist', 'inspect', 'inspire', 'instant',
  'instruct', 'insult', 'intend', 'intense', 'interact', 'interest', 'interfere', 'interpret',
  'interrupt', 'introduce', 'invade', 'invent', 'invest', 'investigate', 'involve', 'isolate',
  'issue', 'jealous', 'judge', 'justify', 'keen', 'knock', 'lack', 'last', 'launch', 'lead', 'lean',
  'leap', 'lecture', 'leisure', 'limit', 'link', 'locate', 'loose', 'loyal', 'maintain', 'major',
  'manage', 'manner', 'mark', 'match', 'matter', 'mature', 'mean', 'measure', 'mention', 'mercy',
  'mere', 'mild', 'mind', 'minor', 'miracle', 'miss', 'mistake', 'modest', 'monitor', 'mood',
  'motivate', 'mourn', 'narrow', 'nature', 'neglect', 'negotiate', 'nervous', 'noble', 'notice',
  'nourish', 'novel', 'obey', 'object', 'observe', 'obtain', 'obvious', 'occasion', 'occupy',
  'occur', 'offer', 'omit', 'operate', 'oppose', 'optimistic', 'order', 'ordinary', 'organize',
  'origin', 'overcome', 'overlook', 'owe', 'pack', 'panic', 'pardon', 'particular', 'passionate',
  'patient', 'pause', 'peculiar', 'perceive', 'perfect', 'perform', 'permanent', 'permit',
  'persuade', 'pessimistic', 'pick', 'pity', 'plain', 'plead', 'pleasant', 'please', 'pledge',
  'point', 'polish', 'polite', 'ponder', 'popular', 'possess', 'possible', 'postpone', 'potential',
  'pour', 'practical', 'practice', 'praise', 'precious', 'precise', 'predict', 'prefer', 'prepare',
  'present', 'preserve', 'press', 'pretend', 'prevail', 'prevent', 'previous', 'pride', 'primary',
  'principle', 'prior', 'private', 'privilege', 'probable', 'proceed', 'process', 'produce',
  'progress', 'prohibit', 'promise', 'promote', 'prompt', 'proof', 'proper', 'propose', 'prospect',
  'protect', 'protest', 'proud', 'prove', 'provide', 'provoke', 'pull', 'punish', 'purchase',
  'pure', 'purpose', 'pursue', 'push', 'puzzle', 'qualify', 'question', 'quit', 'raise', 'random',
  'range', 'rare', 'rate', 'reach', 'react', 'realize', 'recall', 'receive', 'recent', 'recognize',
  'recommend', 'recover', 'reduce', 'refer', 'reflect', 'reform', 'refresh', 'refuse', 'regard',
  'regret', 'regular', 'reject', 'relate', 'relax', 'release', 'relevant', 'reliable', 'relief',
  'relieve', 'rely', 'remain', 'remark', 'remember', 'remind', 'remove', 'repair', 'repeat',
  'replace', 'reply', 'report', 'represent', 'request', 'require', 'rescue', 'research', 'resemble',
  'reserve', 'resist', 'resolve', 'respect', 'respond', 'responsible', 'rest', 'restore', 'restrain',
  'restrict', 'result', 'resume', 'retain', 'retire', 'return', 'reveal', 'review', 'reward',
  'ridiculous', 'risk', 'rob', 'rough', 'routine', 'ruin', 'rule', 'rush', 'sacrifice', 'satisfy',
  'save', 'scare', 'scatter', 'schedule', 'scold', 'score', 'scratch', 'scream', 'search', 'secure',
  'seek', 'seem', 'seize', 'select', 'selfish', 'sense', 'sensitive', 'separate', 'serious', 'serve',
  'settle', 'severe', 'shade', 'shake', 'shallow', 'shame', 'shape', 'share', 'sharp', 'shelter',
  'shift', 'shine', 'shock', 'shoot', 'short', 'shoulder', 'shout', 'show', 'shrink', 'shut',
  'sigh', 'sight', 'sign', 'signal', 'significant', 'silent', 'similar', 'simple', 'sincere',
  'single', 'sink', 'sit', 'situation', 'skill', 'skip', 'slightly', 'slip', 'slow', 'smart',
  'smell', 'smile', 'smooth', 'snatch', 'sober', 'social', 'soft', 'solid', 'solve', 'sorrow',
  'sort', 'sound', 'source', 'spare', 'spark', 'special', 'specific', 'spirit', 'spite', 'split',
  'spoil', 'spot', 'spread', 'spring', 'squeeze', 'stable', 'stage', 'stand', 'standard', 'stare',
  'startle', 'starve', 'state', 'stay', 'steady', 'steal', 'steep', 'stem', 'step', 'stick',
  'stiff', 'still', 'stimulate', 'stir', 'stop', 'store', 'strain', 'strange', 'strength', 'stress',
  'stretch', 'strict', 'strike', 'strip', 'strive', 'strong', 'struggle', 'stubborn', 'stuck',
  'study', 'stuff', 'stumble', 'stupid', 'style', 'subject', 'submit', 'substitute', 'succeed',
  'suffer', 'sufficient', 'suggest', 'suit', 'suitable', 'sum', 'summarize', 'superficial',
  'supply', 'support', 'suppose', 'suppress', 'sure', 'surface', 'surprise', 'surrender',
  'surround', 'survive', 'suspect', 'suspend', 'sustain', 'swallow', 'swear', 'sweat', 'sweep',
  'sweet', 'swell', 'swift', 'swing', 'switch', 'sympathy', 'tackle', 'tailor', 'take', 'talent',
  'talk', 'tame', 'tap', 'target', 'taste', 'teach', 'tear', 'tease', 'temper', 'temporary',
  'tempt', 'tend', 'tender', 'tense', 'term', 'terrible', 'terrify', 'test', 'thank', 'theme',
  'thick', 'thin', 'think', 'thorough', 'thoughtful', 'threaten', 'thrill', 'thrive', 'throw',
  'thrust', 'tidy', 'tie', 'tight', 'tilt', 'time', 'tiny', 'tire', 'tolerate', 'tone', 'tough',
  'trace', 'track', 'trade', 'tradition', 'tragic', 'trail', 'train', 'transfer', 'transform',
  'translate', 'transmit', 'transport', 'trap', 'treasure', 'treat', 'tremble', 'trend', 'trial',
  'trick', 'trigger', 'trim', 'trip', 'triumph', 'trouble', 'true', 'trust', 'truth', 'try',
  'tumble', 'tune', 'turn', 'twist', 'typical', 'ugly', 'ultimate', 'unable', 'uncertain',
  'undergo', 'underline', 'understand', 'undertake', 'unfold', 'unfortunate', 'uniform', 'unique',
  'unite', 'universal', 'unknown', 'unlike', 'unlikely', 'upset', 'urge', 'urgent', 'use', 'usual',
  'utter', 'vacant', 'vague', 'vain', 'valid', 'valuable', 'value', 'vanish', 'various', 'vary',
  'vast', 'venture', 'verify', 'version', 'victim', 'victory', 'view', 'vigorous', 'violate',
  'violent', 'virtue', 'visible', 'vision', 'visit', 'vital', 'vivid', 'voice', 'voluntary',
  'volunteer', 'vote', 'vow', 'wait', 'wake', 'walk', 'wander', 'want', 'warm', 'warn', 'waste',
  'watch', 'wave', 'way', 'weak', 'wealth', 'wear', 'weary', 'weave', 'weigh', 'welcome', 'well',
  'whisper', 'whole', 'wide', 'wild', 'will', 'willing', 'win', 'wind', 'wipe', 'wise', 'wish',
  'withdraw', 'withstand', 'witness', 'wonder', 'word', 'work', 'worry', 'worse', 'worth', 'worthy',
  'wound', 'wrap', 'wreck', 'wrestle', 'write', 'wrong', 'yell', 'yield', 'young', 'zeal'
];

const GAOKAO_READING_WORDS = [
  'academic', 'accelerate', 'accessible', 'accommodate', 'accumulate', 'accurate', 'acknowledge',
  'acquire', 'acquisition', 'adapt', 'adaptation', 'adequate', 'administration', 'advocate',
  'aesthetic', 'affection', 'agency', 'agenda', 'aggravate', 'allocate', 'alternative', 'amateur',
  'ambiguous', 'ample', 'analyse', 'analyze', 'anticipate', 'apparent', 'appeal', 'applicable',
  'approach', 'appropriate', 'approximate', 'arbitrary', 'architecture', 'artificial', 'aspect',
  'assess', 'assign', 'assist', 'associate', 'assume', 'atmosphere', 'attain', 'attempt',
  'attribute', 'authentic', 'authority', 'automatic', 'autonomous', 'available', 'awareness',
  'background', 'barrier', 'basis', 'behalf', 'beneficial', 'benefit', 'bias', 'biodiversity',
  'boundary', 'breakthrough', 'budget', 'candidate', 'capable', 'capacity', 'carbon', 'category',
  'cause', 'caution', 'cease', 'challenge', 'characteristic', 'circumstance', 'cite', 'civilization',
  'clarify', 'classify', 'climate', 'cognitive', 'coincide', 'collapse', 'colleague', 'combine',
  'commercial', 'commit', 'commodity', 'communicate', 'community', 'compact', 'comparable',
  'compare', 'compatible', 'compensate', 'compete', 'competent', 'compile', 'complement',
  'complex', 'complicated', 'component', 'compose', 'comprehend', 'comprehensive', 'comprise',
  'compromise', 'conceal', 'conceive', 'concentrate', 'concept', 'concern', 'conclude',
  'concrete', 'condemn', 'conduct', 'confer', 'confess', 'confident', 'confine', 'confirm',
  'conflict', 'conform', 'confront', 'confusion', 'congress', 'connect', 'conscious', 'consensus',
  'consent', 'consequence', 'conserve', 'considerable', 'consist', 'consistent', 'constant',
  'constitute', 'constrain', 'construct', 'consult', 'consume', 'contact', 'contain',
  'contemporary', 'content', 'context', 'continent', 'contradict', 'contrary', 'contrast',
  'contribute', 'controversial', 'convention', 'conventional', 'converge', 'converse', 'convert',
  'convey', 'convince', 'cooperate', 'coordinate', 'cope', 'core', 'corporate', 'correspond',
  'cost', 'counsel', 'counter', 'counterpart', 'crucial', 'cultivate', 'culture', 'curiosity',
  'current', 'curriculum', 'cycle', 'data', 'debate', 'decade', 'decline', 'dedicate', 'deduce',
  'defect', 'defend', 'deficient', 'define', 'definite', 'deliberate', 'delicate', 'deliver',
  'demand', 'democracy', 'demonstrate', 'deny', 'depart', 'dependent', 'depict', 'deposit',
  'depress', 'derive', 'designate', 'despite', 'destination', 'destroy', 'detach', 'detect',
  'determine', 'develop', 'device', 'devise', 'devote', 'diagnose', 'diagram', 'dialect',
  'dialogue', 'dictate', 'differ', 'differentiate', 'diffuse', 'digest', 'digital', 'dilemma',
  'dimension', 'diminish', 'disadvantage', 'disappear', 'disappoint', 'disaster', 'discern',
  'discharge', 'discipline', 'disclose', 'discount', 'discourage', 'discourse', 'discrepancy',
  'discriminate', 'disguise', 'dismiss', 'disorder', 'dispatch', 'displace', 'display',
  'dispute', 'disrupt', 'distinct', 'distinguish', 'distort', 'distract', 'distribute',
  'diverse', 'divert', 'domain', 'domestic', 'dominate', 'donate', 'dramatic', 'drastic',
  'duration', 'dynamic', 'ecology', 'economic', 'economy', 'edition', 'educate', 'effective',
  'efficient', 'elaborate', 'element', 'elevate', 'eliminate', 'embrace', 'emerge', 'emergency',
  'emit', 'emotion', 'emphasis', 'emphasize', 'empirical', 'employ', 'enable', 'encounter',
  'encourage', 'endanger', 'endeavor', 'endorse', 'endure', 'enforce', 'engage', 'enhance',
  'enormous', 'enrich', 'ensure', 'enterprise', 'entertain', 'enthusiasm', 'entire', 'entitle',
  'entity', 'environment', 'envisage', 'episode', 'equal', 'equip', 'equivalent', 'era', 'erode',
  'error', 'escape', 'essential', 'establish', 'estate', 'estimate', 'ethic', 'evaluate',
  'evaporate', 'eventual', 'evidence', 'evident', 'evolution', 'evolve', 'exaggerate', 'examine',
  'exceed', 'exception', 'excess', 'exchange', 'exclude', 'exclusive', 'execute', 'exemplify',
  'exert', 'exhaust', 'exhibit', 'exist', 'expand', 'expect', 'expedition', 'expel', 'expense',
  'experiment', 'expert', 'explicit', 'explode', 'exploit', 'explore', 'export', 'expose',
  'extend', 'extensive', 'external', 'extinct', 'extract', 'extraordinary', 'extreme',
  'facilitate', 'factor', 'faculty', 'fade', 'failure', 'fame', 'familiar', 'famine', 'fantasy',
  'fascinate', 'fatal', 'fatigue', 'fault', 'feature', 'federal', 'feedback', 'fertile',
  'festival', 'fiction', 'figure', 'filter', 'finance', 'finding', 'finite', 'flexible',
  'flourish', 'fluctuate', 'fluent', 'focus', 'forbid', 'forecast', 'foresee', 'format',
  'formation', 'former', 'formula', 'formulate', 'foster', 'foundation', 'fraction', 'fragile',
  'framework', 'frank', 'frequent', 'friction', 'frontier', 'frustrate', 'fuel', 'fulfill',
  'function', 'fund', 'fundamental', 'furthermore', 'gallery', 'gap', 'gene', 'generate',
  'generation', 'generous', 'genius', 'genre', 'genuine', 'geography', 'global', 'globe',
  'goal', 'govern', 'grace', 'grade', 'gradual', 'grant', 'graph', 'grasp', 'grateful',
  'gravity', 'guarantee', 'guideline', 'habitat', 'halt', 'handicap', 'handle', 'harbor',
  'hardship', 'harmony', 'harsh', 'harvest', 'hazard', 'headline', 'heal', 'heritage',
  'hesitate', 'hierarchy', 'highlight', 'hinder', 'hint', 'horizon', 'hostile', 'household',
  'humble', 'humid', 'hypothesis', 'ideal', 'identical', 'identify', 'identity', 'ideology',
  'ignore', 'illuminate', 'illusion', 'illustrate', 'image', 'imagine', 'imitate', 'immediate',
  'immense', 'immigrate', 'immune', 'impact', 'implement', 'imply', 'import', 'impose',
  'impress', 'improve', 'impulse', 'incentive', 'incident', 'inclined', 'include', 'income',
  'incorporate', 'increase', 'incredible', 'independent', 'index', 'indicate', 'individual',
  'induce', 'industry', 'inevitable', 'infant', 'infect', 'infer', 'infinite', 'influence',
  'inform', 'infrastructure', 'ingredient', 'inhabit', 'inherit', 'inhibit', 'initial',
  'initiate', 'inject', 'injure', 'innocent', 'innovate', 'input', 'inquire', 'insight',
  'insist', 'inspect', 'inspire', 'install', 'instance', 'instant', 'instinct', 'institute',
  'instruct', 'instrument', 'insufficient', 'insult', 'insure', 'intact', 'integrate',
  'integrity', 'intellect', 'intelligent', 'intend', 'intense', 'interact', 'interest',
  'interfere', 'interior', 'internal', 'interpret', 'interrupt', 'interval', 'intervene',
  'intimate', 'introduce', 'invade', 'invalid', 'invaluable', 'invent', 'invest',
  'investigate', 'invisible', 'involve', 'irony', 'irrelevant', 'isolate', 'issue', 'item',
  'journal', 'journey', 'judge', 'justify', 'keen', 'label', 'labor', 'lack', 'landscape',
  'launch', 'layer', 'lead', 'leak', 'legacy', 'legal', 'legend', 'legislate', 'leisure',
  'length', 'lessen', 'liberal', 'liberate', 'license', 'likely', 'limit', 'link', 'literal',
  'literature', 'locate', 'logic', 'long-term', 'luxury', 'maintain', 'major', 'majority',
  'manage', 'manifest', 'manipulate', 'manual', 'manufacture', 'margin', 'marine', 'massive',
  'master', 'match', 'material', 'matter', 'mature', 'maximum', 'measure', 'mechanic',
  'mechanism', 'media', 'mediate', 'medical', 'medium', 'mental', 'mention', 'merge', 'merit',
  'method', 'migrate', 'mild', 'military', 'minimize', 'minimum', 'minor', 'minority', 'miracle',
  'mission', 'mistake', 'mobile', 'mode', 'moderate', 'modern', 'modify', 'monitor', 'mood',
  'moral', 'moreover', 'mortal', 'motivate', 'motive', 'multiple', 'multiply', 'municipal',
  'mutual', 'mystery', 'myth', 'narrative', 'narrow', 'nation', 'native', 'natural', 'navigate',
  'negative', 'neglect', 'negotiate', 'network', 'neutral', 'nevertheless', 'norm', 'normal',
  'notable', 'note', 'notion', 'novel', 'nuclear', 'numerous', 'nurture', 'nutrition', 'obey',
  'object', 'objective', 'oblige', 'obscure', 'observe', 'obstacle', 'obtain', 'obvious',
  'occasion', 'occupy', 'occur', 'odd', 'offend', 'offer', 'official', 'offset', 'omit',
  'ongoing', 'operate', 'opinion', 'opponent', 'opportunity', 'oppose', 'opposite', 'optimistic',
  'option', 'oral', 'orbit', 'order', 'ordinary', 'organ', 'organic', 'organism', 'organize',
  'orient', 'origin', 'original', 'outcome', 'outlook', 'output', 'outrage', 'outstanding',
  'overall', 'overcome', 'overlook', 'overseas', 'overtake', 'overwhelm', 'owe', 'pace',
  'panel', 'panic', 'paradox', 'parallel', 'parameter', 'participate', 'particular', 'partly',
  'passage', 'passion', 'passive', 'patent', 'pattern', 'pause', 'peak', 'peculiar', 'peer',
  'penalty', 'perceive', 'percent', 'perception', 'perform', 'permanent', 'permit', 'persist',
  'personal', 'perspective', 'persuade', 'pessimistic', 'phase', 'phenomenon', 'philosophy',
  'physical', 'pioneer', 'plain', 'planet', 'platform', 'plausible', 'pleasant', 'pledge',
  'plenty', 'plot', 'plus', 'policy', 'polish', 'political', 'pollute', 'ponder', 'popular',
  'population', 'portion', 'portrait', 'pose', 'position', 'positive', 'possess', 'possible',
  'postpone', 'potential', 'poverty', 'practical', 'practice', 'praise', 'precious', 'precise',
  'predict', 'predominant', 'prefer', 'prejudice', 'preliminary', 'premise', 'prepare',
  'prescribe', 'presence', 'present', 'preserve', 'press', 'presume', 'pretend', 'prevail',
  'prevent', 'previous', 'primary', 'prime', 'primitive', 'principal', 'principle', 'prior',
  'priority', 'private', 'privilege', 'probable', 'problem', 'procedure', 'proceed', 'process',
  'proclaim', 'produce', 'product', 'profession', 'profile', 'profit', 'profound', 'program',
  'progress', 'prohibit', 'project', 'prominent', 'promise', 'promote', 'prompt', 'prone',
  'proof', 'proper', 'property', 'proportion', 'propose', 'prospect', 'prosper', 'protect',
  'protein', 'protest', 'prove', 'provide', 'province', 'provoke', 'psychological', 'public',
  'publish', 'purchase', 'pure', 'purpose', 'pursue', 'puzzle', 'qualify', 'quality', 'quantity',
  'radical', 'raise', 'random', 'range', 'rank', 'rapid', 'rare', 'rate', 'rather', 'ratio',
  'rational', 'raw', 'react', 'readily', 'realistic', 'realize', 'recall', 'recent', 'recession',
  'recognize', 'recommend', 'record', 'recover', 'recreation', 'recruit', 'recycle', 'reduce',
  'refer', 'refine', 'reflect', 'reform', 'refresh', 'refuge', 'refuse', 'regard', 'regardless',
  'regime', 'region', 'register', 'regulate', 'reinforce', 'reject', 'relate', 'relative',
  'relax', 'release', 'relevant', 'reliable', 'relief', 'relieve', 'religion', 'reluctant',
  'rely', 'remain', 'remark', 'remedy', 'remember', 'remind', 'remote', 'remove', 'render',
  'renew', 'repair', 'repeat', 'replace', 'reply', 'report', 'represent', 'reproduce', 'republic',
  'reputation', 'request', 'require', 'rescue', 'research', 'resemble', 'reserve', 'reside',
  'resident', 'resign', 'resist', 'resolve', 'resort', 'resource', 'respect', 'respective',
  'respond', 'responsible', 'rest', 'restore', 'restrain', 'restrict', 'result', 'resume',
  'retail', 'retain', 'retire', 'retreat', 'reveal', 'revenue', 'reverse', 'review', 'revise',
  'revive', 'revolution', 'reward', 'rhythm', 'ridiculous', 'rigid', 'risk', 'ritual', 'rival',
  'robust', 'role', 'root', 'rotate', 'rough', 'route', 'routine', 'ruin', 'rule', 'rural',
  'sacred', 'sacrifice', 'sake', 'sample', 'sanction', 'satisfy', 'scale', 'scan', 'scandal',
  'scarce', 'scatter', 'scenario', 'scene', 'schedule', 'scheme', 'scholar', 'science', 'scope',
  'score', 'screen', 'script', 'scrutiny', 'sculpture', 'search', 'season', 'section', 'sector',
  'secure', 'seek', 'seem', 'segment', 'seize', 'select', 'senior', 'sense', 'sensible',
  'sensitive', 'sentence', 'separate', 'sequence', 'series', 'serious', 'serve', 'session',
  'settle', 'severe', 'shade', 'shallow', 'shape', 'share', 'sharp', 'shelter', 'shift', 'shock',
  'shortage', 'shrink', 'side', 'sight', 'sign', 'signal', 'significant', 'similar', 'simulate',
  'simultaneous', 'sincere', 'single', 'site', 'situation', 'sketch', 'skill', 'slightly',
  'slope', 'smart', 'smooth', 'social', 'society', 'software', 'solar', 'sole', 'solid',
  'solution', 'solve', 'somewhat', 'sophisticated', 'source', 'space', 'span', 'spare', 'spark',
  'spatial', 'species', 'specific', 'specify', 'specimen', 'spectacle', 'spectrum', 'speculate',
  'sphere', 'spirit', 'spite', 'split', 'sponsor', 'spontaneous', 'spot', 'spread', 'spring',
  'spur', 'stable', 'stack', 'staff', 'stage', 'stake', 'stance', 'standard', 'standpoint',
  'stare', 'starve', 'state', 'statement', 'static', 'statistics', 'status', 'steady', 'steep',
  'stem', 'stereotype', 'stick', 'stimulate', 'stir', 'stock', 'store', 'straightforward',
  'strain', 'strategy', 'stream', 'strength', 'stress', 'stretch', 'strict', 'strike', 'string',
  'strip', 'strive', 'structure', 'struggle', 'stubborn', 'studio', 'stuff', 'style', 'subject',
  'submit', 'subordinate', 'subscribe', 'subsequent', 'subsidy', 'substance', 'substantial',
  'substitute', 'subtle', 'subtract', 'suburb', 'succeed', 'successive', 'such', 'suck',
  'sudden', 'suffer', 'sufficient', 'suggest', 'suit', 'sum', 'summarize', 'summary', 'summit',
  'superficial', 'superior', 'supervise', 'supplement', 'supply', 'support', 'suppose',
  'suppress', 'supreme', 'surface', 'surge', 'surgery', 'surplus', 'surprise', 'surrender',
  'surround', 'survey', 'survive', 'suspect', 'suspend', 'sustain', 'swallow', 'swap', 'switch',
  'symbol', 'sympathy', 'symptom', 'synthetic', 'system', 'tackle', 'tactic', 'tailor', 'talent',
  'target', 'task', 'taste', 'tax', 'technique', 'technology', 'tedious', 'temper', 'temporary',
  'tempt', 'tend', 'tendency', 'tender', 'tense', 'tension', 'term', 'terminal', 'terminate',
  'terrain', 'territory', 'testify', 'text', 'theme', 'theory', 'therapy', 'thereby', 'therefore',
  'thesis', 'thorough', 'threat', 'threshold', 'thrive', 'throughout', 'thus', 'tide', 'tie',
  'tight', 'tilt', 'timber', 'tissue', 'title', 'tolerate', 'tone', 'topic', 'torture', 'total',
  'touch', 'tough', 'tour', 'trace', 'track', 'trade', 'tradition', 'traffic', 'tragedy', 'trail',
  'trait', 'transaction', 'transfer', 'transform', 'transition', 'translate', 'transmit',
  'transparent', 'transport', 'trap', 'trash', 'trauma', 'travel', 'treasure', 'treat', 'treaty',
  'tremendous', 'trend', 'trial', 'tribe', 'tribute', 'trick', 'trigger', 'trim', 'triumph',
  'trivial', 'tropical', 'trouble', 'trust', 'truth', 'tuition', 'tune', 'tunnel', 'turn',
  'tutor', 'twist', 'typical', 'ultimate', 'umbrella', 'unable', 'unanimous', 'unaware',
  'uncertain', 'undergo', 'underlying', 'undermine', 'understand', 'undertake', 'unfold',
  'uniform', 'unique', 'unit', 'unite', 'universal', 'universe', 'unlike', 'unlikely', 'update',
  'upgrade', 'uphold', 'upon', 'upset', 'urban', 'urge', 'urgent', 'usage', 'useful', 'usual',
  'utility', 'utilize', 'utter', 'vacant', 'vacation', 'vaccine', 'vacuum', 'vague', 'vain',
  'valid', 'valley', 'valuable', 'value', 'vanish', 'variable', 'variety', 'various', 'vary',
  'vast', 'vehicle', 'venture', 'verbal', 'verify', 'versatile', 'verse', 'version', 'versus',
  'vertical', 'vessel', 'veteran', 'via', 'viable', 'vibrate', 'vice', 'victim', 'victory',
  'video', 'view', 'viewpoint', 'vigorous', 'village', 'violate', 'violent', 'virtual', 'virtue',
  'virus', 'visible', 'vision', 'visit', 'visual', 'vital', 'vivid', 'vocabulary', 'vocal',
  'vocation', 'voice', 'void', 'volume', 'voluntary', 'volunteer', 'vote', 'voyage', 'vulnerable',
  'wage', 'wander', 'warmth', 'warn', 'warrant', 'waste', 'wealth', 'weapon', 'wear', 'weary',
  'weather', 'weave', 'weigh', 'weird', 'welfare', 'well-being', 'whereas', 'whereby', 'whether',
  'whilst', 'whisper', 'whole', 'widespread', 'width', 'wild', 'willing', 'wipe', 'wisdom',
  'withdraw', 'withstand', 'witness', 'wonder', 'worth', 'worthy', 'wound', 'wrap', 'wreck',
  'yield', 'zone'
];

const ZHONGKAO_CLOZE_WORDS = [
  'able', 'about', 'above', 'absent', 'accept', 'accident', 'achieve', 'across', 'act', 'active',
  'advice', 'advise', 'afford', 'afraid', 'agree', 'allow', 'almost', 'alone', 'along', 'already',
  'although', 'always', 'among', 'angry', 'answer', 'anxious', 'anyway', 'appear', 'area', 'argue',
  'around', 'arrive', 'attention', 'avoid', 'awake', 'away', 'back', 'basic', 'beat', 'because',
  'become', 'before', 'begin', 'behind', 'believe', 'belong', 'below', 'beside', 'between',
  'beyond', 'blind', 'borrow', 'both', 'bother', 'brave', 'break', 'breath', 'breathe', 'bright',
  'bring', 'build', 'busy', 'calm', 'care', 'careful', 'careless', 'carry', 'catch', 'cause',
  'celebrate', 'certain', 'chance', 'change', 'cheat', 'check', 'cheer', 'choose', 'clean', 'clear',
  'clever', 'climb', 'close', 'collect', 'come', 'comfortable', 'common', 'communicate', 'compare',
  'compete', 'complete', 'condition', 'confident', 'connect', 'consider', 'continue', 'control',
  'convenient', 'conversation', 'correct', 'cost', 'could', 'count', 'courage', 'course', 'cover',
  'crazy', 'create', 'cross', 'crowd', 'cry', 'culture', 'daily', 'danger', 'dangerous', 'dare',
  'dark', 'deal', 'decide', 'decision', 'deep', 'depend', 'describe', 'develop', 'difference',
  'different', 'difficult', 'difficulty', 'direct', 'discover', 'discuss', 'divide', 'doubt',
  'dream', 'drop', 'during', 'duty', 'each', 'eager', 'early', 'earn', 'easy', 'education',
  'effort', 'either', 'else', 'empty', 'encourage', 'end', 'energy', 'enjoy', 'enough', 'enter',
  'environment', 'especially', 'even', 'event', 'ever', 'every', 'exact', 'exam', 'example',
  'excellent', 'except', 'excited', 'exciting', 'excuse', 'exercise', 'expect', 'expensive',
  'experience', 'explain', 'express', 'fail', 'fair', 'fall', 'familiar', 'famous', 'far', 'fast',
  'fear', 'feed', 'feel', 'few', 'fight', 'fill', 'final', 'find', 'fine', 'finish', 'fit', 'fix',
  'follow', 'force', 'foreign', 'forget', 'form', 'free', 'fresh', 'friend', 'friendly', 'frighten',
  'front', 'full', 'fun', 'funny', 'future', 'gain', 'general', 'gentle', 'get', 'give', 'glad',
  'goal', 'good', 'gradually', 'great', 'greet', 'ground', 'group', 'grow', 'guess', 'guide',
  'habit', 'half', 'hand', 'happen', 'happy', 'hard', 'hardly', 'harm', 'hate', 'health', 'healthy',
  'hear', 'heart', 'heavy', 'height', 'help', 'helpful', 'here', 'hide', 'high', 'hold', 'honest',
  'hope', 'however', 'huge', 'human', 'humorous', 'hunger', 'hungry', 'hurry', 'hurt', 'idea',
  'imagine', 'important', 'impossible', 'improve', 'include', 'increase', 'influence', 'information',
  'inside', 'instead', 'instruction', 'interest', 'interesting', 'internet', 'invent', 'invite',
  'join', 'joke', 'journey', 'joy', 'judge', 'just', 'keep', 'kind', 'kindness', 'know',
  'knowledge', 'lack', 'large', 'last', 'late', 'later', 'laugh', 'lazy', 'lead', 'learn', 'least',
  'leave', 'lend', 'lesson', 'let', 'level', 'lie', 'life', 'lift', 'light', 'like', 'likely',
  'line', 'listen', 'little', 'live', 'local', 'lonely', 'long', 'look', 'lose', 'loud', 'love',
  'low', 'luck', 'lucky', 'magic', 'main', 'make', 'manage', 'manner', 'many', 'mark', 'match',
  'matter', 'maybe', 'mean', 'meaning', 'measure', 'meet', 'member', 'memory', 'mention', 'message',
  'method', 'middle', 'mind', 'minute', 'miss', 'mistake', 'mix', 'modern', 'moment', 'money',
  'month', 'more', 'most', 'move', 'much', 'must', 'name', 'narrow', 'nature', 'near', 'nearly',
  'necessary', 'need', 'neither', 'nervous', 'never', 'new', 'next', 'nice', 'nobody', 'noise',
  'none', 'normal', 'note', 'nothing', 'notice', 'now', 'number', 'obey', 'object', 'offer',
  'often', 'old', 'once', 'only', 'open', 'opinion', 'opposite', 'order', 'other', 'otherwise',
  'outside', 'over', 'overcome', 'own', 'pain', 'paint', 'pair', 'pardon', 'parent', 'part',
  'pass', 'past', 'patient', 'pay', 'peace', 'perfect', 'perhaps', 'period', 'person', 'personal',
  'pick', 'pity', 'place', 'plan', 'plant', 'play', 'pleasant', 'please', 'pleased', 'pleasure',
  'plenty', 'point', 'polite', 'poor', 'popular', 'possible', 'pour', 'practice', 'praise',
  'prefer', 'prepare', 'present', 'pretty', 'prevent', 'price', 'pride', 'private', 'probably',
  'problem', 'produce', 'progress', 'project', 'promise', 'proper', 'protect', 'proud', 'prove',
  'provide', 'public', 'pull', 'punish', 'purpose', 'push', 'put', 'question', 'quick', 'quiet',
  'quite', 'race', 'raise', 'rapid', 'reach', 'read', 'ready', 'real', 'realize', 'really',
  'reason', 'receive', 'recent', 'record', 'refuse', 'regret', 'relax', 'remain', 'remember',
  'remind', 'repair', 'repeat', 'reply', 'report', 'require', 'research', 'respect', 'rest',
  'result', 'return', 'review', 'rich', 'ride', 'right', 'rise', 'risk', 'road', 'role', 'room',
  'rough', 'round', 'rule', 'run', 'rush', 'sad', 'safe', 'safety', 'same', 'satisfy', 'save',
  'say', 'scare', 'school', 'science', 'score', 'search', 'secret', 'see', 'seem', 'seldom',
  'sell', 'send', 'sense', 'separate', 'serious', 'serve', 'service', 'set', 'several', 'shake',
  'shame', 'shape', 'share', 'shine', 'shock', 'short', 'should', 'shout', 'show', 'shut', 'shy',
  'sick', 'side', 'sight', 'silence', 'silent', 'similar', 'simple', 'since', 'single', 'situation',
  'skill', 'sleep', 'slow', 'small', 'smart', 'smell', 'smile', 'smooth', 'social', 'soft', 'solve',
  'some', 'soon', 'sorry', 'sound', 'space', 'spare', 'speak', 'special', 'speed', 'spend',
  'spirit', 'spread', 'stand', 'standard', 'start', 'state', 'stay', 'steal', 'step', 'stick',
  'still', 'stop', 'store', 'story', 'strange', 'street', 'strict', 'strong', 'study', 'stupid',
  'style', 'subject', 'succeed', 'success', 'successful', 'such', 'sudden', 'suddenly', 'suffer',
  'suggest', 'suggestion', 'suit', 'suitable', 'support', 'suppose', 'sure', 'surprise', 'surprised',
  'sweet', 'swim', 'take', 'talent', 'talk', 'tall', 'taste', 'teach', 'team', 'tell', 'term',
  'terrible', 'test', 'thank', 'then', 'there', 'thing', 'think', 'thirsty', 'though', 'thought',
  'through', 'throw', 'tidy', 'tie', 'tight', 'till', 'time', 'tiny', 'tired', 'together',
  'tomorrow', 'tonight', 'too', 'tool', 'top', 'total', 'touch', 'tough', 'toward', 'town', 'trace',
  'trade', 'tradition', 'traditional', 'traffic', 'train', 'translate', 'travel', 'treat', 'trick',
  'trip', 'trouble', 'true', 'trust', 'truth', 'try', 'turn', 'twice', 'ugly', 'unable',
  'understand', 'unhappy', 'unless', 'until', 'unusual', 'upon', 'upset', 'use', 'useful',
  'usual', 'usually', 'valuable', 'value', 'various', 'very', 'victory', 'view', 'visit', 'visitor',
  'voice', 'volunteer', 'wait', 'wake', 'walk', 'want', 'warm', 'warn', 'waste', 'watch', 'way',
  'weak', 'wealth', 'wear', 'weather', 'weigh', 'weight', 'welcome', 'well', 'wet', 'whatever',
  'whenever', 'whether', 'while', 'whisper', 'whole', 'whose', 'wide', 'widely', 'wild', 'will',
  'win', 'wind', 'wise', 'wish', 'with', 'within', 'without', 'wonder', 'wonderful', 'word',
  'work', 'world', 'worry', 'worse', 'worst', 'worth', 'would', 'wound', 'write', 'wrong', 'year',
  'yesterday', 'yet', 'young'
];

const ZHONGKAO_GRAMMAR_WORDS = [
  'able', 'absent', 'accept', 'achieve', 'across', 'active', 'activity', 'advice', 'advise',
  'afford', 'afraid', 'agree', 'agreement', 'allow', 'almost', 'alone', 'along', 'although',
  'always', 'amazing', 'among', 'angry', 'another', 'answer', 'appear', 'arrive', 'article',
  'asleep', 'attention', 'avoid', 'awake', 'badly', 'be', 'beautiful', 'because', 'become',
  'before', 'begin', 'behind', 'believe', 'belong', 'below', 'besides', 'better', 'between',
  'both', 'brave', 'break', 'breath', 'breathe', 'bright', 'bring', 'broken', 'build', 'busy',
  'careful', 'carefully', 'careless', 'carry', 'catch', 'celebrate', 'certain', 'certainly',
  'change', 'cheap', 'check', 'cheerful', 'child', 'children', 'choice', 'choose', 'clean',
  'clear', 'clearly', 'close', 'cloudy', 'collect', 'comfortable', 'communicate', 'communication',
  'compare', 'compete', 'competition', 'complete', 'completely', 'confident', 'connect',
  'consider', 'continue', 'convenient', 'correct', 'cost', 'could', 'count', 'courage', 'create',
  'creative', 'cross', 'cultural', 'culture', 'daily', 'danger', 'dangerous', 'dark', 'decide',
  'decision', 'deep', 'deeply', 'depend', 'describe', 'develop', 'development', 'difference',
  'different', 'difficult', 'difficulty', 'direct', 'direction', 'directly', 'discover',
  'discovery', 'discuss', 'discussion', 'during', 'each', 'early', 'easily', 'easy', 'education',
  'educational', 'effort', 'either', 'elder', 'electronic', 'else', 'encourage', 'energy',
  'enjoy', 'enjoyable', 'enough', 'enter', 'environment', 'environmental', 'especially', 'even',
  'every', 'exact', 'exactly', 'excited', 'exciting', 'exercise', 'expect', 'expensive',
  'experience', 'explain', 'express', 'expression', 'fail', 'fair', 'famous', 'far', 'fast',
  'favorite', 'feel', 'feeling', 'festival', 'few', 'final', 'finally', 'find', 'finish',
  'first', 'follow', 'foreign', 'foreigner', 'forget', 'free', 'freedom', 'friendly',
  'friendship', 'funny', 'future', 'general', 'generally', 'gentle', 'gently', 'gift', 'give',
  'glad', 'good', 'great', 'greatly', 'grow', 'growth', 'guide', 'habit', 'hand', 'happen',
  'happily', 'happiness', 'happy', 'hard', 'hardly', 'harm', 'harmful', 'health', 'healthy',
  'hear', 'heavy', 'heavily', 'height', 'help', 'helpful', 'high', 'highly', 'history', 'hold',
  'honest', 'hope', 'hopeful', 'however', 'huge', 'human', 'humorous', 'hundred', 'hungry',
  'hurt', 'ill', 'illness', 'imagine', 'important', 'importance', 'impossible', 'improve',
  'include', 'including', 'increase', 'independent', 'influence', 'information', 'instead',
  'interest', 'interested', 'interesting', 'international', 'invent', 'invention', 'invite',
  'join', 'keep', 'kind', 'kindness', 'know', 'knowledge', 'large', 'last', 'late', 'lately',
  'later', 'laugh', 'lazy', 'lead', 'leader', 'learn', 'least', 'leave', 'lend', 'less', 'lesson',
  'life', 'light', 'like', 'likely', 'listen', 'little', 'live', 'lively', 'local', 'lonely',
  'long', 'loud', 'loudly', 'love', 'lovely', 'low', 'luck', 'luckily', 'lucky', 'main', 'mainly',
  'make', 'manage', 'manager', 'many', 'mean', 'meaning', 'meaningful', 'meet', 'meeting',
  'member', 'memory', 'mention', 'message', 'million', 'mind', 'miss', 'mistake', 'modern',
  'month', 'more', 'most', 'mostly', 'move', 'much', 'music', 'musical', 'must', 'name',
  'nation', 'national', 'natural', 'nature', 'near', 'nearly', 'necessary', 'need', 'neither',
  'nervous', 'never', 'new', 'next', 'nice', 'noise', 'noisy', 'normal', 'normally', 'nothing',
  'notice', 'number', 'offer', 'often', 'once', 'only', 'open', 'opinion', 'other', 'our',
  'ourselves', 'outside', 'own', 'owner', 'paint', 'painter', 'painting', 'parent', 'part',
  'pass', 'patient', 'patiently', 'pay', 'peace', 'peaceful', 'people', 'perfect', 'perhaps',
  'person', 'personal', 'plan', 'pleasant', 'please', 'pleased', 'pleasure', 'polite', 'politely',
  'pollute', 'pollution', 'poor', 'popular', 'possible', 'possibly', 'practice', 'prefer',
  'prepare', 'present', 'pretty', 'prevent', 'price', 'pride', 'probably', 'problem', 'produce',
  'product', 'progress', 'promise', 'proper', 'properly', 'protect', 'protection', 'proud',
  'prove', 'provide', 'public', 'punish', 'purpose', 'push', 'put', 'question', 'quick',
  'quickly', 'quiet', 'quietly', 'quite', 'rainy', 'raise', 'rapid', 'rapidly', 'reach', 'read',
  'reader', 'ready', 'real', 'realize', 'really', 'reason', 'receive', 'recent', 'recently',
  'record', 'refuse', 'regret', 'relax', 'relaxed', 'relaxing', 'remain', 'remember', 'repair',
  'repeat', 'reply', 'report', 'require', 'research', 'respect', 'rest', 'result', 'return',
  'rich', 'right', 'rise', 'safe', 'safely', 'safety', 'same', 'satisfy', 'satisfied', 'save',
  'say', 'science', 'scientist', 'second', 'secret', 'see', 'seem', 'seldom', 'sell', 'send',
  'sense', 'serious', 'seriously', 'serve', 'service', 'set', 'several', 'shake', 'share', 'shine',
  'short', 'show', 'shy', 'sick', 'silence', 'silent', 'similar', 'simple', 'simply', 'since',
  'sing', 'singer', 'single', 'sleep', 'sleepy', 'slow', 'slowly', 'small', 'smart', 'smell',
  'smile', 'smooth', 'smoothly', 'snowy', 'social', 'society', 'soft', 'softly', 'solve', 'some',
  'someone', 'something', 'sometimes', 'soon', 'sorry', 'sound', 'speak', 'speaker', 'special',
  'especially', 'speech', 'spend', 'spirit', 'sport', 'spread', 'stand', 'start', 'stay',
  'still', 'stop', 'story', 'strange', 'stranger', 'strict', 'strong', 'strongly', 'student',
  'study', 'style', 'subject', 'succeed', 'success', 'successful', 'successfully', 'such',
  'sudden', 'suddenly', 'suffer', 'suggest', 'suggestion', 'sunny', 'support', 'suppose', 'sure',
  'surely', 'surprise', 'surprised', 'surprising', 'sweet', 'swim', 'take', 'talent', 'talented',
  'talk', 'tall', 'taste', 'teach', 'teacher', 'team', 'tell', 'terrible', 'terribly', 'test',
  'thank', 'thankful', 'their', 'themselves', 'then', 'there', 'these', 'they', 'thin', 'thing',
  'think', 'third', 'thirsty', 'this', 'those', 'though', 'thought', 'thousand', 'three',
  'through', 'throw', 'tidy', 'time', 'tired', 'together', 'too', 'tooth', 'top', 'touch',
  'tourist', 'toward', 'tradition', 'traditional', 'traffic', 'train', 'training', 'translate',
  'travel', 'traveler', 'treat', 'true', 'truly', 'trust', 'truth', 'try', 'turn', 'twelve',
  'twenty', 'twice', 'two', 'ugly', 'unable', 'uncle', 'under', 'understand', 'unhappy',
  'unless', 'until', 'unusual', 'upon', 'use', 'useful', 'useless', 'usual', 'usually',
  'valuable', 'value', 'various', 'very', 'victory', 'visit', 'visitor', 'voice', 'volunteer',
  'wait', 'wake', 'walk', 'want', 'warm', 'warn', 'wash', 'waste', 'watch', 'water', 'way',
  'weak', 'wealth', 'wealthy', 'wear', 'weather', 'week', 'weigh', 'weight', 'welcome', 'well',
  'west', 'western', 'wet', 'what', 'whatever', 'when', 'whenever', 'where', 'whether', 'which',
  'while', 'white', 'who', 'whole', 'whom', 'whose', 'why', 'wide', 'widely', 'wife', 'wild',
  'will', 'win', 'wind', 'window', 'windy', 'winner', 'winter', 'wise', 'wisely', 'wish', 'with',
  'within', 'without', 'woman', 'women', 'wonder', 'wonderful', 'wonderfully', 'wood', 'wooden',
  'word', 'work', 'worker', 'world', 'worry', 'worried', 'worse', 'worst', 'worth', 'would',
  'write', 'writer', 'wrong', 'year', 'yesterday', 'yet', 'you', 'young', 'your', 'yourself'
];

const WENYAN_TRANSLATION_WORDS = [
  '除', '拜', '迁', '徙', '谪', '贬', '黜', '陟', '徵', '辟', '举', '荐', '领', '摄', '署', '假',
  '判', '行', '知', '守', '令', '宰', '相', '兵', '甲', '乘', '克', '胜', '负', '败', '奔', '走',
  '亡', '遁', '伏', '击', '攻', '伐', '征', '讨', '袭', '围', '降', '归', '服', '朝', '聘', '使',
  '奉', '辞', '让', '谢', '请', '问', '告', '白', '谓', '语', '言', '书', '奏', '疏', '表', '策',
  '察', '审', '核', '勘', '狱', '讼', '刑', '诛', '戮', '赦', '宥', '赏', '赐', '封', '爵', '禄',
  '赋', '税', '役', '徭', '赈', '恤', '济', '治', '理', '乱', '安', '危', '兴', '衰', '存', '废',
  '兴', '举', '立', '建', '修', '造', '筑', '疏', '凿', '通', '达', '致', '及', '至', '适', '如',
  '之', '诣', '造', '过', '访', '遇', '见', '视', '观', '览', '望', '顾', '瞻', '俯', '仰', '察',
  '知', '识', '解', '悟', '明', '辨', '思', '虑', '谋', '计', '策', '度', '量', '料', '揣', '测',
  '信', '诚', '实', '忠', '义', '节', '廉', '清', '慎', '勤', '敏', '笃', '厚', '仁', '爱', '惠',
  '慈', '孝', '敬', '恭', '谦', '逊', '傲', '慢', '骄', '矜', '怨', '恨', '恶', '疾', '妒', '忌',
  '惧', '恐', '惊', '骇', '惑', '疑', '殆', '危', '困', '穷', '厄', '病', '疲', '劳', '倦', '怠',
  '苟', '且', '姑', '遂', '乃', '即', '寻', '俄', '既', '已', '尝', '曾', '素', '雅', '恒', '卒',
  '终', '竟', '固', '诚', '信', '果', '必', '定', '殆', '庶', '几', '微', '殆', '尚', '犹', '复'
];

const WENYAN_TONGJIA_WORDS = [
  '倍', '被', '反', '距', '内', '说', '要', '亡', '直', '归', '畔', '知', '属', '与', '奉', '衡',
  '案', '颁', '暴', '辩', '采', '错', '当', '道', '得', '度', '发', '非', '风', '伏', '复', '盖',
  '共', '故', '固', '关', '贯', '还', '惠', '见', '解', '景', '竟', '具', '距', '决', '绝', '堪',
  '克', '厉', '零', '路', '没', '莫', '内', '女', '齐', '强', '趣', '缺', '却', '然', '任', '若',
  '舍', '申', '生', '识', '食', '适', '手', '孰', '属', '数', '说', '汤', '庭', '同', '徒', '亡',
  '王', '委', '文', '无', '吴', '希', '系', '县', '乡', '向', '信', '兴', '修', '徐', '许', '阳',
  '要', '以', '意', '阴', '有', '与', '欲', '员', '云', '裁', '早', '责', '曾', '张', '章', '召',
  '振', '正', '直', '止', '指', '属', '转', '资', '坐', '卒', '朝', '乘', '间', '胜', '恶', '好',
  '长', '少', '难', '易', '乐', '数', '行', '传', '王', '相', '使', '将', '语', '间', '比', '假'
];

const CAMBRIDGE_PET_READING_WORDS = [
  'achieve', 'actually', 'adventure', 'advertisement', 'afford', 'although', 'amazing', 'ancient',
  'announce', 'anxious', 'anyway', 'appear', 'apply', 'appointment', 'area', 'arrange', 'arrive',
  'article', 'attach', 'attend', 'attract', 'available', 'average', 'avoid', 'awesome', 'bargain',
  'basic', 'behave', 'belong', 'benefit', 'beside', 'beyond', 'blame', 'book', 'borrow', 'bother',
  'brain', 'brilliant', 'cancel', 'careless', 'celebrate', 'century', 'certain', 'challenge',
  'chance', 'change', 'character', 'charge', 'chat', 'cheap', 'check', 'cheerful', 'choice',
  'choose', 'climate', 'climb', 'collect', 'comfortable', 'common', 'communicate', 'compare',
  'compete', 'complain', 'complete', 'concentrate', 'condition', 'confident', 'confirm', 'connect',
  'consider', 'contain', 'content', 'continue', 'convenient', 'conversation', 'copy', 'correct',
  'cost', 'count', 'course', 'cover', 'crazy', 'create', 'credit', 'crowd', 'culture', 'curious',
  'customer', 'daily', 'damage', 'dangerous', 'deal', 'decide', 'decision', 'decorate', 'delay',
  'delicious', 'delighted', 'deliver', 'depart', 'depend', 'describe', 'desert', 'deserve',
  'design', 'detail', 'develop', 'diagram', 'difference', 'difficult', 'direction', 'disappear',
  'disappointed', 'discount', 'discover', 'discuss', 'disease', 'display', 'distance', 'divide',
  'document', 'doubt', 'download', 'dramatic', 'dream', 'during', 'eager', 'earn', 'earth',
  'easy', 'education', 'effect', 'effort', 'either', 'electric', 'embarrassed', 'emergency',
  'employ', 'empty', 'encourage', 'energy', 'engine', 'enjoyable', 'enormous', 'enough', 'enter',
  'entertain', 'environment', 'equipment', 'escape', 'especially', 'essential', 'event', 'exact',
  'example', 'excellent', 'except', 'exchange', 'excited', 'exciting', 'excuse', 'exercise',
  'exhibition', 'expect', 'expensive', 'experience', 'experiment', 'explain', 'explore', 'express',
  'extra', 'facility', 'fact', 'fail', 'fair', 'familiar', 'famous', 'fantastic', 'far', 'fashion',
  'fast', 'fault', 'favor', 'fear', 'feature', 'fee', 'feed', 'feel', 'festival', 'fetch',
  'fiction', 'figure', 'fill', 'film', 'final', 'find', 'fit', 'fix', 'flight', 'float', 'flood',
  'floor', 'flow', 'focus', 'fold', 'follow', 'fond', 'forecast', 'foreign', 'forest', 'forget',
  'forgive', 'form', 'former', 'fortunately', 'forward', 'free', 'freeze', 'fresh', 'frightened',
  'front', 'fuel', 'full', 'fun', 'furniture', 'further', 'future', 'gallery', 'gap', 'garage',
  'garden', 'gate', 'gather', 'general', 'generous', 'gentle', 'get', 'giant', 'gift', 'glad',
  'glance', 'global', 'goal', 'goods', 'grade', 'graduate', 'grateful', 'great', 'greet',
  'ground', 'group', 'grow', 'guard', 'guess', 'guest', 'guide', 'guilty', 'habit', 'hall',
  'handle', 'happen', 'harbor', 'hard', 'hardly', 'harm', 'harvest', 'hate', 'health', 'healthy',
  'hear', 'heart', 'heat', 'heavy', 'height', 'helpful', 'hero', 'hesitate', 'hide', 'highlight',
  'hike', 'hire', 'history', 'hobby', 'hold', 'holiday', 'honest', 'honor', 'hope', 'horizon',
  'horrible', 'host', 'hotel', 'hour', 'however', 'huge', 'human', 'humor', 'hungry', 'hurry',
  'hurt', 'idea', 'identify', 'ignore', 'ill', 'imagine', 'immediately', 'import', 'important',
  'impossible', 'impress', 'improve', 'include', 'increase', 'indeed', 'independent', 'indoor',
  'industry', 'influence', 'inform', 'information', 'ingredients', 'injure', 'inside', 'insist',
  'inspect', 'inspire', 'instead', 'instruction', 'instrument', 'intelligent', 'intend',
  'interest', 'interested', 'interesting', 'international', 'internet', 'interrupt', 'interval',
  'interview', 'introduce', 'invent', 'investigate', 'invite', 'involve', 'island', 'issue', 'item'
];

const CAMBRIDGE_PET_LISTENING_WORDS = [
  'accommodation', 'address', 'admission', 'adult', 'airport', 'alarm', 'announcement', 'apartment',
  'appointment', 'area', 'arrival', 'arrive', 'available', 'baggage', 'bakery', 'balcony', 'bank',
  'bargain', 'basement', 'basket', 'battery', 'beach', 'beginner', 'bill', 'blanket', 'block',
  'board', 'booking', 'border', 'bottom', 'branch', 'break', 'breakfast', 'bridge', 'brochure',
  'budget', 'building', 'bus', 'business', 'busy', 'cabin', 'cafe', 'cafeteria', 'calendar',
  'call', 'camera', 'camp', 'campsite', 'canal', 'cancel', 'card', 'career', 'carpet', 'carry',
  'cash', 'castle', 'catalogue', 'catch', 'celebrate', 'center', 'certificate', 'chair', 'change',
  'channel', 'charge', 'cheap', 'check', 'checkout', 'chemist', 'cheque', 'cinema', 'city',
  'class', 'cleaner', 'clear', 'climate', 'clinic', 'cloakroom', 'clock', 'close', 'clothes',
  'cloud', 'club', 'coach', 'coast', 'coat', 'coffee', 'coin', 'collect', 'college', 'color',
  'comfortable', 'concert', 'confirm', 'convenient', 'cook', 'cool', 'corner', 'corridor',
  'cost', 'cottage', 'counter', 'country', 'course', 'court', 'credit', 'cross', 'crossing',
  'crowded', 'currency', 'curtain', 'customs', 'cycle', 'daily', 'date', 'delay', 'deliver',
  'department', 'departure', 'deposit', 'desk', 'destination', 'detail', 'diary', 'dictionary',
  'difference', 'direction', 'disabled', 'discount', 'display', 'document', 'door', 'double',
  'downstairs', 'downtown', 'drawer', 'drink', 'drive', 'driver', 'dry', 'early', 'east',
  'education', 'elevator', 'email', 'emergency', 'empty', 'end', 'engine', 'enquire', 'enter',
  'entrance', 'envelope', 'environment', 'equipment', 'evening', 'event', 'everywhere', 'exam',
  'exchange', 'exhibition', 'exit', 'expensive', 'extra', 'facility', 'factory', 'fair', 'far',
  'fare', 'farm', 'fast', 'fax', 'fee', 'ferry', 'festival', 'field', 'file', 'fill', 'film',
  'final', 'find', 'fine', 'fire', 'first', 'fit', 'flat', 'flight', 'floor', 'flour', 'fog',
  'folder', 'follow', 'food', 'footpath', 'forecast', 'foreign', 'forest', 'forget', 'form',
  'free', 'fresh', 'fridge', 'friend', 'front', 'fruit', 'full', 'furniture', 'further', 'gallery',
  'gap', 'garage', 'garden', 'gas', 'gate', 'gift', 'glass', 'glove', 'goal', 'goods', 'grade',
  'gram', 'grandparent', 'ground', 'group', 'guarantee', 'guest', 'guide', 'guidebook', 'gym',
  'hairdresser', 'half', 'hall', 'handbag', 'harbor', 'headache', 'health', 'heating', 'heavy',
  'height', 'helicopter', 'helpful', 'highway', 'hill', 'hire', 'history', 'hobby', 'holiday',
  'homework', 'hospital', 'hostel', 'hotel', 'hour', 'housework', 'hurry', 'ice', 'ill',
  'include', 'indoor', 'industry', 'information', 'ingredient', 'ink', 'inquiry', 'inside',
  'instead', 'instruction', 'instrument', 'insurance', 'intermediate', 'international', 'internet',
  'interview', 'invitation', 'invite', 'island', 'item', 'jacket', 'jeans', 'jewellery', 'job',
  'join', 'journey', 'juice', 'junction', 'key', 'keyboard', 'kilogram', 'kilometer', 'kitchen',
  'lake', 'lamp', 'land', 'landscape', 'language', 'laptop', 'large', 'last', 'late', 'laugh',
  'laundry', 'leather', 'leave', 'lecture', 'left', 'leisure', 'lemon', 'lend', 'length',
  'lesson', 'letter', 'level', 'library', 'license', 'lift', 'light', 'line', 'link', 'list',
  'liter', 'local', 'location', 'lock', 'locker', 'lonely', 'long', 'look', 'loose', 'lorry',
  'lost', 'loud', 'lounge', 'low', 'luggage', 'lunch', 'machine', 'magazine', 'mail', 'main',
  'manager', 'map', 'market', 'match', 'material', 'meal', 'measure', 'meat', 'mechanic',
  'medicine', 'medium', 'meet', 'meeting', 'member', 'menu', 'message', 'metal', 'meter',
  'midnight', 'mile', 'milk', 'minute', 'mirror', 'miss', 'mistake', 'mobile', 'modern',
  'moment', 'money', 'monitor', 'month', 'monument', 'morning', 'motorway', 'mountain', 'museum',
  'music', 'nationality', 'nature', 'near', 'neighborhood', 'newspaper', 'night', 'north', 'note',
  'notebook', 'notice', 'number', 'nurse', 'office', 'open', 'opera', 'opposite', 'orange',
  'order', 'outdoor', 'outside', 'oven', 'over', 'overnight', 'pack', 'package', 'page', 'pain',
  'pair', 'palace', 'paper', 'parcel', 'park', 'parking', 'part', 'partner', 'party', 'pass',
  'passenger', 'passport', 'path', 'patient', 'pattern', 'pause', 'pavement', 'pay', 'peaceful',
  'pen', 'pencil', 'petrol', 'pharmacy', 'phone', 'photo', 'photograph', 'piano', 'picnic',
  'picture', 'piece', 'pilot', 'platform', 'play', 'playground', 'please', 'pocket', 'point',
  'police', 'polite', 'pool', 'popular', 'port', 'post', 'postcard', 'poster', 'pound',
  'practice', 'prefer', 'prepare', 'present', 'price', 'print', 'printer', 'prize', 'problem',
  'program', 'project', 'promise', 'public', 'pull', 'pupil', 'purse', 'push', 'put', 'quarter',
  'question', 'queue', 'quick', 'quiet', 'radio', 'rail', 'railway', 'rain', 'raincoat', 'raise',
  'reach', 'read', 'ready', 'real', 'reason', 'receipt', 'receive', 'reception', 'recipe',
  'recommend', 'record', 'refreshments', 'refund', 'register', 'registration', 'regular',
  'remember', 'remind', 'rent', 'repair', 'repeat', 'replace', 'reply', 'report', 'request',
  'reserve', 'reservation', 'resort', 'rest', 'restaurant', 'return', 'review', 'ride', 'right',
  'ring', 'river', 'road', 'roast', 'rock', 'roof', 'room', 'round', 'roundabout', 'route',
  'row', 'rubber', 'rug', 'rule', 'run', 'safe', 'sail', 'salad', 'sale', 'salesperson', 'salt',
  'same', 'sand', 'sandwich', 'save', 'scarf', 'schedule', 'school', 'science', 'scissors',
  'scooter', 'score', 'screen', 'sea', 'search', 'season', 'seat', 'second', 'secondary',
  'secret', 'section', 'see', 'select', 'sell', 'send', 'sentence', 'separate', 'series',
  'serious', 'serve', 'service', 'session', 'set', 'several', 'shade', 'shadow', 'shake',
  'shall', 'shape', 'share', 'sharp', 'sheet', 'shelf', 'shift', 'shine', 'ship', 'shirt',
  'shoe', 'shop', 'shopping', 'shore', 'short', 'shorts', 'shoulder', 'shout', 'show', 'shower',
  'shut', 'side', 'sightseeing', 'sign', 'signature', 'silent', 'silk', 'silver', 'similar',
  'simple', 'single', 'sink', 'sir', 'sister', 'sit', 'site', 'size', 'skate', 'ski', 'skill',
  'skirt', 'sky', 'sleep', 'slice', 'slip', 'slow', 'small', 'smell', 'smile', 'smoke', 'snack',
  'snow', 'soap', 'soccer', 'sock', 'sofa', 'soft', 'software', 'soil', 'sold', 'solve', 'some',
  'son', 'song', 'soon', 'sorry', 'sort', 'sound', 'soup', 'south', 'souvenir', 'space',
  'spare', 'speak', 'speaker', 'special', 'speed', 'spell', 'spend', 'spice', 'spill', 'spinach',
  'sport', 'spot', 'spring', 'square', 'stadium', 'staff', 'stage', 'stairs', 'stamp', 'stand',
  'star', 'start', 'station', 'statue', 'stay', 'steak', 'steal', 'steam', 'steep', 'step',
  'stick', 'still', 'stomach', 'stone', 'stop', 'store', 'storm', 'story', 'straight', 'strange',
  'strawberry', 'stream', 'street', 'stress', 'strict', 'strike', 'stripe', 'strong', 'student',
  'studio', 'study', 'stuff', 'style', 'subject', 'subway', 'succeed', 'success', 'sugar',
  'suggest', 'suit', 'suitable', 'suitcase', 'summer', 'sun', 'sunglasses', 'sunny', 'supermarket',
  'supper', 'supply', 'support', 'suppose', 'sure', 'surf', 'surname', 'surprise', 'sweater',
  'sweep', 'sweet', 'swim', 'swimming', 'switch', 'table', 'tablet', 'take', 'talk', 'tall',
  'tap', 'tape', 'taste', 'taxi', 'tea', 'teach', 'team', 'tear', 'teenager', 'telephone',
  'television', 'tell', 'temperature', 'tennis', 'tent', 'term', 'terrible', 'test', 'text',
  'theater', 'theme', 'then', 'there', 'thermometer', 'thick', 'thin', 'thing', 'think',
  'thirsty', 'thorough', 'though', 'thought', 'thriller', 'throat', 'through', 'throw', 'thumb',
  'thunder', 'ticket', 'tidy', 'tie', 'tiger', 'tight', 'tights', 'till', 'time', 'timetable',
  'tin', 'tiny', 'tip', 'tired', 'title', 'toast', 'today', 'toe', 'together', 'toilet',
  'tomato', 'tomorrow', 'tongue', 'tonight', 'tool', 'tooth', 'toothache', 'toothbrush',
  'toothpaste', 'top', 'topic', 'total', 'touch', 'tour', 'tourism', 'tourist', 'toward',
  'towel', 'tower', 'town', 'toy', 'track', 'trade', 'tradition', 'traffic', 'train', 'trainer',
  'tram', 'transfer', 'translate', 'transport', 'travel', 'tray', 'tree', 'trend', 'trick',
  'trip', 'trolley', 'trouble', 'trousers', 'truck', 'true', 'trumpet', 'trust', 'truth', 'try',
  'tube', 'tune', 'tunnel', 'turkey', 'turn', 'turning', 'twice', 'twin', 'type', 'typical',
  'tyre', 'umbrella', 'unable', 'uncle', 'under', 'underground', 'underneath', 'underpants',
  'understand', 'uniform', 'union', 'unit', 'university', 'unless', 'until', 'unusual', 'update',
  'upon', 'upset', 'upstairs', 'urgent', 'use', 'useful', 'usual', 'vacation', 'valley',
  'valuable', 'value', 'van', 'vanilla', 'variety', 'various', 'vase', 'vegetable', 'vegetarian',
  'vehicle', 'very', 'video', 'view', 'village', 'violin', 'visa', 'visit', 'visitor',
  'vocabulary', 'voice', 'volleyball', 'volume', 'vote', 'vowel', 'wait', 'waiter', 'waitress',
  'wake', 'walk', 'wall', 'wallet', 'want', 'wardrobe', 'warm', 'warn', 'wash', 'waste',
  'watch', 'water', 'waterfall', 'wave', 'way', 'weak', 'wear', 'weather', 'web', 'website',
  'wedding', 'week', 'weekday', 'weekend', 'weekly', 'weigh', 'weight', 'welcome', 'well',
  'west', 'western', 'wet', 'whale', 'wheel', 'wheelchair', 'when', 'whenever', 'where',
  'wherever', 'whether', 'which', 'while', 'white', 'whole', 'whose', 'wide', 'wife', 'wild',
  'wildlife', 'will', 'willing', 'win', 'wind', 'window', 'windy', 'wing', 'winner', 'winter',
  'wipe', 'wire', 'wise', 'wish', 'with', 'within', 'without', 'woman', 'wonder', 'wonderful',
  'wood', 'wooden', 'wool', 'word', 'work', 'worker', 'workshop', 'world', 'worry', 'worse',
  'worst', 'worth', 'would', 'wound', 'wrap', 'write', 'writer', 'wrong', 'yard', 'year',
  'yellow', 'yesterday', 'yet', 'yogurt', 'young', 'youth', 'zero', 'zone', 'zoo'
];

const ACADEMIC_READING_SYNONYMS = [
  'abandon', 'abstract', 'abundant', 'accelerate', 'accessible', 'accommodate', 'accumulate',
  'accurate', 'acknowledge', 'acquire', 'acute', 'adapt', 'adequate', 'adhere', 'adjacent',
  'adjust', 'administer', 'adverse', 'advocate', 'aesthetic', 'affiliate', 'affirm', 'affluent',
  'aggravate', 'aggregate', 'allocate', 'alter', 'alternative', 'ambiguous', 'amend', 'ample',
  'analogous', 'anticipate', 'apparent', 'appeal', 'applicable', 'appreciate', 'approach',
  'appropriate', 'approximate', 'arbitrary', 'arduous', 'assert', 'assess', 'assign',
  'assimilate', 'associate', 'assume', 'assure', 'astonish', 'attach', 'attain', 'attempt',
  'attribute', 'augment', 'authentic', 'authorize', 'autonomous', 'available', 'avert',
  'ban', 'barren', 'bias', 'boost', 'boundary', 'breach', 'breakthrough', 'brief', 'brisk',
  'brittle', 'broaden', 'buffer', 'burden', 'bypass', 'calibrate', 'capable', 'capacity',
  'catalyst', 'categorize', 'cease', 'chronic', 'chronicle', 'circulate', 'cite', 'clarify',
  'classify', 'climate', 'cling', 'cluster', 'coalesce', 'coarse', 'coexist', 'cognitive',
  'coherent', 'coincide', 'collaborate', 'collapse', 'collective', 'collide', 'commence',
  'commodity', 'comparable', 'compatible', 'compel', 'compensate', 'competent', 'compile',
  'complement', 'complex', 'comply', 'component', 'comprehend', 'comprehensive', 'comprise',
  'compromise', 'conceal', 'concede', 'conceive', 'concentrate', 'conception', 'concise',
  'conclude', 'concur', 'condemn', 'condense', 'conduct', 'confer', 'confine', 'confirm',
  'conflict', 'conform', 'confront', 'conjecture', 'connect', 'conscious', 'consecutive',
  'consensus', 'consent', 'consequence', 'conserve', 'considerable', 'consistent', 'consolidate',
  'conspicuous', 'constant', 'constitute', 'constrain', 'construct', 'consult', 'consume',
  'contaminate', 'contemplate', 'contemporary', 'contend', 'content', 'context', 'contiguous',
  'contingent', 'contradict', 'contrary', 'contrast', 'contribute', 'controversy', 'convene',
  'conventional', 'converge', 'converse', 'convert', 'convey', 'convict', 'convince',
  'cooperate', 'coordinate', 'cope', 'core', 'correlate', 'correspond', 'corroborate', 'corrupt',
  'counteract', 'counterpart', 'credible', 'criterion', 'critical', 'crucial', 'crude',
  'culminate', 'cultivate', 'cumulative', 'curb', 'curious', 'current', 'curtail', 'cycle',
  'debate', 'debris', 'decade', 'decay', 'deceive', 'decipher', 'decline', 'dedicate', 'deduce',
  'deem', 'defect', 'defend', 'defer', 'deficient', 'define', 'definite', 'deflect', 'degrade',
  'deliberate', 'delicate', 'demarcate', 'demise', 'demolish', 'demonstrate', 'denote',
  'dense', 'deny', 'depart', 'depict', 'deplete', 'deploy', 'deposit', 'depress', 'deprive',
  'derive', 'descend', 'designate', 'detach', 'detect', 'deter', 'deteriorate', 'determine',
  'detrimental', 'devastate', 'deviate', 'devise', 'devote', 'diagnose', 'dictate', 'differentiate',
  'diffuse', 'digest', 'dilemma', 'diligent', 'dilute', 'dimension', 'diminish', 'disrupt',
  'disseminate', 'dissent', 'dissipate', 'distinct', 'distinguish', 'distort', 'distract',
  'distribute', 'diverge', 'diverse', 'divert', 'doctrine', 'document', 'domain', 'domestic',
  'dominate', 'dormant', 'drastic', 'drawback', 'dubious', 'duplicate', 'durable', 'duration',
  'dwindle', 'dynamic', 'eccentric', 'eclipse', 'ecology', 'economy', 'edifice', 'effective',
  'efficient', 'elaborate', 'elastic', 'elevate', 'elicit', 'eligible', 'eliminate', 'eloquent',
  'elucidate', 'elude', 'emancipate', 'embark', 'embed', 'embody', 'embrace', 'emerge',
  'eminent', 'emit', 'empirical', 'emulate', 'enable', 'enact', 'encompass', 'encounter',
  'encroach', 'endanger', 'endeavor', 'endorse', 'endow', 'endure', 'enforce', 'engage',
  'engender', 'enhance', 'enlighten', 'enormous', 'enrich', 'enroll', 'ensue', 'ensure',
  'entail', 'enterprise', 'entitle', 'entity', 'envisage', 'ephemeral', 'epidemic', 'episode',
  'epitome', 'equate', 'equilibrium', 'equip', 'equivalent', 'eradicate', 'erode', 'erratic',
  'escalate', 'essential', 'establish', 'esteem', 'estimate', 'eternal', 'ethical', 'evade',
  'evaluate', 'evaporate', 'eventually', 'evoke', 'evolve', 'exacerbate', 'exaggerate',
  'exceed', 'excerpt', 'excessive', 'exclude', 'exclusive', 'execute', 'exemplify', 'exempt',
  'exert', 'exhaust', 'exhibit', 'expand', 'expedite', 'expel', 'expenditure', 'expertise',
  'expire', 'explicit', 'exploit', 'explore', 'expose', 'exquisite', 'extend', 'extensive',
  'external', 'extinct', 'extract', 'extravagant', 'fabricate', 'facilitate', 'faction',
  'factor', 'faculty', 'fallacy', 'falter', 'famine', 'fatigue', 'feasible', 'feature',
  'feeble', 'fertile', 'finite', 'flaw', 'flexible', 'flourish', 'fluctuate', 'focus',
  'forbid', 'forecast', 'formidable', 'formulate', 'foster', 'foundation', 'fraction',
  'fracture', 'fragile', 'fragment', 'framework', 'fraud', 'frequent', 'friction', 'frugal',
  'frustrate', 'fulfill', 'fundamental', 'furnish', 'furthermore', 'futile', 'gauge',
  'generate', 'generic', 'genuine', 'glimpse', 'global', 'grasp', 'gratify', 'gravity',
  'gregarious', 'grievance', 'guarantee', 'guideline', 'habitat', 'halt', 'hamper', 'harass',
  'harbor', 'harness', 'harsh', 'hasten', 'hazard', 'heed', 'hegemony', 'heighten', 'heredity',
  'heritage', 'heterogeneous', 'hierarchy', 'highlight', 'hinder', 'homogeneous', 'horizon',
  'hostile', 'hover', 'humble', 'hybrid', 'hypothesis', 'identical', 'identify', 'ideology',
  'idle', 'ignite', 'ignore', 'illuminate', 'illusion', 'illustrate', 'immerse', 'imminent',
  'immune', 'impact', 'impair', 'impart', 'impede', 'imperative', 'implement', 'implicate',
  'implicit', 'imply', 'impose', 'impoverish', 'improvise', 'impulse', 'inadequate',
  'inadvertent', 'incentive', 'incite', 'incline', 'incorporate', 'increment', 'incur',
  'indifferent', 'indigenous', 'indispensable', 'induce', 'indulge', 'inequality',
  'inevitable', 'infer', 'infinite', 'inflate', 'inflict', 'influence', 'infrastructure',
  'ingenious', 'inhabit', 'inherent', 'inherit', 'inhibit', 'initial', 'initiate', 'innovate',
  'input', 'inquiry', 'insight', 'insist', 'inspect', 'inspire', 'install', 'instance',
  'instigate', 'instinct', 'institute', 'instruct', 'insufficient', 'intact', 'intangible',
  'integral', 'integrate', 'integrity', 'intellect', 'intense', 'intensify', 'intent',
  'interact', 'intervene', 'intimate', 'intricate', 'intrigue', 'intrinsic', 'inundate',
  'invade', 'invalid', 'invaluable', 'invariant', 'inventory', 'inverse', 'investigate',
  'invoke', 'involve', 'ironic', 'irrational', 'irreversible', 'isolate', 'issue', 'jeopardize',
  'joint', 'justify', 'keen', 'kinship', 'landmark', 'latent', 'launch', 'legacy', 'legitimate',
  'lenient', 'leverage', 'liable', 'liberal', 'liberate', 'linger', 'link', 'literal',
  'livelihood', 'locale', 'lucid', 'lucrative', 'magnitude', 'maintain', 'malignant',
  'malleable', 'mandate', 'manifest', 'manipulate', 'manual', 'margin', 'marine', 'marked',
  'massive', 'materialize', 'mature', 'maximize', 'meager', 'measure', 'mechanism', 'mediate',
  'medieval', 'medium', 'melancholy', 'merge', 'merit', 'metaphor', 'meticulous', 'migrate',
  'mild', 'militant', 'mimic', 'miniscule', 'minimal', 'minimize', 'minor', 'mitigate',
  'mobile', 'moderate', 'modernize', 'modify', 'modulate', 'momentum', 'monopolize',
  'monotonous', 'monument', 'moral', 'mortal', 'motivate', 'mount', 'mourn', 'multitude',
  'mundane', 'municipal', 'mutual', 'myriad', 'naive', 'narrative', 'native', 'navigate',
  'negate', 'negative', 'neglect', 'negligible', 'negotiate', 'neutral', 'nomadic', 'nominal',
  'norm', 'notable', 'notion', 'notorious', 'novel', 'nuance', 'nuclear', 'nurture', 'nutrition',
  'objective', 'obligate', 'oblivious', 'obscure', 'observe', 'obsolete', 'obstacle',
  'obstinate', 'obstruct', 'obtain', 'obvious', 'occasion', 'occupy', 'occur', 'odd', 'offend',
  'offset', 'omit', 'ominous', 'ongoing', 'opaque', 'operate', 'opponent', 'opportunity',
  'oppose', 'oppress', 'optimal', 'optimistic', 'option', 'orbit', 'orchestrate', 'order',
  'organic', 'organism', 'orient', 'origin', 'ornament', 'orthodox', 'oscillate', 'ostensible',
  'outcome', 'outdated', 'outlook', 'output', 'outset', 'outweigh', 'overall', 'overcome',
  'overlook', 'overt', 'overturn', 'overwhelm', 'pace', 'pacify', 'pact', 'palpable', 'paradox',
  'parallel', 'paramount', 'parody', 'partial', 'participate', 'particular', 'partisan',
  'passive', 'patent', 'patron', 'pattern', 'peak', 'peculiar', 'pedestrian', 'peer', 'penalty',
  'penetrate', 'perceive', 'perception', 'perennial', 'peripheral', 'perish', 'permanent',
  'permeate', 'permit', 'perpetuate', 'perplex', 'persecute', 'persevere', 'persist',
  'perspective', 'persuade', 'pertinent', 'pervasive', 'pessimistic', 'phase', 'phenomenon',
  'philanthropy', 'pioneer', 'pivotal', 'placid', 'plague', 'plausible', 'pledge', 'plentiful',
  'plight', 'plot', 'plunge', 'polarize', 'policy', 'ponder', 'popular', 'portion', 'portray',
  'pose', 'positive', 'possess', 'postpone', 'postulate', 'potent', 'potential', 'poverty',
  'pragmatic', 'praise', 'precarious', 'precede', 'precedent', 'precise', 'preclude',
  'predator', 'predecessor', 'predict', 'predominant', 'preface', 'prefer', 'prejudice',
  'preliminary', 'premise', 'premium', 'prescribe', 'preserve', 'preside', 'prestige',
  'presume', 'prevail', 'prevalent', 'prevent', 'previous', 'prey', 'primary', 'prime',
  'primitive', 'principal', 'principle', 'prior', 'priority', 'private', 'privilege',
  'probe', 'proceed', 'process', 'proclaim', 'procure', 'prodigious', 'produce', 'productive',
  'profess', 'proficient', 'profile', 'profit', 'profound', 'profuse', 'prohibit', 'project',
  'proliferate', 'prolific', 'prolong', 'prominent', 'promise', 'promote', 'prompt', 'prone',
  'propagate', 'propel', 'proper', 'proportion', 'propose', 'proposition', 'prospect',
  'prosper', 'protagonist', 'protect', 'protest', 'prototype', 'protract', 'prove', 'provide',
  'provincial', 'provision', 'provoke', 'prudent', 'publicize', 'pursue', 'puzzle', 'qualify',
  'quantify', 'quarrel', 'quest', 'radical', 'ramification', 'random', 'range', 'rank', 'rapid',
  'rare', 'ratify', 'rational', 'raw', 'react', 'realize', 'realm', 'reap', 'reassure',
  'rebel', 'recede', 'recession', 'reciprocal', 'reckon', 'reclaim', 'recognize', 'reconcile',
  'reconstruct', 'recover', 'recruit', 'rectify', 'recur', 'redeem', 'reduce', 'redundant',
  'refer', 'refine', 'reflect', 'reform', 'refrain', 'refute', 'regard', 'regardless',
  'regenerate', 'regime', 'region', 'register', 'regulate', 'rehabilitate', 'reign',
  'reinforce', 'reject', 'relapse', 'relate', 'relative', 'relax', 'release', 'relentless',
  'relevant', 'reliable', 'relic', 'relieve', 'relinquish', 'reluctant', 'rely', 'remain',
  'remark', 'remedy', 'reminiscent', 'remnant', 'remote', 'remove', 'renaissance', 'render',
  'renew', 'renounce', 'renovate', 'renowned', 'repeal', 'repeat', 'repel', 'repertoire',
  'replace', 'replicate', 'report', 'represent', 'repress', 'reproach', 'reproduce',
  'repudiate', 'reputation', 'request', 'require', 'requisite', 'rescue', 'research',
  'resemble', 'resent', 'reserve', 'reside', 'resident', 'residual', 'resign', 'resilient',
  'resist', 'resolve', 'resort', 'resource', 'respect', 'respective', 'respond', 'responsible',
  'restore', 'restrain', 'restrict', 'result', 'resume', 'retain', 'retaliate', 'retard',
  'retire', 'retort', 'retract', 'retreat', 'retrieve', 'retrospect', 'reveal', 'revenge',
  'revenue', 'revere', 'reverse', 'revert', 'review', 'revise', 'revitalize', 'revive',
  'revoke', 'revolution', 'reward', 'rhetoric', 'rhythm', 'ridicule', 'rigorous', 'rigid',
  'risk', 'ritual', 'rival', 'robust', 'rotate', 'route', 'routine', 'rudimentary', 'ruin',
  'rupture', 'rural', 'sacred', 'sacrifice', 'safeguard', 'sagacious', 'salient', 'sanction',
  'sanitation', 'sarcastic', 'saturate', 'scale', 'scan', 'scandal', 'scarce', 'scatter',
  'scenario', 'skeptic', 'schedule', 'scheme', 'scholar', 'scope', 'score', 'scorn',
  'scramble', 'scrape', 'scrutiny', 'sculpt', 'seamless', 'search', 'secluded', 'secondary',
  'secret', 'secular', 'secure', 'sedentary', 'seek', 'seem', 'segment', 'segregate', 'seize',
  'select', 'selective', 'self-sufficient', 'senior', 'sensation', 'sense', 'sensible',
  'sensitive', 'sentiment', 'separate', 'sequence', 'serene', 'series', 'serve', 'session',
  'settle', 'sever', 'severe', 'shallow', 'shape', 'share', 'shatter', 'shelter', 'shift',
  'shock', 'shortage', 'shrewd', 'shrink', 'shun', 'shuffle', 'shy', 'sibling', 'significant',
  'similar', 'simulate', 'simultaneous', 'sincere', 'single', 'singular', 'sinister', 'site',
  'situate', 'skeptical', 'sketch', 'skill', 'skim', 'skip', 'slack', 'slander', 'slaughter',
  'slender', 'slight', 'slip', 'slope', 'sluggish', 'slump', 'smart', 'smash', 'smooth',
  'snatch', 'sneak', 'sober', 'sociable', 'social', 'solar', 'sole', 'solemn', 'solicit',
  'solid', 'solidarity', 'solitary', 'soluble', 'solution', 'solve', 'somber', 'soothe',
  'sophisticated', 'sordid', 'source', 'sovereign', 'span', 'spare', 'spark', 'sparse',
  'spatial', 'spawn', 'species', 'specific', 'specify', 'specimen', 'spectacle', 'spectator',
  'spectrum', 'speculate', 'sphere', 'spill', 'spin', 'spiral', 'spite', 'splendid', 'split',
  'spoil', 'sponsor', 'spontaneous', 'sporadic', 'spot', 'spread', 'spring', 'sprout', 'spur',
  'spurious', 'squander', 'stable', 'stack', 'staff', 'stage', 'stagger', 'stagnant', 'stain',
  'stake', 'stale', 'stall', 'stance', 'standard', 'standpoint', 'staple', 'stark', 'startle',
  'starve', 'state', 'static', 'stationary', 'statistics', 'statue', 'status', 'staunch',
  'stay', 'steady', 'steep', 'steer', 'stem', 'stereotype', 'sterile', 'stern', 'stick',
  'stifle', 'stigma', 'still', 'stimulate', 'stingy', 'stir', 'stock', 'stoic', 'store',
  'straightforward', 'strain', 'strand', 'strategy', 'stratify', 'stray', 'streak', 'stream',
  'streamline', 'strength', 'strenuous', 'stress', 'stretch', 'strict', 'stride', 'strife',
  'strike', 'stringent', 'strip', 'strive', 'stroke', 'structure', 'struggle', 'stubborn',
  'stumble', 'stun', 'stunt', 'sturdy', 'style', 'subdue', 'subject', 'sublime', 'submerge',
  'submit', 'subordinate', 'subscribe', 'subsequent', 'subside', 'subsidy', 'substance',
  'substantial', 'substantiate', 'substitute', 'subtle', 'subtract', 'suburb', 'subvert',
  'succeed', 'successive', 'succinct', 'succumb', 'suck', 'suffer', 'sufficient', 'suffocate',
  'suggest', 'suit', 'suite', 'sum', 'summarize', 'summary', 'summit', 'summon', 'superficial',
  'superfluous', 'superior', 'supersede', 'supervise', 'supplement', 'supply', 'support',
  'suppose', 'suppress', 'supreme', 'surface', 'surge', 'surmise', 'surpass', 'surplus',
  'surrender', 'surround', 'surveillance', 'survey', 'survive', 'susceptible', 'suspect',
  'suspend', 'sustain', 'swallow', 'swamp', 'swap', 'swarm', 'sway', 'swear', 'sweep', 'swell',
  'swerve', 'swift', 'swing', 'switch', 'symbol', 'symmetry', 'sympathy', 'symptom',
  'synchronize', 'syndrome', 'synthesis', 'synthetic', 'system', 'tackle', 'tact', 'tactic',
  'tag', 'tailor', 'taint', 'talent', 'tame', 'tamper', 'tangible', 'tangle', 'tantamount',
  'tap', 'target', 'tariff', 'tarnish', 'task', 'tax', 'tease', 'technique', 'technology',
  'tedious', 'teem', 'temper', 'temperate', 'template', 'tempo', 'temporary', 'tempt',
  'tenacious', 'tenant', 'tend', 'tendency', 'tender', 'tense', 'tension', 'tentative',
  'tenuous', 'term', 'terminal', 'terminate', 'terrain', 'terrestrial', 'territory', 'terse',
  'testify', 'texture', 'theme', 'theory', 'therapy', 'thereby', 'thermal', 'thesis',
  'thorough', 'threat', 'threshold', 'thrift', 'thrive', 'throttle', 'throughout', 'thrust',
  'thwart', 'tide', 'tidy', 'tier', 'tilt', 'timber', 'timid', 'tinge', 'tint', 'tire',
  'tissue', 'title', 'toil', 'token', 'tolerate', 'toll', 'tone', 'topic', 'topple', 'torment',
  'torrent', 'torture', 'total', 'touch', 'tough', 'tour', 'tout', 'toxic', 'trace', 'track',
  'tract', 'trade', 'tradition', 'traffic', 'tragic', 'trail', 'trait', 'traitor', 'trample',
  'tranquil', 'transcend', 'transcribe', 'transfer', 'transform', 'transient', 'transit',
  'transition', 'translate', 'transmit', 'transparent', 'transplant', 'transport', 'trap',
  'trauma', 'traverse', 'treasure', 'treat', 'treaty', 'trek', 'tremble', 'tremendous',
  'trend', 'trespass', 'trial', 'tribe', 'tribute', 'trick', 'trickle', 'trifle', 'trigger',
  'trim', 'trite', 'triumph', 'trivial', 'troupe', 'truce', 'true', 'truncate', 'trust',
  'truth', 'tuition', 'tumble', 'tumult', 'tune', 'tunnel', 'turbulent', 'turmoil', 'turn',
  'tutor', 'twist', 'typical', 'tyranny', 'ubiquitous', 'ultimate', 'unanimous', 'unaware',
  'unbiased', 'uncanny', 'uncertain', 'undergo', 'underlying', 'undermine', 'understand',
  'undertake', 'undo', 'undulate', 'unearth', 'unfold', 'uniform', 'unify', 'unique', 'unit',
  'unite', 'universal', 'unleash', 'unlike', 'unlikely', 'unprecedented', 'unravel',
  'unscrupulous', 'untangle', 'unveil', 'uphold', 'upset', 'urban', 'urge', 'urgent', 'usage',
  'usher', 'usual', 'usurp', 'utility', 'utilize', 'utmost', 'utter', 'vacant', 'vacillate',
  'vacuum', 'vague', 'vain', 'valid', 'validate', 'value', 'vanish', 'vanity', 'variable',
  'variant', 'variety', 'various', 'vary', 'vast', 'vehement', 'vehicle', 'veil', 'velocity',
  'venerate', 'venture', 'verbal', 'verdict', 'verify', 'versatile', 'verse', 'version',
  'versus', 'vertical', 'vessel', 'vestige', 'veteran', 'veto', 'vex', 'via', 'viable',
  'vibrate', 'vicinity', 'vicious', 'victim', 'victory', 'vie', 'view', 'vigilant',
  'vigorous', 'vile', 'vindicate', 'violate', 'violent', 'virtual', 'virtue', 'virus',
  'visible', 'vision', 'visual', 'vital', 'vivid', 'vocal', 'vocation', 'vogue', 'void',
  'volatile', 'volition', 'volume', 'voluntary', 'volunteer', 'vote', 'vouch', 'vow', 'voyage',
  'vulgar', 'vulnerable', 'wade', 'wage', 'waive', 'wake', 'wan', 'wander', 'wane', 'wanton',
  'ward', 'warehouse', 'wary', 'warrant', 'waste', 'watch', 'wave', 'waver', 'way', 'weak',
  'wealth', 'weapon', 'wear', 'weary', 'weave', 'wedge', 'weigh', 'weird', 'welcome',
  'welfare', 'well-being', 'whereas', 'whereby', 'whether', 'whim', 'whirl', 'whisper',
  'wholesale', 'wholesome', 'wicked', 'wide', 'widespread', 'wield', 'wild', 'wily', 'willing',
  'wilt', 'win', 'wind', 'wipe', 'wisdom', 'wish', 'wit', 'withdraw', 'wither', 'withhold',
  'withstand', 'witness', 'witty', 'wizard', 'wobble', 'woe', 'wonder', 'woo', 'word', 'work',
  'worry', 'worsen', 'worship', 'worth', 'worthy', 'wound', 'wrap', 'wrath', 'wreak', 'wreck',
  'wrench', 'wrestle', 'wretched', 'wring', 'wrinkle', 'write', 'writhe', 'wrong', 'yearn',
  'yield', 'zeal', 'zenith', 'zest', 'zone'
];

const IELTS_LISTENING_WORDS = [
  'accommodation', 'account', 'accountant', 'admission', 'adventure', 'agency', 'agenda',
  'agreement', 'agriculture', 'airline', 'airport', 'aisle', 'alarm', 'allergy', 'allowance',
  'annual', 'apartment', 'apology', 'appliance', 'applicant', 'application', 'appointment',
  'architecture', 'archive', 'area', 'arrangement', 'assignment', 'assistant', 'association',
  'athlete', 'atmosphere', 'attachment', 'attendance', 'auditorium', 'author', 'authority',
  'available', 'avenue', 'average', 'award', 'backpacking', 'badge', 'baggage', 'bakery',
  'balance', 'balcony', 'bamboo', 'banquet', 'bargain', 'basement', 'battery', 'bay', 'beach',
  'beginner', 'behavior', 'benefit', 'beverage', 'bicycle', 'biology', 'blanket', 'block',
  'blog', 'board', 'boat', 'bonus', 'booking', 'booklet', 'border', 'botanical', 'boundary',
  'branch', 'brand', 'breakfast', 'bridge', 'brief', 'broadcast', 'brochure', 'bronze', 'budget',
  'buffet', 'building', 'bulletin', 'bungalow', 'business', 'cabin', 'cabinet', 'cable', 'cafe',
  'cafeteria', 'calendar', 'calm', 'camera', 'camp', 'campaign', 'campus', 'canal', 'cancel',
  'candidate', 'canoe', 'canteen', 'canvas', 'capacity', 'capital', 'captain', 'caravan', 'carbon',
  'career', 'cargo', 'carpenter', 'carpet', 'carriage', 'case', 'cash', 'cashier', 'cassette',
  'castle', 'catalogue', 'category', 'cater', 'cathedral', 'cattle', 'cave', 'ceiling',
  'celebration', 'cell', 'cement', 'census', 'century', 'ceramic', 'ceremony', 'certificate',
  'chair', 'chairman', 'challenge', 'chamber', 'championship', 'chance', 'change', 'channel',
  'chapter', 'character', 'charge', 'charity', 'chart', 'charter', 'cheap', 'check', 'checkout',
  'cheese', 'chef', 'chemical', 'chemistry', 'cheque', 'childcare', 'choice', 'choir', 'choose',
  'church', 'cinema', 'circle', 'circuit', 'circular', 'circulation', 'citizen', 'city', 'claim',
  'class', 'classic', 'classroom', 'clay', 'clerk', 'climate', 'clinic', 'clip', 'cloakroom',
  'clock', 'cloth', 'clothing', 'club', 'clue', 'coach', 'coal', 'coast', 'code', 'coffee',
  'coin', 'colleague', 'collect', 'collection', 'college', 'colony', 'column', 'comedy',
  'comfort', 'comment', 'commerce', 'commercial', 'commission', 'committee', 'common',
  'communicate', 'community', 'commute', 'company', 'compare', 'compartment', 'compass',
  'compensate', 'compete', 'competition', 'complain', 'complaint', 'complete', 'complex',
  'component', 'compose', 'compound', 'comprehensive', 'computer', 'concentrate', 'concept',
  'concern', 'concert', 'conclude', 'concrete', 'condition', 'conduct', 'conference',
  'confident', 'confirm', 'conflict', 'congress', 'connect', 'conservation', 'consider',
  'consist', 'console', 'constant', 'construct', 'consult', 'consultant', 'consume', 'consumer',
  'contact', 'contain', 'container', 'contemporary', 'content', 'contest', 'context', 'continent',
  'continue', 'contract', 'contrast', 'contribute', 'control', 'convenient', 'convention',
  'conversation', 'convert', 'convince', 'cook', 'cooker', 'cooperative', 'coordinate', 'copper',
  'copy', 'copyright', 'coral', 'core', 'corn', 'corner', 'corporate', 'corridor', 'cost',
  'costume', 'cottage', 'cotton', 'council', 'counsel', 'count', 'counter', 'countryside',
  'county', 'couple', 'coupon', 'course', 'court', 'courtyard', 'cover', 'craft', 'crash',
  'cream', 'create', 'credit', 'crew', 'cricket', 'crime', 'crisis', 'criterion', 'critic',
  'crop', 'cross', 'crossing', 'crowd', 'crown', 'cruise', 'crystal', 'cue', 'cuisine',
  'cultivate', 'culture', 'cupboard', 'curb', 'cure', 'curious', 'currency', 'current',
  'curriculum', 'curtain', 'curve', 'cushion', 'custom', 'customer', 'customs', 'cycle',
  'cycling', 'cylinder', 'daily', 'dairy', 'dam', 'damage', 'damp', 'danger', 'dark', 'data',
  'database', 'date', 'dawn', 'deadline', 'deal', 'dealer', 'debate', 'debt', 'decade',
  'decay', 'decide', 'decision', 'deck', 'declare', 'decline', 'decorate', 'decrease',
  'dedicate', 'deep', 'deer', 'defeat', 'defect', 'defend', 'define', 'definite', 'degree',
  'delay', 'delegate', 'delete', 'delicate', 'delicious', 'delight', 'deliver', 'delivery',
  'demand', 'demonstrate', 'dense', 'dentist', 'deny', 'depart', 'department', 'departure',
  'depend', 'deposit', 'depress', 'depth', 'deputy', 'derive', 'describe', 'description',
  'desert', 'design', 'designer', 'desire', 'desk', 'dessert', 'destination', 'destroy',
  'detail', 'detect', 'determine', 'develop', 'device', 'devise', 'diagram', 'dial', 'dialect',
  'dialogue', 'diamond', 'diary', 'dictate', 'dictionary', 'diet', 'differ', 'difference',
  'different', 'difficult', 'digest', 'digital', 'dimension', 'dine', 'dining', 'dinner',
  'dinosaur', 'diploma', 'direct', 'direction', 'director', 'directory', 'dirt', 'disabled',
  'disadvantage', 'disagree', 'disappear', 'disappoint', 'disaster', 'disc', 'discipline',
  'discount', 'discover', 'discuss', 'disease', 'dish', 'disk', 'dismiss', 'display', 'dispute',
  'distance', 'distant', 'distinct', 'distinguish', 'distribute', 'district', 'disturb',
  'dive', 'diverse', 'divide', 'division', 'divorce', 'dock', 'doctor', 'document',
  'documentary', 'doll', 'dollar', 'dolphin', 'domain', 'domestic', 'donate', 'donation',
  'donkey', 'door', 'dormitory', 'dose', 'dot', 'double', 'doubt', 'downstairs', 'downtown',
  'dozen', 'draft', 'drag', 'drain', 'drama', 'dramatic', 'draw', 'drawer', 'drawing', 'dream',
  'dress', 'drift', 'drill', 'drink', 'drive', 'driver', 'drop', 'drought', 'drug', 'drum',
  'dry', 'duck', 'due', 'dull', 'dump', 'duration', 'during', 'dusk', 'dust', 'duty', 'dwell',
  'dynamic', 'each', 'eager', 'eagle', 'ear', 'early', 'earn', 'earth', 'earthquake', 'ease',
  'east', 'eastern', 'easy', 'eat', 'echo', 'ecology', 'economic', 'economy', 'edge', 'edit',
  'edition', 'editor', 'educate', 'education', 'effect', 'effective', 'efficient', 'effort',
  'egg', 'eight', 'either', 'elaborate', 'elbow', 'elder', 'elect', 'election', 'electric',
  'electricity', 'electronic', 'element', 'elephant', 'elevate', 'elevator', 'eleven',
  'eligible', 'eliminate', 'else', 'email', 'embassy', 'embrace', 'emerge', 'emergency',
  'emit', 'emotion', 'emphasis', 'emphasize', 'empire', 'employ', 'employee', 'employer',
  'employment', 'empty', 'enable', 'enclose', 'encounter', 'encourage', 'end', 'endanger',
  'endeavor', 'ending', 'endless', 'endorse', 'endure', 'enemy', 'energy', 'enforce', 'engage',
  'engine', 'engineer', 'enhance', 'enjoy', 'enlarge', 'enormous', 'enough', 'enquire',
  'enquiry', 'enrich', 'enroll', 'ensure', 'enter', 'enterprise', 'entertain', 'entertainment',
  'enthusiasm', 'entire', 'entitle', 'entrance', 'entry', 'envelope', 'environment', 'envy',
  'episode', 'equal', 'equip', 'equipment', 'era', 'erase', 'error', 'escape', 'especially',
  'essay', 'essential', 'establish', 'estate', 'estimate', 'etc', 'ethic', 'euro', 'evaluate',
  'evaporate', 'eve', 'even', 'evening', 'event', 'eventually', 'ever', 'every', 'evidence',
  'evident', 'evil', 'evolution', 'evolve', 'exact', 'exaggerate', 'exam', 'examine', 'example',
  'exceed', 'excellent', 'except', 'excess', 'exchange', 'excite', 'exclude', 'excuse',
  'execute', 'executive', 'exercise', 'exhaust', 'exhibit', 'exhibition', 'exist', 'exit',
  'expand', 'expect', 'expedition', 'expense', 'expensive', 'experience', 'experiment',
  'expert', 'explain', 'explode', 'explore', 'export', 'expose', 'express', 'extend',
  'extension', 'extensive', 'extent', 'external', 'extra', 'extract', 'extraordinary',
  'extreme', 'eye', 'fabric', 'face', 'facility', 'fact', 'factor', 'factory', 'faculty',
  'fade', 'fail', 'failure', 'faint', 'fair', 'faith', 'fall', 'false', 'fame', 'familiar',
  'family', 'famous', 'fan', 'fancy', 'fantastic', 'far', 'fare', 'farm', 'farmer', 'fascinate',
  'fashion', 'fast', 'fasten', 'fat', 'fatal', 'fate', 'father', 'fatigue', 'fault', 'favor',
  'favorite', 'fax', 'fear', 'feast', 'feather', 'feature', 'federal', 'fee', 'feed',
  'feedback', 'feel', 'feeling', 'fellow', 'female', 'fence', 'ferry', 'fertile', 'festival',
  'fetch', 'fever', 'few', 'fiber', 'fiction', 'field', 'fierce', 'fifteen', 'fifth', 'fifty',
  'fig', 'fight', 'figure', 'file', 'fill', 'film', 'filter', 'final', 'finance', 'financial',
  'find', 'finding', 'fine', 'finger', 'finish', 'fire', 'fireplace', 'firm', 'first', 'fish',
  'fisherman', 'fit', 'fitness', 'five', 'fix', 'flag', 'flame', 'flash', 'flat', 'flavor',
  'flee', 'fleet', 'flesh', 'flexible', 'flight', 'float', 'flock', 'flood', 'floor', 'flour',
  'flow', 'flower', 'fluent', 'fluid', 'fly', 'focus', 'fog', 'fold', 'folder', 'folk',
  'follow', 'fond', 'food', 'fool', 'foot', 'football', 'footpath', 'for', 'forbid', 'force',
  'forecast', 'forehead', 'foreign', 'foreigner', 'forest', 'forever', 'forget', 'forgive',
  'fork', 'form', 'formal', 'format', 'former', 'formula', 'fort', 'forth', 'fortunate',
  'fortune', 'forty', 'forward', 'fossil', 'foster', 'found', 'foundation', 'fountain', 'four',
  'fourteen', 'fourth', 'fox', 'fraction', 'fragile', 'frame', 'frank', 'free', 'freedom',
  'freeze', 'freight', 'frequent', 'fresh', 'fridge', 'friend', 'friendly', 'friendship',
  'frighten', 'frog', 'from', 'front', 'frontier', 'frost', 'frown', 'fruit', 'fry', 'fuel',
  'fulfill', 'full', 'fun', 'function', 'fund', 'fundamental', 'funeral', 'funny', 'fur',
  'furnish', 'furniture', 'further', 'furthermore', 'future'
];

const TOEFL_LISTENING_WORDS = [
  'absorb', 'abstract', 'abundance', 'accelerate', 'access', 'accommodate', 'accomplish',
  'account', 'accumulate', 'accurate', 'achieve', 'acid', 'acknowledge', 'acoustic', 'acquire',
  'adapt', 'adequate', 'adjust', 'administer', 'admit', 'adopt', 'advance', 'advantage',
  'adverse', 'advocate', 'aerial', 'affect', 'affiliate', 'affirm', 'afford', 'agenda',
  'aggregate', 'aggressive', 'agitation', 'agriculture', 'airborne', 'alarm', 'alert', 'algae',
  'alien', 'align', 'allergy', 'allocate', 'allow', 'alloy', 'alter', 'alternate', 'alternative',
  'altitude', 'amateur', 'amaze', 'ambient', 'ambiguous', 'ambition', 'amend', 'amphibian',
  'ample', 'amplify', 'analog', 'analogy', 'analyze', 'ancestor', 'anchor', 'ancient', 'anecdote',
  'angle', 'annual', 'anonymous', 'antarctic', 'antenna', 'anthropology', 'anticipate', 'antique',
  'anxiety', 'apart', 'ape', 'aperture', 'apparatus', 'apparent', 'appeal', 'appear', 'appendix',
  'appetite', 'applaud', 'appliance', 'apply', 'appoint', 'appreciate', 'approach', 'appropriate',
  'approve', 'approximate', 'aquatic', 'arable', 'arbitrary', 'arch', 'archaeology', 'archipelago',
  'architect', 'archive', 'arctic', 'arid', 'arise', 'aristocrat', 'arithmetic', 'arouse',
  'arrange', 'array', 'arrest', 'arrive', 'arrogant', 'arrow', 'artery', 'article', 'articulate',
  'artifact', 'artificial', 'artisan', 'ascend', 'ash', 'aspect', 'aspire', 'assault', 'assemble',
  'assert', 'assess', 'asset', 'assign', 'assimilate', 'assist', 'associate', 'assume',
  'assure', 'asteroid', 'astonish', 'astronomy', 'athlete', 'atmosphere', 'atom', 'attach',
  'attack', 'attain', 'attempt', 'attend', 'attic', 'attitude', 'attract', 'attribute', 'auction',
  'audience', 'audio', 'audit', 'auditorium', 'augment', 'aura', 'authentic', 'author',
  'authority', 'authorize', 'auto', 'autobiography', 'automate', 'autonomous', 'available',
  'avalanche', 'avant-garde', 'avenue', 'average', 'avert', 'aviation', 'avoid', 'await', 'award',
  'aware', 'awesome', 'awful', 'awkward', 'axis', 'background', 'bacteria', 'badge', 'badminton',
  'baffle', 'baggage', 'bait', 'bake', 'balance', 'balcony', 'bald', 'ballet', 'balloon',
  'ballot', 'bamboo', 'ban', 'band', 'bandage', 'bang', 'bankrupt', 'banner', 'banquet', 'bar',
  'barbecue', 'barber', 'bare', 'bargain', 'bark', 'barn', 'barometer', 'baroque', 'barrel',
  'barren', 'barrier', 'barter', 'base', 'basement', 'basic', 'basin', 'basis', 'basket', 'bat',
  'batch', 'bath', 'bathe', 'battery', 'battle', 'bay', 'beacon', 'bead', 'beak', 'beam', 'bean',
  'bear', 'beard', 'beast', 'beat', 'beauty', 'beaver', 'become', 'bedrock', 'bee', 'beef',
  'beer', 'beetle', 'before', 'beg', 'begin', 'behave', 'behind', 'being', 'belief', 'believe',
  'bell', 'belly', 'belong', 'below', 'belt', 'bench', 'bend', 'beneath', 'beneficial',
  'benefit', 'benevolent', 'benign', 'berry', 'beside', 'bestow', 'bet', 'betray', 'between',
  'beverage', 'bewilder', 'beyond', 'bias', 'bibliography', 'bicycle', 'bid', 'bilateral',
  'bill', 'billion', 'bin', 'bind', 'biochemistry', 'biodiversity', 'biography', 'biology',
  'biome', 'biosphere', 'bird', 'birth', 'biscuit', 'bishop', 'bit', 'bite', 'bitter',
  'bizarre', 'blade', 'blame', 'bland', 'blank', 'blanket', 'blast', 'blaze', 'bleach', 'bleed',
  'blend', 'bless', 'blind', 'blink', 'blizzard', 'block', 'blog', 'blond', 'blood', 'bloom',
  'blossom', 'blot', 'blouse', 'blow', 'blue', 'blueprint', 'bluff', 'blunt', 'blur', 'blush',
  'board', 'boast', 'boat', 'body', 'boil', 'bold', 'bolt', 'bomb', 'bond', 'bone', 'bonus',
  'book', 'boom', 'boost', 'boot', 'booth', 'border', 'bore', 'borrow', 'bosom', 'boss',
  'botany', 'bother', 'bottle', 'bottom', 'boulder', 'bounce', 'bound', 'boundary', 'bouquet',
  'bow', 'bowl', 'box', 'boycott', 'brace', 'bracket', 'brag', 'brain', 'brake', 'branch',
  'brand', 'brass', 'brave', 'breach', 'bread', 'breadth', 'break', 'breakdown', 'breakfast',
  'breakthrough', 'breast', 'breath', 'breathe', 'breed', 'breeze', 'brew', 'bribe', 'brick',
  'bride', 'bridge', 'brief', 'bright', 'brilliant', 'brim', 'bring', 'brink', 'brisk',
  'brittle', 'broad', 'broadcast', 'brochure', 'bronze', 'brood', 'brook', 'broom', 'brother',
  'brow', 'brown', 'browse', 'bruise', 'brush', 'brutal', 'bubble', 'buck', 'bucket', 'bud',
  'budget', 'buffalo', 'buffer', 'bug', 'build', 'bulb', 'bulk', 'bull', 'bullet', 'bulletin',
  'bully', 'bump', 'bunch', 'bundle', 'bunker', 'buoy', 'buoyant', 'burden', 'bureau',
  'bureaucracy', 'burglar', 'burial', 'burn', 'burst', 'bury', 'bus', 'bush', 'business',
  'bust', 'busy', 'butcher', 'butter', 'butterfly', 'button', 'buy', 'buzz', 'bypass',
  'byproduct', 'cab', 'cabbage', 'cabin', 'cabinet', 'cable', 'cactus', 'cafe', 'cafeteria',
  'cage', 'cake', 'calamity', 'calcium', 'calculate', 'calendar', 'calf', 'calibrate', 'call',
  'calm', 'calorie', 'camel', 'camera', 'camp', 'campaign', 'campus', 'can', 'canal', 'canary',
  'cancel', 'cancer', 'candidate', 'candle', 'candy', 'cane', 'cannon', 'canoe', 'canon',
  'canopy', 'canteen', 'canvas', 'cap', 'capable', 'capacity', 'cape', 'capital', 'capsule',
  'captain', 'caption', 'captive', 'capture', 'car', 'carbohydrate', 'carbon', 'card',
  'cardboard', 'cardinal', 'care', 'career', 'careful', 'careless', 'cargo', 'caribou',
  'carnivore', 'carol', 'carpenter', 'carpet', 'carriage', 'carrier', 'carrot', 'carry', 'cart',
  'carton', 'cartoon', 'carve', 'case', 'cash', 'cashier', 'casino', 'cast', 'castle',
  'casual', 'casualty', 'cat', 'catalog', 'catalogue', 'catalyst', 'catastrophe', 'catch',
  'category', 'cater', 'caterpillar', 'cathedral', 'cattle', 'cause', 'caution', 'cautious',
  'cavalry', 'cave', 'cavern', 'cavity', 'cease', 'cedar', 'ceiling', 'celebrate', 'celebrity',
  'celery', 'cell', 'cellar', 'cello', 'cement', 'cemetery', 'censor', 'census', 'cent',
  'center', 'centigrade', 'centimeter', 'central', 'century', 'ceramic', 'cereal', 'ceremony',
  'certain', 'certify', 'chain', 'chair', 'chairman', 'chalk', 'challenge', 'chamber',
  'champagne', 'champion', 'chance', 'chancellor', 'change', 'channel', 'chaos', 'chap',
  'chapel', 'chapter', 'character', 'characteristic', 'charge', 'charity', 'charm', 'chart',
  'charter', 'chase', 'chat', 'cheap', 'cheat', 'check', 'cheek', 'cheer', 'cheese', 'chef',
  'chemical', 'chemistry', 'cherish', 'cherry', 'chess', 'chest', 'chestnut', 'chew', 'chick',
  'chicken', 'chief', 'child', 'chill', 'chimney', 'chimpanzee', 'chin', 'china', 'chip',
  'chocolate', 'choice', 'choir', 'choke', 'choose', 'chop', 'chorus', 'chronic', 'chunk',
  'church', 'cigar', 'cigarette', 'cinema', 'circle', 'circuit', 'circular', 'circulate',
  'circumference', 'circumstance', 'circus', 'cite', 'citizen', 'city', 'civic', 'civil',
  'civilian', 'civilization', 'claim', 'clamp', 'clan', 'clap', 'clarify', 'clarity', 'clash',
  'clasp', 'class', 'classic', 'classify', 'clause', 'claw', 'clay', 'clean', 'clear', 'clergy',
  'clerk', 'clever', 'click', 'client', 'cliff', 'climate', 'climax', 'climb', 'cling', 'clinic',
  'clip', 'cloak', 'clock', 'clockwise', 'clog', 'clone', 'close', 'closet', 'cloth', 'clothe',
  'clothes', 'cloud', 'clown', 'club', 'clue', 'clump', 'clumsy', 'cluster', 'clutch', 'coach',
  'coal', 'coalition', 'coarse', 'coast', 'coat', 'coax', 'cobble', 'cocktail', 'cocoa',
  'coconut', 'code', 'coerce', 'coexist', 'coffee', 'coffin', 'cognitive', 'coherent',
  'cohesive', 'coil', 'coin', 'coincide', 'cold', 'collaborate', 'collapse', 'collar',
  'colleague', 'collect', 'college', 'collide', 'collision', 'colon', 'colonial', 'colony',
  'color', 'column', 'comb', 'combat', 'combine', 'combustion', 'come', 'comedy', 'comet',
  'comfort', 'comic', 'command', 'commemorate', 'commence', 'commend', 'comment', 'commerce',
  'commercial', 'commission', 'commit', 'committee', 'commodity', 'common', 'commonwealth',
  'communicate', 'commune', 'community', 'commute', 'compact', 'companion', 'company',
  'compare', 'compartment', 'compass', 'compassion', 'compatible', 'compel', 'compensate',
  'compete', 'competent', 'compile', 'complain', 'complement', 'complete', 'complex',
  'compliant', 'complicate', 'compliment', 'comply', 'component', 'compose', 'composite',
  'composition', 'compound', 'comprehend', 'comprehensive', 'compress', 'comprise',
  'compromise', 'compute', 'computer', 'comrade', 'conceal', 'concede', 'conceive',
  'concentrate', 'concept', 'concern', 'concert', 'concession', 'concise', 'conclude',
  'concrete', 'concur', 'condemn', 'condense', 'condition', 'conducive', 'conduct', 'cone',
  'confer', 'conference', 'confess', 'confide', 'confident', 'confidential', 'confine',
  'confirm', 'conflict', 'conform', 'confront', 'confuse', 'congest', 'congratulate',
  'congregate', 'congress', 'conifer', 'conjecture', 'conjunction', 'connect', 'conquer',
  'conscience', 'conscientious', 'conscious', 'consecutive', 'consensus', 'consent',
  'consequence', 'conserve', 'consider', 'considerable', 'considerate', 'consist',
  'consistent', 'console', 'consolidate', 'consonant', 'conspicuous', 'conspiracy', 'constant',
  'constellation', 'constituent', 'constitute', 'constitution', 'constrain', 'construct',
  'consult', 'consume', 'contact', 'contagious', 'contain', 'contaminate', 'contemplate',
  'contemporary', 'contempt', 'contend', 'content', 'contest', 'context', 'continent',
  'contingent', 'continue', 'contour', 'contract', 'contradict', 'contrary', 'contrast',
  'contribute', 'contrive', 'control', 'controversy', 'convene', 'convenient', 'convent',
  'convention', 'converge', 'converse', 'convert', 'convey', 'convict', 'convince', 'convoy',
  'cook', 'cool', 'cooperate', 'coordinate', 'cop', 'cope', 'copper', 'copy', 'coral', 'cord',
  'cordial', 'core', 'cork', 'corn', 'corner', 'corps', 'corpse', 'correct', 'correlate',
  'correspond', 'corridor', 'corrode', 'corrupt', 'cosmetic', 'cosmic', 'cosmopolitan',
  'cosmos', 'cost', 'costume', 'cosy', 'cottage', 'cotton', 'couch', 'cough', 'council',
  'counsel', 'count', 'counter', 'counterpart', 'country', 'countryside', 'county', 'couple',
  'coupon', 'courage', 'course', 'court', 'courtesy', 'courtyard', 'cousin', 'cove', 'cover',
  'cow', 'coward', 'crab', 'crack', 'cradle', 'craft', 'cram', 'crane', 'crash', 'crate',
  'crater', 'crave', 'crawl', 'crayon', 'crazy', 'creak', 'cream', 'crease', 'create',
  'creature', 'credential', 'credible', 'credit', 'creek', 'creep', 'crevice', 'crew',
  'cricket', 'crime', 'criminal', 'crimson', 'cripple', 'crisis', 'crisp', 'criterion', 'critic',
  'critical', 'criticize', 'crook', 'crop', 'cross', 'crossing', 'crouch', 'crow', 'crowd',
  'crown', 'crucial', 'crude', 'cruel', 'cruise', 'crumb', 'crumble', 'crumple', 'crunch',
  'crusade', 'crush', 'crust', 'cry', 'crystal', 'cub', 'cube', 'cuckoo', 'cucumber', 'cue',
  'cuff', 'cuisine', 'culminate', 'culprit', 'cult', 'cultivate', 'culture', 'cumbersome',
  'cumulative', 'cunning', 'cup', 'cupboard', 'curb', 'curd', 'cure', 'curfew', 'curious',
  'curl', 'currency', 'current', 'curriculum', 'curse', 'curtail', 'curtain', 'curve',
  'cushion', 'custody', 'custom', 'customary', 'customer', 'customs', 'cut', 'cute', 'cycle',
  'cylinder', 'cynical'
];

const CET_TRANSLATION_WORDS = [
  'accomplish', 'accumulate', 'accurate', 'achieve', 'acknowledge', 'acquire', 'adapt',
  'adequate', 'adjust', 'administration', 'admire', 'adopt', 'advance', 'advantage', 'advocate',
  'affair', 'affect', 'affection', 'afford', 'agency', 'agenda', 'agriculture', 'aim',
  'allocate', 'alter', 'alternative', 'ambition', 'analyze', 'ancestor', 'ancient', 'annual',
  'anticipate', 'anxiety', 'apparent', 'appeal', 'appear', 'apply', 'appreciate', 'approach',
  'appropriate', 'approve', 'architecture', 'area', 'argue', 'arise', 'arrange', 'art',
  'article', 'artificial', 'aspect', 'assess', 'assign', 'assist', 'associate', 'assume',
  'assure', 'atmosphere', 'attach', 'attain', 'attempt', 'attend', 'attitude', 'attract',
  'attribute', 'authority', 'available', 'average', 'avoid', 'award', 'aware', 'balance',
  'ban', 'barrier', 'base', 'basic', 'basis', 'behalf', 'behavior', 'belief', 'belong',
  'beneficial', 'benefit', 'beyond', 'blend', 'boast', 'bond', 'boost', 'border', 'boundary',
  'branch', 'brand', 'breakthrough', 'bridge', 'brief', 'bright', 'brilliant', 'broad',
  'budget', 'build', 'burden', 'bureaucracy', 'business', 'calculate', 'calm', 'campaign',
  'campus', 'cancel', 'candidate', 'capable', 'capacity', 'capital', 'carbon', 'care',
  'career', 'carry', 'category', 'cause', 'caution', 'celebrate', 'center', 'century',
  'ceremony', 'certain', 'challenge', 'champion', 'chance', 'change', 'channel', 'chapter',
  'character', 'characteristic', 'charge', 'charity', 'charm', 'chart', 'cherish', 'chief',
  'choice', 'choose', 'chronicle', 'circumstance', 'cite', 'citizen', 'city', 'civil',
  'civilization', 'claim', 'clarify', 'classic', 'classify', 'climate', 'coalition', 'code',
  'coexist', 'cognitive', 'coincide', 'collaborate', 'collapse', 'collect', 'college',
  'combine', 'comfort', 'command', 'commemorate', 'comment', 'commerce', 'commercial',
  'commission', 'commit', 'committee', 'commodity', 'common', 'communicate', 'community',
  'commute', 'compare', 'compatible', 'compensate', 'compete', 'competent', 'compile',
  'complain', 'complement', 'complete', 'complex', 'comply', 'component', 'compose',
  'comprehend', 'comprehensive', 'comprise', 'compromise', 'compute', 'concentrate', 'concept',
  'concern', 'conclude', 'concrete', 'condemn', 'condition', 'conduct', 'conference',
  'confess', 'confident', 'confine', 'confirm', 'conflict', 'conform', 'confront', 'congress',
  'connect', 'conscious', 'consensus', 'consent', 'consequence', 'conserve', 'consider',
  'considerable', 'consist', 'consistent', 'consolidate', 'constant', 'constitute',
  'constitution', 'constrain', 'construct', 'consult', 'consume', 'contact', 'contain',
  'contemporary', 'content', 'contest', 'context', 'continue', 'contract', 'contradict',
  'contrary', 'contrast', 'contribute', 'control', 'controversy', 'convenient', 'convention',
  'converge', 'convert', 'convey', 'convince', 'cooperate', 'coordinate', 'cope', 'core',
  'corporate', 'correspond', 'cost', 'council', 'count', 'counterpart', 'countryside',
  'county', 'couple', 'courage', 'course', 'cover', 'craft', 'create', 'credit', 'crisis',
  'criterion', 'critical', 'crop', 'crucial', 'cultivate', 'culture', 'curb', 'cure',
  'curious', 'currency', 'current', 'curriculum', 'custom', 'customer', 'cycle', 'daily',
  'damage', 'danger', 'data', 'debate', 'decade', 'decide', 'declare', 'decline', 'decorate',
  'decrease', 'dedicate', 'deep', 'defeat', 'defend', 'define', 'definite', 'degree', 'delay',
  'delicate', 'deliver', 'demand', 'democracy', 'demonstrate', 'dense', 'deny', 'depart',
  'department', 'depend', 'depict', 'deposit', 'depress', 'derive', 'describe', 'desert',
  'deserve', 'design', 'desire', 'despite', 'destination', 'destroy', 'detail', 'detect',
  'determine', 'develop', 'device', 'devise', 'devote', 'dialogue', 'diet', 'differ',
  'difference', 'different', 'difficult', 'digest', 'digital', 'dignity', 'dilemma',
  'dimension', 'diminish', 'diploma', 'direct', 'direction', 'disaster', 'discipline',
  'disclose', 'discount', 'discourage', 'discover', 'discriminate', 'discuss', 'disease',
  'dismiss', 'display', 'dispute', 'distance', 'distinct', 'distinguish', 'distort',
  'distract', 'distribute', 'district', 'diverse', 'divide', 'doctrine', 'document', 'domain',
  'domestic', 'dominate', 'donate', 'double', 'doubt', 'draft', 'drama', 'dramatic', 'drastic',
  'dream', 'drive', 'drop', 'drought', 'due', 'durable', 'duration', 'duty', 'dynamic',
  'eager', 'earn', 'earthquake', 'ease', 'ecology', 'economic', 'economy', 'edge', 'edit',
  'edition', 'educate', 'effect', 'effective', 'efficient', 'effort', 'elaborate', 'elder',
  'elect', 'element', 'elevate', 'eliminate', 'embrace', 'emerge', 'emergency', 'emission',
  'emotion', 'emphasize', 'empire', 'employ', 'empower', 'empty', 'enable', 'encounter',
  'encourage', 'endanger', 'endeavor', 'endorse', 'endure', 'energy', 'enforce', 'engage',
  'engine', 'enhance', 'enjoy', 'enlarge', 'enormous', 'enough', 'enrich', 'enroll', 'ensure',
  'enter', 'enterprise', 'entertain', 'enthusiasm', 'entire', 'entitle', 'entity', 'entrance',
  'environment', 'equal', 'equip', 'equivalent', 'era', 'erode', 'error', 'escape',
  'especially', 'essential', 'establish', 'estate', 'estimate', 'ethic', 'evaluate', 'event',
  'eventually', 'evidence', 'evident', 'evolution', 'evolve', 'exact', 'examine', 'example',
  'exceed', 'excellent', 'except', 'excess', 'exchange', 'excite', 'exclude', 'exclusive',
  'execute', 'exercise', 'exert', 'exhaust', 'exhibit', 'exist', 'expand', 'expect',
  'expense', 'expensive', 'experience', 'experiment', 'expert', 'explain', 'explore', 'export',
  'expose', 'express', 'extend', 'extensive', 'extent', 'external', 'extra', 'extract',
  'extraordinary', 'extreme'
];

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
          priorityWords: GAOKAO_CLOZE_WORDS,
          useSecondaryBoost: true,
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'reading',
          label: '阅读理解',
          kind: 'priority',
          priorityWords: GAOKAO_READING_WORDS,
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
          priorityWords: ZHONGKAO_CLOZE_WORDS,
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'grammar_fill',
          label: '语法填空',
          kind: 'priority',
          priorityWords: ZHONGKAO_GRAMMAR_WORDS,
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
          priorityWords: WENYAN_TRANSLATION_WORDS,
          grammarFilter: 'huoyong'
        },
        {
          id: 'tongjia',
          label: '通假与多音',
          kind: 'priority',
          priorityWords: WENYAN_TONGJIA_WORDS,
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
          priorityWords: CAMBRIDGE_PET_READING_WORDS,
          posHints: ['v.', 'adj.', 'adv.', 'prep.', 'conj.']
        },
        {
          id: 'listening',
          label: '听力场景',
          kind: 'priority',
          priorityWords: CAMBRIDGE_PET_LISTENING_WORDS,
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
          priorityWords: ACADEMIC_READING_SYNONYMS,
          posHints: ['v.', 'adj.', 'n.']
        },
        {
          id: 'listening',
          label: '听力考点',
          kind: 'priority',
          priorityWords: IELTS_LISTENING_WORDS,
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
          priorityWords: ACADEMIC_READING_SYNONYMS,
          posHints: ['v.', 'adj.', 'n.']
        },
        {
          id: 'listening',
          label: '听力讲座',
          kind: 'priority',
          priorityWords: TOEFL_LISTENING_WORDS,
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
          priorityWords: ACADEMIC_READING_SYNONYMS,
          posHints: ['v.', 'adj.', 'adv.', 'n.']
        },
        {
          id: 'translation',
          label: '汉译英高频',
          kind: 'priority',
          priorityWords: CET_TRANSLATION_WORDS,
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
