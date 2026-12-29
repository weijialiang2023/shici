/**
 * 阶段二英语词库人工精校补丁（按 canonical word.id 精确匹配，不改变任何词条 ID）
 *
 * 原则：
 *  - 按学段排序，常用义在前（如 install 先“安装，安置”，bill 先“账单”，novel 先“小说”）；
 *  - 生僻/专业/化学/古旧义项降级至 obscureMeanings（保留可查，默认折叠且不入测验）；
 *  - 修正切分错误、词性混入、拼写错别字、搭配噪音（【】/◎/人名广告等）与截断译文。
 */

export const ENGLISH_STAGE2_PATCHES = {
  install: {
    pos: 'v.',
    meanings: ['安装，安置', '任命']
  },
  ha: {
    pos: 'int.',
    meanings: ['哈！（表示惊讶、得意或恍然大悟）'],
    obscureMeanings: ['一种元素']
  },
  bill: {
    pos: 'n. / v.',
    meanings: ['账单', '纸币，钞票', '法案', '开账单'],
    collocations: ['pay the bill 付账单', 'bill of lading 提货单']
  },
  novel: {
    pos: 'n. / adj.',
    meanings: ['小说', '新奇的，新颖的'],
    collocations: ['historical novel 历史小说', 'a novel idea 新颖的想法']
  },
  plant: {
    pos: 'n. / v.',
    meanings: ['植物', '种植，栽种', '工厂，车间'],
    collocations: ['water the plants 给植物浇水', 'power plant 发电厂']
  },
  bear: {
    pos: 'v. / n.',
    meanings: ['忍受，承受', '熊', '承担', '结果实'],
    collocations: ['bear in mind 记住', 'bear fruit 结果实']
  },
  season: {
    pos: 'n. / v.',
    meanings: ['季节', '时期，旺季', '给…调味'],
    collocations: ['in season 应时的，当令', 'rainy season 雨季']
  },
  race: {
    pos: 'n. / v.',
    meanings: ['比赛，赛跑', '种族，人种', '和…竞赛'],
    obscureMeanings: ['属，种（生物分类）'],
    collocations: ['in the race 在比赛中', 'human race 人类']
  },
  match: {
    pos: 'n. / v.',
    meanings: ['比赛，竞赛', '相配，匹配', '火柴'],
    collocations: ['football match 足球赛', 'match with 与…相匹配']
  },
  sentence: {
    pos: 'n. / v.',
    meanings: ['句子', '判决，宣判']
  },
  present: {
    pos: 'adj. / n. / v.',
    meanings: ['现在的，出席的', '礼物', '颁发，呈现，介绍'],
    collocations: ['at present 目前，现在', 'be present at 出席']
  },
  state: {
    pos: 'n. / v.',
    meanings: ['状态，状况', '国家，州', '陈述，声明'],
    collocations: ['state of mind 心境，状态', 'State Council 国务院']
  },
  cover: {
    pos: 'v. / n.',
    meanings: ['覆盖，遮盖', '包括，涉及', '封面，盖子', '采访，报道'],
    collocations: ['from cover to cover 从头至尾', 'under cover 秘密地，掩护下']
  },
  charge: {
    pos: 'n. / v.',
    meanings: ['收费，费用', '充电', '负责，掌管', '指控'],
    obscureMeanings: ['电荷（物理）'],
    collocations: ['in charge of 负责，主管', 'at no charge 免费']
  },
  fine: {
    pos: 'adj. / n.',
    meanings: ['好的，晴朗的', '罚款', '精细的'],
    obscureMeanings: ['澄清（较少用）'],
    collocations: ['fine weather 晴朗的天气', 'pay a fine 缴罚款']
  },
  book: {
    pos: 'n. / v.',
    meanings: ['书籍', '预订', '登记', '卷，册'],
    collocations: ['book a room 预订房间', 'book on 关于…的书']
  },
  spring: {
    pos: 'n. / v.',
    meanings: ['春天', '泉，泉水', '弹簧', '跳跃，涌出'],
    example: 'Warm spring weather brings fresh flowers to the park.',
    translation: '温暖的春季天气给公园带来了盛开的鲜花。',
    collocations: ['in spring 在春天', 'Spring Festival 春节']
  },
  note: {
    pos: 'n. / v.',
    meanings: ['笔记', '便条，纸币', '注意', '记录'],
    obscureMeanings: ['音符'],
    collocations: ['please note 请注意', 'take notes 记笔记']
  },
  warehouse: {
    pos: 'n. / v.',
    meanings: ['仓库', '货栈', '储入仓库'],
    obscureMeanings: ['以他人名义购进（旧商贸义）']
  },
  labour: {
    pos: 'n. / v.',
    meanings: ['劳动力，人工', '劳动', '分娩'],
    collocations: ['labour force 劳动力', 'surplus labour 剩余劳动（力）（政治经济学）']
  },
  tight: {
    pos: 'adj. / adv.',
    meanings: ['紧的', '密封的', '紧紧地', '彻底地'],
    collocations: ['sit tight 稳坐不动，静待时机', 'a tight schedule 紧凑的日程']
  },
  you: {
    pos: 'pron.',
    meanings: ['你', '你们'],
    collocations: ['thank you 谢谢你', 'see you later 回头见']
  },
  default: {
    pos: 'v. / n.',
    meanings: ['拖欠，违约', '默认（设置）', '不出庭'],
    collocations: ['by default 默认地；（体育）因对方弃权', 'in default 违约，失职']
  },
  chemical: {
    pos: 'adj. / n.',
    meanings: ['化学的', '化学制品'],
    collocations: ['chemical industry 化学工业', 'chemical composition 化学成分']
  },
  prompt: {
    pos: 'adj. / v.',
    meanings: ['敏捷的，及时的', '敦促，促使'],
    collocations: ['prompt action 及时行动', 'command prompt 命令提示符']
  },
  aviate: {
    pos: 'v.',
    meanings: ['驾驶飞机'],
    translation: '船上配备远程医疗系统，飞行甲板面积近千平方米，可供多种型号的直升机起降。'
  },
  hospitalize: {
    pos: 'v.',
    meanings: ['住院治疗，送医收治'],
    translation: '大规模收治 SARS 病人时，医院护理部及时部署计划，灵活调整并补充人力。'
  },
  initial: {
    pos: 'adj. / n.',
    meanings: ['最初的，开始的', '姓名的首字母', '签名首字母于'],
    collocations: ['initial stage 初期阶段', 'initial value 初始值']
  },
  sunburnt: {
    pos: 'adj.',
    meanings: ['晒黑的', '晒伤的'],
    translation: '那家乡村酒馆通过啤酒花园聚集了热闹的人群，空气中充满晒得黝黑的狂欢者的喧哗声。',
    collocations: ['get sunburnt 晒伤']
  },
  comprise: {
    pos: 'v.',
    meanings: ['包含，包括', '由…组成']
  },
  enthusiasm: {
    pos: 'n.',
    meanings: ['热情，热忱', '热衷的事物']
  },
  overrun: {
    pos: 'v. / n.',
    meanings: ['蔓延，泛滥', '超过（预算/时间）', '超出额']
  },
  undercharge: {
    pos: 'v.',
    meanings: ['少收（费用），低估要价']
  },
  accountable: {
    pos: 'adj.',
    meanings: ['负有责任的，应作解释的']
  },
  be: {
    pos: 'v.',
    meanings: ['是，存在', '成为，处于（某种状态）']
  },
  go: {
    pos: 'v.',
    meanings: ['去，走', '进行，运转', '变成']
  },
  in: {
    pos: 'prep. / adv.',
    meanings: ['在…里面', '在…期间', '穿着，用（某种方式）']
  },
  out: {
    pos: 'adv. / prep.',
    meanings: ['在外面，向外', '熄灭，结束', '出版，公开']
  },
  snap: {
    pos: 'v. / n.',
    meanings: ['突然折断', '啪地关上', '厉声说', '快照']
  },
  estimate: {
    pos: 'v. / n.',
    meanings: ['估计，估价', '评价，判断']
  },
  loll: {
    pos: 'v.',
    meanings: ['懒洋洋地倚靠', '（舌头等）垂下']
  },
  amidst: {
    pos: 'prep.',
    meanings: ['在…当中，在…期间（同 amid）']
  },
  naught: {
    pos: 'n.',
    meanings: ['无，零，毫无价值']
  },
  whilst: {
    pos: 'conj.',
    meanings: ['当…的时候，然而（同 while）']
  },
  ample: {
    pos: 'adj.',
    meanings: ['充足的，充裕的', '宽敞的'],
    example: 'We have ample time to review all key concepts before the exam.',
    translation: '我们在考试前有充足的时间复习所有核心概念。'
  },
  chiche: {
    pos: 'n.',
    meanings: ['陈词滥调，老生常谈（常见拼写为 cliché）'],
    example: 'Good writing avoids any tired chiche (standard spelling: cliché) and favors original imagery.',
    translation: '优秀的写作会避免陈词滥调（标准拼写 cliché），转而采用独创的意象。'
  },
  groa: {
    pos: 'v. / n.',
    meanings: ['呻吟，叹息（常见拼写为 groan）'],
    example: 'He let out a low groan (mistyped as groa in old word lists) when lifting the heavy box.',
    translation: '当他抬起那箱沉重的书时，发出了一声低沉的呻吟（标准拼写 groan）。'
  },
  aupair: {
    pos: 'n. / adj.',
    meanings: ['互惠生（帮忙料理家务以换取食宿的青年）'],
    example: 'She spent a year in London working as an aupair (au pair) while improving her English.',
    translation: '她在伦敦做了一年互惠生（标准拼写 au pair），帮助照料家务的同时提升了英语水平。'
  },
  fling: {
    pos: 'v. / n.',
    meanings: ['掷，抛，扔'],
    example: 'Tired after the match, he decided to fling his backpack onto the sofa.',
    translation: '比赛后疲惫不堪，他把背包扔到了沙发上。'
  }
};
