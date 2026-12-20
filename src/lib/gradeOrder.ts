import type { GradeLevel, SearchTuple, Subject } from '../types/vocab';

export interface GradeOption {
  id: GradeLevel;
  label: string;
  shortLabel: string;
  group: 'all' | 'junior' | 'senior';
  /** 1..6 within junior or senior stage, 0 for 'all' */
  semesterRank: number;
}

export const GRADE_OPTIONS: GradeOption[] = [
  { id: 'all', label: '不限年级（默认顺序）', shortLabel: '不限年级', group: 'all', semesterRank: 0 },
  { id: 'j1a', label: '初一上学期', shortLabel: '初一上', group: 'junior', semesterRank: 1 },
  { id: 'j1b', label: '初一下学期', shortLabel: '初一下', group: 'junior', semesterRank: 2 },
  { id: 'j2a', label: '初二上学期', shortLabel: '初二上', group: 'junior', semesterRank: 3 },
  { id: 'j2b', label: '初二下学期', shortLabel: '初二下', group: 'junior', semesterRank: 4 },
  { id: 'j3a', label: '初三上学期', shortLabel: '初三上', group: 'junior', semesterRank: 5 },
  { id: 'j3b', label: '初三下学期', shortLabel: '初三下', group: 'junior', semesterRank: 6 },
  { id: 'g1a', label: '高一上学期', shortLabel: '高一上', group: 'senior', semesterRank: 1 },
  { id: 'g1b', label: '高一下学期', shortLabel: '高一下', group: 'senior', semesterRank: 2 },
  { id: 'g2a', label: '高二上学期', shortLabel: '高二上', group: 'senior', semesterRank: 3 },
  { id: 'g2b', label: '高二下学期', shortLabel: '高二下', group: 'senior', semesterRank: 4 },
  { id: 'g3a', label: '高三上学期', shortLabel: '高三上', group: 'senior', semesterRank: 5 },
  { id: 'g3b', label: '高三下学期', shortLabel: '高三下', group: 'senior', semesterRank: 6 }
];

const GRADE_OPTION_MAP = new Map<GradeLevel, GradeOption>(GRADE_OPTIONS.map((g) => [g.id, g]));

export function getGradeOption(gradeLevel?: GradeLevel): GradeOption {
  return GRADE_OPTION_MAP.get(gradeLevel ?? 'all') ?? GRADE_OPTIONS[0];
}

export function isGradeEnabled(gradeLevel?: GradeLevel): gradeLevel is Exclude<GradeLevel, 'all'> {
  return Boolean(gradeLevel && gradeLevel !== 'all' && GRADE_OPTION_MAP.has(gradeLevel));
}

/**
 * Curated curriculum anchor sets aligned with PEP (人教版新课标) English semesters.
 * Words in a semester's anchor set receive top priority when that grade/semester is selected.
 */
