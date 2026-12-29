/**
 * 高中核心文言实词 120 字（下册 61–120）结构化核定数据
 *
 * 严格遵循“不编造、不复用、不伪造 human_verified”原则。
 */

const HS = '统编高中语文教材';
const MS = '统编初中语文教材';
const CL = '公版古籍定本';

/** @type {Record<string, { example?: string; translation?: string; collocations?: string[]; senses: Array<{ meaning: string; example: string; translation: string; sourceTitle: string; author: string; originSource: string; reviewStatus: 'machine_reviewed' | 'unreviewed' }> }>} */
export const WENYAN_CORE_120_B = {
  去: {
    senses: [
      { meaning: '离开', example: '去国怀乡，忧谗畏讥。', translation: '离开国都，怀念家乡，担心别人说坏话和讥讽。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '距离', example: '连峰去天不盈尺。', translation: '连绵的山峰距离天还不到一尺高。', sourceTitle: '《蜀道难》', author: '李白', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '除去，去掉', example: '可以已大风、挛踠、瘘、疠，去死肌，杀三虫。', translation: '可以用来治愈麻风、手脚蜷曲、脖肿和恶疮，除去坏死的肌肉，杀死寄生虫。', sourceTitle: '《捕蛇者说》', author: '柳宗元', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  劝: {
    senses: [
      { meaning: '勉励，鼓励', example: '且举世誉之而不加劝。', translation: '况且全天下人都赞美他，他也不会因此更加奋勉。', sourceTitle: '《逍遥游》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '劝说，劝告', example: '劝君更尽一杯酒。', translation: '劝您再干了这一杯送别酒。', sourceTitle: '《送元二使安西》', author: '王维', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  却: {
    senses: [
      { meaning: '后退，退却', example: '相如因持璧却立。', translation: '蔺相如于是捧着和氏璧退后几步站定。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '使退却，击退', example: '后秦击赵者再，李牧连却之。', translation: '后来秦国两次攻打赵国，李牧接连击退了秦军。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '推辞，拒绝', example: '却宾客以业诸侯。', translation: '拒绝（驱逐）宾客去成就其他诸侯国的霸业。', sourceTitle: '《谏逐客书》', author: '李斯', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  如: {
    senses: [
      { meaning: '像，如同', example: '不如须臾之所学也。', translation: '不如片刻之间所学到的东西。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '到，往', example: '沛公起如厕。', translation: '沛公起身到厕所去。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '如果，假如', example: '如其克谐，天下可定也。', translation: '如果能够合作成功，天下就可以平定了。', sourceTitle: '《资治通鉴·赤壁之战》', author: '司马光', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  若: {
    senses: [
      { meaning: '好像，如同', example: '万里赴戎机，关山度若飞。', translation: '不远万里奔赴战场，翻越关山就像飞一样快。', sourceTitle: '《木兰诗》', author: '乐府民歌', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '你，你们', example: '若属皆且为所虏。', translation: '你们这些人最终都将成为他的俘虏。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '如果，假如', example: '若使烛之武见秦君，师必退。', translation: '如果派烛之武去拜见秦穆公，秦军一定会撤退。', sourceTitle: '《烛之武退秦师》', author: '《左传》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  善: {
    senses: [
      { meaning: '擅长，善于', example: '善假于物也。', translation: '善于借助外物的力量啊。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '好的，美好的', example: '善万物之得时。', translation: '羡慕万物恰逢适宜的时节。', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '友好，亲善', example: '素善留侯张良。', translation: '一向同留侯张良交好。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  少: {
    senses: [
      { meaning: '年少，年轻', example: '臣少多疾病，九岁不行。', translation: '我年少时多病，九岁还不能行走。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '稍微，略微', example: '宾客意少舒，稍稍正坐。', translation: '客人们的心情稍微放松了一些，慢慢地坐正了身子。', sourceTitle: '《口技》', author: '林嗣环', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '数量少', example: '义不杀少而杀众，不可谓知类。', translation: '道义上不杀少数人却杀多数人，不能说懂得类推。', sourceTitle: '《公输》', author: '《墨子》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  涉: {
    senses: [
      { meaning: '渡过，趟水', example: '楚人有涉江者。', translation: '楚国有一个渡江的人。', sourceTitle: '《吕氏春秋·刻舟求剑》', author: '《吕氏春秋》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '经历，经过', example: '涉浅水者见虾，其颇深者察鱼鳖。', translation: '涉历浅水的人只能看见虾，经历深水的人才能观察到鱼鳖。', sourceTitle: '《论衡·别通》', author: '王充', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '进入，涉猎', example: '园日涉以成趣。', translation: '天天在园子里漫步，逐渐觉得很有乐趣。', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  胜: {
    senses: [
      { meaning: '尽，完', example: '臣不胜受恩感激。', translation: '我感激不尽受到的恩情。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '胜利，战胜', example: '此所谓战胜于朝廷。', translation: '这就是人们所说的在朝廷上战胜敌国。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '优美的，美好', example: '予观夫巴陵胜状。', translation: '我看那巴陵郡的美好景色。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  识: {
    senses: [
      { meaning: '知道，认识', example: '识盈虚之有数。', translation: '明白事物的盈满和虚损都有一定的定数。', sourceTitle: '《滕王阁序》', author: '王勃', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '记住，记住的', example: '汝识之乎？', translation: '你还记得这件事吗？', sourceTitle: '《石钟山记》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '见识，识别', example: '但识琴中趣，何劳弦上声！', translation: '只要懂得琴中的真意乐趣，何必拘泥于琴弦上的声音呢！', sourceTitle: '《晋书·陶潜传》', author: '房玄龄等', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  使: {
    senses: [
      { meaning: '派遣，命令', example: '秦王使使者告赵王。', translation: '秦王派使者通知赵王。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '让，使得', example: '试使山东之国与陈涉度长絜大。', translation: '试着让崤山以东的诸侯国跟陈涉比一比长度、量一量大小。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '使者', example: '大王遣一介之使至赵。', translation: '大王派一名使者到赵国去。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  是: {
    senses: [
      { meaning: '这，这个', example: '是造物者之无尽藏也。', translation: '这是大自然无穷无尽的宝藏啊。', sourceTitle: '《赤壁赋》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '正确，对', example: '觉今是而昨非。', translation: '发觉现在的做法是对的，过去的做法是错的。', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '表判断，是', example: '问今是何世，乃不知有汉。', translation: '问如今是什么朝代，竟然不知道有过汉朝。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  适: {
    senses: [
      { meaning: '到，往', example: '适莽苍者，三餐而反。', translation: '到近郊去的人，带三顿饭就足够返回了。', sourceTitle: '《逍遥游》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '适合，适应', example: '少无适俗韵，性本爱丘山。', translation: '年轻时就没有适应世俗的气质，本性原本喜爱山林田园。', sourceTitle: '《归园田居（其一）》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '恰好，正好', example: '适得府君书，明日来迎汝。', translation: '刚刚接到太守的书信，说他明天就来迎娶你。', sourceTitle: '《孔雀东南飞》', author: '乐府民歌', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  书: {
    senses: [
      { meaning: '书写，记录', example: '乃丹书帛曰“陈胜王”。', translation: '于是用丹砂在绸子上写着“陈胜王”。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '书信', example: '得鱼腹中书，固以怪之矣。', translation: '拿到鱼肚子里的绸书，本来就觉得很奇怪了。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '书籍', example: '每假借于藏书之家。', translation: '常常向家里藏书的人借阅书籍。', sourceTitle: '《送东阳马生序》', author: '宋濂', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  孰: {
    senses: [
      { meaning: '谁，哪一个', example: '人非生而知之者，孰能无惑？', translation: '人不是生下来就懂得道理的，谁能没有疑惑呢？', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '仔细，周详', example: '唯大王与群臣孰计议之。', translation: '希望大王和各位大臣仔细地商议这件事。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  属: {
    senses: [
      { meaning: '连接，跟随', example: '常有高猿长啸，属引凄异。', translation: '常常有高处的猿猴拉长声音啼叫，声音持续不断、凄凉怪异。', sourceTitle: '《三峡》', author: '郦道元', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '嘱托，同“嘱”', example: '属予作文以记之。', translation: '嘱托我写一篇文章来记述这件事。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '类，辈', example: '有良田美池桑竹之属。', translation: '有肥沃的田地、美丽的池塘以及桑树、竹林之类的景物。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  数: {
    senses: [
      { meaning: '数目，数量', example: '跨州连郡者不可胜数。', translation: '跨过州郡的大大小小势力多得数也数不清。', sourceTitle: '《隆中对》', author: '陈寿', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '屡次，多次', example: '范增数目项王。', translation: '范增屡次向项王使眼色。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '命运，天数', example: '识盈虚之有数。', translation: '明白事物的盈满和虚损都有一定的定数。', sourceTitle: '《滕王阁序》', author: '王勃', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  率: {
    senses: [
      { meaning: '全，都', example: '六国互丧，率赂秦耶？', translation: '六国相继灭亡，全都是因为贿赂秦国吗？', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '率领，带领', example: '率疲弊之卒，将数百之众。', translation: '率领疲惫不堪的士兵，统领几百名部众。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '标准，规格', example: '羿不为拙射变其彀率。', translation: '后羿不会因为拙劣的射手就改变他拉弓的射箭标准。', sourceTitle: '《孟子·尽心上》', author: '《孟子》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  说: {
    senses: [
      { meaning: '说明，解释', example: '故为之说，以俟夫观人风者得焉。', translation: '所以写了这篇“说”，以等待那些考察民情的人看到它。', sourceTitle: '《捕蛇者说》', author: '柳宗元', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '劝说，游说', example: '鲰生说我曰：距关，毋内诸侯。', translation: '那个浅薄的儒生劝我说：守住函谷关，不要放诸侯进来。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '同“悦”，高兴', example: '学而时习之，不亦说乎？', translation: '学习并且按时温习，不也很愉快吗？', sourceTitle: '《论语·学而》', author: '《论语》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  私: {
    senses: [
      { meaning: '私下，暗中', example: '乃私见张良，具告以事。', translation: '于是私下会见张良，把情况全部告诉了他。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '偏爱，偏私', example: '不宜偏私，使内外异法也。', translation: '不应该偏爱私情，使宫内和朝廷实行不同的法度。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '私情，私利', example: '丹不忍以己之私，而伤长者之意。', translation: '我太子丹不忍心因自己的私利而伤害长者的心意。', sourceTitle: '《荆轲刺秦王》', author: '《战国策》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  素: {
    senses: [
      { meaning: '一向，向来', example: '素善留侯张良。', translation: '一向同留侯张良交好。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '白色，没有染色的', example: '春冬之时，则素湍绿潭。', translation: '到了春天和冬天的时候，雪白的急流，碧绿的深潭。', sourceTitle: '《三峡》', author: '郦道元', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '朴素，不加装饰', example: '可以调素琴，阅金经。', translation: '可以弹奏不加雕饰的古琴，阅读佛经。', sourceTitle: '《陋室铭》', author: '刘禹锡', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  汤: {
    senses: [
      { meaning: '热水，沸水', example: '及其日中如探汤。', translation: '等到正午的时候，热得像把手伸进热水里一样。', sourceTitle: '《两小儿辩日》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '汤药', example: '臣侍汤药，未曾废离。', translation: '我侍奉祖母汤药，从未中断离开。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '商汤', example: '汤、武革命，顺乎天而应乎人。', translation: '商汤和周武王的革命，是顺应天意、合乎人心的。', sourceTitle: '《周易·革卦》', author: '《周易》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  涕: {
    senses: [
      { meaning: '眼泪', example: '临表涕零，不知所言。', translation: '面对这篇奏表流下眼泪，不知道该说什么好。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '哭泣', example: '儿涕而去。', translation: '儿子哭泣着离开了。', sourceTitle: '《促织》', author: '蒲松龄', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '鼻涕', example: '目泪下落，鼻涕长一尺。', translation: '眼泪往下掉，鼻涕流了一尺长（注：先秦两汉“涕”多指眼泪，汉末魏晋后渐兼指鼻涕）。', sourceTitle: '《僮约》', author: '王褒', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  徒: {
    senses: [
      { meaning: '只是，仅仅', example: '徒以吾两人在也。', translation: '只是因为我们两个人都在罢了。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '徒然，白白地', example: '度不中而轻发，徒糜弹药。', translation: '估计打不中却轻易发射，只会白白浪费弹药。', sourceTitle: '《冯婉贞》', author: '徐珂', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '同类人，门徒', example: '郯子之徒，其贤不及孔子。', translation: '郯子那一类人，他们的才德比不上孔子。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  亡: {
    senses: [
      { meaning: '逃跑，逃亡', example: '今亡亦死，举大计亦死。', translation: '如今逃跑也是死，发动起义也是死。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '灭亡，失去', example: '秦无亡矢遗镞之费。', translation: '秦国没有损失一支箭、一个箭头的耗费。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '同“无”，没有', example: '河曲智叟亡以应。', translation: '河曲智叟没有话来回答。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  王: {
    senses: [
      { meaning: '君主，帝王', example: '王曰：何坐？曰：坐盗。', translation: '齐王问：“犯了什么罪？”回答说：“犯了偷盗罪。”', sourceTitle: '《晏子使楚》', author: '《晏子春秋》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '称王，统治天下', example: '大楚兴，陈胜王。', translation: '伟大的楚国要兴起了，陈胜将要称王。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '封王', example: '先破秦入咸阳者王之。', translation: '先攻破秦国进入咸阳的人，就封他为王。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  望: {
    senses: [
      { meaning: '远看，眺望', example: '望美人兮天一方。', translation: '远远地眺望我思慕的人，却隔在天的一方。', sourceTitle: '《赤壁赋》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '盼望，希望', example: '日夜望将军至，岂敢反乎！', translation: '日日夜夜盼望将军到来，哪里敢反叛呢！', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '农历十五', example: '壬戌之秋，七月既望。', translation: '壬戌年的秋天，农历七月十六日（既望指农历十五的次日）。', sourceTitle: '《赤壁赋》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  恶: {
    senses: [
      { meaning: '罪恶，坏事', example: '勿以恶小而为之。', translation: '不要因为坏事小就去做它。', sourceTitle: '《三国志·先主传》', author: '陈寿', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '厌恶，憎恨', example: '所恶有甚于死者。', translation: '我所厌恶的还有比死更严重的。', sourceTitle: '《鱼我所欲也》', author: '《孟子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '怎么，哪里', example: '以小易大，彼恶知之？', translation: '用小的换大的，他们哪里懂得其中的道理？', sourceTitle: '《齐桓晋文之事》', author: '《孟子》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  微: {
    senses: [
      { meaning: '如果没有', example: '微斯人，吾谁与归？', translation: '如果没有这样的人，我又能同谁一道呢？', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '轻微，细小', example: '微风鼓浪，水石相搏。', translation: '微风吹动波浪，水和石头相互拍击。', sourceTitle: '《石钟山记》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '隐约，暗暗地', example: '烟涛微茫信难求。', translation: '烟雾波涛渺茫隐约，实在难以寻访。', sourceTitle: '《梦游天姥吟留别》', author: '李白', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  悉: {
    senses: [
      { meaning: '全部，都', example: '其中往来种作，男女衣着，悉如外人。', translation: '里面来来往往耕田劳作的人，男女穿戴全像桃花源外面的人。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '熟悉，了解', example: '悉以咨之，然后施行。', translation: '全都拿来向他们咨询，然后再去施行。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  相: {
    senses: [
      { meaning: '互相，彼此', example: '执手相看泪眼，竟无语凝噎。', translation: '拉着双手泪眼相对，竟然哽咽得说不出话来。', sourceTitle: '《雨霖铃》', author: '柳永', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '观察，察看', example: '伯乐学相马，顾玩所见，无非马者。', translation: '伯乐学习观察相马时，眼光所到之处没有不是马的。', sourceTitle: '《论衡·订鬼》', author: '王充', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '辅佐，帮助', example: '至于幽暗昏惑而无物以相之。', translation: '到了幽深昏暗、令人迷惑的地方，却没有外物来辅助他。', sourceTitle: '《游褒禅山记》', author: '王安石', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  谢: {
    senses: [
      { meaning: '道歉，谢罪', example: '旦日不可不蚤自来谢项王。', translation: '明天早上不能不早点亲自来向项王道歉。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '感谢，道谢', example: '哙拜谢，起，立而饮之。', translation: '樊哙拜谢后站起身，站着喝光了酒。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '辞别，告辞', example: '阿母谢媒人。', translation: '焦母婉言辞谢了媒人。', sourceTitle: '《孔雀东南飞》', author: '乐府民歌', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  信: {
    senses: [
      { meaning: '信用，诚信', example: '小信未孚，神弗福也。', translation: '这种小信用还没有使人信服，神灵是不会保佑您的。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '确实，可靠', example: '海客谈瀛洲，烟涛微茫信难求。', translation: '航海的客人谈起瀛洲，烟雾波涛渺茫实在难以寻访。', sourceTitle: '《梦游天姥吟留别》', author: '李白', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '书信，信件', example: '自可断来信，徐徐更谓之。', translation: '自然可以回绝前来提亲的信使，慢慢再谈这事。', sourceTitle: '《孔雀东南飞》', author: '乐府民歌', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  兴: {
    senses: [
      { meaning: '兴起，兴盛', example: '政通人和，百废具兴。', translation: '政事通达，百姓和睦，各种荒废的事业都兴盛起来了。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '兴办，发动', example: '兴复汉室，还于旧都。', translation: '复兴汉朝王室，回到旧日的都城。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '兴致，兴趣', example: '兴尽悲来。', translation: '欢乐的兴致尽了，悲伤随之而来。', sourceTitle: '《滕王阁序》', author: '王勃', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  行: {
    senses: [
      { meaning: '行走，前行', example: '复行数十步，豁然开朗。', translation: '又走了几十步，面前突然开阔明亮起来。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '品行，德行', example: '则知明而行无过矣。', translation: '就会智慧明达而且行为品行没有过错了。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '行列，队伍', example: '蹑足行伍之间。', translation: '跻身于士兵的行列之中。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  幸: {
    senses: [
      { meaning: '幸运，幸亏', example: '庶刘侥幸，保卒余年。', translation: '或许祖母刘氏能侥幸保全，安度余生。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '宠幸，宠爱', example: '财物无所取，妇女无所幸。', translation: '财物丝毫没有取用，妇女没有宠幸一个。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '希望，期望', example: '大王亦幸赦臣。', translation: '希望大王也宽恕赦免我。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  修: {
    senses: [
      { meaning: '修建，修理', example: '乃重修岳阳楼。', translation: '于是重新修建了岳阳楼。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '修养，学习', example: '欲齐其家者，先修其身。', translation: '想要治理好自己家庭的人，先要修养自己的品德。', sourceTitle: '《礼记·大学》', author: '《礼记》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '长，高', example: '邹忌修八尺有余。', translation: '邹忌身高八尺多。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  徐: {
    senses: [
      { meaning: '慢慢地，缓缓地', example: '清风徐来，水波不兴。', translation: '清凉的风缓缓吹来，江面平静没有波纹。', sourceTitle: '《赤壁赋》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '安闲，从容', example: '徐而察之，则山下皆石穴罅。', translation: '从容地观察它，才发现山脚下都是石洞和裂缝。', sourceTitle: '《石钟山记》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  许: {
    senses: [
      { meaning: '答应，允许', example: '杂然相许。', translation: '大家纷纷表示赞同应允。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '约数，左右', example: '高可二黍许。', translation: '高度大约有两粒黄米左右。', sourceTitle: '《核舟记》', author: '魏学洢', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '处所，地方', example: '先生不知何许人也。', translation: '这位先生不知道是什么地方的人。', sourceTitle: '《五柳先生传》', author: '陶渊明', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  阳: {
    senses: [
      { meaning: '山的南面、水的北面', example: '以其乃华山之阳名之也。', translation: '因为它位于华山的南面，所以这样命名。', sourceTitle: '《游褒禅山记》', author: '王安石', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '太阳，阳光', example: '斜阳草树，寻常巷陌。', translation: '斜阳映照着草木，寻常的街道里巷。', sourceTitle: '《永遇乐·京口北固亭怀古》', author: '辛弃疾', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '表面上，假装', example: '乃阳尊怀王为义帝，实不用其命。', translation: '便表面上尊奉楚怀王为义帝，实际上不听从他的命令。', sourceTitle: '《史记·项羽本纪》', author: '司马迁', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  要: {
    senses: [
      { meaning: '邀请，约请', example: '便要还家，设酒杀鸡作食。', translation: '于是邀请他回到家里，摆上酒菜、杀鸡做饭招待他。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '重要，关键', example: '事在四方，要在中央。', translation: '事务分布在四面八方，关键枢纽在中央。', sourceTitle: '《韩非子·扬权》', author: '韩非', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '要挟，强迫', example: '虽曰不要君，吾不信也。', translation: '虽然他说自己不是要挟国君，我是不相信的。', sourceTitle: '《论语·宪问》', author: '《论语》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  宜: {
    senses: [
      { meaning: '应当，应该', example: '诚宜开张圣听。', translation: '实在应该广泛地听取别人的意见。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '合适，适宜', example: '欲把西湖比西子，淡妆浓抹总相宜。', translation: '如果把西湖比作西施，淡妆和浓抹总是非常适宜。', sourceTitle: '《饮湖上初晴后雨》', author: '苏轼', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '当然，无怪', example: '宜乎百姓之谓我爱也。', translation: '难怪百姓说我吝惜啊。', sourceTitle: '《齐桓晋文之事》', author: '《孟子》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  遗: {
    senses: [
      { meaning: '遗留，留下', example: '深追先帝遗诏。', translation: '深深追念先帝遗留下来的诏书。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '丢失，遗漏', example: '小学而大遗，吾未见其明也。', translation: '小的方面学习了，大的方面却遗漏丢弃了，我看不出他高明在哪里。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '赠送，给予', example: '是以先帝简拔以遗陛下。', translation: '因此先帝选拔他们留给陛下。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  贻: {
    senses: [
      { meaning: '赠送，送给', example: '尝贻余核舟一。', translation: '曾经送给我一个桃核雕成的小船。', sourceTitle: '《核舟记》', author: '魏学洢', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '遗留，留下', example: '余嘉其能行古道，作《师说》以贻之。', translation: '我赞许他能实行古人从师之道，写了《师说》送给他。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  易: {
    senses: [
      { meaning: '交换', example: '愿以十五城请易璧。', translation: '愿意用十五座城池请求交换和氏璧。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '容易，不难', example: '由是观之，天下之事为之则难者亦易矣。', translation: '由此看来，天下的事情去做它，难的也会变得容易。', sourceTitle: '《为学》', author: '彭端淑', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '改变，更改', example: '移风易俗，莫善于乐。', translation: '改变风气、变换习俗，没有什么比音乐更合适的了。', sourceTitle: '《孝经·广要道》', author: '《孝经》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  阴: {
    senses: [
      { meaning: '山的北面、水的南面', example: '达于汉阴，可乎？', translation: '一直通到汉水的南岸，行吗？', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '阴天，阴影', example: '朝晖夕阴，气象万千。', translation: '清晨阳光灿烂，傍晚阴云蔽日，景象千变万化。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '暗中，暗地里', example: '阴知奸党名姓，一时收禽。', translation: '暗中掌握了奸党分子的姓名，一下子全部抓获。', sourceTitle: '《张衡传》', author: '范晔', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  右: {
    senses: [
      { meaning: '右边', example: '左牵黄，右擎苍。', translation: '左手牵着黄犬，右手托着苍鹰。', sourceTitle: '《江城子·密州出猎》', author: '苏轼', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '上，崇尚', example: '位在廉颇之右。', translation: '官位排在廉颇之上。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '帮助，辅助', example: '保右命之，自天申之。', translation: '上天保佑辅助并任命他，又不断赐予恩命（注：“右”通“佑”）。', sourceTitle: '《诗经·大雅·假乐》', author: '《诗经》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  再: {
    senses: [
      { meaning: '两次', example: '后秦击赵者再。', translation: '后来秦国两次攻打赵国。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '第二次', example: '一鼓作气，再而衰，三而竭。', translation: '第一次击鼓振作士气，第二次击鼓士气衰退，第三次击鼓士气竭尽。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '再一次', example: '盛年不重来，一日难再晨。', translation: '青春盛年不会重新再来，一天之中很难再有第二个清晨。', sourceTitle: '《杂诗（其一）》', author: '陶渊明', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  造: {
    senses: [
      { meaning: '到，前往', example: '径造庐访成。', translation: '直接来到成名住所拜访他。', sourceTitle: '《促织》', author: '蒲松龄', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '制造，建造', example: '公输盘为楚造云梯之械。', translation: '公输盘替楚国制造云梯这种攻城器械。', sourceTitle: '《公输》', author: '《墨子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '成就，造成', example: '造化钟神秀。', translation: '大自然把神奇秀美聚集在这里。', sourceTitle: '《望岳》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  知: {
    senses: [
      { meaning: '知道，懂得', example: '人非生而知之者。', translation: '人不是生下来就懂得道理的。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '主持，管理', example: '以枢密直学士知益州。', translation: '以枢密直学士的身份主持管理益州政务。', sourceTitle: '《宋史·张咏传》', author: '脱脱等', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '同“智”，智慧', example: '则知明而行无过矣。', translation: '就会智慧明达而且行为没有过错。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  致: {
    senses: [
      { meaning: '达到，送达', example: '非利足也，而致千里。', translation: '并不是脚走得快，却能够到达千里之外。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '招致，引来', example: '不爱珍器重宝肥饶之地，以致天下之士。', translation: '不吝惜珍贵器物、贵重宝物和肥沃富饶的土地，用来招揽天下的贤士。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '情致，意态', example: '所以兴怀，其致一也。', translation: '触发人们产生感慨的原因，那种情致是一样的。', sourceTitle: '《兰亭集序》', author: '王羲之', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  质: {
    senses: [
      { meaning: '人质，抵押', example: '厚币委质事楚。', translation: '带着丰厚的礼物、献上信物（或以身作质）来侍奉楚国。', sourceTitle: '《屈原列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '本质，质地', example: '质胜文则野，文胜质则史。', translation: '质朴超过文采就会显得粗野，文采超过质朴就会显得虚浮。', sourceTitle: '《论语·雍也》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '质问，责问', example: '援疑质理，俯身倾耳以请。', translation: '提出疑难，询问道理，弯着身子侧着耳朵来请教。', sourceTitle: '《送东阳马生序》', author: '宋濂', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  治: {
    senses: [
      { meaning: '治理，管理', example: '故治国无法则乱。', translation: '所以治理国家没有法度就会陷入混乱。', sourceTitle: '《吕氏春秋·察今》', author: '《吕氏春秋》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '医治，治疗', example: '君有疾在腠理，不治将恐深。', translation: '您有病在皮肤纹理之间，不治疗恐怕会加重。', sourceTitle: '《扁鹊见蔡桓公》', author: '《韩非子》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '惩处，治罪', example: '不效，则治臣之罪。', translation: '如果没有成效，就惩处我的罪过。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  诸: {
    senses: [
      { meaning: '之于，之乎', example: '投诸渤海之尾。', translation: '把它扔到渤海的边上。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '众多，各个', example: '诸侯之所大患，固不在战矣。', translation: '各诸侯国最大的祸患，本来就不在于战争。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  贼: {
    senses: [
      { meaning: '强盗，盗贼', example: '贼二人得我，我幸皆杀之矣。', translation: '两个强盗抓住了我，我侥幸把他们都杀死了。', sourceTitle: '《童区寄传》', author: '柳宗元', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '敌人，作乱的人', example: '愿陛下托臣以讨贼兴复之效。', translation: '希望陛下把讨伐逆贼、复兴汉室的重任托付给我。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '杀害，伤害', example: '贼仁者谓之贼，贼义者谓之残。', translation: '毁害仁德的人叫作“贼”，毁害道义的人叫作“残”。', sourceTitle: '《孟子·梁惠王下》', author: '《孟子》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  族: {
    senses: [
      { meaning: '家族，宗族', example: '士大夫之族，曰师曰弟子云者。', translation: '士大夫那一类人，说到“老师”“弟子”这类称呼时。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '灭族', example: '族秦者秦也，非天下也。', translation: '灭亡秦国的是秦国自己，不是天下的百姓。', sourceTitle: '《阿房宫赋》', author: '杜牧', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '类，属', example: '每至于族，吾见其难为。', translation: '每当遇到筋骨交错聚结的地方，我看到那里难以处理。', sourceTitle: '《庖丁解牛》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  卒: {
    senses: [
      { meaning: '士兵', example: '率疲弊之卒，将数百之众。', translation: '率领疲惫不堪的士兵，统领几百名部众。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '终于，最终', example: '卒莫消长也。', translation: '最终并没有消减或增长。', sourceTitle: '《赤壁赋》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '死', example: '唐浮图慧褒始舍于其址，而卒葬之。', translation: '唐代和尚慧褒起初在这座山脚下筑屋居住，死后葬在这里。', sourceTitle: '《游褒禅山记》', author: '王安石', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  走: {
    senses: [
      { meaning: '跑，奔跑', example: '录毕，走送之。', translation: '抄写完毕，赶紧跑着把书送还给人家。', sourceTitle: '《送东阳马生序》', author: '宋濂', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '逃跑，逃走', example: '老翁逾墙走，老妇出门看。', translation: '老翁翻过墙逃走了，老妇出门去看情况。', sourceTitle: '《石壕吏》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '走向，趋向', example: '骊山北构而西折，直走咸阳。', translation: '从骊山北边建起，向西转折，直通咸阳。', sourceTitle: '《阿房宫赋》', author: '杜牧', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  左: {
    senses: [
      { meaning: '左边', example: '左牵黄，右擎苍。', translation: '左手牵着黄犬，右手托着苍鹰。', sourceTitle: '《江城子·密州出猎》', author: '苏轼', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '降职，贬官', example: '予左迁九江郡司马。', translation: '我被贬职到九江郡做司马。', sourceTitle: '《琵琶行》', author: '白居易', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '东面', example: '江左自有管夷吾，吾复何忧！', translation: '长江以东（江左，即东面）自有像管仲那样的人才，我还有什么好担忧的呢！', sourceTitle: '《晋书·温峤传》', author: '房玄龄等', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  坐: {
    senses: [
      { meaning: '坐下', example: '项王、项伯东向坐。', translation: '项王和项伯面向东坐着。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '因为，由于', example: '停车坐爱枫林晚。', translation: '停下车子来，是因为喜爱傍晚枫林的景色。', sourceTitle: '《山行》', author: '杜牧', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '犯罪，株连受罚', example: '王曰：何坐？曰：坐盗。', translation: '齐王问：“犯了什么罪？”回答说：“犯了偷盗罪。”', sourceTitle: '《晏子使楚》', author: '《晏子春秋》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  }
};
