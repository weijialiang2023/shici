# 拾词词库质检报告（data/books）

- 扫描词书数：11
- 扫描总词条：16572
- **确定错误（导致 CI 失败）**：**0** 条
- **待人工核对（不阻断 CI）**：**4825** 条

> 原则：严禁编造例句与古文出处；「确定错误」需查证权威来源修正后方可合并，「待人工核对」需人工按教材/词典核定。

## 一、各词书质检汇总

| 文件 | 词书 | 总词数 | 确定错误 | 待人工核对 |
|---|---|---:|---:|---:|
| `data/books/cambridge_ielts.json` | cambridge_ielts | 1512 | 0 | 352 |
| `data/books/cambridge_pet.json` | cambridge_pet | 1500 | 0 | 299 |
| `data/books/cet4.json` | cet4 | 1162 | 0 | 219 |
| `data/books/cet6.json` | cet6 | 1228 | 0 | 274 |
| `data/books/curated.json` | curated | 120 | 0 | 40 |
| `data/books/gaokao.json` | gaokao | 3663 | 0 | 768 |
| `data/books/ielts.json` | ielts | 3426 | 0 | 1056 |
| `data/books/toefl.json` | toefl | 1081 | 0 | 242 |
| `data/books/wenyan.json` | wenyan | 1200 | 0 | 1216 |
| `data/books/zhongkao.json` | zhongkao | 1600 | 0 | 337 |
| `data/books/zhongkao_wenyan.json` | zhongkao_wenyan | 80 | 0 | 22 |

## 二、确定错误（需修复，触发 CI 失败）

无确定错误。

## 三、待人工核对（仅提示，不触发 CI 失败）

### 分类计数

- **疑似短语/残缺例句**（`fragment_example`）：3333 条
- **疑似模板例句**（`template_example`）：214 条
- **文言义项缺课内定本例句或出处**（`pending_sense_citation`）：263 条
- **拓展库译文为空**（`empty_extension_translation`）：996 条
- **文言例句未见简体目标字**（`wenyan_variant_or_missing_target`）：15 条
- **拓展库缺例句**（`missing_extension_example`）：4 条

### 重点待核对清单（共 496 条，展示前 200 条）