const ENGLISH_GRADE_ANCHORS: Record<Exclude<GradeLevel, 'all'>, Set<string>> = {
  // 初一上：日常交际、校园、家庭、数字、食物、颜色、学科
  j1a: new Set([
    'name', 'nice', 'meet', 'friend', 'family', 'father', 'mother', 'brother', 'sister', 'parent',
    'school', 'class', 'teacher', 'student', 'pencil', 'eraser', 'dictionary', 'library', 'notebook',
    'color', 'colour', 'yellow', 'green', 'blue', 'black', 'white', 'purple', 'brown', 'orange',
    'number', 'phone', 'telephone', 'picture', 'photo', 'clock', 'desk', 'chair', 'table', 'sofa',
    'bookcase', 'radio', 'model', 'plane', 'basketball', 'soccer', 'volleyball', 'tennis', 'sport',
    'interesting', 'boring', 'fun', 'difficult', 'relaxing', 'banana', 'hamburger', 'tomato', 'salad',
    'strawberry', 'breakfast', 'lunch', 'dinner', 'healthy', 'habit', 'clothes', 'sweater', 'trousers',
    'jacket', 'price', 'month', 'january', 'february', 'birthday', 'party', 'subject', 'science',
    'music', 'math', 'chinese', 'geography', 'history', 'favorite', 'favourite', 'useful', 'finish',
    'lesson', 'hour', 'welcome', 'excuse', 'please', 'thank', 'morning', 'afternoon', 'evening'
  ]),
  // 初一下：社团、作息、交通、规则、动物、天气、街区、外貌、饮食
  j1b: new Set([
    'guitar', 'chess', 'speak', 'join', 'club', 'story', 'write', 'show', 'drum', 'violin',
    'usually', 'never', 'early', 'exercise', 'station', 'funny', 'brush', 'tooth', 'shower', 'quarter',
    'homework', 'clean', 'walk', 'quickly', 'either', 'taste', 'train', 'subway', 'bicycle', 'minute',
    'kilometer', 'hundred', 'village', 'bridge', 'river', 'afraid', 'leave', 'dream', 'rule', 'arrive',
    'hallway', 'listen', 'fight', 'sorry', 'outside', 'wear', 'important', 'bring', 'uniform', 'quiet',
    'practice', 'dish', 'kitchen', 'noisy', 'relax', 'strict', 'remember', 'follow', 'luck', 'panda',
    'zoo', 'tiger', 'elephant', 'lion', 'giraffe', 'animal', 'cute', 'lazy', 'smart', 'beautiful',
    'scary', 'kind', 'sleep', 'friendly', 'shy', 'save', 'symbol', 'flag', 'forget', 'danger',
    'newspaper', 'soup', 'movie', 'delicious', 'study', 'weather', 'rain', 'windy', 'cloudy', 'sunny',
    'snow', 'cook', 'bad', 'park', 'message', 'problem', 'dry', 'cold', 'hot', 'warm', 'visit',
    'vacation', 'mountain', 'country', 'skate', 'hospital', 'restaurant', 'bank', 'hotel', 'street',
    'straight', 'tall', 'medium', 'height', 'thin', 'heavy', 'glasses', 'actor', 'actress', 'singer',
    'noodle', 'beef', 'potato', 'special', 'candle', 'popular', 'world', 'different', 'museum', 'camp'
  ]),
  // 初二上：假期、频率、比较、选秀、新闻、未来、食谱、邀请、建议
  j2a: new Set([
    'anyone', 'anywhere', 'wonderful', 'few', 'most', 'something', 'nothing', 'everyone', 'myself',
    'yourself', 'seem', 'bored', 'diary', 'activity', 'decide', 'try', 'bicycle', 'building', 'trader',
    'wonder', 'difference', 'wait', 'umbrella', 'wet', 'below', 'enough', 'hungry', 'housework',
    'hardly', 'ever', 'once', 'twice', 'internet', 'program', 'full', 'swing', 'maybe', 'least',
    'coffee', 'health', 'result', 'percent', 'online', 'television', 'although', 'through', 'mind',
    'body', 'together', 'die', 'writer', 'dentist', 'magazine', 'however', 'almost', 'none', 'less',
    'point', 'outgoing', 'loudly', 'quietly', 'hard-working', 'competition', 'fantastic', 'which',
    'clearly', 'win', 'though', 'talented', 'truly', 'care', 'laugh', 'serious', 'mirror', 'necessary',
    'grade', 'should', 'saying', 'reach', 'touch', 'heart', 'fact', 'break', 'share', 'similar',
    'primary', 'information', 'theater', 'comfortable', 'seat', 'screen', 'close', 'ticket', 'worst',
    'cheaply', 'song', 'choose', 'carefully', 'reporter', 'fresh', 'comfortably', 'worse', 'service',
    'pretty', 'menu', 'act', 'meal', 'creative', 'performer', 'talent', 'common', 'magician', 'role',
    'winner', 'prize', 'everybody', 'example', 'poor', 'seriously', 'crowded', 'news', 'educational',
    'plan', 'hope', 'discussion', 'stand', 'happen', 'expect', 'joke', 'comedy', 'meaningless',
    'action', 'cartoon', 'culture', 'famous', 'appear', 'become', 'rich', 'successful', 'might', 'main',
    'reason', 'film', 'unlucky', 'lose', 'ready', 'simple', 'army', 'doctor', 'engineer', 'pilot',
    'scientist', 'college', 'education', 'medicine', 'university', 'article', 'send', 'team', 'foreign',
    'able', 'promise', 'beginning', 'improve', 'physical', 'hobby', 'weekly', 'schoolwork', 'question',
    'meaning', 'discuss', 'own', 'personal', 'relationship', 'paper', 'pollution', 'prediction',
    'future', 'pollute', 'environment', 'planet', 'earth', 'plant', 'part', 'peace', 'sea', 'sky',
    'astronaut', 'apartment', 'rocket', 'space', 'human', 'servant', 'dangerous', 'already', 'factory',
    'believe', 'disagree', 'even', 'shape', 'fall', 'inside', 'possible', 'impossible', 'side',
    'probably', 'during', 'holiday', 'prepare', 'exam', 'available', 'until', 'hang', 'catch', 'invite',
    'accept', 'refuse', 'weekday', 'invitation', 'reply', 'forward', 'delete', 'print', 'sad', 'goodbye',
    'glad', 'preparation', 'without', 'surprised', 'opening', 'concert', 'event', 'guest', 'calendar',
    'meeting', 'video', 'organize', 'advice', 'travel', 'agent', 'expert', 'normal', 'unless',
    'certainly', 'wallet', 'mile', 'angry', 'understanding', 'careless', 'mistake', 'himself', 'careful',
    'advise', 'solve', 'step', 'trust', 'experience', 'halfway', 'else'
  ]),
  // 初二下：健康、志愿、家务、沟通、故事、地理、音乐、博物馆、家乡
  j2b: new Set([
    'matter', 'stomachache', 'foot', 'neck', 'stomach', 'throat', 'fever', 'lie', 'rest', 'cough',
    'headache', 'break', 'hurt', 'passenger', 'trouble', 'hit', 'herself', 'bandage', 'knee', 'nosebleed',
    'breathe', 'climber', 'risk', 'accident', 'situation', 'kilo', 'rock', 'knife', 'blood', 'mean',
    'importance', 'decision', 'control', 'spirit', 'death', 'nurse', 'cheer', 'volunteer', 'sign',
    'notice', 'lonely', 'several', 'strong', 'feeling', 'satisfaction', 'joy', 'owner', 'journey',
    'raise', 'alone', 'repair', 'fix', 'broken', 'wheel', 'letter', 'disabled', 'blind', 'deaf',
    'imagine', 'difficulty', 'open', 'door', 'carry', 'train', 'excited', 'training', 'kindness',
    'clever', 'understand', 'change', 'rubbish', 'fold', 'sweep', 'floor', 'mess', 'throw', 'neither',
    'shirt', 'pass', 'borrow', 'lend', 'finger', 'hate', 'chore', 'while', 'snack', 'stress', 'waste',
    'provide', 'anyway', 'depend', 'develop', 'independence', 'fairness', 'since', 'neighbor', 'ill',
    'drop', 'independent', 'fair', 'unfair', 'allow', 'wrong', 'guess', 'deal', 'relation',
    'communication', 'argue', 'cloud', 'elder', 'instead', 'whatever', 'nervous', 'offer', 'proper',
    'secondly', 'communicate', 'explain', 'clear', 'copy', 'return', 'anymore', 'member', 'pressure',
    'compete', 'opinion', 'skill', 'typical', 'football', 'quick', 'continue', 'compare', 'crazy',
    'push', 'development', 'cause', 'usual', 'perhaps', 'rainstorm', 'alarm', 'begin', 'heavily',
    'suddenly', 'strange', 'storm', 'wind', 'light', 'report', 'area', 'wood', 'window', 'match',
    'beat', 'against', 'asleep', 'rise', 'fallen', 'apart', 'icy', 'realize', 'passage', 'pupil',
    'completely', 'shocked', 'silence', 'recently', 'date', 'tower', 'truth', 'shoot', 'stone', 'weak',
    'remind', 'bit', 'silly', 'object', 'hide', 'tail', 'magic', 'stick', 'excite', 'western', 'fit',
    'couple', 'smile', 'marry', 'gold', 'emperor', 'silk', 'underwear', 'nobody', 'stupid', 'cheat',
    'wife', 'husband', 'whole', 'scene', 'moonlight', 'shine', 'bright', 'ground', 'lead', 'voice',
    'brave', 'square', 'meter', 'deep', 'desert', 'population', 'asia', 'tour', 'tourist', 'wall',
    'amazing', 'ancient', 'protect', 'wide', 'achievement', 'thick', 'include', 'condition', 'succeed',
    'challenge', 'achieve', 'force', 'nature', 'ocean', 'weigh', 'birth', 'adult', 'bamboo', 'endangered',
    'research', 'keeper', 'awake', 'excitement', 'illness', 'remaining', 'artwork', 'wild', 'government',
    'treasure', 'island', 'classic', 'page', 'hurry', 'due', 'ship', 'tool', 'gun', 'mark', 'sand',
    'towards', 'land', 'fiction', 'technology', 'french', 'pop', 'band', 'forever', 'abroad', 'actually',
    'fan', 'southern', 'modern', 'success', 'belong', 'laughter', 'beauty', 'million', 'record',
    'introduce', 'line', 'amusement', 'somewhere', 'camera', 'invention', 'invent', 'unbelievable',
    'progress', 'rapid', 'unusual', 'toilet', 'encourage', 'social', 'peaceful', 'performance', 'perfect',
    'itself', 'collect', 'german', 'theme', 'ride', 'province', 'thousand', 'safe', 'simply', 'fear',
    'whether', 'indian', 'japanese', 'fox', 'equator', 'whenever', 'spring', 'mostly', 'yard', 'sweet',
    'memory', 'cent', 'toy', 'bear', 'maker', 'scarf', 'soft', 'check', 'board', 'junior', 'clear',
    'bedroom', 'own', 'railway', 'part', 'certain', 'honest', 'while', 'truthful', 'hometown',
    'nowadays', 'search', 'among', 'crayon', 'shame', 'regard', 'count', 'century', 'opposite',
    'especially', 'childhood', 'consider', 'hold'
  ]),
  // 初三上：学习方法、传统节日、问路、变化、制造、发明、规则、推测、音乐、礼仪
  j3a: new Set([
    'textbook', 'conversation', 'aloud', 'pronunciation', 'sentence', 'patient', 'expression', 'discover',
    'secret', 'grammar', 'repeat', 'note', 'physics', 'chemistry', 'memorize', 'pattern', 'pronounce',
    'increase', 'speed', 'partner', 'born', 'ability', 'create', 'brain', 'active', 'attention',
    'connect', 'overnight', 'review', 'knowledge', 'lifelong', 'wisely', 'mooncake', 'lantern',
    'stranger', 'relative', 'pound', 'folk', 'goddess', 'whoever', 'steal', 'lay', 'dessert', 'garden',
    'tradition', 'admire', 'tie', 'treat', 'christmas', 'dead', 'business', 'punish', 'warn', 'present',
    'warmth', 'spread', 'restroom', 'stamp', 'bookstore', 'beside', 'postcard', 'pardon', 'washroom',
    'bathroom', 'normally', 'rush', 'suggest', 'staff', 'grape', 'central', 'nearby', 'mail', 'east',
    'fascinating', 'inexpensive', 'uncrowded', 'convenient', 'mall', 'clerk', 'corner', 'politely',
    'request', 'direction', 'correct', 'polite', 'direct', 'speaker', 'whom', 'impolite', 'address',
    'underground', 'course', 'humorous', 'silent', 'helpful', 'score', 'background', 'interview',
    'asian', 'dare', 'ton', 'private', 'guard', 'require', 'european', 'african', 'british', 'speech',
    'public', 'ant', 'insect', 'seldom', 'influence', 'absent', 'fail', 'examination', 'exactly',
    'pride', 'proud', 'general', 'introduction', 'chopstick', 'coin', 'fork', 'blouse', 'silver',
    'glass', 'cotton', 'steel', 'fair', 'environmental', 'grass', 'leaf', 'produce', 'widely', 'process',
    'pack', 'product', 'france', 'local', 'brand', 'avoid', 'handbag', 'mobile', 'everyday', 'boss',
    'germany', 'surface', 'material', 'traffic', 'postman', 'cap', 'glove', 'international', 'competitor',
    'its', 'form', 'clay', 'celebration', 'balloon', 'scissors', 'lively', 'historical', 'heat', 'polish',
    'complete', 'heel', 'scoop', 'electricity', 'style', 'project', 'pleasure', 'zipper', 'daily',
    'website', 'pioneer', 'list', 'mention', 'accidental', 'ruler', 'boil', 'remain', 'smell', 'saint',
    'national', 'trade', 'doubt', 'fridge', 'low', 'somebody', 'translate', 'lock', 'ring', 'earthquake',
    'sudden', 'bell', 'biscuit', 'cookie', 'musical', 'instrument', 'crispy', 'salty', 'sour', 'customer',
    'canadian', 'divide', 'basket', 'hero', 'professional', 'nearly', 'license', 'safety', 'smoke',
    'pierce', 'earring', 'flash', 'tiny', 'cry', 'field', 'hug', 'lift', 'badly', 'awful', 'teen',
    'regret', 'poem', 'community', 'chance', 'educate', 'manage', 'society', 'support', 'enter',
    'choice', 'whose', 'truck', 'picnic', 'rabbit', 'attend', 'valuable', 'pink', 'anybody', 'happening',
    'noise', 'policeman', 'wolf', 'uneasy', 'laboratory', 'outdoors', 'coat', 'sleepy', 'land', 'alien',
    'suit', 'express', 'circle', 'britain', 'mystery', 'receive', 'historian', 'leader', 'midsummer',
    'medical', 'purpose', 'prevent', 'energy', 'position', 'burial', 'honor', 'ancestor', 'victory',
    'enemy', 'period', 'prefer', 'lyrics', 'australian', 'electronic', 'suppose', 'smooth', 'spare',
    'director', 'case', 'war', 'stick', 'down', 'dialog', 'ending', 'documentary', 'drama', 'plenty',
    'shut', 'superhero', 'intelligent', 'sense', 'sadness', 'pain', 'reflect', 'moving', 'perform',
    'lifetime', 'pity', 'total', 'master', 'praise', 'recall', 'wound', 'painful', 'custom', 'bow',
    'kiss', 'greet', 'relaxed', 'value', 'capital', 'noon', 'mad', 'effort', 'passport', 'chalk',
    'blackboard', 'northern', 'coast', 'season', 'knock', 'eastern', 'worth', 'manner', 'empty', 'basic',
    'exchange', 'granddaughter', 'behave', 'except', 'elbow', 'gradually', 'suggestion'
  ]),
  // 初三下：情感、意外、环保、毕业冲刺与中考核心高频词
  j3b: new Set([
    'rather', 'drive', 'lately', 'friendship', 'king', 'power', 'prime', 'minister', 'banker', 'fame',
    'pale', 'queen', 'examine', 'nor', 'neither', 'palace', 'wealth', 'grey', 'lemon', 'uncomfortable',
    'weight', 'shoulder', 'goal', 'coach', 'kick', 'teammate', 'courage', 'guy', 'pull', 'relief',
    'nod', 'agreement', 'fault', 'disappoint', 'unexpected', 'backpack', 'oversleep', 'block', 'worker',
    'stare', 'disbelief', 'above', 'burn', 'burning', 'alive', 'airport', 'till', 'west', 'cream',
    'workday', 'pie', 'bean', 'market', 'fool', 'costume', 'embarrassed', 'announce', 'spaghetti',
    'hoax', 'discovery', 'lady', 'cancel', 'officer', 'believable', 'disappear', 'embarrassing',
    'litter', 'bottom', 'fisherman', 'coal', 'ugly', 'advantage', 'cost', 'wooden', 'plastic', 'takeaway',
    'bin', 'shark', 'fin', 'cruel', 'harmful', 'chain', 'ecosystem', 'industry', 'law', 'scientific',
    'afford', 'reusable', 'transportation', 'recycle', 'napkin', 'upside', 'gate', 'bottle', 'president',
    'inspiration', 'iron', 'work', 'metal', 'creativity', 'survey', 'standard', 'row', 'keyboard',
    'method', 'instruction', 'double', 'shall', 'overcome', 'graduating', 'caring', 'ours', 'senior',
    'text', 'level', 'degree', 'manager', 'gentleman', 'graduation', 'ceremony', 'congratulate',
    'thirsty', 'thankful', 'lastly', 'task', 'ahead', 'responsible', 'separate', 'wing'
  ]),
  // 高一上：人教版必修一 + 必修二前半（校园过渡、旅行、体育、自然灾害、语言文字、文化遗产）
  g1a: new Set([
    'exchange', 'lecture', 'registration', 'register', 'sex', 'female', 'male', 'nationality', 'nation',
    'designer', 'design', 'campus', 'formal', 'anxious', 'annoyed', 'annoy', 'frightened', 'senior',
    'outgoing', 'impression', 'impress', 'guy', 'concentrate', 'experiment', 'awkward', 'junior',
    'explore', 'confident', 'confidence', 'forward', 'flash', 'organise', 'organize', 'organisation',
    'goal', 'strategy', 'partner', 'improve', 'curious', 'company', 'personality', 'style', 'revise',
    'teenage', 'teenager', 'ballet', 'volunteer', 'debate', 'prefer', 'content', 'movement',
    'greenhouse', 'suitable', 'actually', 'challenge', 'title', 'topic', 'freshman', 'confusing',
    'confuse', 'confused', 'fluent', 'graduate', 'recommend', 'advanced', 'literature', 'extra',
    'obviously', 'quit', 'responsible', 'responsibility', 'solution', 'schedule', 'editor', 'plate',
    'adventure', 'youth', 'survival', 'expert', 'behaviour', 'behavior', 'generation', 'attract',
    'focus', 'addicted', 'addict', 'adult', 'castle', 'apply', 'visa', 'rent', 'pack', 'amazing',
    'amazed', 'arrangement', 'extremely', 'source', 'narrow', 'flat', 'powerful', 'empire', 'emperor',
    'site', 'official', 'recognise', 'recognize', 'type', 'flight', 'accommodation', 'unique', 'path',
    'destination', 'admire', 'architecture', 'architect', 'brochure', 'package', 'contact',
    'civilisation', 'civilization', 'soldier', 'transport', 'hike', 'economy', 'economic', 'credit',
    'detail', 'request', 'view', 'sight', 'statue', 'tomb', 'unearth', 'comment', 'fitness', 'soccer',
    'stadium', 'boxing', 'badminton', 'marathon', 'event', 'ski', 'host', 'track', 'gym', 'gymnastics',
    'sweat', 'legend', 'athlete', 'master', 'honour', 'honor', 'glory', 'medal', 'championship',
    'champion', 'determination', 'apart', 'injure', 'injured', 'injury', 'captain', 'graceful',
    'strength', 'failure', 'compete', 'pretend', 'million', 'cheat', 'audience', 'positive', 'slim',
    'diet', 'rather', 'jog', 'stress', 'error', 'disaster', 'tornado', 'drought', 'landslide', 'slide',
    'tsunami', 'flood', 'volcanic', 'magnitude', 'rescue', 'damage', 'destroy', 'evacuate', 'helicopter',
    'death', 'affect', 'shelter', 'crack', 'ruin', 'percent', 'brick', 'metal', 'shock', 'electricity',
    'trap', 'bury', 'breathe', 'revive', 'revival', 'effort', 'unify', 'wisdom', 'context', 'suffer',
    'volcano', 'erupt', 'supply', 'typhoon', 'survive', 'power', 'tap', 'pipe', 'whistle', 'emergency',
    'calm', 'aid', 'kit', 'crash', 'sweep', 'wave', 'strike', 'deliver', 'summary', 'effect', 'length',
    'billion', 'native', 'attitude', 'reference', 'refer', 'system', 'despite', 'ups', 'factor', 'based',
    'base', 'date', 'bone', 'shell', 'symbol', 'carve', 'dynasty', 'variety', 'major', 'means',
    'classic', 'regard', 'character', 'calligraphy', 'global', 'affair', 'appreciate', 'specific',
    'struggle', 'tongue', 'semester', 'gas', 'petrol', 'subway', 'apartment', 'pants', 'beg', 'equal',
    'gap', 'demand', 'vocabulary', 'description', 'relate', 'heritage', 'creatively', 'creative',
    'temple', 'relic', 'mount', 'former', 'clue', 'preserve', 'promote', 'cypress', 'application',
    'balance', 'dam', 'proposal', 'protest', 'likely', 'committee', 'establish', 'limit', 'prevent',
    'loss', 'contribution', 'contribute', 'department', 'fund', 'within', 'investigate', 'issue',
    'conduct', 'document', 'donate', 'disappear', 'attempt', 'worthwhile', 'download', 'republic',
    'professional', 'archaeologist', 'entrance', 'pyramid', 'process', 'overseas', 'exit', 'sheet',
    'parade', 'mirror', 'roof', 'dragon', 'forgive', 'digital', 'image', 'cave', 'throughout', 'quality',
    'tradition', 'further', 'historic', 'opinion', 'quote', 'paraphrase', 'comparison', 'contrast',
    'identify', 'forever'
  ]),
  // 高一下：人教版必修二后半 + 必修三（野生动物、网络、历史文化、音乐、节日、道德、多元文化、太空、价值观）
  g1b: new Set([
    'poster', 'illegal', 'illegally', 'hunt', 'hunter', 'immediately', 'species', 'shark', 'fin',
    'alarming', 'alarm', 'rate', 'rating', 'extinct', 'extinction', 'mass', 'habitat', 'aware',
    'endanger', 'average', 'prince', 'concern', 'concerned', 'living', 'adapt', 'measure', 'authority',
    'pressure', 'whale', 'antelope', 'reserve', 'plain', 'herd', 'observe', 'beauty', 'remind', 'fur',
    'sacred', 'shoot', 'profit', 'attack', 'effective', 'recover', 'remove', 'intend', 'threat',
    'threaten', 'exist', 'harmony', 'goods', 'creature', 'deer', 'kangaroo', 'reduce', 'due', 'insect',
    'net', 'neighbourhood', 'neighborhood', 'binoculars', 'dolphin', 'koala', 'stir', 'emotion', 'skin',
    'unusual', 'blog', 'blogger', 'engine', 'chat', 'stream', 'identity', 'convenient', 'cash', 'update',
    'database', 'software', 'network', 'stuck', 'surf', 'benefit', 'distance', 'inspire', 'access',
    'charity', 'tough', 'province', 'conference', 'resident', 'plus', 'function', 'battery', 'confirm',
    'press', 'button', 'file', 'discount', 'account', 'click', 'privacy', 'theft', 'rude', 'target',
    'troll', 'cyberbully', 'false', 'particular', 'embarrassing', 'upset', 'guideline', 'author', 'tip',
    'familiar', 'define', 'case', 'individual', 'heel', 'kingdom', 'chief', 'puzzle', 'nearby', 'join',
    'belong', 'currency', 'military', 'defence', 'defense', 'legal', 'surround', 'evidence',
    'achievement', 'location', 'conquer', 'battle', 'port', 'fascinating', 'charge', 'announce',
    'amount', 'gallery', 'approach', 'ensure', 'landscape', 'generous', 'butter', 'honey', 'ancestor',
    'position', 'courtyard', 'snack', 'eager', 'poet', 'county', 'feast', 'roll', 'dot', 'cattle',
    'roar', 'ocean', 'scent', 'greet', 'pub', 'wine', 'beer', 'stew', 'custom', 'sensory', 'striking',
    'transition', 'crowd', 'classical', 'hip-hop', 'techno', 'energy', 'soul', 'bagpipes', 'stringed',
    'virtual', 'composition', 'opportunity', 'perform', 'performance', 'performer', 'onto', 'studio',
    'ordinary', 'enable', 'prove', 'award', 'composer', 'conductor', 'original', 'phenomenon', 'stage',
    'altogether', 'thus', 'band', 'rap', 'nowadays', 'gradual', 'capable', 'relief', 'cure', 'absorbed',
    'previous', 'unemployed', 'romantic', 'album', 'impact', 'aim', 'equipment', 'talent', 'piano',
    'assume', 'addition', 'disease', 'ache', 'treatment', 'lean', 'moreover', 'satisfaction', 'being',
    'various', 'somehow', 'rhetorical', 'metaphor', 'personification', 'repetition', 'simile', 'outline',
    'reaction', 'lantern', 'carnival', 'costume', 'march', 'congratulation', 'congratulate', 'riddle',
    'ceremony', 'samba', 'range', 'origin', 'religion', 'religious', 'figure', 'charm', 'joy', 'joyful',
    'gratitude', 'harvest', 'agricultural', 'agriculture', 'crop', 'gather', 'grateful', 'feature',
    'decorate', 'church', 'significant', 'fade', 'typical', 'firecracker', 'evil', 'commercial',
    'commercialise', 'medium', 'reflect', 'belief', 'faith', 'occasion', 'atmosphere', 'lunar', 'eve',
    'envelope', 'merry', 'pumpkin', 'pudding', 'roast', 'turkey', 'pleased', 'firework', 'frank',
    'inner', 'autonomous', 'region', 'represent', 'wrestling', 'wrestle', 'archery', 'fancy', 'robe',
    'eagle', 'grace', 'absolutely', 'moment', 'tent', 'pot', 'brief', 'branch', 'wedding', 'clap',
    'respect', 'horrible', 'moral', 'virtue', 'dilemma', 'faint', 'illustrate', 'precious', 'entrust',
    'carry', 'marriage', 'majority', 'complain', 'tuition', 'fee', 'respond', 'response', 'union',
    'scholarship', 'hire', 'physician', 'colleague', 'reject', 'rejection', 'appoint', 'clinic', 'far',
    'elect', 'election', 'decade', 'elsewhere', 'tend', 'publish', 'staff', 'retire', 'saving',
    'kindergarten', 'principle', 'passive', 'scared', 'scare', 'sharp', 'insurance', 'energetic',
    'replace', 'accident', 'operation', 'whisper', 'midnight', 'import', 'export', 'pole', 'lap', 'bite',
    'lip', 'assist', 'memory', 'chain', 'cafe', 'waitress', 'pregnant', 'disguise', 'maple', 'cart',
    'spill', 'limp', 'tear', 'harm', 'despair', 'might', 'fable', 'court', 'flexible', 'income',
    'therefore', 'tension', 'diverse', 'diversity', 'fortune', 'gumbo', 'nachos', 'chip', 'cheese',
    'spicy', 'ethnic', 'admit', 'definitely', 'occur', 'downtown', 'mission', 'district', 'graffiti',
    'comic', 'afterwards', 'head', 'historical', 'seek', 'earn', 'immigrant', 'select', 'china', 'jazz',
    'bar', 'diagram', 'journal', 'claim', 'series', 'escape', 'atlantic', 'financial', 'poetry', 'jeans',
    'boot', 'mushroom', 'poisonous', 'poison', 'fold', 'super', 'collection', 'accessory', 'souvenir',
    'percentage', 'climate', 'mild', 'settle', 'construction', 'material', 'suit', 'item', 'contain',
    'neat', 'astronaut', 'procedure', 'mental', 'cm', 'intelligent', 'rocket', 'gravity', 'frontier',
    'vehicle', 'universe', 'determined', 'determine', 'satellite', 'launch', 'orbit', 'giant', 'leap',
    'mankind', 'agency', 'transmit', 'data', 'disappointed', 'desire', 'ongoing', 'independently',
    'independent', 'spacecraft', 'spacewalk', 'jade', 'dock', 'signal', 'recycle', 'muscle', 'lack',
    'float', 'otherwise', 'beyond', 'solar', 'current', 'sufficient', 'soap', 'towel', 'microwave',
    'tissue', 'facility', 'keen', 'globe', 'argue', 'argument', 'fatal', 'shallow', 'pattern',
    'analysis', 'monitor', 'regularly', 'regular', 'foam', 'pillow', 'smartphone', 'resource',
    'limited', 'closing', 'mystery', 'attach', 'oxygen', 'basis', 'loan', 'plastic', 'apologise',
    'apologize', 'ignore', 'judge', 'scene', 'narrator', 'bet', 'servant', 'sail', 'spot', 'consulate',
    'dare', 'sort', 'mining', 'patience', 'beneath', 'postpone', 'odd', 'obligation', 'intention',
    'nowhere', 'extent', 'opera', 'dinosaur', 'hug', 'pursue', 'duty', 'hesitate', 'sequence',
    'eventually', 'tailor', 'clerk', 'manner', 'downstairs', 'stair', 'aside', 'frown', 'option',
    'broad', 'indeed', 'normal', 'willing', 'element', 'plot', 'ambassador', 'upper', 'maintain',
    'permission', 'permit', 'saying', 'external'
  ]),
  // 高二上：选择性必修一 + 选择性必修二（人物成就、未来科技、国家公园、肢体语言、农业科技、科学与科学家、跨文化、美食、旅行、急救）
  g2a: new Set([
    'physiology', 'artemisinin', 'crucial', 'malaria', 'vital', 'committed', 'commit', 'academy',
    'academic', 'objective', 'botanical', 'evaluate', 'property', 'distinct', 'extract', 'wormwood',
    'boil', 'liquid', 'obtain', 'acknowledge', 'defeat', 'analyse', 'analyze', 'apparently',
    'substance', 'insist', 'scientific', 'mostly', 'conclusion', 'penicillin', 'flee', 'circumstance',
    'novelist', 'novel', 'flow', 'chart', 'found', 'infer', 'politician', 'numerous', 'theory',
    'relativity', 'formula', 'genius', 'gentle', 'patent', 'passion', 'doctorate', 'extraordinary',
    'gradually', 'photoelectric', 'institution', 'institute', 'consequence', 'moustache', 'peculiar',
    'encounter', 'professor', 'mourn', 'remarkable', 'device', 'sum', 'draft', 'phrase', 'persuade',
    'switch', 'distant', 'secure', 'knob', 'appliance', 'remote', 'automatic', 'integrated', 'integrate',
    'sensor', 'efficient', 'mode', 'routine', 'preference', 'instant', 'command', 'obey', 'warning',
    'constant', 'abnormal', 'critical', 'cancer', 'potentially', 'potential', 'leak', 'electrical',
    'wiring', 'wire', 'detect', 'relevant', 'fantasy', 'innovation', 'available', 'nevertheless',
    'structure', 'security', 'crime', 'combine', 'nanobot', 'artificial', 'clone', 'predict',
    'prediction', 'forecast', 'occupation', 'oppose', 'hence', 'cease', 'deceased', 'absence', 'rural',
    'advocate', 'emphasis', 'luxury', 'career', 'prospect', 'resist', 'resistance', 'paragraph',
    'signpost', 'essay', 'accurate', 'librarian', 'buffet', 'cloth', 'edge', 'valley', 'vast',
    'glacier', 'reindeer', 'territory', 'ban', 'boundary', 'cottage', 'visible', 'accompany', 'adopt',
    'sour', 'bless', 'prohibition', 'prohibit', 'journalist', 'sneeze', 'teapot', 'label', 'cream',
    'leopard', 'stretch', 'rewarding', 'bush', 'lung', 'cycle', 'corridor', 'pedal', 'fountain',
    'route', 'ahead', 'theme', 'roller', 'incredible', 'appeal', 'pirate', 'adorable', 'wander',
    'amusement', 'amuse', 'enormous', 'swing', 'iron', 'fashion', 'rare', 'steam', 'superb', 'aquarium',
    'polar', 'upside', 'splendid', 'display', 'appetite', 'entertainment', 'column', 'interaction',
    'vary', 'appropriate', 'approve', 'demonstrate', 'gesture', 'witness', 'employ', 'identical',
    'interpret', 'differ', 'cheek', 'favour', 'favor', 'bow', 'waist', 'barrier', 'fake', 'anger',
    'reliable', 'incident', 'trial', 'slight', 'slightly', 'twin', 'nonverbal', 'assessment', 'assess',
    'internal', 'straighten', 'slump', 'pose', 'bend', 'reveal', 'clarify', 'educator', 'tick',
    'tendency', 'lower', 'imply', 'barely', 'chin', 'occupy', 'stare', 'ceiling', 'distract',
    'perceive', 'distinguish', 'anxiety', 'chest', 'embarrassed', 'ashamed', 'merely', 'bother',
    'weep', 'conflict', 'inquire', 'enquire', 'ultimately', 'adjust', 'intervene', 'react', 'component',
    'tone', 'hybrid', 'devote', 'shortage', 'tackle', 'crisis', 'boost', 'yield', 'convince',
    'characteristic', 'attain', 'conventional', 'pollinate', 'assumption', 'intense', 'overcome',
    'expand', 'output', 'estimate', 'domestic', 'consumption', 'comprise', 'generate', 'strain',
    'leisure', 'soil', 'celebrity', 'envision', 'sorghum', 'broom', 'grain', 'vision', 'reality',
    'salty', 'urban', 'bomb', 'tunnel', 'extension', 'chemical', 'wheat', 'flavour', 'flavor',
    'fertilizer', 'nutritional', 'nutritious', 'nutrition', 'alleviate', 'poverty', 'organic',
    'pesticide', 'widespread', 'bacterium', 'digest', 'essential', 'mineral', 'alternative', 'grocery',
    'instance', 'depth', 'root', 'entirely', 'aspect', 'cholera', 'severe', 'diarrhoea', 'dehydration',
    'frustrated', 'contradictory', 'infection', 'infect', 'germ', 'subscribe', 'proof', 'multiple',
    'pump', 'household', 'suspect', 'blame', 'handle', 'intervention', 'link', 'raw', 'pure',
    'substantial', 'decrease', 'statistic', 'transform', 'epidemiology', 'microscope', 'thinking',
    'protein', 'cell', 'virus', 'finding', 'initial', 'vaccine', 'framework', 'theoretical', 'solid',
    'cast', 'shadow', 'rainbow', 'pour', 'concrete', 'plasma', 'aerospace', 'patriotic', 'mechanical',
    'mechanic', 'aviation', 'defend', 'jet', 'assistant', 'missile', 'leadership', 'trace',
    'outstanding', 'gifted', 'abstract', 'steady', 'concept', 'astronomer', 'astronomy', 'telescope',
    'besides', 'brilliant', 'furthermore', 'above', 'fault', 'shift', 'vivid', 'complex', 'recall',
    'qualification', 'qualify', 'ambition', 'ambitious', 'adaptation', 'comfort', 'tutor', 'cite',
    'participation', 'participate', 'presentation', 'speak', 'engage', 'involve', 'messenger',
    'edition', 'zone', 'overwhelming', 'homesick', 'motivated', 'motivation', 'motivate', 'advisor',
    'adviser', 'reasonable', 'expectation', 'applicant', 'firm', 'exposure', 'expose', 'insight',
    'departure', 'setting', 'grasp', 'dramatic', 'expense', 'tremendous', 'behave', 'surroundings',
    'surrounding', 'mature', 'depressed', 'depress', 'boom', 'strengthen', 'deny', 'optimistic',
    'gain', 'perspective', 'competence', 'competent', 'envoy', 'cooperate', 'angle', 'outlook', 'belt',
    'initiative', 'sincerely', 'budget', 'logical', 'outcome', 'cuisine', 'prior', 'consist', 'pepper',
    'recipe', 'bold', 'chef', 'peppercorn', 'vinegar', 'stuff', 'slice', 'onion', 'lamb', 'elegant',
    'dim', 'exceptional', 'minimum', 'consume', 'temper', 'vegetarian', 'junk', 'garlic', 'bacon',
    'ham', 'sausage', 'cabbage', 'bean', 'brand', 'ingredient', 'dessert', 'dough', 'stable', 'haggis',
    'canteen', 'cafeteria', 'bun', 'chilli', 'pork', 'pearl', 'somewhat', 'madam', 'calorie',
    'association', 'regardless', 'category', 'vitamin', 'fibre', 'fiber', 'quantity', 'dairy',
    'moderation', 'ideal', 'fundamental', 'chew', 'consistent', 'modest', 'trick', 'overall', 'airline',
    'bay', 'craft', 'antique', 'pleasant', 'arise', 'massive', 'literally', 'breath', 'bound', 'scenery',
    'awesome', 'spectacular', 'peak', 'highlight', 'goat', 'grizzly', 'drill', 'freezing', 'freeze',
    'mall', 'prairie', 'anticipate', 'bunch', 'thunder', 'frost', 'curtain', 'border', 'duration',
    'harbour', 'harbor', 'enrol', 'enroll', 'quarry', 'idiom', 'contrary', 'anyhow', 'alongside',
    'proceed', 'shore', 'astonish', 'misty', 'mist', 'steel', 'dusk', 'advertisement', 'accent',
    'photographer', 'owe', 'toast', 'cobblestone', 'coherent', 'technique', 'leaflet', 'organ', 'toxin',
    'ray', 'sense', 'acid', 'millimetre', 'minor', 'layer', 'electric', 'victim', 'swollen', 'swell',
    'blister', 'underneath', 'nerve', 'fabric', 'loose', 'urgent', 'ease', 'paramedic', 'swallow',
    'wrap', 'bathtub', 'bath', 'slip', 'mosquito', 'elderly', 'carpet', 'operator', 'ambulance',
    'delay', 'needle', 'ward', 'drown', 'sprain', 'ankle', 'bleed', 'bleeding', 'panic', 'interrupt',
    'scream', 'fellow', 'diner', 'choke', 'steak', 'throat', 'desperate', 'slap', 'practical',
    'obstruction', 'fist', 'grab', 'tightly', 'tight', 'motion', 'justify', 'welfare', 'collapse',
    'manual', 'foggy', 'suburb', 'membership'
  ]),
  // 高二下：选择性必修三 + 选择性必修四（艺术、健康习惯、环境、逆境、诗歌、科幻、海洋、志愿、职业规划）
  g2b: new Set([
    'precise', 'precisely', 'christianity', 'realistic', 'primitive', 'dimension', 'particular',
    'humanistic', 'humanity', 'breakthrough', 'influential', 'reputation', 'noble', 'rank', 'purchase',
    'mythology', 'client', 'photography', 'emerge', 'sunrise', 'convey', 'subjective', 'outer',
    'subsequent', 'fond', 'sculpture', 'sculptor', 'visual', 'water', 'pond', 'arched', 'arch',
    'investment', 'bride', 'permanent', 'memorial', 'humble', 'criticise', 'criticize', 'criticism',
    'representative', 'ink', 'animation', 'frame', 'symphony', 'decline', 'exhibition', 'bronze',
    'ceramic', 'vase', 'artistic', 'entry', 'civil', 'recognition', 'buddhist', 'buddhism', 'expansion',
    'guarantee', 'contemporary', 'worthy', 'tobacco', 'alcohol', 'abuse', 'physical', 'dominate',
    'repeatedly', 'psychology', 'cue', 'reward', 'rely', 'facilitate', 'examine', 'negative',
    'escalator', 'pessimistic', 'discipline', 'pill', 'delete', 'decide', 'compose', 'surgeon',
    'surgery', 'liberation', 'shave', 'beard', 'disturb', 'cigarette', 'specialist', 'consultant',
    'drug', 'skip', 'dizzy', 'flu', 'stimulate', 'dentist', 'sugary', 'nut', 'skateboard', 'dynamic',
    'stressed', 'bowling', 'comedy', 'monthly', 'enhance', 'refresh', 'absorb', 'graph', 'emission',
    'melt', 'starve', 'seal', 'ecology', 'release', 'methane', 'carbon', 'dioxide', 'habitable',
    'sustain', 'sustainable', 'fossil', 'fuel', 'comprehensive', 'worldwide', 'trend', 'frequently',
    'broadcast', 'policy', 'footprint', 'restrict', 'restriction', 'seize', 'basin', 'penguin',
    'reform', 'undergo', 'implement', 'harmonious', 'moderate', 'submit', 'annual', 'tropical', 'chaos',
    'nuclear', 'sensitive', 'jungle', 'smog', 'originate', 'volume', 'garbage', 'enterprise', 'restore',
    'conservation', 'dozen', 'regulation', 'disposal', 'inspection', 'fine', 'campaign', 'waterway',
    'tolerate', 'agenda', 'adversity', 'wage', 'bitter', 'expedition', 'endurance', 'vigour', 'vigor',
    'qualified', 'enthusiastic', 'aboard', 'cupboard', 'assign', 'steward', 'envy', 'crush', 'sink',
    'abandon', 'stove', 'blanket', 'belongings', 'banjo', 'miserable', 'voyage', 'navy', 'decent',
    'cosy', 'cozy', 'selfish', 'genuine', 'perseverance', 'persevere', 'resolve', 'resolution', 'crew',
    'cruel', 'thorough', 'furniture', 'unfortunately', 'bark', 'rugby', 'bat', 'damp', 'recreation',
    'guidance', 'nephew', 'advertising', 'corporate', 'rough', 'navigator', 'loyal', 'motor',
    'candidate', 'episode', 'commitment', 'motive', 'confucianism', 'drama', 'sorrow', 'imagery',
    'literary', 'rhyme', 'rhythm', 'nursery', 'folk', 'mockingbird', 'diamond', 'brass', 'billy',
    'bull', 'recite', 'bee', 'dewdrop', 'dawn', 'clover', 'butterfly', 'lawn', 'amateur', 'mood',
    'tease', 'blossom', 'delicate', 'await', 'revolve', 'utter', 'comprehension', 'shelf', 'core',
    'cherry', 'blank', 'verse', 'civilian', 'prose', 'sympathetic', 'sympathy', 'version', 'innocence',
    'innocent', 'era', 'correspondence', 'correspond', 'sow', 'seed', 'dominant', 'sonnet', 'deadline',
    'contest', 'polish', 'string', 'wherever', 'barren', 'grief', 'complicated', 'variation', 'racial',
    'prejudice', 'fiction', 'bonus', 'ridiculous', 'integrity', 'dignity', 'salary', 'absurd',
    'appointment', 'nail', 'saleswoman', 'guilty', 'suspend', 'ladder', 'dismiss', 'declare', 'weekly',
    'calculate', 'chairwoman', 'gramme', 'flour', 'venue', 'salesman', 'alien', 'blurred', 'superior',
    'inaction', 'labour', 'labor', 'leather', 'lever', 'panel', 'inch', 'backwards', 'grip', 'hazy',
    'niece', 'fetch', 'handkerchief', 'lamp', 'pace', 'division', 'puff', 'urge', 'random', 'maximum',
    'explode', 'jolt', 'flip', 'stun', 'mud', 'overstatement', 'iconic', 'foundation', 'political',
    'equator', 'barbecue', 'bakery', 'joint', 'butcher', 'premier', 'herb', 'hollow', 'vibrate', 'horn',
    'pitch', 'straightforward', 'slogan', 'minister', 'frog', 'arrow', 'getaway', 'dive', 'kayak',
    'freedom', 'domain', 'sponsor', 'liberty', 'golf', 'strait', 'sample', 'monument', 'distribution',
    'temporary', 'phase', 'trunk', 'licensed', 'license', 'session', 'frequency', 'violent', 'violence',
    'nest', 'mammal', 'biology', 'hatch', 'capacity', 'fence', 'prison', 'grand', 'tale', 'merchant',
    'fleet', 'behold', 'league', 'royal', 'spice', 'withdraw', 'channel', 'maritime', 'bond', 'politics',
    'profession', 'tournament', 'mixture', 'laptop', 'coverage', 'applaud', 'tax', 'manned',
    'submersible', 'underwater', 'coral', 'migration', 'directory', 'meanwhile', 'exploit', 'gallon',
    'murder', 'mercy', 'possession', 'opponent', 'log', 'marine', 'arrest', 'parcel', 'jam', 'mail',
    'secondary', 'clay', 'dust', 'weed', 'chorus', 'cotton', 'uniform', 'tablet', 'rubber', 'washroom',
    'rigid', 'bubble', 'tube', 'circus', 'chemist', 'shade', 'jaw', 'wrinkle', 'forehead', 'hut',
    'housing', 'platform', 'fireplace', 'saucer', 'kettle', 'pan', 'jar', 'ripe', 'grill', 'doorway',
    'leftover', 'handshake', 'drag', 'privilege', 'plug', 'disabled', 'resign', 'deserve', 'lately',
    'input', 'tune', 'contract', 'grant', 'cardiac', 'circuit', 'disability', 'consultation', 'relay',
    'criterion', 'stability', 'pray', 'hypothetical', 'bounce', 'lawyer', 'drawer', 'breast', 'hydrogen',
    'radium', 'wrist', 'bridegroom', 'geometry', 'debt', 'categorise', 'categorize', 'profile',
    'participant', 'code', 'orient', 'detective', 'graphic', 'estate', 'accountant', 'spy', 'justice',
    'accuse', 'greedy', 'entrepreneur', 'receptionist', 'socialist', 'communist', 'dedicate', 'fox',
    'council', 'canal', 'supervise', 'handwriting', 'disk', 'parking', 'camel', 'fry', 'purse', 'sew',
    'knit', 'wool', 'priority', 'proficiency', 'cage', 'collar', 'finance', 'receipt', 'certificate',
    'employer', 'desert', 'acquire'
  ]),
  // 高三上：一轮总复习·高考核心高频、熟词生义与完形阅读高频骨干词
  g3a: new Set([
    'address', 'cover', 'course', 'develop', 'digest', 'observe', 'promise', 'spare', 'stand', 'subject',
    'minute', 'novel', 'spring', 'desert', 'attend', 'appreciate', 'count', 'deliver', 'drive', 'escape',
    'consume', 'contribute', 'convince', 'decline', 'defend', 'demand', 'deny', 'deserve', 'determine',
    'devote', 'distinguish', 'distribute', 'dominate', 'emerge', 'emphasize', 'encounter', 'enhance',
    'ensure', 'establish', 'evaluate', 'expose', 'facilitate', 'feature', 'guarantee', 'hesitate',
    'identify', 'illustrate', 'implement', 'imply', 'indicate', 'influence', 'inspire', 'integrate',
    'intend', 'interpret', 'investigate', 'involve', 'justify', 'launch', 'maintain', 'measure',
    'monitor', 'motivate', 'neglect', 'obtain', 'occupy', 'occur', 'oppose', 'overcome', 'participate',
    'perceive', 'perform', 'permit', 'persuade', 'possess', 'postpone', 'predict', 'preserve', 'prevent',
    'priority', 'proceed', 'promote', 'propose', 'pursue', 'qualify', 'react', 'recognize', 'recommend',
    'recover', 'reduce', 'reflect', 'reform', 'refuse', 'regard', 'register', 'reject', 'relate',
    'release', 'relieve', 'rely', 'remain', 'remind', 'remove', 'replace', 'represent', 'require',
    'rescue', 'reserve', 'resign', 'resist', 'resolve', 'respond', 'restore', 'restrict', 'retain',
    'retire', 'reveal', 'revise', 'reward', 'seek', 'seize', 'select', 'settle', 'shift', 'sponsor',
    'stimulate', 'strengthen', 'strike', 'struggle', 'submit', 'subscribe', 'suffer', 'supply',
    'support', 'suppose', 'surround', 'survive', 'suspect', 'suspend', 'sustain', 'tackle', 'tend',
    'threaten', 'tolerate', 'transform', 'transmit', 'undergo', 'urge', 'vary', 'withdraw', 'witness'
  ]),
  // 高三下：考前冲刺·高阶阅读、完形辨析与书面表达拔高词
  g3b: new Set([
    'abolish', 'abrupt', 'absurd', 'abundant', 'accelerate', 'accessible', 'accommodate', 'accomplish',
    'accumulate', 'accurate', 'accustomed', 'acknowledge', 'acquire', 'acute', 'adequate', 'adjacent',
    'adolescent', 'adversity', 'advocate', 'aesthetic', 'affection', 'agenda', 'aggressive', 'alleviate',
    'allocate', 'alternative', 'ambiguous', 'ambitious', 'amend', 'ample', 'analogous', 'anticipate',
    'apparent', 'appealing', 'arbitrary', 'artificial', 'aspire', 'assemble', 'assert', 'assess',
    'assign', 'assimilate', 'assumption', 'astonish', 'attain', 'attribute', 'authentic', 'autonomous',
    'baffle', 'barren', 'bewilder', 'bias', 'blossom', 'boast', 'boundary', 'breakthrough', 'brisk',
    'brutal', 'capacity', 'catastrophe', 'cautious', 'cease', 'chronic', 'circulation', 'cite',
    'clarify', 'coherent', 'coincide', 'collaborate', 'collapse', 'commence', 'commodity', 'compatible',
    'compel', 'compensate', 'competent', 'compile', 'compliment', 'comply', 'component', 'comprehensive',
    'compromise', 'conceal', 'conceive', 'concise', 'condemn', 'condense', 'confer', 'confidential',
    'conform', 'confront', 'conscience', 'consecutive', 'consensus', 'consequence', 'conservative',
    'considerable', 'consistent', 'consolidate', 'conspicuous', 'constant', 'constitute', 'constrain',
    'consult', 'contemporary', 'contempt', 'contend', 'contradict', 'controversial', 'conventional',
    'convey', 'coordinate', 'cordial', 'correspond', 'corrupt', 'courtesy', 'credible', 'criterion',
    'crucial', 'cultivate', 'cumulative', 'curb', 'cynical', 'dedicate', 'deduce', 'deficient',
    'definite', 'degrade', 'deliberate', 'delicate', 'demonstrate', 'denounce', 'depict', 'deplete',
    'deprive', 'derive', 'descend', 'designate', 'desperate', 'detach', 'detect', 'deteriorate',
    'deviate', 'devise', 'dignity', 'dilemma', 'diligent', 'diminish', 'diplomatic', 'discard',
    'discern', 'disclose', 'discrepancy', 'discrete', 'discriminate', 'disguise', 'dismay', 'dismiss',
    'dispatch', 'disperse', 'displace', 'dispose', 'dispute', 'disrupt', 'dissolve', 'distinct',
    'distort', 'distract', 'diverse', 'divert', 'doctrine', 'dominant', 'drastic', 'dread', 'durable',
    'dynamic', 'eccentric', 'elaborate', 'elevate', 'elicit', 'eligible', 'eliminate', 'eloquent',
    'embark', 'embody', 'embrace', 'eminent', 'empirical', 'encompass', 'endeavor', 'endorse', 'endure',
    'enforce', 'enlighten', 'enormous', 'enrich', 'enroll', 'entail', 'enthusiastic', 'entitle',
    'envisage', 'ephemeral', 'equilibrium', 'equivalent', 'eradicate', 'erratic', 'escalate', 'essence',
    'eternal', 'ethical', 'evacuate', 'evade', 'evoke', 'exaggerate', 'exceed', 'exceptional', 'excessive',
    'exclude', 'exclusive', 'execute', 'exemplify', 'exempt', 'exhaust', 'exotic', 'expedition',
    'explicit', 'exploit', 'exquisite', 'extinct', 'extravagant', 'fabricate', 'facet', 'fallacy',
    'feasible', 'feeble', 'fertile', 'fluctuate', 'forbid', 'formidable', 'foster', 'fragile', 'frantic',
    'fraud', 'friction', 'frugal', 'frustrate', 'fundamental', 'furious', 'futile', 'genuine', 'glimpse',
    'gloomy', 'gorgeous', 'gracious', 'grasp', 'gratitude', 'grief', 'grim', 'gross', 'hamper',
    'handicap', 'haphazard', 'harass', 'hardship', 'harmony', 'harsh', 'hasten', 'hazard', 'heritage',
    'hierarchy', 'hinder', 'homogeneous', 'hostile', 'humble', 'humiliate', 'hypothesis', 'identical',
    'ideology', 'ignite', 'ignorant', 'illuminate', 'illusion', 'immense', 'immerse', 'imminent',
    'immune', 'impair', 'impart', 'impartial', 'imperative', 'impetus', 'implicit', 'impose',
    'improvise', 'impulse', 'incentive', 'incessant', 'incidence', 'inclined', 'inclusive', 'incompatible',
    'incorporate', 'incredible', 'incur', 'indifferent', 'indigenous', 'indignant', 'indispensable',
    'induce', 'indulge', 'inevitable', 'infectious', 'infer', 'inferior', 'infinite', 'inflict',
    'ingenious', 'inherent', 'inhibit', 'initial', 'initiate', 'innovate', 'innumerable', 'inquire',
    'insight', 'insist', 'inspect', 'instinct', 'intact', 'integral', 'integrity', 'intellectual',
    'intense', 'interact', 'interim', 'intermittent', 'internal', 'intervene', 'intimate', 'intimidate',
    'intricate', 'intrigue', 'intrinsic', 'intuition', 'inundate', 'invade', 'invalid', 'invaluable',
    'invariable', 'inventory', 'invert', 'irony', 'irrelevant', 'irrespective', 'irritate', 'isolate'
  ])
};

