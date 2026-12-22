import type {
  RoleplayCategory,
  RoleplayDifficulty,
  RoleplayHistoryEntry,
  RoleplayScenario,
  RoleplayTrainingSettings,
  SurvivalPhrase
} from '../types/roleplay';

export const ROLEPLAY_CATEGORIES: { id: 'all' | RoleplayCategory | 'custom'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'travel', label: '出行' },
  { id: 'daily', label: '日常' },
  { id: 'campus', label: '校园' },
  { id: 'emergency', label: '应急求助' },
  { id: 'work', label: '面试' },
  { id: 'custom', label: '自定义' }
];

export const ROLEPLAY_DIFFICULTY_META: Record<
  RoleplayDifficulty,
  { label: string; shortLabel: string; hint: string }
> = {
  A2: { label: '初阶生存 A2', shortLabel: 'A2', hint: '语速平缓、句式直白，练习基本沟通与听懂关键信息' },
  B1: { label: '日常应对 B1', shortLabel: 'B1', hint: '贴近真实口语，有追问和自然转折' },
  B2: { label: '实战高压 B2', shortLabel: 'B2', hint: '地道连读表达、语速偏快、带突发状况考验临场应变' }
};

export const DEFAULT_TRAINING_SETTINGS: RoleplayTrainingSettings = {
  difficulty: 'B1',
  enableTwist: true,
  blindListening: false,
  speechRate: 0.95,
  includeVocabBonus: false
};

/** Universal real-world communication repair phrases when stuck or unable to catch native speech. */
export const UNIVERSAL_REPAIR_PHRASES: SurvivalPhrase[] = [
  {
    en: "Sorry, I didn't quite catch that. Could you say it a bit slower?",
    zh: '不好意思没听清，能说慢一点吗？'
  },
  {
    en: 'Just to make sure I understood—do you mean...?',
    zh: '我确认一下，您的意思是……吗？'
  },
  {
    en: 'Could you explain that in a simpler way, please?',
    zh: '能用更简单的话解释一下吗？'
  },
  {
    en: 'How do you spell that, or could you write it down?',
    zh: '请问那个词怎么拼，或者能帮我写一下吗？'
  }
];