| 文件 | 词条 ID | 词头 | 类别 | 理由 |
|---|---|---|---|---|
| `data/books/cambridge_ielts.json` | `addict` | addict | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “drug addict”. |
| `data/books/cambridge_ielts.json` | `alone` | alone | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “let alone”. |
| `data/books/cambridge_ielts.json` | `as` | as | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “as well”. |
| `data/books/cambridge_ielts.json` | `assert` | assert | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “assert oneself”. |
| `data/books/cambridge_ielts.json` | `attend` | attend | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “attend a meeting”. |
| `data/books/cambridge_ielts.json` | `code` | code | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “code” in a sentence. |
| `data/books/cambridge_ielts.json` | `distraction` | distraction | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “distraction” in a sentence. |
| `data/books/cambridge_ielts.json` | `downtown` | downtown | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “downtown area”. |
| `data/books/cambridge_ielts.json` | `entrepreneur` | entrepreneur | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “entrepreneur spirit”. |
| `data/books/cambridge_ielts.json` | `epidemic` | epidemic | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “epidemic situation”. |
| `data/books/cambridge_ielts.json` | `extent` | extent | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “some extent”. |
| `data/books/cambridge_ielts.json` | `gown` | gown | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “wedding gown”. |
| `data/books/cambridge_ielts.json` | `implement` | implement | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “implement plan”. |
| `data/books/cambridge_ielts.json` | `incorporate` | incorporate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “incorporate with”. |
| `data/books/cambridge_ielts.json` | `interact` | interact | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “interact with”. |
| `data/books/cambridge_ielts.json` | `loan` | loan | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “on loan”. |
| `data/books/cambridge_ielts.json` | `lounge` | lounge | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “lobby lounge”. |
| `data/books/cambridge_ielts.json` | `minister` | minister | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “prime minister”. |
| `data/books/cambridge_ielts.json` | `most` | most | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “most important”. |
| `data/books/cambridge_ielts.json` | `multiply` | multiply | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “multiply by”. |
| `data/books/cambridge_ielts.json` | `out` | out | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “out of”. |
| `data/books/cambridge_ielts.json` | `plough` | plough | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “disc plough”. |
| `data/books/cambridge_ielts.json` | `random` | random | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “at random”. |
| `data/books/cambridge_ielts.json` | `spin` | spin | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “electron spin”. |
| `data/books/cambridge_ielts.json` | `spring` | spring | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “spring festival”. |
| `data/books/cambridge_ielts.json` | `steer` | steer | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “steer clear of”. |
| `data/books/cambridge_ielts.json` | `stimulus` | stimulus | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “economic stimulus”. |
| `data/books/cambridge_ielts.json` | `storage` | storage | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “data storage”. |
| `data/books/cambridge_ielts.json` | `sweater` | sweater | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “sweater” in a sentence. |
| `data/books/cambridge_ielts.json` | `take` | take | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “take some”. |
| `data/books/cambridge_ielts.json` | `via` | via | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “via” in a sentence. |
| `data/books/curated.json` | `wy_被` | 被 | 文言义项缺课内定本例句或出处 | 义项「覆盖」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_病` | 病 | 文言义项缺课内定本例句或出处 | 义项「严重的病」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_非` | 非 | 文言义项缺课内定本例句或出处 | 义项「责怪，非难」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_胡` | 胡 | 文言义项缺课内定本例句或出处 | 义项「胡须」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_患` | 患 | 文言义项缺课内定本例句或出处 | 义项「疾病」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_即` | 即 | 文言义项缺课内定本例句或出处 | 义项「靠近，接近」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_间` | 间 | 文言义项缺课内定本例句或出处 | 义项「间隙，空子」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_见` | 见 | 文言义项缺课内定本例句或出处 | 义项「看见」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_解` | 解 | 文言义项缺课内定本例句或出处 | 义项「解除，解围」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_举` | 举 | 文言义项缺课内定本例句或出处 | 义项「举起，抬起」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_类` | 类 | 文言义项缺课内定本例句或出处 | 义项「种类」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_弥` | 弥 | 文言义项缺课内定本例句或出处 | 义项「满，遍」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_内` | 内 | 文言义项缺课内定本例句或出处 | 义项「内心」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_奇` | 奇 | 文言义项缺课内定本例句或出处 | 义项「出人意料」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_迁` | 迁 | 文言义项缺课内定本例句或出处 | 义项「贬谪，放逐」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_去` | 去 | 文言义项缺课内定本例句或出处 | 义项「除去，去掉」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_却` | 却 | 文言义项缺课内定本例句或出处 | 义项「后退，退却」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_少` | 少 | 文言义项缺课内定本例句或出处 | 义项「数量少」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_涉` | 涉 | 文言义项缺课内定本例句或出处 | 义项「渡过，趟水」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_是` | 是 | 文言义项缺课内定本例句或出处 | 义项「表判断，是」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_书` | 书 | 文言义项缺课内定本例句或出处 | 义项「书写，记录」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_私` | 私 | 文言义项缺课内定本例句或出处 | 义项「私情，私利」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_汤` | 汤 | 文言义项缺课内定本例句或出处 | 义项「商汤」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_涕` | 涕 | 文言义项缺课内定本例句或出处 | 义项「鼻涕」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_王` | 王 | 文言义项缺课内定本例句或出处 | 义项「君主，帝王」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_王` | 王 | 文言义项缺课内定本例句或出处 | 义项「封王」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_望` | 望 | 文言义项缺课内定本例句或出处 | 义项「远看，眺望」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_望` | 望 | 文言义项缺课内定本例句或出处 | 义项「农历十五」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_恶` | 恶 | 文言义项缺课内定本例句或出处 | 义项「罪恶，坏事」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_微` | 微 | 文言义项缺课内定本例句或出处 | 义项「隐约，暗暗地」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_相` | 相 | 文言义项缺课内定本例句或出处 | 义项「观察，察看」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_幸` | 幸 | 文言义项缺课内定本例句或出处 | 义项「希望，期望」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_阳` | 阳 | 文言义项缺课内定本例句或出处 | 义项「表面上，假装」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_遗` | 遗 | 文言义项缺课内定本例句或出处 | 义项「丢失，遗漏」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_右` | 右 | 文言义项缺课内定本例句或出处 | 义项「帮助，辅助」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_造` | 造 | 文言义项缺课内定本例句或出处 | 义项「制造，建造」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_造` | 造 | 文言义项缺课内定本例句或出处 | 义项「成就，造成」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_知` | 知 | 文言义项缺课内定本例句或出处 | 义项「主持，管理」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_卒` | 卒 | 文言义项缺课内定本例句或出处 | 义项「士兵」尚缺课内定本例句或出处 |
| `data/books/curated.json` | `wy_左` | 左 | 文言义项缺课内定本例句或出处 | 义项「左边」尚缺课内定本例句或出处 |
| `data/books/ielts.json` | `accessory` | accessory | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “accessory equipment”. |
| `data/books/ielts.json` | `addict` | addict | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “drug addict”. |
| `data/books/ielts.json` | `afflict` | afflict | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “afflict” in a sentence. |
| `data/books/ielts.json` | `aggregate` | aggregate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “in the aggregate”. |
| `data/books/ielts.json` | `ally` | ally | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “ally with”. |
| `data/books/ielts.json` | `alone` | alone | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “let alone”. |
| `data/books/ielts.json` | `ambiguity` | ambiguity | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “ambiguity function”. |
| `data/books/ielts.json` | `amends` | amends | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “make amends”. |
| `data/books/ielts.json` | `amphibian` | amphibian | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “amphibian” in a sentence. |
| `data/books/ielts.json` | `amplify` | amplify | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “amplify” in a sentence. |
| `data/books/ielts.json` | `antagonism` | antagonism | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “antagonism” in a sentence. |
| `data/books/ielts.json` | `anthem` | anthem | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “national anthem”. |
| `data/books/ielts.json` | `appliance` | appliance | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “home appliance”. |
| `data/books/ielts.json` | `aptitude` | aptitude | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “aptitude test”. |
| `data/books/ielts.json` | `as` | as | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “as well”. |
| `data/books/ielts.json` | `aspire` | aspire | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “aspire after v.”. |
| `data/books/ielts.json` | `assert` | assert | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “assert oneself”. |
| `data/books/ielts.json` | `atlas` | atlas | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “atlas mountains”. |
| `data/books/ielts.json` | `attack` | attack | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “heart attack”. |
| `data/books/ielts.json` | `attend` | attend | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “attend a meeting”. |
| `data/books/ielts.json` | `aupair` | aupair | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “aupair” in a sentence. |
| `data/books/ielts.json` | `automation` | automation | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “industrial automation”. |
| `data/books/ielts.json` | `chic` | chic | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “chic” in a sentence. |
| `data/books/ielts.json` | `chiche` | chiche | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “chiche” in a sentence. |
| `data/books/ielts.json` | `closet` | closet | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “water closet”. |
| `data/books/ielts.json` | `code` | code | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “code” in a sentence. |
| `data/books/ielts.json` | `commuter` | commuter | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “commuter train”. |
| `data/books/ielts.json` | `competitive` | competitive | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “competitive advantage”. |
| `data/books/ielts.json` | `comprise` | comprise | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “be comprised of”. |
| `data/books/ielts.json` | `conservatory` | conservatory | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “conservatory of music”. |
| `data/books/ielts.json` | `consign` | consign | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “consign” in a sentence. |
| `data/books/ielts.json` | `contemplate` | contemplate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “contemplate” in a sentence. |
| `data/books/ielts.json` | `cooperate` | cooperate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “cooperate with”. |
| `data/books/ielts.json` | `creep` | creep | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “creep deformation”. |
| `data/books/ielts.json` | `cruise` | cruise | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “tom cruise”. |
| `data/books/ielts.json` | `culminate` | culminate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “culminate in”. |
| `data/books/ielts.json` | `dairy` | dairy | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “dairy industry”. |
| `data/books/ielts.json` | `deflate` | deflate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “deflate” in a sentence. |
| `data/books/ielts.json` | `degenerate` | degenerate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “degenerate” in a sentence. |
| `data/books/ielts.json` | `denomination` | denomination | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “denomination” in a sentence. |
| `data/books/ielts.json` | `depletion` | depletion | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “ozone depletion”. |
| `data/books/ielts.json` | `deplore` | deplore | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “deplore” in a sentence. |
| `data/books/ielts.json` | `destine` | destine | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “destine” in a sentence. |
| `data/books/ielts.json` | `dismay` | dismay | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “dismay” in a sentence. |
| `data/books/ielts.json` | `distraction` | distraction | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “distraction” in a sentence. |
| `data/books/ielts.json` | `dodge` | dodge | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “dodge” in a sentence. |
| `data/books/ielts.json` | `dole` | dole | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “dole out”. |
| `data/books/ielts.json` | `downtown` | downtown | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “downtown area”. |
| `data/books/ielts.json` | `doze` | doze | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “doze off”. |
| `data/books/ielts.json` | `drowse` | drowse | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “drowse” in a sentence. |
| `data/books/ielts.json` | `dwell` | dwell | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “dwell on”. |
| `data/books/ielts.json` | `dwindle` | dwindle | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “dwindle” in a sentence. |
| `data/books/ielts.json` | `eddy` | eddy | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “eddy current”. |
| `data/books/ielts.json` | `eke` | eke | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “eke out v.”. |
| `data/books/ielts.json` | `enthusiasm` | enthusiasm | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “enthusiasm for”. |
| `data/books/ielts.json` | `entrepreneur` | entrepreneur | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “entrepreneur spirit”. |
| `data/books/ielts.json` | `epidemic` | epidemic | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “epidemic situation”. |
| `data/books/ielts.json` | `escalate` | escalate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “escalate” in a sentence. |
| `data/books/ielts.json` | `exceedingly` | exceedingly | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “exceedingly” in a sentence. |
| `data/books/ielts.json` | `exemplify` | exemplify | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “exemplify” in a sentence. |
| `data/books/ielts.json` | `exhilarate` | exhilarate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “exhilarate” in a sentence. |
| `data/books/ielts.json` | `extent` | extent | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “some extent”. |
| `data/books/ielts.json` | `fabricate` | fabricate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “fabricate” in a sentence. |
| `data/books/ielts.json` | `fabulous` | fabulous | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “fabulous” in a sentence. |
| `data/books/ielts.json` | `fling` | fling | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “fling off”. |
| `data/books/ielts.json` | `flux` | flux | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “heat flux”. |
| `data/books/ielts.json` | `fortify` | fortify | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “fortify” in a sentence. |
| `data/books/ielts.json` | `fraction` | fraction | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “volume fraction”. |
| `data/books/ielts.json` | `gaol` | gaol | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “gaol” in a sentence. |
| `data/books/ielts.json` | `giggle` | giggle | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “giggle” in a sentence. |
| `data/books/ielts.json` | `global` | global | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “global economy”. |
| `data/books/ielts.json` | `gown` | gown | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “wedding gown”. |
| `data/books/ielts.json` | `graze` | graze | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “graze on”. |
| `data/books/ielts.json` | `groa` | groa | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “groa” in a sentence. |
| `data/books/ielts.json` | `hedge` | hedge | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “hedge fund”. |
| `data/books/ielts.json` | `hinge` | hinge | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “plastic hinge”. |
| `data/books/ielts.json` | `holocaust` | holocaust | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “holocaust” in a sentence. |
| `data/books/ielts.json` | `implement` | implement | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “implement plan”. |
| `data/books/ielts.json` | `impromptu` | impromptu | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “impromptu” in a sentence. |
| `data/books/ielts.json` | `incite` | incite | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “incite” in a sentence. |
| `data/books/ielts.json` | `incorporate` | incorporate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “incorporate with”. |
| `data/books/ielts.json` | `inept` | inept | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “inept” in a sentence. |
| `data/books/ielts.json` | `influx` | influx | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “water influx”. |
| `data/books/ielts.json` | `intensify` | intensify | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “intensify” in a sentence. |
| `data/books/ielts.json` | `interact` | interact | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “interact with”. |
| `data/books/ielts.json` | `lease` | lease | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “lease contract”. |
| `data/books/ielts.json` | `loan` | loan | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “on loan”. |
| `data/books/ielts.json` | `locality` | locality | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “locality” in a sentence. |
| `data/books/ielts.json` | `lounge` | lounge | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “lobby lounge”. |
| `data/books/ielts.json` | `mackintosh` | mackintosh | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “mackintosh” in a sentence. |
| `data/books/ielts.json` | `magnate` | magnate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “magnate” in a sentence. |
| `data/books/ielts.json` | `maneuver` | maneuver | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “maneuver” in a sentence. |
| `data/books/ielts.json` | `meddle` | meddle | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “meddle in”. |
| `data/books/ielts.json` | `melody` | melody | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “melody” in a sentence. |
| `data/books/ielts.json` | `millennium` | millennium | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “millennium development goals”. |
| `data/books/ielts.json` | `mimic` | mimic | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “mimic warfare”. |
| `data/books/ielts.json` | `mingle` | mingle | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “mingle with”. |
| `data/books/ielts.json` | `minister` | minister | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “prime minister”. |
| `data/books/ielts.json` | `mitigate` | mitigate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “mitigate” in a sentence. |
| `data/books/ielts.json` | `most` | most | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “most important”. |
| `data/books/ielts.json` | `multiply` | multiply | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “multiply by”. |
| `data/books/ielts.json` | `mutation` | mutation | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “gene mutation”. |
| `data/books/ielts.json` | `naught` | naught | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “come to naught”. |
| `data/books/ielts.json` | `nicety` | nicety | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “to a nicety”. |
| `data/books/ielts.json` | `notify` | notify | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “notify party”. |
| `data/books/ielts.json` | `numerate` | numerate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “numerate” in a sentence. |
| `data/books/ielts.json` | `obscure` | obscure | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “obscure glass”. |
| `data/books/ielts.json` | `observatory` | observatory | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “astronomical observatory”. |
| `data/books/ielts.json` | `obsess` | obsess | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “obsess” in a sentence. |
| `data/books/ielts.json` | `obsession` | obsession | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “obsession” in a sentence. |
| `data/books/ielts.json` | `occupy` | occupy | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “occupy in”. |
| `data/books/ielts.json` | `offend` | offend | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “offend against”. |
| `data/books/ielts.json` | `opportunity` | opportunity | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “seize the opportunity”. |
| `data/books/ielts.json` | `oriental` | oriental | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “oriental pearl”. |
| `data/books/ielts.json` | `orientate` | orientate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “orientate oneself”. |
| `data/books/ielts.json` | `oscillate` | oscillate | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “oscillate” in a sentence. |
| `data/books/ielts.json` | `out` | out | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “out of”. |
| `data/books/ielts.json` | `overrun` | overrun | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “overrun oneself”. |
| `data/books/ielts.json` | `patio` | patio | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “patio” in a sentence. |
| `data/books/ielts.json` | `percussion` | percussion | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “percussion instrument”. |
| `data/books/ielts.json` | `periodically` | periodically | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “periodically” in a sentence. |
| `data/books/ielts.json` | `perishable` | perishable | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “perishable goods”. |
| `data/books/ielts.json` | `perplexity` | perplexity | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “perplexity” in a sentence. |
| `data/books/ielts.json` | `perspire` | perspire | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “perspire” in a sentence. |
| `data/books/ielts.json` | `piracy` | piracy | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “software piracy”. |
| `data/books/ielts.json` | `plagiarize` | plagiarize | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “plagiarize” in a sentence. |
| `data/books/ielts.json` | `plough` | plough | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：In class, we practiced the expression “disc plough”. |
| `data/books/ielts.json` | `postscript` | postscript | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “postscript” in a sentence. |
| `data/books/ielts.json` | `presumably` | presumably | 疑似模板例句 | 例句为通用模板句，建议查证权威语料替换：Our teacher asked us to use “presumably” in a sentence. |

