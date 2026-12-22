import type { RoleplayCategory, RoleplayDifficulty, RoleplayScenario } from '../types/roleplay';

export const ROLEPLAY_CATEGORIES: { id: 'all' | RoleplayCategory; label: string }[] = [
  { id: 'all', label: '全部场景' },
  { id: 'travel', label: '出行落地' },
  { id: 'daily', label: '日常消费' },
  { id: 'campus', label: '校园留学' },
  { id: 'work', label: '职场社交' },
  { id: 'emergency', label: '紧急求助' },
  { id: 'custom', label: '自定义' }
];

export const DIFFICULTY_META: Record<
  RoleplayDifficulty,
  { label: string; short: string; guide: string }
> = {
  A2: {
    label: 'A2 轻松入门',
    short: 'A2',
    guide: 'Slow, clear everyday English, short sentences (1–2 sentences), simple vocabulary.'
  },
  B1: {
    label: 'B1 日常标准',
    short: 'B1',
    guide: 'Natural everyday spoken English at moderate pace, common idioms, 1–3 sentences.'
  },
  B2: {
    label: 'B2 地道流利',
    short: 'B2',
    guide: 'Authentic native phrasing, natural follow-up questions, realistic nuances, 2–3 sentences.'
  },
  C1: {
    label: 'C1 深度挑战',
    short: 'C1',
    guide: 'Fast, idiomatic, persuasive or nuanced English with realistic pressure and follow-ups.'
  }
};

