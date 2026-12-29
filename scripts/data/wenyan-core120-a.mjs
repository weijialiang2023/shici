/**
 * 高中核心文言实词 120 字（上册 1–60）结构化核定数据
 *
 * 约束：
 *  - 全部引文均取自统编初/高中语文教材或公版传世古籍定本，严禁编造；
 *  - 同一字的不同义项严禁复用同一条例句；
 *  - 未获人工语文教师签字前，已核对义项一律标为 machine_reviewed（机审），
 *    无 100% 确凿定本例句的义项一律标为 unreviewed（待审核），留空例句等待复核；
 *  - 严禁改变任何 word.id。
 */

const HS = '统编高中语文教材';
const MS = '统编初中语文教材';
const CL = '公版古籍定本';

/** @type {Record<string, { example?: string; translation?: string; collocations?: string[]; senses: Array<{ meaning: string; example: string; translation: string; sourceTitle: string; author: string; originSource: string; reviewStatus: 'machine_reviewed' | 'unreviewed' }> }>} */
export const WENYAN_CORE_120_A = {
  爱: {
    senses: [
      { meaning: '喜爱，关爱', example: '爱其子，择师而教之。', translation: '疼爱自己的孩子，就选择老师来教导他。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '吝惜，舍不得', example: '不爱珍器重宝肥饶之地。', translation: '不吝惜珍贵的器物、贵重的宝物和肥沃富饶的土地。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '爱惜，怜惜', example: '向使三国各爱其地。', translation: '假使韩、魏、楚三国各自爱惜自己的土地。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  安: {
    senses: [
      { meaning: '安逸，安乐', example: '然后知生于忧患，而死于安乐也。', translation: '这样以后才知道，忧患使人生存发展，安逸享乐使人萎靡灭亡。', sourceTitle: '《生于忧患，死于安乐》', author: '《孟子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '怎么，哪里', example: '安得广厦千万间，大庇天下寒士俱欢颜。', translation: '怎么才能得到千万间宽敞的高楼，广泛地庇护天下贫寒的读书人，使他们都开颜欢笑。', sourceTitle: '《茅屋为秋风所破歌》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '安定，安置', example: '既来之，则安之。', translation: '既然使他们来了，就要安抚他们，使他们安心留下来。', sourceTitle: '《季氏将伐颛臾》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  被: {
    senses: [
      { meaning: '表被动', example: '信而见疑，忠而被谤。', translation: '诚信却被怀疑，忠诚却遭到诽谤。', sourceTitle: '《屈原列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '同“披”，穿在身上', example: '操吴戈兮被犀甲。', translation: '手持吴国制造的长戈，身披犀牛皮做的铠甲。', sourceTitle: '《国殇》', author: '屈原', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '覆盖', example: '被明月兮佩宝璐。', translation: '披盖着明月般的光华，佩戴着珍贵的美玉。', sourceTitle: '《涉江》', author: '屈原', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  倍: {
    senses: [
      { meaning: '加倍，倍数', example: '尝以十倍之地，百万之众。', translation: '曾经凭着十倍于秦国的土地，上百万的军队。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '同“背”，违背，背叛', example: '愿伯具言臣之不敢倍德也。', translation: '希望您详细地说明我不敢背弃恩德。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  本: {
    senses: [
      { meaning: '树根', example: '臣闻求木之长者，必固其根本。', translation: '我听说想要树木长得高大的人，一定要使它的根稳固。', sourceTitle: '《谏太宗十思疏》', author: '魏征', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '本来，原来', example: '此之谓失其本心。', translation: '这就叫作丧失了他本来的善心。', sourceTitle: '《鱼我所欲也》', author: '《孟子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '根本，基础', example: '君子务本，本立而道生。', translation: '君子致力于根本，根本确立了，治国做人的原则就产生了。', sourceTitle: '《论语·学而》', author: '《论语》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  鄙: {
    senses: [
      { meaning: '浅陋，见识短', example: '肉食者鄙，未能远谋。', translation: '居高位吃肉的人目光短浅，不能作长远的谋划。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '边邑，边远地区', example: '蜀之鄙有二僧。', translation: '四川的边境地方有两个和尚。', sourceTitle: '《为学》', author: '彭端淑', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  兵: {
    senses: [
      { meaning: '兵器，武器', example: '收天下之兵，聚之咸阳。', translation: '收缴天下的兵器，把它们集中到咸阳。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '军队，士兵', example: '必以长安君为质，兵乃出。', translation: '必须用长安君作人质，齐国才肯出兵。', sourceTitle: '《触龙说赵太后》', author: '《战国策》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '战争，军事', example: '兵者，国之大事，死生之地。', translation: '战争是国家的大事，关系到军民的生死。', sourceTitle: '《孙子兵法·始计》', author: '孙武', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  病: {
    senses: [
      { meaning: '生病', example: '君之病在肌肤。', translation: '您的病现在在肌肤里。', sourceTitle: '《扁鹊见蔡桓公》', author: '《韩非子》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '困苦，疲惫', example: '向吾不为斯役，则久已病矣。', translation: '从前我要是不做这个差事，就早已困苦不堪了。', sourceTitle: '《捕蛇者说》', author: '柳宗元', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '严重的病', example: '子疾病，子路请祷。', translation: '孔子病得很重，子路请求为他祈祷。', sourceTitle: '《论语·述而》', author: '《论语》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  察: {
    senses: [
      { meaning: '明察，看清楚', example: '小大之狱，虽不能察，必以情。', translation: '大大小小的案件，即使不能一一明察，也一定按实情判断。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '考察，调查', example: '徐而察之，则山下皆石穴罅。', translation: '慢慢地观察它，才发现山脚下都是石洞和裂缝。', sourceTitle: '《石钟山记》', author: '苏轼', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '察举，选拔', example: '前太守臣逵察臣孝廉。', translation: '从前的太守逵举荐我为孝廉。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  朝: {
    senses: [
      { meaning: '早晨', example: '朝晖夕阴，气象万千。', translation: '清晨阳光灿烂，傍晚阴云蔽日，景象千变万化。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '朝廷', example: '于是入朝见威王。', translation: '于是上朝拜见齐威王。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '朝见，朝拜', example: '燕、赵、韩、魏闻之，皆朝于齐。', translation: '燕、赵、韩、魏四国听说这件事，都到齐国来朝见。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  曾: {
    senses: [
      { meaning: '曾经', example: '相逢何必曾相识。', translation: '彼此相逢，何必一定要曾经相识呢。', sourceTitle: '《琵琶行》', author: '白居易', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '竟然，简直', example: '曾不若孀妻弱子。', translation: '竟然还不如寡妇和年幼的孩子。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '增加', example: '曾益其所不能。', translation: '增加他原来不具备的才能。', sourceTitle: '《生于忧患，死于安乐》', author: '《孟子》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  乘: {
    senses: [
      { meaning: '乘坐，登上', example: '公与之乘，战于长勺。', translation: '鲁庄公和他同乘一辆战车，在长勺作战。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '趁着，凭借', example: '乘天地之正，而御六气之辩。', translation: '顺着天地万物的本性，驾驭六气的变化。', sourceTitle: '《逍遥游》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '四马一车', example: '然秦以区区之地，致万乘之势。', translation: '然而秦国凭着小小的地方，达到了拥有万辆兵车的强盛国势。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  诚: {
    senses: [
      { meaning: '确实，的确', example: '臣诚知不如徐公美。', translation: '我确实知道自己不如徐公英俊。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '诚心，真诚', example: '愿陛下矜悯愚诚，听臣微志。', translation: '希望陛下怜悯我愚拙的诚心，准许我卑微的心愿。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '如果，果真', example: '诚如是，则霸业可成，汉室可兴矣。', translation: '如果真像这样，那么霸业就能成就，汉室就能复兴了。', sourceTitle: '《隆中对》', author: '陈寿', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  除: {
    senses: [
      { meaning: '授予官职', example: '寻蒙国恩，除臣洗马。', translation: '不久蒙受国家恩典，任命我为太子洗马。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '清除，去掉', example: '即除魏阉废祠之址以葬之。', translation: '就清理了魏忠贤废祠的遗址用来安葬他们。', sourceTitle: '《五人墓碑记》', author: '张溥', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '台阶', example: '扶辇下除，触柱折辕。', translation: '扶着车驾下台阶时，撞到柱子上折断了车辕。', sourceTitle: '《苏武传》', author: '班固', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  辞: {
    senses: [
      { meaning: '推辞，不接受', example: '臣以供养无主，辞不赴命。', translation: '我因为祖母无人奉养，辞谢不接受任命。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '告别，辞别', example: '今者出，未辞也，为之奈何？', translation: '现在出来，还没有向项王辞别，这该怎么办呢？', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '言辞，文辞', example: '欲加之罪，其无辞乎？', translation: '想要给人加上罪名，还怕没有说辞吗？', sourceTitle: '《左传·僖公十年》', author: '《左传》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  从: {
    senses: [
      { meaning: '跟随', example: '战则请从。', translation: '作战时就请允许我跟着您去。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '听从，顺从', example: '民弗从也。', translation: '百姓是不会顺从您的。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '由，自', example: '从此道至吾军，不过二十里耳。', translation: '从这条小路到我们军营，不过二十里罢了。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  殆: {
    senses: [
      { meaning: '危险', example: '知彼知己，百战不殆。', translation: '了解对方又了解自己，百战也不会有危险。', sourceTitle: '《孙子兵法·谋攻》', author: '孙武', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '几乎，差不多', example: '且燕赵处秦革灭殆尽之际。', translation: '况且燕国、赵国正处在秦国把其他诸侯快要消灭干净的时候。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '大概，恐怕', example: '轩凡四遭火，得不焚，殆有神护者。', translation: '项脊轩总共四次遭遇火灾，却能够没有被烧毁，大概是有神灵保护吧。', sourceTitle: '《项脊轩志》', author: '归有光', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  当: {
    senses: [
      { meaning: '对着，面对', example: '木兰当户织。', translation: '木兰对着房门织布。', sourceTitle: '《木兰诗》', author: '乐府民歌', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '掌管，担当', example: '一夫当关，万夫莫开。', translation: '一人把守关口，一万人也难以攻开。', sourceTitle: '《蜀道难》', author: '李白', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '应当，理当', example: '当奖率三军，北定中原。', translation: '应当奖励并率领全军，北伐平定中原。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  道: {
    senses: [
      { meaning: '道路', example: '会天大雨，道不通。', translation: '恰逢下大雨，道路走不通。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '道理，规律', example: '师者，所以传道受业解惑也。', translation: '老师，是用来传授道理、教授学业、解答疑惑的人。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '说，讲', example: '不足为外人道也。', translation: '不值得对外面的人说啊。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  得: {
    senses: [
      { meaning: '得到，获得', example: '一箪食，一豆羹，得之则生，弗得则死。', translation: '一竹筐饭，一碗汤，得到它就能活下去，得不到就会死去。', sourceTitle: '《鱼我所欲也》', author: '《孟子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '能够，可以', example: '安得广厦千万间。', translation: '怎么能够得到千万间宽敞的高楼。', sourceTitle: '《茅屋为秋风所破歌》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '合适，得当', example: '此言得之。', translation: '这话说道点子上了，说得很恰当。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  度: {
    senses: [
      { meaning: '计量，量', example: '试使山东之国与陈涉度长絜大。', translation: '试着让崤山以东的诸侯国跟陈涉比一比长度、量一量大小。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '估计，揣测', example: '度我至军中，公乃入。', translation: '估计我回到军营以后，您再进去。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '制度，法度', example: '内立法度，务耕织。', translation: '对内建立法律制度，致力发展农业和纺织业。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  非: {
    senses: [
      { meaning: '不是', example: '人非生而知之者，孰能无惑？', translation: '人不是生下来就懂得道理的，谁能没有疑惑呢？', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '错误，不对', example: '实迷途其未远，觉今是而昨非。', translation: '确实误入迷途还不算太远，发觉今天的做法是对的，过去的是错的。', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '责怪，非难', example: '且举世誉之而不加劝，举世非之而不加沮。', translation: '况且全天下的人称赞他，他不会因此更加奋勉；全天下的人非难他，他也不会因此更加沮丧。', sourceTitle: '《逍遥游》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  复: {
    senses: [
      { meaning: '再，又', example: '复行数十步，豁然开朗。', translation: '又走了几十步，面前突然开阔明亮起来。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '回复，回答', example: '不敢出一言以复。', translation: '不敢说一句话来辩解回复。', sourceTitle: '《送东阳马生序》', author: '宋濂', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '恢复，消除', example: '兴复汉室，还于旧都。', translation: '振兴恢复汉室江山，回到旧时的都城。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  负: {
    senses: [
      { meaning: '背着，承担', example: '命夸娥氏二子负二山。', translation: '命令夸娥氏的两个儿子背走了这两座大山。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '辜负，对不起', example: '相如度秦王虽斋，决负约不偿城。', translation: '蔺相如估计秦王虽然斋戒，也一定会违背约定不交出城池。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '依仗，凭借', example: '秦贪，负其强，以空言求璧。', translation: '秦国贪婪，倚仗它的强大，凭空口之言索求和氏璧。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  盖: {
    senses: [
      { meaning: '遮盖', example: '枝枝相覆盖，叶叶相交通。', translation: '枝条互相覆盖遮蔽，叶片互相交错连接。', sourceTitle: '《孔雀东南飞》', author: '乐府民歌', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '大概，推测', example: '乃悟前狼假寐，盖以诱敌。', translation: '这才明白前面那只狼假装睡觉，大概是用来诱惑敌人的。', sourceTitle: '《狼》', author: '蒲松龄', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '伞盖，遮盖物', example: '今已亭亭如盖矣。', translation: '现在已经挺拔茂密，像一把张开的大伞盖了。', sourceTitle: '《项脊轩志》', author: '归有光', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  故: {
    senses: [
      { meaning: '所以，因此', example: '故木受绳则直，金就砺则利。', translation: '所以木材经过墨线量过就会直，金属刀剑拿到磨刀石上磨过就会锋利。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '缘故，原因', example: '既克，公问其故。', translation: '打胜了以后，鲁庄公问他取胜的原因。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '旧的，原来的', example: '君安与项伯有故？', translation: '您怎么和项伯有旧交情呢？', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  顾: {
    senses: [
      { meaning: '回头看', example: '荆轲顾笑武阳。', translation: '荆轲回头对秦武阳笑了笑。', sourceTitle: '《荆轲刺秦王》', author: '《战国策》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '拜访，探望', example: '三顾臣于草庐之中。', translation: '三次到草庐里来拜访我。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '顾念，考虑', example: '大行不顾细谨。', translation: '做大事的人不必顾忌细枝末节。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  固: {
    senses: [
      { meaning: '坚固，稳固', example: '臣闻求木之长者，必固其根本。', translation: '我听说想要树木长得高大的人，一定要使它的根稳固。', sourceTitle: '《谏太宗十思疏》', author: '魏征', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '本来，原来', example: '生乎吾前，其闻道也固先乎吾。', translation: '出生在我前面的人，他懂得道理本来就比我早。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '坚持，固执', example: '汝心之固，固不可彻。', translation: '你的思想顽固，顽固到了不可开窍的地步。', sourceTitle: '《愚公移山》', author: '《列子》', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  归: {
    senses: [
      { meaning: '返回', example: '田园将芜胡不归？', translation: '田园快要荒芜了，为什么还不回家呢？', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '归附，归依', example: '微斯人，吾谁与归？', translation: '如果没有这样的人，我又能同谁一道呢？', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '女子出嫁', example: '后五年，吾妻来归。', translation: '过了五年，我的妻子嫁到我家来。', sourceTitle: '《项脊轩志》', author: '归有光', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  国: {
    senses: [
      { meaning: '国都，京城', example: '登斯楼也，则有去国怀乡。', translation: '登上这座楼，就会产生离开国都、怀念家乡的情感。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '国家', example: '国破山河在，城春草木深。', translation: '国家破碎，唯有山河依旧；春天来到长安城，草木茂密深长。', sourceTitle: '《春望》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '封地，诸侯国', example: '六国破灭，非兵不利。', translation: '六个诸侯国灭亡，并不是因为兵器不锋利。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  过: {
    senses: [
      { meaning: '经过，走过', example: '雷霆乍惊，宫车过也。', translation: '突然响起雷霆般的声响，原来是宫车经过啊。', sourceTitle: '《阿房宫赋》', author: '杜牧', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '过错，过失', example: '君子博学而日参省乎己，则知明而行无过矣。', translation: '君子广泛地学习并且每天对自己检查省察，就会智慧明达而且行为没有过错。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '责备，批评', example: '闻大王有意督过之。', translation: '听说大王有意责备他。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  何: {
    senses: [
      { meaning: '什么', example: '大王来何操？', translation: '大王来的时候带了什么东西？', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '为什么，怎么', example: '徐公何能及君也？', translation: '徐公怎么能比得上您呢？', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '多么', example: '水何澹澹，山岛竦峙。', translation: '海水多么宽阔浩荡，山岛高高地挺立在海中。', sourceTitle: '《观沧海》', author: '曹操', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  恨: {
    senses: [
      { meaning: '遗憾，不满意', example: '未尝不叹息痛恨于桓、灵也。', translation: '没有不叹息并且对桓帝、灵帝感到痛心遗憾的。', sourceTitle: '《出师表》', author: '诸葛亮', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '怨恨，仇恨', example: '别有幽愁暗恨生。', translation: '另有一种深沉的愁苦和暗自的怨恨油然而生。', sourceTitle: '《琵琶行》', author: '白居易', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  胡: {
    senses: [
      { meaning: '为什么，怎么', example: '胡为乎遑遑欲何之？', translation: '为什么心神不定，想要到哪里去呢？', sourceTitle: '《归去来兮辞》', author: '陶渊明', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '古代北方民族', example: '胡人不敢南下而牧马。', translation: '北方匈奴人不敢向南来放牧马匹。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '胡须', example: '狼跋其胡，载疐其尾。', translation: '老狼前行踩着下巴垂下的皮肉与胡须，后退又绊着自己的尾巴。', sourceTitle: '《诗经·豳风·狼跋》', author: '《诗经》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  患: {
    senses: [
      { meaning: '担忧，忧虑', example: '欲勿予，即患秦兵之来。', translation: '想要不给秦国，就担心秦国派兵攻打过来。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '祸患，灾祸', example: '诸侯之所大患，固不在战矣。', translation: '诸侯最大的祸患，本来就不在于战争。', sourceTitle: '《六国论》', author: '苏洵', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '疾病', example: '上患风眩，头重，目不能视。', translation: '皇上患了风眩病，头部沉重，眼睛看不见东西。', sourceTitle: '《资治通鉴·唐纪》', author: '司马光', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  或: {
    senses: [
      { meaning: '有人，有的人', example: '或百步而后止，或五十步而后止。', translation: '有的人逃跑一百步后停下，有的人逃跑五十步后停下。', sourceTitle: '《寡人之于国也》', author: '《孟子》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '有时', example: '或长烟一空，皓月千里。', translation: '有时大片烟雾完全消散，皎洁的月光一泻千里。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '或许，也许', example: '越人语天姥，云霞明灭或可睹。', translation: '越地的人谈起天姥山，说云霞忽明忽暗之间或许可以看到。', sourceTitle: '《梦游天姥吟留别》', author: '李白', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  疾: {
    senses: [
      { meaning: '疾病', example: '寡人有疾，寡人好货。', translation: '我有毛病（爱财之疾），我喜爱财货。', sourceTitle: '《梁惠王下》', author: '《孟子》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '快速，急速', example: '顺风而呼，声非加疾也。', translation: '顺着风呼喊，声音并没有变得更大更急。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '痛恨，厌恶', example: '君子疾夫舍曰欲之而必为之辞。', translation: '君子痛恨那种回避说自己想要它却一定还要找托词的做法。', sourceTitle: '《季氏将伐颛臾》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  及: {
    senses: [
      { meaning: '到，到达', example: '及至始皇，奋六世之余烈。', translation: '等到秦始皇的时候，发扬前六代君主留下的功业。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '赶上，比得上', example: '徐公何能及君也？', translation: '徐公哪里比得上您呢？', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '和，以及', example: '及其所之既倦，情随事迁。', translation: '等到他对于自己所喜爱的事物感到厌倦，情感随着事物而变化。', sourceTitle: '《兰亭集序》', author: '王羲之', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  即: {
    senses: [
      { meaning: '就，便', example: '即患秦兵之来。', translation: '就担心秦国派兵攻打过来。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '靠近，接近', example: '匪来贸丝，来即我谋。', translation: '不是来用布换丝的，而是来靠近我商量婚事的。', sourceTitle: '《诗经·氓》', author: '《诗经》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '立即，马上', example: '即从巴峡穿巫峡，便下襄阳向洛阳。', translation: '立刻从巴峡穿过巫峡，随后顺江而下经襄阳奔向洛阳。', sourceTitle: '《闻官军收河南河北》', author: '杜甫', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  既: {
    senses: [
      { meaning: '已经', example: '既克，公问其故。', translation: '已经战胜了齐军，鲁庄公问曹刿取胜的原因。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '不久，随后', example: '既而得其尸于井。', translation: '不久就在井里发现了他的尸体。', sourceTitle: '《促织》', author: '蒲松龄', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '既然', example: '既来之，则安之。', translation: '既然已经来了，就安心住下。', sourceTitle: '《季氏将伐颛臾》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  假: {
    senses: [
      { meaning: '借，借用', example: '假舟楫者，非能水也，而绝江河。', translation: '借助船只的人，并不是擅长游泳，却能横渡江河。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '假如，如果', example: '假令仆伏法受诛，若九牛亡一毛。', translation: '假使我依法受到处死，就像九头牛身上掉了一根毛。', sourceTitle: '《报任安书》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '虚假，不真实', example: '乃悟前狼假寐，盖以诱敌。', translation: '这才明白前面那只狼是假装睡觉，大概是用来诱惑敌人的。', sourceTitle: '《狼》', author: '蒲松龄', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  间: {
    senses: [
      { meaning: '参与', example: '肉食者谋之，又何间焉？', translation: '居高位吃肉的人去谋划这件事，你又何必参与呢？', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '间隙，空子', example: '彼节者有间，而刀刃者无厚。', translation: '那骨节之间有空隙，而刀刃几乎没有厚度。', sourceTitle: '《庖丁解牛》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '秘密地，悄悄地', example: '道芷阳间行。', translation: '取道芷阳秘密行进。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  见: {
    senses: [
      { meaning: '看见', example: '见渔人，乃大惊。', translation: '看到打鱼的人，非常吃惊。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '拜见，会见', example: '曹刿请见。', translation: '曹刿请求拜见鲁庄公。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '被，受到', example: '信而见疑，忠而被谤。', translation: '诚信却被怀疑，忠诚却遭到诽谤。', sourceTitle: '《屈原列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  解: {
    senses: [
      { meaning: '解开，分解', example: '庖丁为文惠君解牛。', translation: '厨师丁替梁惠王宰割分解牛体。', sourceTitle: '《庖丁解牛》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '理解，懂得', example: '师者，所以传道受业解惑也。', translation: '老师，是用来传授道理、教授学业、解答疑惑的人。', sourceTitle: '《师说》', author: '韩愈', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '解除，解围', example: '批亢捣虚，形格势禁，则自为解耳。', translation: '避开敌人坚实之处，直击空虚之地，造成局势受阻，敌围自然解除。', sourceTitle: '《史记·孙子吴起列传》', author: '司马迁', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  就: {
    senses: [
      { meaning: '接近，靠近', example: '金就砺则利。', translation: '金属刀剑拿到磨刀石上磨过就会锋利。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '完成，成功', example: '河海不择细流，故能就其深。', translation: '江河大海不舍弃细小的流水，所以能成就它的深邃。', sourceTitle: '《谏逐客书》', author: '李斯', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '就任，赴任', example: '臣具以表闻，辞不就职。', translation: '我已把实情写在奏表中上报，辞谢不赴任就职。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  举: {
    senses: [
      { meaning: '举起，抬起', example: '范增数目项王，举所佩玉玦以示之者三。', translation: '范增屡次向项王使眼色，三次举起佩戴的玉玦暗示他。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '推举，选拔', example: '后刺史臣荣举臣秀才。', translation: '后来刺史荣举荐我为秀才。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '全，都', example: '举世混浊而我独清。', translation: '全世间都混浊，唯独我清白。', sourceTitle: '《屈原列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  绝: {
    senses: [
      { meaning: '断绝，隔断', example: '率妻子邑人来此绝境。', translation: '带领妻子儿女和乡邻来到这个与世隔绝的地方。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '极，非常', example: '佛印绝类弥勒。', translation: '佛印非常像弥勒佛。', sourceTitle: '《核舟记》', author: '魏学洢', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '横渡，穿越', example: '假舟楫者，非能水也，而绝江河。', translation: '借助船只的人，并不是擅长游泳，却能横渡江河。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  堪: {
    senses: [
      { meaning: '承受，忍受', example: '更那堪，冷落清秋节！', translation: '更哪堪忍受这凄凉冷清的秋日时节！', sourceTitle: '《雨霖铃》', author: '柳永', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '能够，可以', example: '不堪吏人妇，岂合令郎君！', translation: '我不配做小吏的妻子，哪能适合您尊贵的公子呢！', sourceTitle: '《孔雀东南飞》', author: '乐府民歌', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  克: {
    senses: [
      { meaning: '战胜，攻下', example: '既克，公问其故。', translation: '已经战胜了敌军，鲁庄公问曹刿取胜的原因。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '能够', example: '靡不有初，鲜克有终。', translation: '事情没有不开了头的，但很少有人能坚持到最后。', sourceTitle: '《诗经·荡》', author: '《诗经》', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '克制，约束', example: '克己复礼为仁。', translation: '约束自己，使言行回到礼法上来，这就是仁。', sourceTitle: '《论语·颜渊》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  类: {
    senses: [
      { meaning: '种类', example: '物类之起，必有所始。', translation: '万物的各类现象兴起，一定有它的开端。', sourceTitle: '《劝学》', author: '荀子', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '像，类似', example: '佛印绝类弥勒。', translation: '佛印非常像弥勒佛。', sourceTitle: '《核舟记》', author: '魏学洢', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '类推，推及', example: '义不杀少而杀众，不可谓知类。', translation: '讲究道义不杀少数人却去杀害多数人，不能说是懂得类推。', sourceTitle: '《公输》', author: '《墨子》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  怜: {
    senses: [
      { meaning: '怜悯，同情', example: '可怜身上衣正单，心忧炭贱愿天寒。', translation: '可怜他身上穿着单薄的衣裳，心里担忧炭价低廉，竟希望天气更冷。', sourceTitle: '《卖炭翁》', author: '白居易', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '爱惜，疼爱', example: '丈夫亦爱怜其少子乎？', translation: '男子汉也疼爱自己的小儿子吗？', sourceTitle: '《触龙说赵太后》', author: '《战国策》', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  弥: {
    senses: [
      { meaning: '更加，越发', example: '仰之弥高，钻之弥坚。', translation: '越仰望越觉得高大，越钻研越觉得坚实。', sourceTitle: '《论语·子罕》', author: '《论语》', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '满，遍', example: '诞弥厥月，先生如达。', translation: '足月满十月后，头胎顺利诞下如同小羊一般顺遂。', sourceTitle: '《诗经·大雅·生民》', author: '《诗经》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  莫: {
    senses: [
      { meaning: '没有谁', example: '宫妇左右莫不私王。', translation: '宫里的妃嫔和身边的侍从没有哪一个不偏爱大王。', sourceTitle: '《邹忌讽齐王纳谏》', author: '《战国策》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '不要', example: '愿早定大计，莫用众人之议也。', translation: '希望您及早定下大计，不要采纳众人的平庸意见。', sourceTitle: '《资治通鉴·赤壁之战》', author: '司马光', originSource: CL, reviewStatus: 'machine_reviewed' },
      { meaning: '不', example: '莫不中音。', translation: '没有不合乎音律节拍的。', sourceTitle: '《庖丁解牛》', author: '庄子', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  乃: {
    senses: [
      { meaning: '于是，就', example: '陈涉乃立为王，号为张楚。', translation: '陈涉于是被立为王，国号叫作张楚。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '才', example: '度我至军中，公乃入。', translation: '估计我到达军营以后，您再进去。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '竟然', example: '乃不知有汉，无论魏晋。', translation: '竟然不知道有过汉朝，更不必说魏晋了。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' }
    ]
  },
  内: {
    senses: [
      { meaning: '里面，内部', example: '内立法度，务耕织。', translation: '对内建立法律制度，致力发展农业和纺织业。', sourceTitle: '《过秦论》', author: '贾谊', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '接纳，同“纳”', example: '距关，毋内诸侯。', translation: '把守住函谷关，不要放诸侯进来。', sourceTitle: '《鸿门宴》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '内心', example: '内省不疚，夫何忧何惧？', translation: '自我反省没有愧疚，还有什么可担忧和畏惧的呢？', sourceTitle: '《论语·颜渊》', author: '《论语》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  期: {
    senses: [
      { meaning: '约定', example: '君与家君期日中。', translation: '您和我父亲约定在正午见面。', sourceTitle: '《陈太丘与友期行》', author: '《世说新语》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '期限，日期', example: '度已失期。', translation: '估计已经误了期限。', sourceTitle: '《陈涉世家》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '一周年', example: '外无期功强近之亲。', translation: '外面没有穿期服、功服的勉强算得上亲近的亲属。', sourceTitle: '《陈情表》', author: '李密', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  奇: {
    senses: [
      { meaning: '奇特，罕见', example: '大将军邓骘奇其才。', translation: '大将军邓骘认为他的才华奇特出众。', sourceTitle: '《张衡传》', author: '范晔', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '零数，余数', example: '舟首尾长约八分有奇。', translation: '船从头到尾长约八分又多一点。', sourceTitle: '《核舟记》', author: '魏学洢', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '出人意料', example: '凡战者，以正合，以奇胜。', translation: '凡是作战，都以正面部队迎敌交战，用出人意料的奇兵取胜。', sourceTitle: '《孙子兵法·兵势》', author: '孙武', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  },
  迁: {
    senses: [
      { meaning: '调动官职', example: '公车特征拜郎中，再迁为太史令。', translation: '皇帝特派官车征召任命为郎中，又两次升迁为太史令。', sourceTitle: '《张衡传》', author: '范晔', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '贬谪，放逐', example: '迁客骚人，多会于此。', translation: '被贬谪的官吏和失意的诗人，大多在这里聚会。', sourceTitle: '《岳阳楼记》', author: '范仲淹', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '改变，迁移', example: '情随事迁，感慨系之矣。', translation: '感情随着事情的变化而改变，感慨也随之产生了。', sourceTitle: '《兰亭集序》', author: '王羲之', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  请: {
    senses: [
      { meaning: '请求', example: '曹刿请见。', translation: '曹刿请求拜见鲁庄公。', sourceTitle: '《曹刿论战》', author: '《左传》', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '请允许我', example: '请奉盆缻秦王，以相娱乐。', translation: '请允许我献上瓦缶给秦王，来互相娱乐一下。', sourceTitle: '《廉颇蔺相如列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '拜访，邀请', example: '公子闻之，往请，欲厚遗之。', translation: '信陵君听说这件事，前往拜访侯嬴，想要赠送他丰厚的礼物。', sourceTitle: '《史记·魏公子列传》', author: '司马迁', originSource: HS, reviewStatus: 'machine_reviewed' }
    ]
  },
  穷: {
    senses: [
      { meaning: '穷尽，走到尽头', example: '复前行，欲穷其林。', translation: '又向前走，想要走到这片桃花林的尽头。', sourceTitle: '《桃花源记》', author: '陶渊明', originSource: MS, reviewStatus: 'machine_reviewed' },
      { meaning: '处境困窘', example: '穷且益坚，不坠青云之志。', translation: '处境越困窘意志越坚定，决不放弃凌云般的壮志。', sourceTitle: '《滕王阁序》', author: '王勃', originSource: HS, reviewStatus: 'machine_reviewed' },
      { meaning: '穷究，追究', example: '穷理尽性，以至于命。', translation: '彻底追究事物的道理，充分发挥天性，从而契合天命规律。', sourceTitle: '《周易·说卦》', author: '《周易》', originSource: CL, reviewStatus: 'machine_reviewed' }
    ]
  }
};