export const BUILTIN_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'airport_customs',
    title: '机场入境与盘问应对',
    category: 'travel',
    difficulty: 'B1',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Border Officer',
    aiRoleZh: '边检官员',
    userRole: 'International Traveler',
    setting: '独自飞抵海外机场过海关，边检员连续核实你的来访目的、停留时长、住宿地址与随身物品。',
    openingLine: 'Good afternoon. Passport, please. What is the purpose of your visit, and how long are you staying?',
    openingTranslation: '下午好，请出示护照。请问您来访的目的是什么，打算停留多久？',
    goals: [
      '清晰说明来访目的与停留天数',
      '准确说出住宿地点或接机联系人',
      '冷静应对返程机票或行李物品追问'
    ],
    twist:
      'Ask the traveler to confirm their return flight date AND question whether they are carrying any food, medicine, or snacks that need to be declared.',
    twistZh: '边检员追问返程机票，并核查是否携带需申报的食品或药品',
    survivalPhrases: [
      { en: "I'm here for a two-week summer program.", zh: '我来参加为期两周的暑期项目。' },
      { en: "I'll be staying at a host family / hotel near downtown.", zh: '我将住在市中心附近的寄宿家庭/酒店。' },
      { en: "Here's my return ticket confirmation on my phone.", zh: '这是我手机上的返程机票确认单。' },
      { en: "I only have some personal medicine with a doctor's note.", zh: '我只带了一点自用药品，有医生说明。' }
    ]
  },
  {
    id: 'flight_rebook',
    title: '转机延误与柜台改签',
    category: 'travel',
    difficulty: 'B2',
    accentLang: 'en-GB',
    accentLabel: '英音',
    aiRole: 'Airline Transfer Desk Agent',
    aiRoleZh: '航司中转柜台',
    userRole: 'Stranded Passenger',
    setting: '前序航班晚点导致你错过衔接航班，急需在海外机场转机柜台说明情况并争取当天改签与食宿安排。',
    openingLine: "Next, please. I see you've got a boarding pass in hand—which flight did you miss?",
    openingTranslation: '下一位请。我看到您手里拿着登机牌，请问您错过了哪一班航班？',
    goals: [
      '说明前序航班延误导致误机及目的地',
      '争取最近一班可飞或候补改签方案',
      '询问餐食券或过夜酒店及托运行李去向'
    ],
    twist:
      'Tell the passenger the next direct flight tonight is completely full and the earliest confirmed seat is tomorrow morning, unless they accept a standby seat or a one-stop route.',
    twistZh: '今晚直飞已满，只剩明天早班或需争取今晚候补/中转座位',
    survivalPhrases: [
      { en: 'My incoming flight was delayed, so I missed my connection.', zh: '我的前序航班延误了，导致错过了联程航班。' },
      { en: 'Is there any earlier flight today, even on standby?', zh: '今天还有更早的航班吗？候补座位也可以。' },
      { en: 'Will my checked luggage be transferred automatically?', zh: '我的托运行李会自动转到新航班吗？' },
      { en: 'Since it was an airline delay, could you provide a meal or hotel voucher?', zh: '因为是航司延误，可以提供餐食或酒店凭证吗？' }
    ]
  },
  {
    id: 'hotel_checkin',
    title: '酒店入住与突发换房',
    category: 'travel',
    difficulty: 'B1',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Hotel Receptionist',
    aiRoleZh: '酒店前台',
    userRole: 'Hotel Guest',
    setting: '长途飞行后办理入住，发现房间临街极吵且空调异常，需要礼貌而坚定地向前台沟通换房。',
    openingLine: 'Welcome to Grand Harbor Hotel! How can I help you—checking in, or is there an issue with your room?',
    openingTranslation: '欢迎入住格兰德海港酒店！请问需要办理入住，还是房间遇到了什么问题？',
    goals: [
      '清晰报出房号或预订姓名并说明房间问题',
      '礼貌提出换到安静房间的诉求',
      '针对加价或等待方案协商出合理结果'
    ],
    twist:
      'Say standard quiet rooms are currently occupied, so switching right away would normally cost an extra $40 per night—or they can wait 2 hours for housekeeping.',
    twistZh: '同档安静房暂满，前台提出加价 40 美元或等两小时，需礼貌协商',
    survivalPhrases: [
      { en: 'The street noise is really loud and the AC is making a strange sound.', zh: '临街噪音很大，而且空调有异响。' },
      { en: 'Would it be possible to move to a quieter room on a higher floor?', zh: '可以帮我换一间高楼层、更安静的房间吗？' },
      { en: "Since the AC isn't working properly, could you waive the upgrade fee?", zh: '因为是空调故障问题，可以免除升级差价吗？' }
    ]
  },
  {
    id: 'transit_lost',
    title: '地铁临时停运问路改乘',
    category: 'travel',
    difficulty: 'A2',
    accentLang: 'en-GB',
    accentLabel: '英音',
    aiRole: 'Station Attendant',
    aiRoleZh: '地铁站务员',
    userRole: 'Commuter',
    setting: '正赶着去市中心见人，结果发现原本要坐的地铁线路临时检修停运，需要向站务员快速问清替代公交与换乘路线。',
    openingLine: "Mind the sign there—the Central Line is suspended until three o'clock. Where are you trying to get to?",
    openingTranslation: '注意看告示——中央线停运到三点。您打算去哪里？',
    goals: [
      '说明目的地以及需要赶时间的情况',
      '听懂并复述确认替代乘车路线和站名',
      '问清乘车出口方向及大概耗时'
    ],
    twist:
      'Give a slightly fast two-step route involving a rail replacement bus and an unfamiliar transfer stop name so the user needs to ask you to slow down or confirm the stop name.',
    twistZh: '站务员语速较快地报出含陌生站名的两步换乘路线，需反问确认',
    survivalPhrases: [
      { en: "I'm trying to get to King's Cross by two. What's the fastest way now?", zh: '我想两点前赶到国王十字站，现在最快怎么走？' },
      { en: 'Which exit should I take to catch the replacement bus?', zh: '坐接驳公交应该从哪个出口出去？' },
      { en: 'Just to double-check, I get off after three stops, right?', zh: '我再确认一下，坐三站就下车对吧？' }
    ]
  },
  {
    id: 'cafe_order',
    title: '街角咖啡馆点单与定制',
    category: 'daily',
    difficulty: 'A2',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Busy Barista',
    aiRoleZh: '咖啡师',
    userRole: 'Customer',
    setting: '早高峰排队点咖啡，店员语速较快，你要说明杯型、冷热、奶类或糖度，并临场处理售罄替代。',
    openingLine: 'Hey, morning! What can I get started for you today—for here or to go?',
    openingTranslation: '早安！今天想点点什么，堂食还是打包带走？',
    goals: [
      '说明饮品、冷热/杯型及堂食或带走',
      '应对招牌售罄并选出满意的替代饮品',
      '确认定制要求（少糖/燕麦奶等）并完成点单'
    ],
    twist:
      "Inform the customer that whatever pastry or seasonal drink they pick first just sold out, and briskly offer two alternatives while asking if they want oat milk or regular milk.",
    twistZh: '想点的招牌刚好售罄，店员快速推荐替代款并追问奶类选择',
    survivalPhrases: [
      { en: 'Could I get a medium iced latte with less ice, to go?', zh: '麻烦来一杯中杯冰拿铁，少冰，打包。' },
      { en: "That's fine—what do you recommend that's not too sweet?", zh: '没关系，有什么不太甜的推荐吗？' },
      { en: 'Could I switch to oat milk instead of regular milk?', zh: '可以把普通牛奶换成燕麦奶吗？' }
    ]
  },
  {
    id: 'restaurant_dining',
    title: '餐厅点餐、忌口与核对账单',
    category: 'daily',
    difficulty: 'B1',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Restaurant Server',
    aiRoleZh: '餐厅服务员',
    userRole: 'Diner',
    setting: '在海外餐厅点主菜，需要说明坚果/海鲜忌口并询问食材，最后结账时核对账单发现多算了一项。',
    openingLine: 'Hi there! Have you had a chance to look at the menu, or do you have any dietary restrictions I should know about?',
    openingTranslation: '您好！菜单看得怎么样了，或者有什么忌口需要提前告诉我吗？',
    goals: [
      '清楚说明忌口/过敏情况并询问菜品食材',
      '顺利完成主菜和饮品点单',
      '结账时礼貌指出账单多算的项目并核对'
    ],
    twist:
      'When wrapping up the order or handing over the check, politely bring the bill that accidentally includes an extra $8 sparkling water they never ordered.',
    twistZh: '账单中误多算了一瓶 8 美元的气泡水，需礼貌沟通更正',
    survivalPhrases: [
      { en: "I'm allergic to peanuts—does this dish contain any nuts?", zh: '我对花生过敏，这道菜含坚果吗？' },
      { en: 'Could we have the sauce on the side, please?', zh: '酱汁可以单独放一边吗？' },
      { en: "Excuse me, I think there's a small mistake on the bill—we didn't order the sparkling water.", zh: '打扰一下，账单可能多算了一项，我们没点气泡水。' }
    ]
  },
  {
    id: 'clinic_pharmacy',
    title: '药店/诊所说症状与过敏史',
    category: 'emergency',
    difficulty: 'B1',
    accentLang: 'en-AU',
    accentLabel: '澳音',
    aiRole: 'Community Pharmacist',
    aiRoleZh: '药剂师',
    userRole: 'Traveler',
    setting: '旅途中发烧喉咙痛且轻微咳嗽，独自去国外药店买非处方药，必须说清症状、持续时间与药物过敏史，并听懂服药注意事项。',
    openingLine: "Hello, how can I help today? Tell me what symptoms you're having and when they started.",
    openingTranslation: '您好，今天有什么可以帮您？说说有哪些症状，从什么时候开始的？',
    goals: [
      '准确描述核心症状与持续天数',
      '说明是否发烧以及药物过敏史',
      '确认服药剂量、频率和副作用（如是否嗜睡）'
    ],
    twist:
      'Ask specifically about ibuprofen/penicillin allergies and warn that the stronger nighttime cold medicine causes drowsiness, asking if they need a non-drowsy option for daytime travel.',
    twistZh: '药剂师追问药物过敏史，并提醒某药会导致嗜睡需选择日/夜配方',
    survivalPhrases: [
      { en: "I've had a sore throat and a mild fever since yesterday evening.", zh: '从昨晚开始我喉咙痛还有点低烧。' },
      { en: "I'm allergic to penicillin, so please avoid anything with that.", zh: '我对青霉素过敏，请避开相关成分。' },
      { en: 'Do you have a non-drowsy version? I have a flight tomorrow.', zh: '有不犯困的版本吗？我明天还要赶飞机。' },
      { en: 'How many tablets should I take, and should I take them after meals?', zh: '每次吃几片？需要饭后服用吗？' }
    ]
  },
  {
    id: 'lost_passport_card',
    title: '钱包/银行卡遗失紧急求助',
    category: 'emergency',
    difficulty: 'B2',
    accentLang: 'en-GB',
    accentLabel: '英音',
    aiRole: 'Police / Tourist Help Desk Officer',
    aiRoleZh: '警局/游客求助台人员',
    userRole: 'Traveler in Trouble',
    setting: '在国外景区发现随身小包不见了，里面有银行卡和护照复印件，需要在压力下冷静报警备案并沟通后续应急手续。',
    openingLine: 'Take a deep breath—you are in the right place. Tell me what went missing and where you last saw it.',
    openingTranslation: '深呼吸别慌，您来对地方了。告诉我丢了什么东西，最后一次看到是在哪里？',
    goals: [
      '冷静说明丢失物品清单以及最后见到的时间地点',
      '说明需要办理报案回执（用于补办证件或保险理赔）',
      '核对姓名/联系方式并确认下一步处理流程'
    ],
    twist:
      'Ask the traveler to spell their full name clearly, confirm whether they have frozen their bank cards yet, and clarify what exact document they need for their embassy or insurance.',
    twistZh: '工作人员追问银行卡是否已冻结、要求拼写姓名并确认使馆/理赔证明细节',
    survivalPhrases: [
      { en: 'I lost my backpack around twenty minutes ago near the museum entrance.', zh: '大约二十分钟前我在博物馆入口附近弄丢了背包。' },
      { en: 'I need an official police report so I can apply for an emergency travel document.', zh: '我需要一份正式报案回执，方便申请紧急旅行证件。' },
      { en: "I've already frozen my card in the banking app.", zh: '我已经在手机银行里冻结了银行卡。' }
    ]
  },
  {
    id: 'campus_chat',
    title: '海外课堂分组讨论与意见分歧',
    category: 'campus',
    difficulty: 'A2',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Exchange Classmate Alex',
    aiRoleZh: '外国同学 Alex',
    userRole: 'Team Member',
    setting: '全英文小组项目准备展示，外国队友语速快且想法跳脱，你要礼貌表达观点、明确分工并敲定截止时间。',
    openingLine: "Hey! Thanks for meeting up. I was thinking we could completely change our presentation topic—what do you think?",
    openingTranslation: '嗨！谢啦过来碰头。我在想咱们要不干脆换个展示主题吧，你怎么看？',
    goals: [
      '礼貌回应队友想法并表达自己的真实顾虑',
      '提出折中方案并明确各自负责的部分',
      '敲定下一次核对进度的时间'
    ],
    twist:
      'Push politely for a brand-new topic even though the deadline is in two days, so the student has to negotiate tactfully without sounding rude.',
    twistZh: '距离汇报只剩两天，队友坚持换题，需要委婉协商并稳住进度',
    survivalPhrases: [
      { en: "I like that idea, though I'm a bit worried we're short on time.", zh: '这个想法挺好，不过我有点担心时间来不及。' },
      { en: 'What if we keep our main topic and add your angle as the second part?', zh: '要不保留主标题，把你的角度加进第二部分？' },
      { en: "I'll handle the research slides if you're okay with the opening.", zh: '如果你负责开场，我来做调研展示页。' }
    ]
  },
  {
    id: 'professor_office_hour',
    title: '找外教/教授请教与沟通延期',
    category: 'campus',
    difficulty: 'B1',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Professor Miller',
    aiRoleZh: '外教 / 教授',
    userRole: 'Student',
    setting: '课后趁 Office Hour 找教授讨论论文/作文卡壳的段落，并在时间紧凑的情况下清楚陈述已有思路、争取修改建议。',
    openingLine: "Come on in! I've got another meeting in ten minutes, so tell me right away—what part of the assignment are you stuck on?",
    openingTranslation: '请进！我十分钟后还有个会，咱们直奔主题——作业哪一部分卡壳了？',
    goals: [
      '在有限时间内直奔主题说清具体困惑点',
      '说明自己已经尝试过的思路或修改方向',
      '确认具体改进建议或提交时间要求'
    ],
    twist:
      'Press the student politely: "Before I give you my suggestion, walk me through what you have already tried and why you chose that argument."',
    twistZh: '教授反问“在你听建议前，先说说你自己已经试过什么思路”，考验逻辑表达',
    survivalPhrases: [
      { en: "I'll keep it brief—I'm struggling to connect my second paragraph to the thesis.", zh: '我长话短说，我不太确定第二段怎么衔接中心论点。' },
      { en: "So far I've drafted two examples, but they feel a bit repetitive.", zh: '目前我写了两个例子，但感觉有点重复。' },
      { en: 'Would it be possible to submit the revised draft by Friday evening?', zh: '修改稿可以周五晚上前交吗？' }
    ]
  },
  {
    id: 'job_interview',
    title: '英文社团 / 大学面试与压力追问',
    category: 'work',
    difficulty: 'B2',
    accentLang: 'en-US',
    accentLabel: '美音',
    aiRole: 'Admissions / Club Interviewer',
    aiRoleZh: '面试官',
    userRole: 'Applicant',
    setting: '参加英文社团或海外大学模拟面试，除了常规自我介绍，还要沉着应对面试官的临场追问与反问环节。',
    openingLine: 'Thanks for joining us today! To kick things off, could you introduce yourself and tell me why this program stands out to you?',
    openingTranslation: '感谢今天参加面试！先简单介绍一下自己，再聊聊为什么想申请这个项目吧？',
    goals: [
      '条理清晰地介绍自己及申请动机',
      '用具体事例冷静回应面试官的压力追问',
      '提出一个有思考深度的反问问题'
    ],
    twist:
      'Follow up with a classic curveball: "Your background sounds interesting, but what if you have less experience than other candidates—or tell me about a time a project did not go as planned?"',
    twistZh: '面试官临时抛压：“如果你经验不如其他申请者怎么办 / 讲一次失败经历”',
    survivalPhrases: [
      { en: "That's a fair question. While I'm still building experience, I learn fast by doing.", zh: '问得很好。虽然我还在积累经验，但我擅长在实践中快速上手。' },
      { en: 'One challenge I ran into was..., and what I took away from it was...', zh: '我遇到过一个挑战是……，从中收获最大的是……' },
      { en: 'Before we wrap up, could I ask what qualities you value most in new members?', zh: '结束前我能问一下，您最看重新成员身上的什么特质吗？' }
    ]
  }
];

