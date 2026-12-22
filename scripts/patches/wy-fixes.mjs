// Verified high-school Wenyan overrides and etymology cleanups.
// Only 100%-certain textbook lines and sources are recorded; uncertain senses stay marked "待人工核对".

export const WY_CARD_OVERRIDES = {
  堪: {
    example: '更那堪，冷落清秋节！',
    translation: '更哪堪忍受这凄凉冷清的秋日时节！',
    collocations: ['柳永《雨霖铃》']
  },
  余: {
    example: '余幼时即嗜学。',
    translation: '我小时候就特别爱好读书。',
    collocations: ['宋濂《送东阳马生序》']
  },
  蒙: {
    example: '蒙辞以军中多务。',
    translation: '吕蒙用军中事务繁多来推辞。',
    collocations: ['《资治通鉴·孙权劝学》']
  },
  旋: {
    example: '旋见鸡伸颈摆扑。',
    translation: '随即看见那只鸡伸长脖子拍打翅膀扑过去。',
    collocations: ['蒲松龄《促织》']
  }
};

// Fix verified glitches in public/data/wenyan-etymology.json
export const WY_ETYMOLOGY_BRANCH_FIXES = {
  爱: [
    { link: '心怀爱护之心', meaning: '喜爱、关爱、爱护', example: '爱其子，择师而教之。《师说》' },
    { link: '因爱重而不舍付出', meaning: '吝惜、舍不得', example: '不爱珍器重宝肥饶之地。《过秦论》' },
    { link: '惜物保重', meaning: '爱惜、怜惜', example: '向使三国各爱其地。《六国论》' }
  ],
  鄙: [
    { link: '偏远地方眼界有限', meaning: '浅陋、见识短浅', example: '肉食者鄙，未能远谋。《曹刿论战》' },
    { link: '边远之地引申', meaning: '边邑、边远地区', example: '蜀之鄙有二僧。《为学》' },
    { link: '以……为边邑 / 看轻', meaning: '当作边邑（意动）；轻视', example: '越国以鄙远，君知其难也。《烛之武退秦师》' }
  ],
  朝: [
    { link: '日月交替破晓之时', meaning: '早晨（zhāo）', example: '朝晖夕阴，气象万千。《岳阳楼记》' },
    { link: '清晨君臣议政处', meaning: '朝廷、朝代（cháo）', example: '于是入朝见威王。《邹忌讽齐王纳谏》' },
    { link: '入朝觐见', meaning: '朝见、朝拜（cháo）', example: '燕、赵、韩、魏闻之，皆朝于齐。《邹忌讽齐王纳谏》' }
  ],
  曾: [
    { link: '隔代累加引申', meaning: '同“增”，增加（zēng）', example: '曾益其所不能。《生于忧患，死于安乐》' },
    { link: '过去已发生的事', meaning: '曾经（céng）', example: '相逢何必曾相识。《琵琶行》' },
    { link: '语气转折加强', meaning: '竟然、简直（常配否定）', example: '曾不若孀妻弱子。《愚公移山》' }
  ],
  何: [
    { link: '问事物名称与缘由', meaning: '什么、哪一个', example: '大王来何操？《鸿门宴》' },
    { link: '问原因或程度', meaning: '为什么、怎么；多么', example: '水何澹澹，山岛竦峙。《观沧海》' },
    { link: '通“荷”，担物上肩', meaning: '背负、扛着', example: '何蓑何笠。《诗经·小雅·无羊》' }
  ],
  胡: [
    { link: '疑问反诘假借', meaning: '为什么、怎么', example: '胡为乎遑遑欲何之？《归去来兮辞》' },
    { link: '古代称北方边族', meaning: '古代北方民族泛称', example: '胡人不敢南下而牧马。《过秦论》' }
  ],
  解: [
    { link: '以刀剖开分解', meaning: '解开、剖开、分解', example: '庖丁为文惠君解牛。《庖丁解牛》' },
    { link: '理清困惑而明白', meaning: '理解、懂得、解释', example: '师者，所以传道受业解惑也。《师说》' }
  ],
  弥: [
    { link: '弓拉得更满引申', meaning: '更加、越发', example: '仰之弥高，钻之弥坚。《论语·子罕》' },
    { link: '程度不断加深', meaning: '愈加、越发', example: '奉之弥繁，侵之愈急。《六国论》' }
  ],
  劝: [
    { link: '用力相助使其振作', meaning: '勉励、鼓励', example: '且举世誉之而不加劝。《逍遥游》' },
    { link: '以言语诚恳劝请', meaning: '劝说、敬劝', example: '劝君更尽一杯酒。《送元二使安西》' }
  ],
  悉: [
    { link: '逐一详查无遗', meaning: '全、都、全部', example: '其中往来种作，男女衣着，悉如外人。《桃花源记》' },
    { link: '详尽了解内情', meaning: '熟悉、详尽知道', example: '悉以咨之，然后施行。《出师表》' }
  ],
  幸: [
    { link: '免于灾祸之福', meaning: '幸运、幸亏', example: '庶刘侥幸，保卒余年。《陈情表》' },
    { link: '君王偏爱或亲临', meaning: '宠幸、宠爱', example: '财物无所取，妇女无所幸。《鸿门宴》' }
  ],
  阳: [
    { link: '日光照射朝向之面', meaning: '山的南面、水的北面', example: '以其乃华山之阳名之也。《游褒禅山记》' },
    { link: '日照光明之物', meaning: '太阳、阳光', example: '斜阳草树，寻常巷陌。《永遇乐·京口北固亭怀古》' }
  ],
  造: [
    { link: '迈步前往到达', meaning: '到、前往拜访', example: '径造庐访成。《促织》' },
    { link: '创制、造就万物', meaning: '创造、造就（造化）', example: '造化钟神秀。《望岳》' }
  ],
  治: [
    { link: '疏通治理水患引申', meaning: '治理、管理', example: '故治国无法则乱。《察今》' },
    { link: '理顺病痛与过失', meaning: '医治、惩处治罪', example: '不效，则治臣之罪。《出师表》' }
  ],
  去: [
    { link: '离开原先处所', meaning: '离开、离去（古今异义）', example: '去国怀乡，忧谗畏讥。《岳阳楼记》' },
    { link: '两地之间的间距', meaning: '距离、相距', example: '连峰去天不盈尺。《蜀道难》' }
  ],
  微: [
    { link: '无、不是（否定假设）', meaning: '如果没有、若非', example: '微斯人，吾谁与归？《岳阳楼记》' },
    { link: '细小、轻柔不显', meaning: '轻微、细小、衰微', example: '微风鼓浪，水石相搏。《石钟山记》' }
  ],
  知: [
    { link: '明白了解事理', meaning: '知道、懂得', example: '人非生而知之者。《师说》' },
    { link: '同“智”，明达通透', meaning: '同“智”，智慧、明智', example: '则知明而行无过矣。《劝学》' }
  ],
  右: [
    { link: '古人以右为尊', meaning: '上、尊位（高于）', example: '位在廉颇之右。《廉颇蔺相如列传》' },
    { link: '方位相对左而言', meaning: '右边、右侧', example: '左牵黄，右擎苍。《江城子·密州出猎》' }
  ]
};

