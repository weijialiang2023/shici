// Curated English fixes for gaokao, cet4, cet6, ielts.
// Every entry preserves canonical word ID and aligns primary meaning + POS + example + translation + collocations.

export const EN_WORD_PATCHES = {
  // === Core inversions & collocation fixes explicitly identified ===
  abandon: {
    pos: 'v. / n.',
    meanings: ['放弃，中止', '遗弃，抛弃', '放纵，狂热'],
    example: 'They had to abandon the car and walk home in the heavy rain.',
    translation: '他们只好弃车，在大雨中步行回家。',
    collocations: ['abandon oneself to 沉溺于', 'abandon a plan 放弃计划', 'with abandon 放纵地']
  },
  ability: {
    collocations: [
      "the ability to do sth 做某事的能力",
      "develop one's ability 培养能力",
      "have the ability in 在……方面有能力",
      "to the best of one's ability 尽自己最大努力"
    ]
  },
  ad: {
    pos: 'n.',
    meanings: ['广告（advertisement 的缩写）', '公元（A.D.）'],
    example: 'We saw an eye-catching ad for the new museum exhibition on the subway.',
    translation: '我们在地铁上看到了那场博物馆新展的醒目广告。',
    collocations: ['place an ad 刊登广告', 'online ad 网络广告']
  },
  dr: {
    pos: 'abbr.',
    meanings: ['医生；博士（Doctor）'],
    example: 'Dr. Li advised him to get more sleep and cut back on sugary drinks.',
    translation: '李医生建议他多睡觉，少喝含糖饮料。'
  },
  pop: {
    pos: 'adj. / n. / v.',
    meanings: ['流行的，大众的', '流行音乐', '发出爆裂声'],
    example: 'Pop music is especially popular among senior high school students.',
    translation: '流行音乐在高中生中尤其受欢迎。',
    collocations: ['pop music 流行音乐', 'pop culture 流行文化', 'pop up 突然出现']
  },
  lose: {
    pos: 'v.',
    meanings: ['丢失，失去', '输掉（比赛）', '迷失，浪费'],
    example: 'Never lose heart when you meet temporary setbacks in your study.',
    translation: '学习中遇到暂时挫折时千万不要灰心。',
    collocations: ['lose heart 灰心，气馁', 'lose weight 减肥', 'lose touch with 与……失去联系']
  },
  stewardess: {
    pos: 'n.',
    meanings: ['女乘务员，空姐'],
    example: 'The stewardess smiled warmly and offered every passenger a blanket.',
    translation: '女乘务员微笑着为每位乘客递上毛毯。'
  },
  woo: {
    pos: 'v.',
    meanings: ['追求，争取支持', '求爱'],
    example: 'Local shops offered holiday discounts to woo back weekend shoppers.',
    translation: '当地商店推出节日折扣以重新吸引周末顾客。'
  },
  un: {
    pos: 'abbr.',
    meanings: ['联合国（United Nations）'],
    example: 'Delegates from over 190 countries attended the UN climate conference.',
    translation: '来自 190 多个国家的代表出席了联合国气候大会。'
  },
  address: {
    pos: 'n. / v.',
    meanings: ['地址，住址', '演讲，致辞', '设法解决，处理'],
    example: 'Please write down your email address so we can send you the schedule.',
    translation: '请写下你的电子邮箱地址，方便我们给你发日程表。',
    collocations: ['email address 电子邮箱', 'deliver an address 发表演讲', 'address a problem 解决问题']
  },
  angle: {
    pos: 'n. / v.',
    meanings: ['角，角度', '立场，视角', '钓鱼；谋取'],
    example: "You didn't measure the angle accurately.",
    translation: '你没有把角度量准确。'
  },
  beard: {
    pos: 'n. / v.',
    meanings: ['胡须，络腮胡', '公然反对'],
    example: "He's decided to grow a beard.",
    translation: '他决定蓄胡须。'
  },
  campaign: {
    pos: 'n. / v.',
    meanings: ['运动，活动', '战役', '参加竞选，开展运动'],
    example: 'Our school launched a green campaign to encourage recycling on campus.',
    translation: '我们学校发起了绿色环保活动，鼓励校园垃圾回收。'
  },
  candy: {
    pos: 'n. / v.',
    meanings: ['糖果', '冰糖', '用糖煮'],
    example: 'Eating too much candy before bedtime is bad for your teeth.',
    translation: '睡前吃太多糖果对牙齿不好。'
  },
  cave: {
    pos: 'n. / v.',
    meanings: ['山洞，洞穴', '塌落，屈服'],
    example: 'The explorers found ancient wall paintings deep inside the mountain cave.',
    translation: '探险队员在山洞深处发现了古代壁画。'
  },
  coal: {
    pos: 'n.',
    meanings: ['煤，煤块'],
    example: 'Many regions are replacing coal with cleaner solar and wind energy.',
    translation: '许多地区正在用更清洁的太阳能和风能替代煤炭。'
  },
  contemporary: {
    pos: 'adj. / n.',
    meanings: ['当代的，现代的', '同时代的', '同代人'],
    example: 'The gallery features works by both traditional masters and contemporary artists.',
    translation: '这家美术馆展出了传统名家和当代艺术家的作品。'
  },
  dam: {
    pos: 'n. / v.',
    meanings: ['水坝，堤坝', '筑坝阻挡'],
    example: 'They built a dam along the river to control floods and generate power.',
    translation: '他们沿河修建了一座水坝来防洪和发电。'
  },
  forest: {
    pos: 'n.',
    meanings: ['森林，林区'],
    example: 'Volunteers planted thousands of young trees to restore the mountain forest.',
    translation: '志愿者种下数千棵树苗来恢复山地森林。'
  },
  gruel: {
    pos: 'n.',
    meanings: ['稀粥，麦片粥'],
    example: 'In the old story, the hungry boy asked for one more bowl of gruel.',
    translation: '在那个老故事里，饥饿的男孩又讨了一碗稀粥。'
  },
  hive: {
    pos: 'n.',
    meanings: ['蜂房，蜂巢', '热闹繁忙的场所'],
    example: 'This marketplace was once a hive of activity.',
    translation: '这个集市曾是一个十分热闹的场所。'
  },
  husband: {
    pos: 'n.',
    meanings: ['丈夫'],
    example: 'Have you met my husband Roy?',
    translation: '你见过我丈夫罗伊吗？'
  },
  pond: {
    pos: 'n.',
    meanings: ['池塘'],
    example: 'Golden leaves floated quietly on the surface of the garden pond.',
    translation: '金黄的落叶静静漂浮在花园池塘的水面上。'
  },
  swallow: {
    pos: 'v. / n.',
    meanings: ['吞，咽下', '轻信，忍受', '燕子'],
    example: 'Take this pill with warm water so it is easier to swallow.',
    translation: '用温水服下这片药，更容易吞咽。'
  },
  tailor: {
    pos: 'n. / v.',
    meanings: ['裁缝', '专门定制，调整以适应'],
    example: 'Teachers often tailor their reading tasks to different students.',
    translation: '老师常会根据不同学生的情况量身调整阅读任务。'
  },
  telescope: {
    pos: 'n.',
    meanings: ['望远镜'],
    example: 'Through the telescope, we clearly spotted the craters on the moon.',
    translation: '通过望远镜，我们清楚地看到了月球上的环形山。'
  },
  tick: {
    pos: 'v. / n.',
    meanings: ['（钟表）滴答响；打钩标记', '一瞬间；对号'],
    example: 'Please tick the box beside the answer you think is correct.',
    translation: '请在你认为正确的答案旁边的方框里打钩。'
  },
  twin: {
    pos: 'n. / adj.',
    meanings: ['双胞胎之一', '成对的，双生的'],
    example: 'The twins look almost alike, yet their personalities differ greatly.',
    translation: '这对双胞胎长相几乎一模一样，但性格截然不同。'
  },
  tyre: {
    pos: 'n.',
    meanings: ['轮胎'],
    example: 'We had to pull over and change the flat tyre on the roadside.',
    translation: '我们只好靠边停车，在路边更换漏气的轮胎。'
  },
  wage: {
    pos: 'n. / v.',
    meanings: ['工资，报酬', '开展，进行（运动/战争）'],
    example: 'Part-time workers here are paid an hourly wage every Friday.',
    translation: '这里的兼职人员每周五按小时领取工资。'
  },
  whale: {
    pos: 'n.',
    meanings: ['鲸，鲸鱼'],
    example: 'A blue whale can weigh as much as thirty elephants.',
    translation: '一头蓝鲸的重量相当于三十头大象。'
  },

  // === Broken JSON / '[' / '(' examples across books ===
  authority: {
    example: 'Only the local education authority can approve changes to the exam schedule.',
    translation: '只有当地教育主管部门才能批准调整考试日程。'
  },
  funny: {
    example: 'Her funny story made the whole classroom burst into laughter.',
    translation: '她讲的趣事让全班同学哄堂大笑。'
  },
  hen: {
    example: 'The hen kept her chicks warm under her wings all night.',
    translation: '母鸡整夜把小鸡护在翅膀下保暖。'
  },
  sign: {
    pos: 'n. / v.',
    meanings: ['标志，招牌', '迹象，征兆', '签名，签署'],
    example: 'Road signs clearly remind drivers to slow down near the school.',
    translation: '道路标志牌清晰地提醒司机在学校附近减速慢行。'
  },
  wild: {
    example: 'National parks help protect wild animals and their natural habitats.',
    translation: '国家公园有助于保护野生动物及其自然栖息地。'
  },
  destruction: {
    example: 'Uncontrolled logging caused widespread destruction of the rainforest.',
    translation: '无节制的砍伐对热带雨林造成了大面积破坏。'
  },
  fatigue: {
    example: 'Driver fatigue is one of the leading causes of highway accidents.',
    translation: '疲劳驾驶是高速公路事故的主要诱因之一。'
  },
  shade: {
    example: 'We sat in the shade of an old oak tree to escape the afternoon heat.',
    translation: '我们坐在老橡树荫下躲避午后的酷暑。'
  },
  artery: {
    example: 'Regular exercise helps keep your heart and every main artery healthy.',
    translation: '规律运动有助于保持心脏与主要动脉的健康。'
  },
  coordinate: {
    example: 'Rescue teams had to coordinate closely during the flood.',
    translation: '洪水期间各支救援队必须密切配合。'
  },
  empirical: {
    example: 'The team backed up their theory with solid empirical evidence.',
    translation: '研究团队用扎实的实证证据支持了他们的理论。'
  },
  frail: {
    example: 'My grandfather looked frail after the illness, so we walked slowly.',
    translation: '生病后爷爷看起来有些虚弱，于是我们放慢了脚步。'
  },
  fraud: {
    example: 'Police warned students to stay alert against online payment fraud.',
    translation: '警方提醒学生提高警惕，防范网络支付诈骗。'
  },
  liquor: {
    example: 'The restaurant does not serve strong liquor to anyone under twenty-one.',
    translation: '这家餐厅不向二十一岁以下人士提供烈酒。'
  },
  pains: {
    example: 'Growing pains are common when a small start-up expands too rapidly.',
    translation: '小型初创企业扩张过快时常会经历成长阵痛。'
  },
  radical: {
    example: 'The school introduced radical reforms to cut unnecessary homework.',
    translation: '学校推行了大刀阔斧的改革，削减不必要的作业。'
  },
  shear: {
    example: 'Workers shear the sheep every spring before summer arrives.',
    translation: '工人们每年春天在盛夏到来前给绵羊剪毛。'
  },
  steal: {
    example: 'Someone tried to steal a bicycle locked outside the library.',
    translation: '有人企图偷走锁在图书馆外的一辆自行车。'
  },
  eagle: {
    example: 'A golden eagle soared high above the snowy mountain valley.',
    translation: '一只金雕在雪山峡谷上空高高翱翔。'
  },
  jewelry: {
    example: 'She kept her silver jewelry in a small wooden box on the desk.',
    translation: '她把银饰放在书桌上的小木盒里。'
  },
  downfall: {
    meanings: ['垮台，衰落', '倾盆大雨'],
    example: 'Overconfidence eventually led to the proud champion’s downfall.',
    translation: '过度自负最终导致那位傲慢的冠军落败。'
  },
  rape: {
    pos: 'n. / v.',
    meanings: ['油菜（rape oil）', '强奸；抢掠'],
    example: 'Fields of bright yellow rape flowers attract thousands of visitors every spring.',
    translation: '每年春天金黄的油菜花田都吸引成千上万的游客。'
  },

  // === Remaining ~200 Gaokao template sentences ===
  accompany: {
    example: 'My parents promised to accompany me to the university open day.',
    translation: '父母答应陪我一起去参加大学开放日。'
  },
  ache: {
    example: 'After running five kilometers, my legs began to ache.',
    translation: '跑完五公里后，我的双腿开始酸痛。'
  },
  aids: {
    example: 'World AIDS Day raises public awareness about prevention and care.',
    translation: '世界艾滋病日旨在提高公众对预防与关爱的认识。'
  },
  analyze: {
    example: 'Students learned how to analyze experimental data before drawing conclusions.',
    translation: '学生学会了在得出结论前先分析实验数据。'
  },
  apology: {
    example: 'He wrote a sincere letter of apology for missing the rehearsal.',
    translation: '他为错过彩排写了一封诚恳的道歉信。'
  },
  approximately: {
    example: 'The train ride from Hangzhou to Shanghai takes approximately one hour.',
    translation: '从杭州坐高铁到上海大约需要一小时。'
  },
  apron: {
    example: 'She put on a clean cotton apron before baking bread.',
    translation: '烤面包前她系上了一条干净的棉布围裙。'
  },
  argue: {
    example: 'Instead of arguing over small details, let us focus on the main goal.',
    translation: '与其为细枝末节争论，不如专注于主要目标。'
  },
  associate: {
    example: 'People often associate red lanterns with the Chinese New Year.',
    translation: '人们常常把红灯笼与中国春节联系在一起。'
  },
  astronaut: {
    example: 'The young astronaut waved to students from inside the space station.',
    translation: '年轻的航天员在空间站里向同学们挥手致意。'
  },
  attentively: {
    example: 'Everyone listened attentively as the scientist explained the experiment.',
    translation: '科学家讲解实验时，大家都全神贯注地听讲。'
  },
  awake: {
    example: 'I drank a cup of green tea to stay awake while reviewing notes.',
    translation: '复习笔记时我喝了杯绿茶好让自己保持清醒。'
  },
  bacterium: {
    example: 'Under the microscope, a single bacterium becomes clearly visible.',
    translation: '在显微镜下，单个细菌也能清晰可见。'
  },
  basketball: {
    example: 'Our class team practices basketball on the outdoor court after school.',
    translation: '我们班队放学后在室外球场练篮球。'
  },
  battery: {
    example: 'My phone battery ran low just before I reached the station.',
    translation: '快到车站时，我的手机电量快耗尽了。'
  },
  beddings: {
    example: 'Fresh beddings were laid out in the dormitory before new students arrived.',
    translation: '新生报到前，宿舍里铺好了干净的床品。'
  },
  behavior: {
    example: 'Good manners and respectful behavior make a team pleasant to work with.',
    translation: '良好的礼仪和互相尊重的举止让团队合作更融洽。'
  },
  biography: {
    example: 'Reading a scientist’s biography inspired him to study physics.',
    translation: '阅读一位科学家的传记激发了他学物理的兴趣。'
  },
  birdcage: {
    example: 'Grandpa hung the bamboo birdcage under the courtyard eaves.',
    translation: '爷爷把竹制鸟笼挂在院子的屋檐下。'
  },
  bite: {
    example: 'Be careful not to bite your tongue when eating in a hurry.',
    translation: '赶时间吃饭时小心别咬到舌头。'
  },
  botany: {
    example: 'She chose botany because she loves studying rare mountain plants.',
    translation: '她选择了植物学，因为她喜欢研究珍稀高山植物。'
  },
  boundary: {
    example: 'The river forms a natural boundary between the two provinces.',
    translation: '这条河构成了两省之间的天然分界线。'
  },
  boxing: {
    example: 'He watches Olympic boxing matches with his father every four years.',
    translation: '他每四年都会和父亲一起看奥运会拳击比赛。'
  },
  brewery: {
    example: 'The old brick brewery has been turned into a lively art center.',
    translation: '那座老砖结构啤酒厂如今改造成了热闹的艺术中心。'
  },
  bring: {
    example: 'New technologies bring great convenience to rural classrooms.',
    translation: '新技术为乡村课堂带来了很大便利。'
  },
  bury: {
    example: 'Do not bury yourself in phones all evening; go out for a walk.',
    translation: '别整晚埋头看手机，出去散散步吧。'
  },
  buy: {
    example: 'We decided to buy a dictionary for our younger sister’s birthday.',
    translation: '我们决定买一本词典作为妹妹的生日礼物。'
  },
  cabbage: {
    example: 'Chinese cabbage tastes sweet and crisp in a warm winter soup.',
    translation: '大白菜在冬天热汤里吃起来清甜爽脆。'
  },
  camel: {
    example: 'A camel can travel across dry desert sands for days without water.',
    translation: '骆驼可以不喝水在干燥沙漠中连续行走数天。'
  },
  catch: {
    example: 'Leave ten minutes early so you can catch the morning bus.',
    translation: '提前十分钟出门，这样你就能赶上早班公交车。'
  },
  cd: {
    example: 'My English teacher played a listening CD during the morning class.',
    translation: '早读课上英语老师放了一张听力光盘。'
  },
  cheers: {
    example: 'Everyone raised their glasses and shouted "Cheers!" to celebrate the victory.',
    translation: '大家举起杯子齐声欢呼“干杯！”庆祝胜利。'
  },
  china: {
    example: 'High-speed railways now link nearly every major city across China.',
    translation: '高铁如今连接了中国几乎所有主要城市。'
  },
  chips: {
    example: 'Fish and chips is a classic quick meal along the British coast.',
    translation: '炸鱼薯条是英国海边经典的快餐。'
  },
  choke: {
    example: 'Chew your food slowly so you will not choke.',
    translation: '吃东西细嚼慢咽，才不会被噎住。'
  },
  circulate: {
    example: 'Open the windows to let fresh air circulate through the classroom.',
    translation: '打开窗户让新鲜空气在教室里流通。'
  },
  clone: {
    example: 'Scientists debated the ethics of using clone technology in agriculture.',
    translation: '科学家们讨论了在农业中应用克隆技术的伦理问题。'
  },
  compete: {
    example: 'More than twenty schools will compete in the robotics final.',
    translation: '将有二十多所学校在机器人决赛中同场竞技。'
  },
  confuse: {
    example: 'Do not confuse "affect" with "effect" when writing essays.',
    translation: '写作文时不要把 affect 和 effect 弄混。'
  },
  continue: {
    example: 'After a short break, we will continue with the reading passage.',
    translation: '短暂休息后，我们将继续讲解这篇阅读文章。'
  },
  country: {
    example: 'Many city families spend weekends relaxing in the quiet country.',
    translation: '许多城市家庭周末会去宁静的乡间放松。'
  },
  course: {
    example: 'Our school offers an elective course on traditional Chinese calligraphy.',
    translation: '我们学校开设了中国传统书法选修课。'
  },
  criterion: {
    example: 'Clarity is the most important criterion when grading an essay.',
    translation: '评阅作文时，表达清晰是最重要的标准。'
  },
  defense: {
    example: 'Strengthening national defense protects peace and long-term stability.',
    translation: '加强国防建设能够守护和平与长治久安。'
  },
  difficulty: {
    example: 'With determination, she overcame every difficulty in math.',
    translation: '凭着坚定意志，她克服了数学学习中的重重困难。'
  },
  dig: {
    example: 'The gardening club helped dig holes for the new fruit trees.',
    translation: '园艺社团帮忙挖坑栽种新的果树。'
  },
  dine: {
    example: 'Visitors can dine in the campus canteen or at nearby cafes.',
    translation: '来访者可以在学校食堂或附近的咖啡馆用餐。'
  },
  disability: {
    example: 'Wheelchair ramps make public buildings easier for people with a disability.',
    translation: '无障碍坡道让残障人士出入公共建筑更方便。'
  },
  disk: {
    example: 'Remember to back up your graduation essay on an external hard disk.',
    translation: '记得把毕业论文备份到移动硬盘里。'
  },
  distribute: {
    example: 'Volunteers worked together to distribute water and blankets to villagers.',
    translation: '志愿者齐心协力向村民分发饮用水和毛毯。'
  },
  dive: {
    example: 'Before you dive into the pool, check the depth of the water.',
    translation: '跳入泳池前，先确认一下水深。'
  },
  drier: {
    example: 'Use a hair drier on a low setting to avoid damaging your hair.',
    translation: '用吹风机的低热档吹头发以免伤发。'
  },
  drive: {
    example: 'My uncle taught me how to drive safely on wet mountain roads.',
    translation: '叔叔教我如何在湿滑山路上安全驾驶。'
  },
  dvd: {
    example: 'We borrowed a documentary DVD about wildlife from the city library.',
    translation: '我们从市图书馆借了一张关于野生动物的纪录片光盘。'
  },
  eighty: {
    example: 'Over eighty students signed up for the autumn marathon.',
    translation: '有八十多名学生报名参加了秋季马拉松。'
  },
  either: {
    example: 'You may take either of the two buses to reach the train station.',
    translation: '这两路公交车你坐哪一辆都能到火车站。'
  },
  emergency: {
    example: 'Keep calm and call the rescue number in an emergency.',
    translation: '遇到紧急情况时要保持冷静并拨打急救电话。'
  },
  england: {
    example: 'Oxford in England is famous for its historic university colleges.',
    translation: '英国的牛津以历史悠久的大学学院而闻名。'
  },
  enquiry: {
    example: 'Thank you for your enquiry; our admissions office will reply within two days.',
    translation: '感谢您的咨询，我们招生办将在两天内回复。'
  },
  eraser: {
    example: 'Could you lend me an eraser to correct this pencil sketch?',
    translation: '能借我一块橡皮改一下这张铅笔素描吗？'
  },
  everybody: {
    example: 'Everybody in the hall stood up and cheered for the choir.',
    translation: '礼堂里的每个人都站起来为合唱团欢呼。'
  },
  fantasy: {
    example: 'Reading classic fantasy novels sparks young readers’ imagination.',
    translation: '阅读经典奇幻小说能激发青少年的想象力。'
  },
  fasten: {
    example: 'Please fasten your seat belt before the plane takes off.',
    translation: '飞机起飞前请系好安全带。'
  },
  favour: {
    example: 'Most students voted in favour of holding the sports meet in October.',
    translation: '多数同学投票赞成在十月举办运动会。'
  },
  fifty: {
    example: 'About fifty volunteers cleaned the riverbank last Saturday.',
    translation: '上周六大约有五十名志愿者清理了河岸。'
  },
  firmly: {
    example: 'She firmly believes that daily reading builds lasting confidence.',
    translation: '她坚信每天阅读能建立持久的自信。'
  },
  forty: {
    example: 'A standard class in our senior high lasts forty minutes.',
    translation: '我们高中一节常规课时长四十分钟。'
  },
  founding: {
    example: 'China is a founding member of the Asian Infrastructure Investment Bank.',
    translation: '中国是亚洲基础设施投资银行的创始成员国。'
  },
  freeze: {
    example: 'Lakes in the far north begin to freeze as early as November.',
    translation: '极北地区的湖泊早在十一月就开始结冰。'
  },
  gallery: {
    example: 'Our art class visited the city gallery to see modern oil paintings.',
    translation: '我们美术班去市美术馆参观了现代油画展。'
  },
  go: {
    example: 'Let us go through the grammar notes once more before the quiz.',
    translation: '小测前我们把语法笔记再过一遍吧。'
  },
  goat: {
    example: 'A white mountain goat climbed effortlessly along the rocky cliff.',
    translation: '一只白色山羊沿着岩石峭壁轻松攀爬。'
  },
  gram: {
    example: 'Add just one gram of salt to bring out the flavor of the soup.',
    translation: '只需加一克盐就能提鲜汤的味道。'
  },
  gy: {
    pos: 'abbr.',
    meanings: ['戈瑞（辐射吸收剂量单位 Gray）', '圭亚那（国家代码）'],
    example: 'In physics class, we learned that Gy stands for the unit gray.',
    translation: '物理课上我们学到 Gy 代表吸收剂量单位戈瑞。'
  },
  hamburger: {
    example: 'He ordered a freshly grilled hamburger with lettuce and tomatoes.',
    translation: '他点了一个夹生菜和番茄的现烤汉堡。'
  },
  harmony: {
    example: 'Humans thrive best when living in harmony with nature.',
    translation: '人与自然和谐共处时最能生机勃勃。'
  },
  hawk: {
    example: 'A sharp-eyed hawk circled silently over the open grassland.',
    translation: '一只眼神敏锐的鹰在开阔草地上空静静盘旋。'
  },
  hide: {
    example: 'Small woodland animals often hide from predators among fallen leaves.',
    translation: '林间小动物常常藏在落叶中躲避天敌。'
  },
  hillside: {
    example: 'Terraced tea gardens cover the sunny hillside outside the village.',
    translation: '层层茶园铺满了村外向阳的山坡。'
  },
  himself: {
    example: 'He taught himself how to repair bicycles by watching repair guides.',
    translation: '他对照维修指南自学了修自行车。'
  },
  hobby: {
    example: 'Collecting pressed autumn leaves became her favorite weekend hobby.',
    translation: '收集压制秋叶成了她最喜欢的周末爱好。'
  },
  hold: {
    example: 'Hold on to the handrail carefully while walking down the wet steps.',
    translation: '走下湿滑台阶时请扶稳栏杆。'
  },
  hur: {
    pos: 'abbr.',
    meanings: ['飓风（Hurricane 缩写，气象常见）'],
    example: 'Weather maps sometimes mark a hurricane track with the short code HUR.',
    translation: '气象图有时会用简写 HUR 标注飓风路径。'
  },
  import: {
    example: 'China continues to expand both import and export trade with partners.',
    translation: '中国持续扩大与贸易伙伴的进出口往来。'
  },
  injure: {
    example: 'Always warm up properly so you do not injure your knees while running.',
    translation: '跑步前务必充分热身，以免伤到膝盖。'
  },
  internet: {
    example: 'Students can check trusted academic courses directly on the Internet.',
    translation: '学生可以直接在互联网上查阅可靠的学术课程。'
  },
  irrigation: {
    example: 'Modern drip irrigation saves water across dry farmland.',
    translation: '现代滴灌技术在干旱农田中大大节约了水资源。'
  },
  italian: {
    example: 'Italian food such as pasta and pizza is loved around the world.',
    translation: '意面和披萨等意大利美食深受世界各地人们喜爱。'
  },
  japan: {
    example: 'Cherry blossoms attract travelers from everywhere to Japan each spring.',
    translation: '每年春天樱花都吸引各地游客前往日本。'
  },
  judgement: {
    example: 'Do not rush to a judgement before hearing both sides of the story.',
    translation: '在听取双方陈述前，不要急于下判断。'
  },
  lantern: {
    example: 'Families gather to solve riddles during the Lantern Festival.',
    translation: '元宵节期间家家户户聚在一起猜灯谜。'
  },
  leaf: {
    example: 'A single maple leaf drifted down onto her open notebook.',
    translation: '一片枫叶飘落到她摊开的笔记本上。'
  },
  lion: {
    example: 'Traditional lion dance performers brought cheers to the town square.',
    translation: '传统舞狮表演为小镇广场带来了阵阵欢呼。'
  },
  marry: {
    example: 'They plan to marry next autumn after finishing graduate school.',
    translation: '他们计划研究生毕业后明年秋天结婚。'
  },
  memory: {
    example: 'A statue was built in memory of the scientists who served the country.',
    translation: '人们立起雕像，以纪念报效祖国的科学家们。'
  },
  miniskirt: {
    example: 'The fashion exhibit showed how the miniskirt became popular in the 1960s.',
    translation: '这场服饰展展示了超短裙如何在二十世纪六十年代流行起来。'
  },
  mosquito: {
    example: 'Sleeping under a mosquito net keeps summer nights peaceful.',
    translation: '在蚊帐里睡觉能让夏夜安稳许多。'
  },
  mustard: {
    example: 'He added a spoonful of yellow mustard to his sandwich.',
    translation: '他在三明治里加了一小勺黄芥末酱。'
  },
  negotiate: {
    example: 'Both teams sat down to negotiate a fair solution to the schedule conflict.',
    translation: '两支队伍坐下来协商，公平解决日程冲突。'
  },
  ninety: {
    example: 'Our great-grandmother celebrated her ninety-second birthday with the family.',
    translation: '曾祖母和全家人一起庆祝了九十二岁生日。'
  },
  nurse: {
    example: 'The nurse checked the patient’s temperature carefully every two hours.',
    translation: '护士每隔两小时仔细为病人量一次体温。'
  },
  organise: {
    example: 'Student leaders helped organise the charity book sale on Friday.',
    translation: '学生干部协助组织了周五的慈善义卖书展。'
  },
  organiser: {
    example: 'As the main organiser, she checked every microphone before the debate.',
    translation: '作为主要组织者，她在辩论赛前逐一检查了麦克风。'
  },
  ox: {
    example: 'Long ago, farmers relied on an ox to plow heavy fields.',
    translation: '从前农民依靠耕牛犁开厚重的土地。'
  },
  pancake: {
    example: 'Mom made warm banana pancakes for breakfast on Sunday morning.',
    translation: '周日早上妈妈做了热腾腾的香蕉薄饼当早餐。'
  },
  paris: {
    example: 'Notre Dame de Paris stands on a small island in the River Seine.',
    translation: '巴黎圣母院矗立在塞纳河的一座小岛上。'
  },
  pm: {
    pos: 'abbr.',
    meanings: ['下午，午后（p.m.）', '首相，总理'],
    example: 'The school library stays open until 9:00 pm on weekdays.',
    translation: '学校图书馆工作日晚间开放至九点。'
  },
  policeman: {
    example: 'The traffic policeman guided schoolchildren safely across the busy street.',
    translation: '交警护送小学生安全穿过繁忙马路。'
  },
  popcorn: {
    example: 'The sweet smell of warm popcorn filled the movie theater lobby.',
    translation: '电影院大厅里飘满热爆米花的香甜气息。'
  },
  porridge: {
    example: 'A bowl of hot rice porridge warms you up on a chilly morning.',
    translation: '寒冷早晨来一碗热米粥让人浑身暖和。'
  },
  produce: {
    example: 'Local farmers bring fresh seasonal produce to the morning market.',
    translation: '当地农户把当季新鲜农产品送到早市。'
  },
  programme: {
    example: 'Our school joined an international student exchange programme.',
    translation: '我们学校加入了一个国际学生交流项目。'
  },
  quake: {
    example: 'When the minor quake shook the floor, everyone stayed calm under desks.',
    translation: '轻微地震摇晃地面时，大家都镇定地躲在课桌下。'
  },
  rebuild: {
    example: 'Neighbors worked together to rebuild the damaged community library.',
    translation: '邻里齐心协力重建受损的社区图书馆。'
  },
  recognise: {
    example: 'I almost failed to recognise my primary school classmate after ten years.',
    translation: '十年过去，我差点没认出小学同学。'
  },
  refrigerator: {
    example: 'Keep milk and fresh fruit inside the refrigerator so they stay fresh.',
    translation: '把牛奶和新鲜水果放进冰箱保鲜。'
  },
  rely: {
    example: 'Independent learners rely on active recall rather than passive reading.',
    translation: '自主学习者依靠主动回忆，而非被动刷页。'
  },
  replace: {
    example: 'Electric buses are beginning to replace older diesel vehicles.',
    translation: '电动公交车正逐步取代老式柴油车辆。'
  },
  rise: {
    example: 'With daily practice, his reading scores are steadily on the rise.',
    translation: '通过每天练习，他的阅读分数稳步上升。'
  },
  rooster: {
    example: 'The rooster crowed at dawn, waking up the quiet mountain village.',
    translation: '公鸡在黎明啼鸣，唤醒了宁静的山村。'
  },
  rugby: {
    example: 'Playing rugby requires both speed and strong team spirit.',
    translation: '打英式橄榄球既需要速度，也需要默契的团队精神。'
  },
  scores: {
    example: 'Scores of students gathered outside the notice board to check results.',
    translation: '大批学生聚集在公告栏前查看成绩。'
  },
  seagull: {
    example: 'A white seagull glided effortlessly over the harbor waves.',
    translation: '一只白海鸥在海港波浪上空轻盈滑翔。'
  },
  seaman: {
    example: 'The experienced seaman read the changing clouds before the storm.',
    translation: '经验丰富的老水手在暴风雨前就看出了云象变化。'
  },
  send: {
    example: 'Please send out the invitation emails before five o’clock.',
    translation: '请在五点前发出邀请邮件。'
  },
  separate: {
    example: 'Keep raw meat separate from fresh vegetables in the kitchen.',
    translation: '在厨房要把生肉和新鲜蔬菜分开放。'
  },
  seventy: {
    example: 'More than seventy paintings by local teenagers are on show this month.',
    translation: '本月有七十多幅本地青少年画作展出。'
  },
  sex: {
    example: 'The survey sorted medical data by age group and sex.',
    translation: '这项调查按年龄段和性别对医疗数据进行了分类。'
  },
  shall: {
    example: 'Shall we meet at the school gate at seven tomorrow morning?',
    translation: '我们明天早上七点在校门口碰头好吗？'
  },
  shine: {
    example: 'Warm sunlight began to shine through the tall pine trees.',
    translation: '温暖的阳光开始穿透高大的松树林洒下来。'
  },
  should: {
    example: 'You should review newly learned words within twenty-four hours.',
    translation: '新学的单词最好在二十四小时内复习一遍。'
  },
  skillfully: {
    example: 'The craftsman skillfully carved a small boat out of an olive stone.',
    translation: '工匠巧手把一颗橄榄核雕成了小船。'
  },
  smile: {
    example: 'A friendly smile can instantly put a nervous speaker at ease.',
    translation: '一个友善的微笑能立刻让紧张的演讲者放松下来。'
  },
  sneeze: {
    example: 'Cold dust in the attic made him sneeze twice in a row.',
    translation: '阁楼里的灰尘让他一连打了两个喷嚏。'
  },
  softball: {
    example: 'The girls’ softball team won three matches in a row this term.',
    translation: '女子垒球队这学期连赢了三场比赛。'
  },
  souvenirs: {
    example: 'We bought hand-painted postcards as souvenirs for our friends.',
    translation: '我们买了手绘明信片作为纪念品送给朋友。'
  },
  spit: {
    example: 'Remember not to spit on the street; keep public spaces clean.',
    translation: '切勿在街上随地吐痰，保持公共环境整洁。'
  },
  spy: {
    example: 'In the novel, the hero discovered a secret spy hiding in the palace.',
    translation: '在小说里，主角发现宫廷中潜伏着一名秘密间谍。'
  },
  squirrel: {
    example: 'A red squirrel stored walnuts in the hollow oak tree for winter.',
    translation: '一只红松鼠把核桃藏进空心橡树洞里过冬。'
  },
  stainless: {
    example: 'Stainless steel water bottles are durable and easy to wash.',
    translation: '不锈钢水杯结实耐用，又好清洗。'
  },
  stare: {
    example: 'It is impolite to stare at strangers on the crowded train.',
    translation: '在拥挤列车上盯着陌生人看是不礼貌的。'
  },
  statistics: {
    example: 'Official statistics show that more students now read e-books regularly.',
    translation: '官方统计显示，如今越来越多学生经常阅读电子书。'
  },
  story: {
    example: 'Grandmother told us a heartwarming story about her childhood village.',
    translation: '奶奶给我们讲了一个她童年乡村的暖心故事。'
  },
  strawberry: {
    example: 'Fresh strawberry jam tastes wonderful on warm toast.',
    translation: '新鲜草莓酱涂在温热吐司上非常美味。'
  },
  strike: {
    example: 'Transport workers threatened to go on strike over working hours.',
    translation: '交通工人因工时问题提出罢工警告。'
  },
  struggle: {
    example: 'Many athletes struggle for years before standing on the Olympic podium.',
    translation: '许多运动员拼搏数年才能站上奥运领奖台。'
  },
  study: {
    example: 'Our geography group completed a case study on urban wetlands.',
    translation: '我们地理小组完成了一项城市湿地案例研究。'
  },
  subscribe: {
    example: 'Thousands of readers subscribe to the weekly science newsletter.',
    translation: '数千名读者订阅了这份每周科学通讯。'
  },
  subtraction: {
    example: 'Young children learn addition before moving on to subtraction.',
    translation: '小学生先学加法，再继续学减法。'
  },
  supply: {
    example: 'Solar panels keep a steady power supply for the mountain weather station.',
    translation: '太阳能板为高山气象站保持稳定的电力供应。'
  },
  sweep: {
    example: 'Students take turns to sweep the classroom floor every afternoon.',
    translation: '同学们每天下午轮流清扫教室地面。'
  },
  swiss: {
    example: 'Swiss watches are known worldwide for fine mechanical precision.',
    translation: '瑞士手表以精密机械工艺闻名世界。'
  },
  sword: {
    example: 'Artificial intelligence can be a double-edged sword if misused.',
    translation: '人工智能若使用不当可能成为一把双刃剑。'
  },
  tank: {
    example: 'Fill the fish tank with clean water before moving the goldfish in.',
    translation: '把金鱼放进去前，先往鱼缸加满干净的水。'
  },
  teach: {
    example: 'Good teachers teach students how to think rather than what to memorize.',
    translation: '好老师教学生如何思考，而不只是背什么。'
  },
  tease: {
    example: 'Real friends encourage one another instead of teasing someone for mistakes.',
    translation: '真正的朋友互相鼓励，而不是因为犯错取笑别人。'
  },
  teenager: {
    example: 'Every teenager needs enough rest to stay focused in morning classes.',
    translation: '每个青少年都需要充足睡眠才能在早课保持专注。'
  },
  temple: {
    example: 'The Temple of Heaven in Beijing draws visitors from across the globe.',
    translation: '北京天坛吸引着世界各地的游客。'
  },
  tendency: {
    example: 'There is a growing tendency among youth to choose green travel.',
    translation: '年轻人选择绿色出行的趋势越来越明显。'
  },
  terrify: {
    example: 'Sudden thunder did not terrify the brave little puppy.',
    translation: '突如其来的雷声并没有吓坏那只勇敢的小狗。'
  },
  thief: {
    example: 'Security cameras helped police catch the bike thief quickly.',
    translation: '监控摄像头帮助警方很快抓住了偷车贼。'
  },
  thirty: {
    example: 'She finished reading all thirty English essays before dinner.',
    translation: '她在晚饭前读完了全部三十篇英语作文。'
  },
  thunderstorm: {
    example: 'Our outdoor sports match was delayed by a sudden summer thunderstorm.',
    translation: '一场突如其来的夏季雷暴雨推迟了我们的户外比赛。'
  },
  tibet: {
    example: 'The Qinghai-Tibet Plateau is often called the roof of the world.',
    translation: '青藏高原常被称为“世界屋脊”。'
  },
  tibetan: {
    example: 'Tibetan antelopes migrate across high mountain plains each summer.',
    translation: '藏羚羊每年夏天都会迁徙穿越高原草甸。'
  },
  tire: {
    example: 'Never tire of practicing the basics; mastery comes from steady habits.',
    translation: '不要厌倦基础练习，精通源于日积月累的习惯。'
  },
  tooth: {
    example: 'Brush every tooth thoroughly before going to bed at night.',
    translation: '晚上睡前要把每颗牙齿刷干净。'
  },
  tortoise: {
    example: 'In the famous fable, the slow tortoise beat the careless hare.',
    translation: '在著名的寓言故事里，稳步前行的乌龟赢了粗心的兔子。'
  },
  toward: {
    example: 'Small daily improvements move you steadily toward your goal.',
    translation: '每天微小进步会稳步推着你靠近目标。'
  },
  traveler: {
    example: 'The weary traveler rested beside a quiet mountain spring.',
    translation: '疲惫的旅人在宁静的山泉边歇脚。'
  },
  undertake: {
    example: 'She agreed to undertake the design of our class yearbook.',
    translation: '她答应承担班级纪念册的设计工作。'
  },
  university: {
    example: 'Beijing Normal University trains thousands of dedicated teachers.',
    translation: '北京师范大学培养了成千上万优秀的教师。'
  },
  violate: {
    example: 'Factories that violate environmental laws face heavy fines.',
    translation: '违反环保法规的工厂将面临严厉罚款。'
  },
  violence: {
    example: 'Schools and communities work together to prevent campus violence.',
    translation: '学校和社区携手共同预防校园暴力。'
  },
  violin: {
    example: 'She has practiced the violin for half an hour every evening.',
    translation: '她每天晚上都坚持拉半小时小提琴。'
  },
  waiter: {
    example: 'The friendly waiter recommended today’s fresh vegetable soup.',
    translation: '热情的服务员推荐了今天的新鲜蔬菜汤。'
  },
  waitress: {
    example: 'The waitress brought two glasses of iced lemon water promptly.',
    translation: '女服务员迅速端来两杯冰柠檬水。'
  },
  warehouse: {
    example: 'Books are sorted in a central warehouse before shipping to schools.',
    translation: '图书先在总仓库分拣，然后再发往各所学校。'
  },
  web: {
    example: 'Check the official web site for the updated admission timetable.',
    translation: '请查看官方网站了解更新后的招生时间表。'
  },
  weep: {
    example: 'The touching film made many people in the audience weep quietly.',
    translation: '那部感人的电影让许多观众悄悄落泪。'
  },
  westwards: {
    example: 'Ancient caravans traveled westwards along the Silk Road.',
    translation: '古代商队沿着丝绸之路向西行进。'
  },
  whatever: {
    example: 'Choose whatever topic interests you most for the speech contest.',
    translation: '选任何你最感兴趣的主题参加演讲比赛吧。'
  },
  which: {
    example: 'Which one of these two study plans works better for your schedule?',
    translation: '这两份学习计划哪一份更适合你的日程？'
  },
  whichever: {
    example: 'Take whichever seat is closest to the window.',
    translation: '挑靠窗最近的那个座位坐吧。'
  },
  willingly: {
    example: 'Older students willingly shared their study notes with freshmen.',
    translation: '高年级同学很乐意和新生分享学习笔记。'
  },
  willingness: {
    example: 'Her willingness to listen patiently makes her a great team leader.',
    translation: '她愿意耐心倾听的品质让她成为优秀的团队队长。'
  },
  windbreaker: {
    example: 'Bring a light windbreaker in case it turns chilly by the sea.',
    translation: '带件轻便防风外套，以防海边起风变凉。'
  },
  wolf: {
    example: 'In the snowy forest, a lone wolf howled toward the moon.',
    translation: '在皑皑雪林里，一匹孤狼对着明月嚎叫。'
  },
  works: {
    example: 'Modern irrigation works protect crops during dry summer months.',
    translation: '现代灌溉工程在干旱夏季保护农作物生长。'
  },
  write: {
    example: 'Write down new phrases in context so you remember how to use them.',
    translation: '把新词组连同语境记下来，这样才记得怎么用。'
  },
  yoghurt: {
    example: 'She mixed fresh berries into a cup of plain yoghurt for breakfast.',
    translation: '她把新鲜浆果拌进原味酸奶当早餐。'
  },
  zoom: {
    example: 'Zoom in on the map to read the tiny street names clearly.',
    translation: '放大地图就能看清小街道的名称了。'
  }
};