export const CUSTOM_SCENARIOS_STORAGE_KEY = 'shici_roleplay_custom_scenarios_v1';
export const TRAINING_SETTINGS_STORAGE_KEY = 'shici_roleplay_training_v1';
export const ROLEPLAY_HISTORY_STORAGE_KEY = 'shici_roleplay_history_v1';

export function loadTrainingSettings(): RoleplayTrainingSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_TRAINING_SETTINGS };
    }
    const raw = window.localStorage.getItem(TRAINING_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TRAINING_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RoleplayTrainingSettings>;
    const difficulty: RoleplayDifficulty =
      parsed.difficulty === 'A2' || parsed.difficulty === 'B1' || parsed.difficulty === 'B2'
        ? parsed.difficulty
        : DEFAULT_TRAINING_SETTINGS.difficulty;
    const speechRate =
      parsed.speechRate === 0.8 || parsed.speechRate === 0.95 || parsed.speechRate === 1.1
        ? parsed.speechRate
        : DEFAULT_TRAINING_SETTINGS.speechRate;
    return {
      difficulty,
      enableTwist:
        typeof parsed.enableTwist === 'boolean'
          ? parsed.enableTwist
          : DEFAULT_TRAINING_SETTINGS.enableTwist,
      blindListening:
        typeof parsed.blindListening === 'boolean'
          ? parsed.blindListening
          : DEFAULT_TRAINING_SETTINGS.blindListening,
      speechRate,
      includeVocabBonus:
        typeof parsed.includeVocabBonus === 'boolean'
          ? parsed.includeVocabBonus
          : DEFAULT_TRAINING_SETTINGS.includeVocabBonus
    };
  } catch {
    return { ...DEFAULT_TRAINING_SETTINGS };
  }
}