/**
 * Curated Wenyan (文言实词) curriculum anchors aligned with junior & senior high school textbooks.
 */
const WENYAN_GRADE_ANCHORS: Record<Exclude<GradeLevel, 'all'>, Set<string>> = {
  j1a: new Set(['说', '故', '信', '顾', '期', '委', '引', '去', '乃', '善', '知', '学', '习', '友', '愠', '省', '思', '殆', '乐', '好']),
  j1b: new Set(['但', '涉', '猎', '见', '往', '过', '辞', '就', '更', '刮', '市', '策', '勋', '赏', '强', '愿', '驰', '闻', '度', '走']),
  j2a: new Set(['绝', '沿', '溯', '奔', '御', '疾', '素', '属', '引', '清', '荣', '峻', '茂', '歇', '竞', '与', '念', '遂', '寻', '相']),
  j2b: new Set(['缘', '复', '穷', '豁', '俨', '属', '悉', '怡', '咸', '绝', '间', '足', '诣', '寻', '病', '清', '许', '佁', '俶', '翕']),
  j3a: new Set(['谪', '越', '政', '通', '具', '属', '胜', '状', '观', '极', '晖', '景', '去', '微', '斯', '归', '环', '蔚', '翼', '临']),
  j3b: new Set(['间', '鄙', '安', '信', '孚', '福', '狱', '情', '忠', '属', '克', '竭', '盈', '靡', '望', '故', '邹', '修', '朝', '私']),
  // 高一上：《劝学》《师说》《赤壁赋》《登泰山记》等核心实词
  g1a: new Set([
    '绝', '假', '致', '疾', '彰', '博', '参', '省', '知', '师', '道', '传', '惑', '固', '圣', '愚',
    '耻', '从', '遗', '嘉', '属', '举', '适', '既', '余', '当', '及', '坐', '望', '固', '盈', '虚',
    '消', '长', '盖', '苟', '虽', '取', '禁', '竭', '尽', '涉', '阴', '阳', '乘', '道', '视', '极'
  ]),
  // 高一下：《侍坐》《烛之武退秦师》《鸿门宴》《阿房宫赋》《六国论》
  g1b: new Set([
    '如', '方', '与', '率', '晒', '鄙', '陪', '越', '厌', '封', '阙', '微', '谢', '幸', '辞', '度',
    '族', '爱', '殆', '兵', '革', '亡', '倍', '劝', '请', '说', '军', '破', '因', '去', '置', '就',
    '胜', '举', '坐', '遗', '易', '速', '终', '盖', '判', '向', '使', '势', '实', '数', '理', '诚'
  ]),
  // 高二上：《论语》《老子》《屈原列传》《过秦论》《五代史伶官传序》
  g2a: new Set([
    '敏', '就', '正', '克', '复', '归', '仁', '弘', '毅', '任', '重', '怨', '恕', '矜', '伐', '常',
    '明', '胜', '强', '累', '属', '娴', '治', '乱', '惨', '怛', '信', '疑', '忠', '谤', '举', '存',
    '亡', '靡', '疏', '绌', '迁', '兵', '席', '制', '宰', '割', '景', '赢', '度', '致', '盛', '衰',
    '原', '本', '系', '告', '抑', '满', '损', '谦', '益', '逸', '豫', '患', '忽', '微', '溺'
  ]),
  // 高二下：《陈情表》《项脊轩志》《兰亭集序》《归去来兮辞》《种树郭橐驼传》
  g2b: new Set([
    '险', '衅', '夙', '遭', '闵', '凶', '终', '鲜', '祚', '薄', '期', '功', '应', '门', '茕', '孑',
    '逮', '奉', '察', '举', '拜', '除', '切', '峻', '逼', '催', '笃', '苟', '矜', '育', '特', '拔',
    '区', '听', '渗', '漉', '顾', '视', '置', '稍', '异', '过', '比', '先', '归', '修', '契', '期',
    '致', '兴', '感', '临', '嗟', '悼', '喻', '彭', '殇', '荒', '芜', '胡', '谏', '追', '迷', '途',
    '审', '容', '膝', '策', '扶', '老', '矫', '首', '盘', '桓', '请', '息', '交', '绝', '游', '乘',
    '化', '尽', '业', '硕', '茂', '早', '实', '蕃', '硕', '顺', '天', '致', '性', '舒', '虑', '害',
    '爪', '摇', '虽', '爱', '其实', '仇', '繁', '令', '促', '督', '劳', '养'
  ]),
  // 高三上：高考高频 120 实词一轮高频核心
  g3a: new Set([
    '爱', '安', '被', '倍', '本', '鄙', '兵', '病', '察', '朝', '曾', '乘', '诚', '除', '辞', '从',
    '殆', '当', '道', '得', '度', '非', '复', '负', '盖', '故', '固', '顾', '国', '过', '何', '恨',
    '胡', '患', '或', '疾', '及', '即', '既', '假', '间', '见', '解', '就', '举', '绝', '堪', '克',
    '类', '怜', '弥', '莫', '乃', '内', '期', '奇', '迁', '请', '穷', '去'
  ]),
  // 高三下：高考高频 120 实词二轮冲刺（后半核心 + 易混实词）
  g3b: new Set([
    '劝', '却', '如', '若', '善', '少', '涉', '胜', '识', '使', '是', '适', '书', '孰', '属', '数',
    '率', '说', '私', '素', '汤', '涕', '徒', '亡', '王', '望', '恶', '微', '悉', '相', '谢', '信',
    '兴', '行', '幸', '修', '徐', '许', '阳', '要', '宜', '遗', '贻', '易', '阴', '右', '再', '造',
    '知', '致', '质', '治', '诸', '贼', '族', '卒', '走', '左', '坐'
  ])
};

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Determine whether a word belongs to the selected grade/semester curriculum,
 * and return a deterministic priority score for ordering within its bucket.
 */