export const BUILTIN_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'airport_customs',
    title: '机场海关入境',
    category: 'travel',
    difficulty: 'A2',
    aiRole: 'Border Control Officer',
    aiRoleZh: '入境边检官',
    userRole: 'International Traveler',
    setting: '你刚飞抵海外机场，正在入境检查柜台面对边检官的常规问询。',
    missions: ['说明此次出行目的', '告知停留天数与住址', '确认返程机票或后续行程'],
    openingLine: 'Good afternoon. Passport, please. What is the purpose of your visit today?',
    openingTranslation: '下午好，请出示护照。请问您这次来访的目的是什么？',
    usefulPhrases: [
      { en: "I'm here for sightseeing / an exchange program.", zh: '我是来旅游 / 参加交流项目的。' },
      { en: "I'll be staying for ten days at a hotel downtown.", zh: '我会在市中心酒店住十天。' },
      { en: 'Here is my return flight confirmation.', zh: '这是我的返程机票确认单。' }
    ],
    recommendedVoice: 'male'
  },
  {
    id: 'cafe_order',
    title: '咖啡馆客制化点单',
    category: 'daily',
    difficulty: 'A2',
    aiRole: 'Friendly Barista',
    aiRoleZh: '咖啡师',
    userRole: 'Customer',
    setting: '早晨在街角独立咖啡馆排队点单，需要定制杯型、奶基底和冰量。',
    missions: ['点一杯饮品并指定杯型或冰量', '提出换奶或少糖等客制化要求', '确认堂食/外带并完成付款'],
    openingLine: "Hey there! Welcome in. What can I get started for you this morning?",
    openingTranslation: '嗨，欢迎光临！今天早上想来点什么？',
    usefulPhrases: [
      { en: 'Could I get a medium iced latte with oat milk?', zh: '我想要一杯中杯冰燕麦拿铁。' },
      { en: 'Light ice and half sweet, please.', zh: '请少冰、半糖。' },
      { en: "I'll take it to go. Can I tap my card?", zh: '打包带走，可以刷卡吗？' }
    ],
    recommendedVoice: 'female'
  },
  {
    id: 'hotel_checkin',
    title: '酒店入住与沟通换房',
    category: 'travel',
    difficulty: 'B1',
    aiRole: 'Hotel Front Desk Receptionist',
    aiRoleZh: '酒店前台',
    userRole: 'Hotel Guest',
    setting: '长途飞行后办理入住，确认早餐与 Wi-Fi，发现房间临街太吵想礼貌换房。',
    missions: ['报姓名办理入住登记', '询问早餐时间或退房时间', '礼貌说明临街噪音并申请更换安静房间'],
    openingLine: 'Welcome to the Grand Harbor Hotel! Do you have a reservation under your name?',
    openingTranslation: '欢迎入住格兰德海港酒店！请问您有以自己名字预订房间吗？',
    usefulPhrases: [
      { en: 'I have a reservation under the name...', zh: '我以……的名字预订了房间。' },
      { en: 'What time is breakfast served?', zh: '请问早餐几点供应？' },
      { en: 'Would it be possible to switch to a quieter room away from the street?', zh: '方便帮我换一间背街安静点的房间吗？' }
    ],
    recommendedVoice: 'female'
  },
  {
    id: 'restaurant_dining',
    title: '餐厅点餐与忌口沟通',
    category: 'daily',
    difficulty: 'B1',
    aiRole: 'Restaurant Server',
    aiRoleZh: '餐厅服务员',
    userRole: 'Diner',
    setting: '在海外本地餐厅就餐，向服务员询问招牌菜、说明食物过敏并结账。',
    missions: ['请服务员推荐一道特色菜', '说明一种饮食偏好或过敏项', '询问账单并礼貌结账'],
    openingLine: 'Good evening! Have you had a chance to look over the menu, or can I start you off with something to drink?',
    openingTranslation: '晚上好！您看过菜单了吗，或者要不要先点杯饮品？',
    usefulPhrases: [
      { en: 'What would you recommend for a first-timer?', zh: '第一次来您推荐点什么？' },
      { en: "Just so you know, I'm allergic to peanuts.", zh: '顺便说明一下，我对花生过敏。' },
      { en: 'Could we get the check when you have a moment?', zh: '您方便的时候能帮我们结一下账吗？' }
    ],
    recommendedVoice: 'male'
  },
  {
    id: 'transit_directions',
    title: '街头问路与地铁换乘',
    category: 'travel',
    difficulty: 'A2',
    aiRole: 'Helpful Local Commuter',
    aiRoleZh: '热心本地路人',
    userRole: 'Visitor',
    setting: '手机没信号且在陌生地铁枢纽迷路了，需要向路人问清换乘线路和出口。',
    missions: ['礼貌搭话说明目的地', '确认乘坐哪条线路及坐几站', '复述确认路线并致谢'],
    openingLine: 'Oh, hi! You look a little lost — are you trying to figure out the subway lines?',
    openingTranslation: '嗨，看你好像有点迷路——是在找地铁线路吗？',
    usefulPhrases: [
      { en: 'Excuse me, how do I get to the National Museum from here?', zh: '打扰一下，从这里怎么去国家博物馆？' },
      { en: 'Do I need to transfer along the way?', zh: '中途需要换乘吗？' },
      { en: 'Got it, three stops on the Blue Line. Thanks so much!', zh: '明白了，蓝线坐三站，太感谢了！' }
    ],
    recommendedVoice: 'female'
  },
  {
    id: 'clinic_pharmacy',
    title: '海外药店买药与症状描述',
    category: 'emergency',
    difficulty: 'B1',
    aiRole: 'Licensed Pharmacist',
    aiRoleZh: '执业药师',
    userRole: 'Patient',
    setting: '出门在外突然感冒发烧嗓子痛，在当地药房向药师说明症状并咨询用药。',
    missions: ['清晰描述 2 个以上身体症状与持续时间', '说明是否有药物过敏史', '确认服药剂量与注意事项'],
    openingLine: 'Hello, welcome to the pharmacy. What symptoms are you experiencing today?',
    openingTranslation: '您好，欢迎来到药房。请问您今天有哪些不舒服的症状？',
    usefulPhrases: [
      { en: "I've had a sore throat and a mild fever since yesterday.", zh: '我从昨天开始就嗓子痛、有点低烧。' },
      { en: "I don't have any known drug allergies.", zh: '我目前没有已知的药物过敏。' },
      { en: 'How often should I take this, and does it cause drowsiness?', zh: '这个药多久吃一次？会犯困吗？' }
    ],
    recommendedVoice: 'male'
  },
  {
    id: 'lost_luggage_refund',
    title: '行李延误与柜台维权',
    category: 'emergency',
    difficulty: 'B2',
    aiRole: 'Airline Baggage Service Agent',
    aiRoleZh: '航司行李服务专员',
    userRole: 'Passenger',
    setting: '航班落地后托运行李未出现在转盘，在航司柜台挂失、描述特征并协商送达与补贴。',
    missions: ['提供航班号并描述行李外观特征', '确认行李找到后的酒店寄送地址', '询问延误应急日用品补偿政策'],
    openingLine: "I'm sorry to hear your bag didn't arrive on the carousel. Could I see your baggage claim tag and boarding pass?",
    openingTranslation: '很抱歉听到您的行李没有出现在转盘上。可以看一下您的行李牌和登机牌吗？',
    usefulPhrases: [
      { en: "It's a dark blue hard-shell suitcase with a yellow ribbon.", zh: '是一个深蓝色硬壳行李箱，绑着黄色丝带。' },
      { en: 'Could you have it delivered directly to my hotel once it arrives?', zh: '行李到达后可以直接送到我住的酒店吗？' },
      { en: 'Am I eligible for reimbursement for essential toiletries?', zh: '我是否可以申请必需洗漱用品的报销补贴？' }
    ],
    recommendedVoice: 'female'
  },
  {
    id: 'professor_office_hour',
    title: '教授 Office Hour 沟通',
    category: 'campus',
    difficulty: 'B2',
    aiRole: 'University Professor',
    aiRoleZh: '大学课程教授',
    userRole: 'Student',
    setting: '在海外高校教授办公室答疑时间，讨论论文选题方向并请教评分重点。',
    missions: ['简述自己目前的论文或作业思路', '针对一个具体困惑向教授提问', '确认下一步修改建议并礼貌道别'],
    openingLine: 'Come on in! Grab a seat. What would you like to go over for your paper today?',
    openingTranslation: '请进，坐吧！今天想针对你的论文讨论哪部分内容？',
    usefulPhrases: [
      { en: "I'm thinking of narrowing my thesis down to...", zh: '我想把论文论点聚焦到……' },
      { en: 'Could you clarify what you expect in the methodology section?', zh: '能请您说明一下方法论部分的具体要求吗？' },
      { en: 'That makes a lot of sense. I will revise my outline by Friday.', zh: '非常有启发，我周五前把提纲改好。' }
    ],
    recommendedVoice: 'male'
  },
  {
    id: 'group_project',
    title: '小组作业讨论与分工',
    category: 'campus',
    difficulty: 'B1',
    aiRole: 'Teammate Alex',
    aiRoleZh: '小组搭档 Alex',
    userRole: 'Group Member',
    setting: '下周要做一个 10 分钟英语课堂展示，正在图书馆和外国同学商量分工与截止时间。',
    missions: ['提出展示主题或切入角度的建议', '主动认领自己负责的部分', '约定下次彩排或汇总的时间'],
    openingLine: "Hey! Thanks for meeting up. Our presentation is next Thursday — how do you think we should split the work?",
    openingTranslation: '嗨，谢谢你来碰头！下周四就要展示了，你觉得咱们怎么分工比较好？',
    usefulPhrases: [
      { en: 'Why don’t we start with a real-life case study to hook the audience?', zh: '不如我们用一个真实案例开场来吸引大家？' },
      { en: 'I can handle the data analysis and design the slides.', zh: '我可以负责数据分析和制作幻灯片。' },
      { en: "Let's sync up on Tuesday evening for a quick run-through.", zh: '我们周二晚上碰一下，快速彩排一遍吧。' }
    ],
    recommendedVoice: 'female'
  },
  {
    id: 'job_interview',
    title: '全英文面试与项目追问',
    category: 'work',
    difficulty: 'C1',
    aiRole: 'Hiring Manager',
    aiRoleZh: '面试官',
    userRole: 'Candidate',
    setting: '申请国际团队实习或全职岗位，正在进行行为面试，需要用结构化表达回应追问。',
    missions: ['用 2–3 句话完成有亮点的自我介绍', '分享一次解决难题的具体经历', '向面试官提出一个高质量的反问'],
    openingLine: 'Thanks for taking the time to speak with me today. To kick things off, could you walk me through your background and what drew you to this role?',
    openingTranslation: '感谢今天抽出时间面试。先从自我介绍开始吧，能聊聊你的背景以及这个岗位吸引你的地方吗？',
    usefulPhrases: [
      { en: 'The biggest challenge was balancing tight deadlines with quality.', zh: '最大的挑战是在紧张的截止期和质量之间找到平衡。' },
      { en: 'As a result, we cut response time by thirty percent.', zh: '结果我们把响应时间缩短了 30%。' },
      { en: 'What does success look like in the first ninety days of this role?', zh: '在这个岗位的前 90 天里，怎样的表现算成功？' }
    ],
    recommendedVoice: 'male'
  }
];

const CUSTOM_SCENARIOS_KEY = 'shici_roleplay_custom_scenarios_v1';

export function loadCustomScenarios(): RoleplayScenario[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_SCENARIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RoleplayScenario =>
        Boolean(item && typeof item === 'object' && typeof (item as RoleplayScenario).id === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCustomScenario(scenario: RoleplayScenario): RoleplayScenario[] {
  const current = loadCustomScenarios().filter((s) => s.id !== scenario.id);
  const next = [{ ...scenario, category: 'custom' as const, isCustom: true }, ...current];
  try {
    window.localStorage.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function deleteCustomScenario(id: string): RoleplayScenario[] {
  const next = loadCustomScenarios().filter((s) => s.id !== id);
  try {
    window.localStorage.setItem(CUSTOM_SCENARIOS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}
