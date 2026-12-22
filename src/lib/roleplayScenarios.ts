import type { RoleplayCategory, RoleplayScenario } from '../types/roleplay';

export const ROLEPLAY_CATEGORIES: { id: 'all' | RoleplayCategory; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'travel', label: '出行' },
  { id: 'daily', label: '日常' },
  { id: 'campus', label: '校园' },
  { id: 'work', label: '面试' },
  { id: 'emergency', label: '求助' }
];

export const BUILTIN_SCENARIOS: RoleplayScenario[] = [
  {
    id: 'campus_chat',
    title: '校园图书馆与选课交流',
    category: 'campus',
    aiRole: 'Classmate Alex',
    aiRoleZh: '外国同学 Alex',
    userRole: 'Senior High Student',
    setting: '课间在学校图书馆遇到交流生 Alex，一起讨论最近读的文章、学习计划或社团活动。',
    openingLine: 'Hey! Have you started preparing for next week’s reading project yet?',
    openingTranslation: '嗨！下周的阅读展示项目你开始准备了吗？'
  },
  {
    id: 'cafe_order',
    title: '咖啡馆点单与聊天',
    category: 'daily',
    aiRole: 'Friendly Barista',
    aiRoleZh: '咖啡师',
    userRole: 'Customer',
    setting: '周末在街角咖啡馆点饮品，顺便和咖啡师聊两句天气与学习近况。',
    openingLine: 'Hey there! Welcome in. What can I get started for you today?',
    openingTranslation: '嗨，欢迎光临！今天想点些什么？'
  },
  {
    id: 'airport_customs',
    title: '机场入境常规问答',
    category: 'travel',
    aiRole: 'Border Officer',
    aiRoleZh: '边检员',
    userRole: 'Traveler',
    setting: '参加海外夏令营入境，向边检员说明出行目的、停留时间与住宿安排。',
    openingLine: 'Good afternoon. Passport, please. What is the purpose of your visit?',
    openingTranslation: '下午好，请出示护照。请问您这次来访的目的是什么？'
  },
  {
    id: 'hotel_checkin',
    title: '酒店入住与换房沟通',
    category: 'travel',
    aiRole: 'Hotel Receptionist',
    aiRoleZh: '酒店前台',
    userRole: 'Guest',
    setting: '办理入住后发现房间临街太吵，礼貌向前台说明原因并请求换房。',
    openingLine: 'Welcome to Grand Harbor Hotel! Do you have a reservation under your name?',
    openingTranslation: '欢迎入住格兰德海港酒店！请问您预订登记的名字是？'
  },
  {
    id: 'restaurant_dining',
    title: '餐厅点餐与忌口沟通',
    category: 'daily',
    aiRole: 'Restaurant Server',
    aiRoleZh: '餐厅服务员',
    userRole: 'Diner',
    setting: '点主菜并询问食材搭配，说明忌口并礼貌结账。',
    openingLine: 'Hi! Are you ready to order, or would you like me to recommend a house special?',
    openingTranslation: '您好！准备点餐了吗，还是需要我推荐店里的招牌菜？'
  },
  {
    id: 'professor_office_hour',
    title: '向老师请教课堂疑问',
    category: 'campus',
    aiRole: 'English Teacher',
    aiRoleZh: '外教老师',
    userRole: 'Student',
    setting: '课后去办公室找外教请教一篇阅读材料或作文修改思路。',
    openingLine: 'Come on in! Which part of today’s passage or assignment would you like to discuss?',
    openingTranslation: '请进！今天课文或作业里哪一部分想和我讨论一下？'
  },
  {
    id: 'clinic_pharmacy',
    title: '药店描述症状买药',
    category: 'emergency',
    aiRole: 'Pharmacist',
    aiRoleZh: '药剂师',
    userRole: 'Customer',
    setting: '旅途中轻微感冒喉咙痛，在药店描述症状与过敏史并询问用药说明。',
    openingLine: 'Hello, how can I help you today? What symptoms are you experiencing?',
    openingTranslation: '您好，有什么可以帮您？目前有哪些不适症状？'
  },
  {
    id: 'job_interview',
    title: '社团 / 大学面试问答',
    category: 'work',
    aiRole: 'Interviewer',
    aiRoleZh: '面试官',
    userRole: 'Applicant',
    setting: '参加英文社团或模拟大学面试，用目标词汇条理清晰地回答提问。',
    openingLine: 'Thanks for coming today! Could you briefly introduce yourself and a goal you care about?',
    openingTranslation: '感谢今天来面试！能简单介绍一下自己以及你重视的一个目标吗？'
  }
];