export function evaluateWordForGrade(params: {
  wordText: string;
  subject: Subject;
  gradeLevel: Exclude<GradeLevel, 'all'>;
  wordBand?: number;
  isSecondary?: boolean;
}): { isTarget: boolean; score: number } {
  const { wordText, subject, gradeLevel, wordBand, isSecondary } = params;
  const clean = wordText.trim().toLowerCase();
  const gradeOpt = getGradeOption(gradeLevel);

  const anchors = subject === 'wenyan' ? WENYAN_GRADE_ANCHORS : ENGLISH_GRADE_ANCHORS;
  const targetAnchor = anchors[gradeLevel];

  if (targetAnchor.has(clean)) {
    // Direct textbook/curriculum match for this exact semester
    return { isTarget: true, score: 100 + (isSecondary ? 8 : 0) };
  }

  // Gaokao senior-3 boost for high-frequency secondary-meaning words
  if (subject === 'english' && (gradeLevel === 'g3a' || gradeLevel === 'g3b') && isSecondary) {
    return { isTarget: true, score: 92 };
  }

  // Check if the word explicitly anchors to ANOTHER semester in the same stage
  const sameStageGrades = GRADE_OPTIONS.filter(
    (g) => g.group === gradeOpt.group && g.id !== gradeLevel
  );
  for (const other of sameStageGrades) {
    if (anchors[other.id as Exclude<GradeLevel, 'all'>].has(clean)) {
      const dist = Math.abs(other.semesterRank - gradeOpt.semesterRank);
      // Adjacent semesters rank higher in the "other" interleaved pool
      return { isTarget: false, score: Math.max(10, 50 - dist * 8) };
    }
  }

  // For words not in explicit anchor lists, assign a deterministic curriculum bucket
  // informed by difficulty band so every book (including IELTS/CET/1200 Wenyan) works seamlessly.
  const h = stableHash(`${subject}:${clean}`);
  const band = wordBand ?? (subject === 'wenyan' ? 2 : 2);
  let inferredRank: number;
  if (gradeOpt.group === 'junior') {
    if (band <= 1) inferredRank = 1 + (h % 3); // 初一上 ~ 初二上
    else if (band === 2) inferredRank = 3 + (h % 3); // 初二上 ~ 初三上
    else inferredRank = 5 + (h % 2); // 初三上 ~ 初三下
  } else {
    if (band <= 1) inferredRank = 1 + (h % 2); // 高一上 ~ 高一下
    else if (band === 2) inferredRank = 1 + (h % 4); // 高一上 ~ 高二下
    else if (band === 3) inferredRank = 3 + (h % 3); // 高二上 ~ 高三上
    else inferredRank = 5 + (h % 2); // 高三上 ~ 高三下
  }

  if (inferredRank === gradeOpt.semesterRank) {
    return { isTarget: true, score: 68 + (h % 10) };
  }

  const dist = Math.abs(inferredRank - gradeOpt.semesterRank);
  return { isTarget: false, score: Math.max(5, 40 - dist * 6) + (h % 5) };
}