### 批量待补全/短语抽样（共 4329 条，展示前 80 条）

| 文件 | 词条 ID | 词头 | 类别 | 理由 |
|---|---|---|---|---|
| `data/books/cambridge_ielts.json` | `abnormal` | abnormal | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an abnormal level of cholesterol |
| `data/books/cambridge_ielts.json` | `abrupt` | abrupt | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an abrupt change of plan |
| `data/books/cambridge_ielts.json` | `accelerate` | accelerate | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：measures to accelerate the rate of economic growth |
| `data/books/cambridge_ielts.json` | `acid` | acid | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a juicy apple with a slightly acid flavour |
| `data/books/cambridge_ielts.json` | `acquisition` | acquisition | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the acquisition of language |
| `data/books/cambridge_ielts.json` | `acute` | acute | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：acute arthritis |
| `data/books/cambridge_ielts.json` | `affect` | affect | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the areas affected by the hurricane |
| `data/books/cambridge_ielts.json` | `agony` | agony | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the agony of arthritis |
| `data/books/cambridge_ielts.json` | `album` | album | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a photograph album |
| `data/books/cambridge_ielts.json` | `alleviate` | alleviate | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：measures to alleviate poverty |
| `data/books/cambridge_ielts.json` | `ambassador` | ambassador | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...the German ambassador to Poland. |
| `data/books/cambridge_ielts.json` | `ambulance` | ambulance | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the ambulance service |
| `data/books/cambridge_ielts.json` | `ample` | ample | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an ample bosom |
| `data/books/cambridge_ielts.json` | `anonymous` | anonymous | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the anonymous author of a collection of poems |
| `data/books/cambridge_ielts.json` | `arbitrary` | arbitrary | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an arbitrary decision |
| `data/books/cambridge_ielts.json` | `assault` | assault | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a case of robbery and assault |
| `data/books/cambridge_ielts.json` | `asset` | asset | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the value of a company’s assets |
| `data/books/cambridge_ielts.json` | `athlete` | athlete | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a professional athlete |
| `data/books/cambridge_ielts.json` | `attendant` | attendant | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a car park attendant |
| `data/books/cambridge_ielts.json` | `attractive` | attractive | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an attractive young woman |
| `data/books/cambridge_ielts.json` | `authentic` | authentic | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an authentic work by Picasso |
| `data/books/cambridge_ielts.json` | `authoritative` | authoritative | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the most authoritative work on English surnames |
| `data/books/cambridge_ielts.json` | `automatic` | automatic | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an automatic gearbox |
| `data/books/cambridge_ielts.json` | `auxiliary` | auxiliary | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an auxiliary nurse |
| `data/books/cambridge_ielts.json` | `aviation` | aviation | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...the aviation industry. |
| `data/books/cambridge_ielts.json` | `candidate` | candidate | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a presidential candidate |
| `data/books/cambridge_ielts.json` | `capital` | capital | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：Washington D.C., the capital of the United States |
| `data/books/cambridge_ielts.json` | `capsule` | capsule | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a space capsule orbiting the Earth |
| `data/books/cambridge_ielts.json` | `carrier` | carrier | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an international carrier |
| `data/books/cambridge_ielts.json` | `carrot` | carrot | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：grated carrots |
| `data/books/cambridge_ielts.json` | `cartoon` | cartoon | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：cartoon characters such as Donald Duck |
| `data/books/cambridge_ielts.json` | `carve` | carve | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：carved wooden chairs |
| `data/books/cambridge_ielts.json` | `cast` | cast | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the shade cast by low-hanging branches |
| `data/books/cambridge_ielts.json` | `catalogue` | catalogue | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an online catalogue |
| `data/books/cambridge_ielts.json` | `category` | category | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：people in the over-45 age category |
| `data/books/cambridge_ielts.json` | `cater` | cater | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...a full-service restaurant equipped to cater large events. |
| `data/books/cambridge_ielts.json` | `cathedral` | cathedral | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：St Paul’s Cathedral |
| `data/books/cambridge_ielts.json` | `cellar` | cellar | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a coal cellar |
| `data/books/cambridge_ielts.json` | `certificate` | certificate | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a degree certificate |
| `data/books/cambridge_ielts.json` | `champion` | champion | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the world heavyweight boxing champion |
| `data/books/cambridge_ielts.json` | `chant` | chant | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...a Gregorian chant. |
| `data/books/cambridge_ielts.json` | `chart` | chart | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a chart showing last year’s sales |
| `data/books/cambridge_ielts.json` | `chronic` | chronic | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：chronic heart disease |
| `data/books/cambridge_ielts.json` | `circuit` | circuit | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an electrical circuit |
| `data/books/cambridge_ielts.json` | `circus` | circus | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：Piccadilly Circus |
| `data/books/cambridge_ielts.json` | `classical` | classical | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the classical theory of relativity |
| `data/books/cambridge_ielts.json` | `client` | client | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a meeting with an important client |
| `data/books/cambridge_ielts.json` | `clinic` | clinic | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an appointment at an outpatient clinic |
| `data/books/cambridge_ielts.json` | `cognitive` | cognitive | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：cognitive psychology |
| `data/books/cambridge_ielts.json` | `comedy` | comedy | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a career in stand-up comedy |
| `data/books/cambridge_ielts.json` | `committee` | committee | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a committee meeting |
| `data/books/cambridge_ielts.json` | `compass` | compass | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a map and compass |
| `data/books/cambridge_ielts.json` | `compel` | compel | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...the introduction of legislation to compel cyclists to wear a helmet. |
| `data/books/cambridge_ielts.json` | `complex` | complex | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a complex system of highways |
| `data/books/cambridge_ielts.json` | `complicated` | complicated | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a complicated pattern |
| `data/books/cambridge_ielts.json` | `component` | component | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：companies that make electronic components for computer products |
| `data/books/cambridge_ielts.json` | `confidential` | confidential | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a confidential government report |
| `data/books/cambridge_ielts.json` | `conflict` | conflict | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：efforts to resolve the conflict |
| `data/books/cambridge_ielts.json` | `conform` | conform | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the pressure on schoolchildren to conform |
| `data/books/cambridge_ielts.json` | `conservation` | conservation | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：wildlife conservation |
| `data/books/cambridge_ielts.json` | `conservative` | conservative | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a very conservative attitude to education |
| `data/books/cambridge_ielts.json` | `consumption` | consumption | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：art intended for mass consumption |
| `data/books/cambridge_ielts.json` | `context` | context | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：The meaning of ‘mad’ depends on its context. mad |
| `data/books/cambridge_ielts.json` | `contrast` | contrast | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：an essay comparing and contrasting Verdi and Wagner and their operas |
| `data/books/cambridge_ielts.json` | `contribution` | contribution | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a campaign contribution |
| `data/books/cambridge_ielts.json` | `controversial` | controversial | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the controversial issue of welfare reform |
| `data/books/cambridge_ielts.json` | `controversy` | controversy | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a political controversy |
| `data/books/cambridge_ielts.json` | `conversion` | conversion | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：...the conversion of disused rail lines into cycle routes. |
| `data/books/cambridge_ielts.json` | `convert` | convert | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a 19th-century converted barn |
| `data/books/cambridge_ielts.json` | `convict` | convict | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a convicted murderer |
| `data/books/cambridge_ielts.json` | `corporate` | corporate | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：corporate responsibility |
| `data/books/cambridge_ielts.json` | `costume` | costume | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the film’s lavish costumes and spectacular sets |
| `data/books/cambridge_ielts.json` | `council` | council | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the council for civil liberties |
| `data/books/cambridge_ielts.json` | `coverage` | coverage | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：live coverage of the match |
| `data/books/cambridge_ielts.json` | `craft` | craft | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：traditional rural crafts |
| `data/books/cambridge_ielts.json` | `curb` | curb | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：measures to curb the spread of the virus |
| `data/books/cambridge_ielts.json` | `current` | current | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：the current President |
| `data/books/cambridge_ielts.json` | `cushion` | cushion | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：a velvet cushion |
| `data/books/cambridge_ielts.json` | `database` | database | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：customer details held on a database |
| `data/books/cambridge_ielts.json` | `deaf` | deaf | 疑似短语/残缺例句 | 英语例句偏短或疑似短语片段，待人工核对：communication between deaf and hearing people |