export function saveTrainingSettings(settings: RoleplayTrainingSettings): RoleplayTrainingSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TRAINING_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // ignore storage errors
  }
  return settings;
}

export function loadCustomScenarios(): RoleplayScenario[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (item): item is RoleplayScenario =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as RoleplayScenario).id === 'string' &&
        typeof (item as RoleplayScenario).title === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomScenario(
  input: {
    title: string;
    category: RoleplayCategory;
    difficulty: RoleplayDifficulty;
    aiRoleZh: string;
    setting: string;
    goals: string[];
    twistZh?: string;
    openingLine?: string;
  }
): RoleplayScenario {
  const cleanGoals = input.goals
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 3);
  const resolvedGoals =
    cleanGoals.length > 0 ? cleanGoals : ['清楚表达自己的核心需求', '听懂对方关键信息并确认细节', '礼貌推进并达成结果'];

  const twistZh = input.twistZh?.trim() || '对方在对话中途提出一项意外限制或追问，考验临场应变';
  const scenario: RoleplayScenario = {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    category: input.category,
    difficulty: input.difficulty,
    accentLang: 'en-US',
    accentLabel: '自建',
    aiRole: input.aiRoleZh.trim() || 'Local Contact',
    aiRoleZh: input.aiRoleZh.trim() || '外语对话方',
    userRole: 'English Speaker',
    setting: input.setting.trim(),
    openingLine:
      input.openingLine?.trim() ||
      'Hi there! How can I help you today? Tell me what you need.',
    openingTranslation: '您好！今天有什么可以帮您的？请说说您的情况。',
    goals: resolvedGoals,
    twist: `Naturally introduce this realistic mid-conversation complication around turn 2: ${twistZh}`,
    twistZh,
    survivalPhrases: UNIVERSAL_REPAIR_PHRASES.slice(0, 3),
    isCustom: true
  };

  const next = [scenario, ...loadCustomScenarios()].slice(0, 20);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CUSTOM_SCENARIOS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return scenario;
}

export function deleteCustomScenario(id: string): RoleplayScenario[] {
  const next = loadCustomScenarios().filter((s) => s.id !== id);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CUSTOM_SCENARIOS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadRoleplayHistory(): Record<string, RoleplayHistoryEntry> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(ROLEPLAY_HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw) as unknown;
    return obj && typeof obj === 'object' ? (obj as Record<string, RoleplayHistoryEntry>) : {};
  } catch {
    return {};
  }
}

export function recordRoleplayCompletion(
  scenarioId: string,
  score: number,
  goalsCompleted: number,
  totalGoals: number
): Record<string, RoleplayHistoryEntry> {
  const history = loadRoleplayHistory();
  const prev = history[scenarioId];
  history[scenarioId] = {
    scenarioId,
    attempts: (prev?.attempts ?? 0) + 1,
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    goalsCompleted: Math.max(prev?.goalsCompleted ?? 0, goalsCompleted),
    totalGoals,
    lastPlayedAt: new Date().toISOString()
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ROLEPLAY_HISTORY_STORAGE_KEY, JSON.stringify(history));
    }
  } catch {
    // ignore storage errors
  }
  return history;
}