/**
 * Interleave target-grade words (~50% by default, roughly 1:1) with other words from
 * the book (~50%) in a balanced 1:1 alternating rhythm so the user starts with their
 * grade's vocabulary while continuously mixing in the full book.
 */
export function interleaveByGrade<T>(
  candidates: T[],
  classify: (item: T) => { isTarget: boolean; score: number },
  targetCount: number,
  primaryRatio = 0.5
): { item: T; gradeMatch: boolean }[] {
  if (targetCount <= 0 || candidates.length === 0) return [];

  const targets: { item: T; score: number }[] = [];
  const others: { item: T; score: number }[] = [];

  for (const item of candidates) {
    const info = classify(item);
    if (info.isTarget) {
      targets.push({ item, score: info.score });
    } else {
      others.push({ item, score: info.score });
    }
  }

  targets.sort((a, b) => b.score - a.score);
  others.sort((a, b) => b.score - a.score);

  const clampedRatio = Math.max(0.3, Math.min(0.85, primaryRatio));
  const desiredPrimary = Math.min(targets.length, Math.max(1, Math.ceil(targetCount * clampedRatio)));
  const desiredOther = Math.min(others.length, Math.max(0, targetCount - desiredPrimary));

  // If either pool is short, backfill cleanly from the other pool
  const finalPrimaryCount = Math.min(targets.length, targetCount - desiredOther);
  const finalOtherCount = Math.min(others.length, targetCount - finalPrimaryCount);

  const pickedTargets = targets.slice(0, finalPrimaryCount);
  const pickedOthers = others.slice(0, finalOtherCount);

  const result: { item: T; gradeMatch: boolean }[] = [];
  let ti = 0;
  let oi = 0;
  const targetsPerCycle = clampedRatio > 0.6 ? 2 : 1;

  // Balanced 1:1 alternating rhythm (starting with a target-grade word first)
  while (result.length < targetCount && (ti < pickedTargets.length || oi < pickedOthers.length)) {
    for (let k = 0; k < targetsPerCycle && ti < pickedTargets.length && result.length < targetCount; k += 1) {
      result.push({ item: pickedTargets[ti].item, gradeMatch: true });
      ti += 1;
    }
    if (oi < pickedOthers.length && result.length < targetCount) {
      result.push({ item: pickedOthers[oi].item, gradeMatch: false });
      oi += 1;
    }
  }

  return result;
}