// Curated verified sense -> example+source pairs for core polysemy words in curated.json / wenyan.json.
// Keys are character -> array aligned with `word.meanings`; null means not auto-matched yet (audit marks 待人工核对).
export const WY_VERIFIED_SENSES = {
  爱: [
    { meaning: '喜爱，关爱', example: '爱其子，择师而教之。', source: '韩愈《师说》' },
    { meaning: '吝惜，舍不得', example: '不爱珍器重宝肥饶之地。', source: '贾谊《过秦论》' },
    { meaning: '爱惜，怜惜', example: '向使三国各爱其地。', source: '苏洵《六国论》' }
  ],
  安: [
    { meaning: '安逸，安乐', example: '然后知生于忧患，而死于安乐也。', source: '《孟子·告子下》' },
    { meaning: '怎么，哪里', example: '安得广厦千万间，大庇天下寒士俱欢颜。', source: '杜甫《茅屋为秋风所破歌》' },
    { meaning: '安定，安置', example: '既来之，则安之。', source: '《论语·季氏》' }
  ],
  被: [
    { meaning: '表被动', example: '信而见疑，忠而被谤。', source: '司马迁《屈原列传》' },
    { meaning: '同“披”，穿在身上', example: '操吴戈兮被犀甲。', source: '屈原《国殇》' },
    { meaning: '覆盖', example: '待人工核对', source: '待人工核对' }
  ],
  倍: [
    { meaning: '加倍，倍数', example: '尝以十倍之地，百万之众。', source: '贾谊《过秦论》' },
    { meaning: '同“背”，违背，背叛', example: '愿伯具言臣之不敢倍德也。', source: '司马迁《鸿门宴》' }
  ],
  本: [
    { meaning: '树根', example: '臣闻求木之长者，必固其根本。', source: '魏征《谏太宗十思疏》' },
    { meaning: '本来，原来', example: '此之谓失其本心。', source: '《孟子·告子上》' },
    { meaning: '根本，基础', example: '君子务本，本立而道生。', source: '《论语·学而》' }
  ],
  鄙: [
    { meaning: '浅陋，见识短', example: '肉食者鄙，未能远谋。', source: '《左传·曹刿论战》' },
    { meaning: '边邑，边远地区', example: '蜀之鄙有二僧。', source: '彭端淑《为学》' }
  ],
  兵: [
    { meaning: '兵器，武器', example: '收天下之兵，聚之咸阳。', source: '贾谊《过秦论》' },
    { meaning: '军队，士兵', example: '必以长安君为质，兵乃出。', source: '《战国策·触龙说赵太后》' },
    { meaning: '战争，军事', example: '兵者，国之大事，死生之地。', source: '《孙子兵法》' }
  ],
  病: [
    { meaning: '生病', example: '君之病在肌肤。', source: '《韩非子·扁鹊见蔡桓公》' },
    { meaning: '困苦，疲惫', example: '向吾不为斯役，则久已病矣。', source: '柳宗元《捕蛇者说》' },
    { meaning: '严重的病', example: '待人工核对', source: '待人工核对' }
  ],
  察: [
    { meaning: '明察，看清楚', example: '小大之狱，虽不能察，必以情。', source: '《左传·曹刿论战》' },
    { meaning: '考察，调查', example: '徐而察之，则山下皆石穴罅。', source: '苏轼《石钟山记》' },
    { meaning: '察举，选拔', example: '前太守臣逵察臣孝廉。', source: '李密《陈情表》' }
  ],
  朝: [
    { meaning: '早晨', example: '朝晖夕阴，气象万千。', source: '范仲淹《岳阳楼记》' },
    { meaning: '朝廷', example: '于是入朝见威王。', source: '《战国策·邹忌讽齐王纳谏》' },
    { meaning: '朝见，朝拜', example: '燕、赵、韩、魏闻之，皆朝于齐。', source: '《战国策·邹忌讽齐王纳谏》' }
  ],
  曾: [
    { meaning: '曾经', example: '相逢何必曾相识。', source: '白居易《琵琶行》' },
    { meaning: '竟然，简直', example: '曾不若孀妻弱子。', source: '《列子·愚公移山》' },
    { meaning: '增加', example: '曾益其所不能。', source: '《孟子·告子下》' }
  ],
  乘: [
    { meaning: '乘坐，登上', example: '公与之乘，战于长勺。', source: '《左传·曹刿论战》' },
    { meaning: '趁着，凭借', example: '乘天地之正，而御六气之辩。', source: '庄子《逍遥游》' },
    { meaning: '四马一车', example: '然秦以区区之地，致万乘之势。', source: '贾谊《过秦论》' }
  ],
  堪: [
    { meaning: '承受，忍受', example: '更那堪，冷落清秋节！', source: '柳永《雨霖铃》' },
    { meaning: '能够，可以', example: '不堪吏人妇，岂合令郎君！', source: '《孔雀东南飞》' }
  ],
  除: [
    { meaning: '授职，任命', example: '寻蒙国恩，除臣洗马。', source: '李密《陈情表》' },
    { meaning: '清除，去掉', example: '即除魏阉废祠之址以葬之。', source: '张溥《五人墓碑记》' },
    { meaning: '台阶', example: '扶辇下除，触柱折辕。', source: '班固《苏武传》' }
  ],
  从: [
    { meaning: '跟随', example: '战则请从。', source: '《左传·曹刿论战》' },
    { meaning: '听从，顺从', example: '民弗从也。', source: '《左传·曹刿论战》' },
    { meaning: '由，自', example: '从此道至吾军，不过二十里耳。', source: '司马迁《鸿门宴》' }
  ],
  殆: [
    { meaning: '危险', example: '知彼知己，百战不殆。', source: '《孙子兵法》' },
    { meaning: '大概，几乎', example: '且燕赵处秦革灭殆尽之际。', source: '苏洵《六国论》' },
    { meaning: '近于，几乎', example: '轩凡四遭火，得不焚，殆有神护者。', source: '归有光《项脊轩志》' }
  ],
  道: [
    { meaning: '道路', example: '会天大雨，道不通。', source: '司马迁《陈涉世家》' },
    { meaning: '道理，规律', example: '师者，所以传道受业解惑也。', source: '韩愈《师说》' },
    { meaning: '说，讲', example: '不足为外人道也。', source: '陶渊明《桃花源记》' }
  ],
  度: [
    { meaning: '计量，量', example: '试使山东之国与陈涉度长絜大。', source: '贾谊《过秦论》' },
    { meaning: '估计，推测', example: '度我至军中，公乃入。', source: '司马迁《鸿门宴》' },
    { meaning: '渡过，越过', example: '万里赴戎机，关山度若飞。', source: '《木兰诗》' }
  ],
  非: [
    { meaning: '不是', example: '人非生而知之者，孰能无惑？', source: '韩愈《师说》' },
    { meaning: '错误，不对', example: '实迷途其未远，觉今是而昨非。', source: '陶渊明《归去来兮辞》' },
    { meaning: '责难，非难', example: '待人工核对', source: '待人工核对' }
  ],
  故: [
    { meaning: '缘故，原因', example: '既克，公问其故。', source: '《左传·曹刿论战》' },
    { meaning: '所以，因此', example: '故木受绳则直，金就砺则利。', source: '荀子《劝学》' },
    { meaning: '旧的，过去的', example: '君安与项伯有故？', source: '司马迁《鸿门宴》' }
  ],
  固: [
    { meaning: '本来，原本', example: '生乎吾前，其闻道也固先乎吾。', source: '韩愈《师说》' },
    { meaning: '坚固，巩固', example: '臣闻求木之长者，必固其根本。', source: '魏征《谏太宗十思疏》' },
    { meaning: '坚持，固执', example: '汝心之固，固不可彻。', source: '《列子·愚公移山》' }
  ],
  过: [
    { meaning: '经过，走过', example: '雷霆乍惊，宫车过也。', source: '杜牧《阿房宫赋》' },
    { meaning: '过失，过错', example: '君子博学而日参省乎己，则知明而行无过矣。', source: '荀子《劝学》' },
    { meaning: '拜访，探望', example: '一日，大母过余。', source: '归有光《项脊轩志》' }
  ],
  患: [
    { meaning: '担忧，忧虑', example: '欲勿予，即患秦兵之来。', source: '司马迁《廉颇蔺相如列传》' },
    { meaning: '祸患，灾祸', example: '诸侯之所大患，固不在战矣。', source: '苏洵《六国论》' },
    { meaning: '疾病', example: '待人工核对', source: '待人工核对' }
  ],
  疾: [
    { meaning: '疾病', example: '寡人有疾，寡人好货。', source: '《孟子·梁惠王下》' },
    { meaning: '快速，急速', example: '顺风而呼，声非加疾也。', source: '荀子《劝学》' },
    { meaning: '痛恨，厌恶', example: '君子疾夫舍曰欲之而必为之辞。', source: '《论语·季氏》' }
  ]
};