/**
 * Convenience helper to rank unseen search tuples by grade curriculum + optional exam mode bonus.
 */
export function selectGradeOrderedTuples(params: {
  unseenTuples: SearchTuple[];
  subject: Subject;
  gradeLevel: Exclude<GradeLevel, 'all'>;
  targetCount: number;
  wordBandMap?: Record<string, number>;
  secondarySet?: Set<string>;
  examPriorityBonus?: Map<string, number>;
  primaryRatio?: number;
}): { tuple: SearchTuple; gradeMatch: boolean }[] {
  const {
    unseenTuples,
    subject,
    gradeLevel,
    targetCount,
    wordBandMap,
    secondarySet,
    examPriorityBonus,
    primaryRatio = 0.5
  } = params;

  const picked = interleaveByGrade(
    unseenTuples,
    (tuple) => {
      const clean = tuple[1].trim().toLowerCase();
      const base = evaluateWordForGrade({
        wordText: tuple[1],
        subject,
        gradeLevel,
        wordBand: wordBandMap?.[clean],
        isSecondary: secondarySet?.has(clean)
      });
      const bonus = examPriorityBonus?.get(tuple[0]) ?? 0;
      return {
        isTarget: base.isTarget,
        score: base.score + bonus
      };
    },
    targetCount,
    primaryRatio
  );

  return picked.map(({ item, gradeMatch }) => ({ tuple: item, gradeMatch }));
}
