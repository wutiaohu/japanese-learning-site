// 文章解析（2027-01-01）：阅读馆全部文章 + 课程课内阅读文末折叠区。
// 主旨与文化注逐篇本站原创编写；重点语法按句型特征从文中定位原句，
// 可跳转语法库对应课；难句拆解取文中较长句按助词/标点分块对照翻译。
import type { ContentLine } from "./contentBatch";

export interface ArticleNote { gist: string; culture?: string }

// key：阅读馆 id（r1–r48）或课程课次 course1–course25
export const ARTICLE_NOTES: Record<string, ArticleNote> = {
  r1: { gist: "清晨公园里遇见小狗、吃早饭的短短一幕，写日常的明亮心情。", culture: "日本公园清晨常有遛狗和做广播体操的人，是社区生活的缩影。" },
  r2: { gist: "介绍自己小而明亮的房间：床、桌子、书和窗边的花。", culture: "日本租房多按「畳」计面积，房间虽小但收纳讲究。" },
  r3: { gist: "在图书馆学习、吃饭、和朋友一起努力的一天。", culture: "日本公共图书馆免费开放，学习区（自習室）很受学生欢迎。" },
  r4: { gist: "车站旁小面包店店主每天四点做面包，一句「頑張って」温暖人心。", culture: "日本街头小店常和熟客互相记名问候，人情味浓。" },
  r5: { gist: "新闻式短文：周末天气与公园祭典的时间、摊位。", culture: "祭り（祭典）是日本社区重要活动，食物摊位叫「屋台」。" },
  r6: { gist: "周刊式短文：市图书馆新书、休息日与借书规则。", culture: "日本图书馆借书一般免费，逾期不罚款但会影响下次借阅。" },
  r7: { gist: "采访留学生王同学：学习难但开心，每天背单词、周末看电影。" },
  r8: { gist: "采访面包店店主：十年老店、豆沙面包最受欢迎、客人的笑容最开心。", culture: "あんパン（豆沙面包）是日本经典面包，明治时代就有了。" },
  r9: { gist: "科普短文：身体需要水，晨起和运动后记得喝水。", culture: "日本夏天常提醒「水分補給」，便利店到处有卖水和运动饮料。" },
  r10: { gist: "科普：月亮反射太阳光、绕地球转，所以形状变化，圆月叫满月。", culture: "日本秋天有「お月見」赏月习俗，吃月见团子。" },
  r11: { gist: "小故事：丢了钥匙，在学校接待处找回。", culture: "日本失物招领很完善，车站和学校都有专门窗口。" },
  r12: { gist: "生活短文：做一顿有米饭、味噌汤、鸡蛋和沙拉的早饭。", culture: "日式早餐常见「ご飯＋みそ汁＋焼き魚/卵」，味噌汤是灵魂。" },
  r13: { gist: "清晨七点车站前人来人往，和朋友见面开启一天。", culture: "日本通勤高峰在早上七八点，车站前最热闹。" },
  r14: { gist: "买了新蓝伞，下雨天带出门被朋友夸漂亮。", culture: "日本便利店的透明伞便宜好用，下雨天满街都是。" },
  r15: { gist: "海边小镇的一天：渔民、市场、游泳、夕阳与海声。", culture: "日本渔港小镇的清晨市场（朝市）鱼最新鲜。" },
  r16: { gist: "山里小学校四季：樱花、游泳、红叶、玩雪，午饭一起吃。", culture: "日本学校午餐（給食）全班一起吃，学生轮流分饭。" },
  r17: { gist: "新闻式短文：公园春祭与赏花，雨天改期。", culture: "お花見（赏樱）是春天大事，人们在樱花树下聚餐。" },
  r18: { gist: "周刊式短文：车站旁新图书馆开馆，有儿童室和学习室。", culture: "日本新建图书馆常成社区地标，兼作活动空间。" },
  r19: { gist: "采访田中老师：教日语开心，学生进步最欣慰，休息日去山里拍照。" },
  r20: { gist: "科普：睡好觉身体有精神，睡前少看手机，早上晒太阳。" },
  r21: { gist: "科普：星星自己发光但太远所以显小，月亮绕地球转。", culture: "日本七夕有看星星、写愿望挂竹枝的习俗。" },
  r22: { gist: "小故事：春天院子里小鸟唱歌、喝水、飞向天空。" },
  r23: { gist: "小故事：忘带作业，老师让明天带来，下次注意。", culture: "日本学生忘带东西常说「忘れました」，诚实说明很重要。" },
  r24: { gist: "生活短文：购物先写清单、只买需要的、早上市场买菜。", culture: "日本超市傍晚常有折扣贴纸，精打细算的人会等一等。" },
  r25: { gist: "搬家那天朋友田中来帮忙，傍晚搬完，新房间离车站近，晚饭答谢。", culture: "日本搬家常请朋友帮忙，事后请吃饭答谢；新住处离车站近是重要条件。" },
  r26: { gist: "在便利店打工：起初紧张，记住商品位置、学会应对客人，体会到工作的责任。", culture: "便利店打工是日本学生最常见的兼职，敬语和收银操作都要培训。" },
  r27: { gist: "新闻式短文：市祭典期间交通管制，建议乘公共交通前往。", culture: "日本祭典期间常封路设步行者天国，屋台摊位沿街排开。" },
  r28: { gist: "周刊式短文：新图书馆的座位预约、学习室与借书规则。", culture: "日本图书馆学习室常需预约，考试季一座难求。" },
  r29: { gist: "采访农家：清晨下田、不用农药种菜，客人的笑容是动力。", culture: "日本直销所（直売所）卖本地农户的菜，新鲜又便宜。" },
  r30: { gist: "科普：阳光被空气散射，蓝光散射最强，所以天空是蓝色的。", culture: "日本小学理科会做棱镜实验看光的分解。" },
  r31: { gist: "科普：睡眠不足影响记忆与健康，规律作息、睡前少看手机。", culture: "日本有「睡眠负债」一词，提醒长期睡不够的危害。" },
  r32: { gist: "故事：山田忘带伞，借了车站的爱心伞，晴天后归还并留感谢信。", culture: "日本车站和学校常有「置き傘」爱心伞，借用后归还。" },
  r33: { gist: "故事：小书店店主不关门，办读书会、荐书，慢慢聚起客人。", culture: "日本独立书店靠选书品味和活动与大型书店竞争。" },
  r34: { gist: "生活：记账、做饭、关灯等省钱小窍门，积少成多。", culture: "日本主妇的「家計簿」记账传统已有百年。" },
  r35: { gist: "生活：社区清扫活动，邻里一起打扫公园，结束后喝茶聊天。", culture: "日本社区自治会定期组织清扫，是邻里交往的重要场合。" },
  r36: { gist: "短篇：写信习惯慢慢消失，但手写信的心意无可替代。", culture: "日本新年贺年卡（年賀状）仍是重要习俗，邮局会设投递期限。" },
  r37: { gist: "长篇：居家办公普及，通勤减少但界限模糊，混合型成为新选择。", culture: "日本企业推行在宅勤務后，「ハイブリッドワーク」成流行词。" },
  r38: { gist: "新闻式短文：少子化致小学减少，废校改作社区交流设施。", culture: "日本废校再利用很常见，改成道之站、住宿或工坊。" },
  r39: { gist: "周刊式短文：食品浪费成问题，超市打折临期品、餐厅打包推广。", culture: "日本有专门法律推进减少食品ロス，商家标注「てまえどり」提醒先拿前排商品。" },
  r40: { gist: "访谈：传统工艺匠人在祖父工坊长大，继承者减少仍坚持手工。", culture: "日本传统工艺讲究「職人」精神，学徒制传承技艺。" },
  r41: { gist: "科普：AI 翻译精度飞跃，但文学翻译仍不及人类，未来是人机分工。", culture: "日本翻译市场大，机器翻译已用于新闻与说明书初译。" },
  r42: { gist: "科普：海洋塑料数百年才分解，需减量与回收，跨国合作不可或缺。", culture: "日本推行塑料袋收费，超市自带购物袋成习惯。" },
  r43: { gist: "故事：车站钟楼停摆，年轻匠人重做零件，钟声再响全镇鼓掌。", culture: "日本许多城镇以车站前钟楼或雕像为地标与集合点。" },
  r44: { gist: "故事：整理母亲遗物发现留信，读罢买母亲喜欢的花回家。", culture: "日本有「終活」整理生前物品与留言的习惯。" },
  r45: { gist: "生活：热岛效应下屋顶绿化与社区农园增加，绿化丰富生活。", culture: "东京等大城市有屋顶绿化补贴，市民农园需抽签。" },
  r46: { gist: "短篇：方言映照地方历史，年轻一代变淡，记录保护在进行。", culture: "关西弁等方言在综艺中很受欢迎，方言是身份认同的一部分。" },
  r47: { gist: "长篇：阅读培养想象力与共情，电子书普及但手机诱惑大，睡前十分钟养成习惯。", culture: "日本电车上读书的人多，文库本小开本便于携带。" },
  r48: { gist: "生活：祭典摊位用本地食材宣传地方，主办方呼吁环保容器。", culture: "夏祭屋台的炒面、刨冰是日本夏天的味道记忆。" },
  course1: { gist: "王同学自我介绍：来自上海、在大学学日语，老师和同学登场。" },
  course2: { gist: "介绍自己的黑包和里面的词典、笔记本，伞是老师的。" },
  course3: { gist: "介绍学校建筑：接待处、教室、图书馆、食堂各在哪层。" },
  course4: { gist: "王同学一天的时间表：起床、上课、午休、睡觉。" },
  course5: { gist: "下周去大阪旅行的计划：和朋友坐电车，周六出发周日晚回。" },
  course6: { gist: "周末安排：吃早饭、拍照、和朋友吃饭、买水果、听音乐。" },
  course7: { gist: "给妈妈准备生日礼物：花、衬衫和日语贺年卡。", culture: "日本送礼讲究包装，贺卡手写更显心意。" },
  course8: { gist: "介绍自己的城镇：小而热闹，樱花美、夏天山上凉。", culture: "日本人爱聊季节，城镇介绍常从四季说起。" },
  course9: { gist: "我的爱好是旅行和画画，汉字难、平假名易，每天学一点。" },
  course10: { gist: "学校附近有公园、便利店和咖啡馆，午休学生在公园。", culture: "日本便利店是学生午休买吃的、打印资料的好去处。" },
  course11: { gist: "介绍五口之家：哥哥工作、妹妹吃苹果，我来日本三个月只学日语。", culture: "日本数人用「人」，量词随事物变化。" },
  course12: { gist: "介绍日本四季：春樱、夏雨、秋枫、冬雪，我最喜欢秋天。", culture: "赏樱和赏枫是日本四季生活的重头戏。" },
  course13: { gist: "周末想去海边游泳、买新泳衣、吃好吃的鱼，累了在酒店休息。" },
  course14: { gist: "介绍小而明亮的房间和正在做的事：写作业、制定旅行计划。" },
  course15: { gist: "介绍田中老师：住大阪、教日语、研究经济，教室规矩明确。" },
  course16: { gist: "我的一天顺序：起床洗脸吃饭上学，回家写作业淋浴；朋友的外貌特征。" },
  course17: { gist: "为了健康要早睡，感冒吃药休息，不要弄丢健康保险证。", culture: "日本看病带健康保险证，自己只付三成。" },
  course18: { gist: "我的爱好是拍照，也会弹钢琴，睡前看照片写日记。" },
  course19: { gist: "从不会说日语到渐渐变好：背单词、聊天、看电影的努力过程。" },
  course20: { gist: "给朋友的简体信：学日语、穿和服、周末约去公园。", culture: "简体用于朋友家人，礼貌体用于老师和陌生人。" },
  course21: { gist: "我的梦想是当日语老师，老师的话和最近聊动画漫画。 " },
  course22: { gist: "我想住的房间：离车站近、厨房宽敞，将来想去巴黎。" },
  course23: { gist: "早上起床开窗的习惯变化，和按按钮出热水的机器。 " },
  course24: { gist: "搬家时朋友和妈妈的帮助，我做晚饭答谢，互助更开心。", culture: "授受表达分方向，说对方向感谢才传达到。" },
  course25: { gist: "初级学完后的打算：留学机会、每天背单词、查词典，感谢老师。" },
};

export interface GrammarHit {
  pattern: string;
  explain: string;
  /** 教材课次；0 表示 JLPT 语法库（level 标 N4/N3/N2） */
  lessonNo: number;
  level?: string;
  sentence: string;
}

// 重点语法识别规则：句型特征 → 讲解与语法库对应课
const GRAMMAR_RULES: { test: RegExp; pattern: string; explain: string; lessonNo: number; level?: string }[] = [
  { test: /ぐらい|どのくらい/, pattern: "〜ぐらい / どのくらい", explain: "表示大约的数量或时长；问时长用「どのくらい」。", lessonNo: 11 },
  { test: /[一二三四五六七八九十百千0-9]+(枚|台|回|人|時間|週間|か月)/, pattern: "量词（枚/台/回/人/時間）", explain: "薄而平用枚、机器用台、次数用回、人数用人、时长用時間。", lessonNo: 11 },
  { test: /だけ/, pattern: "名词だけ", explain: "表示只〜、仅仅〜。", lessonNo: 11 },
  { test: /どちらが|どちらも/, pattern: "AとBとどちらが〜", explain: "二选一比较用「どちらが」，两个都用「どちらも」。", lessonNo: 12 },
  { test: /(?<!ません)でした/, pattern: "名词・な形容詞の過去形", explain: "名词和な形容词过去式是「でした」。", lessonNo: 12 },
  { test: /が欲しい|欲しいです/, pattern: "名词が欲しいです", explain: "想要某物，对象用「が」。", lessonNo: 13 },
  { test: /へ[ぁ-んァ-ヶ一-鿿]+に(行きます|行きました|行く)/, pattern: "場所へ動詞に行きます", explain: "去某地做某事：場所へ＋ます形＋に行ききます。", lessonNo: 13 },
  { test: /どこか|何か/, pattern: "どこか / 何か", explain: "不确定的场所用どこか，不确定的事物用何か。", lessonNo: 13 },
  { test: /たいです|たいですが/, pattern: "動詞たいです", explain: "表示想做某事。", lessonNo: 13 },
  { test: /ましょうか/, pattern: "動詞ましょうか", explain: "主动提出帮忙：我来〜吧？", lessonNo: 14 },
  { test: /(?<!なく)てもいいです|(?<!なく)てもいいですか/, pattern: "動詞てもいいです", explain: "表示许可：可以做〜。", lessonNo: 15 },
  { test: /知っています|住んでいます|働いています|教えています/, pattern: "状態・職業の〜ています", explain: "状态、习惯、职业用「〜ています」。", lessonNo: 15 },
  { test: /てから/, pattern: "動詞てから", explain: "做完〜之后再做下一件事。", lessonNo: 16 },
  { test: /は[^、。]{1,8}が(長い|長くて|短い|短くて|大きい|大きくて|小さい|高い|高くて|明るい|暗い|悪い|悪くて)/, pattern: "AはBが形容詞です", explain: "描述人或物的特征：A 的 B 很〜。", lessonNo: 16 },
  { test: /どうやって/, pattern: "どうやって", explain: "问方法：怎么（做/去）？", lessonNo: 16 },
  { test: /ないでください/, pattern: "動詞ないでください", explain: "礼貌地请对方不要做某事。", lessonNo: 17 },
  { test: /なければなりません/, pattern: "動詞なければなりません", explain: "表示必须做某事。", lessonNo: 17 },
  { test: /なくてもいいです/, pattern: "動詞なくてもいいです", explain: "表示不必做某事。", lessonNo: 17 },
  { test: /までに/, pattern: "時間までに", explain: "在截止时间之前完成。", lessonNo: 17 },
  { test: /趣味は.+ことです/, pattern: "趣味は動詞辞書形ことです", explain: "说爱好是什么：趣味は〜ことです。", lessonNo: 18 },
  { test: /(る|う|く|ぐ|す|つ|ぬ|ぶ|む)前に/, pattern: "動詞辞書形前に", explain: "做某事之前：辞书形＋前に。", lessonNo: 18 },
  { test: /たことがあります|たこともあります/, pattern: "動詞たことがあります", explain: "表示曾经有过某种经历。", lessonNo: 19 },
  { test: /たり.+たり/, pattern: "動詞たり、動詞たりします", explain: "列举几个动作：又〜又〜。", lessonNo: 19 },
  { test: /くなります|くなりました|(?<!お世話に)なります|(?<!お世話に)なりました/, pattern: "〜くなります / 〜になります", explain: "表示变得〜：い形容词去い加く、名词/な形容词加に。", lessonNo: 19 },
  { test: /けど/, pattern: "普通形けど", explain: "口语转折：〜，但是〜。", lessonNo: 20 },
  { test: /だよ|だね|ているよ|行く？|元気？/, pattern: "普通形（簡体）", explain: "朋友家人间的随意说法，句尾常带よ/ね。", lessonNo: 20 },
  { test: /と思います|と思いました/, pattern: "普通形と思います", explain: "表达自己的想法：我觉得〜。", lessonNo: 21 },
  { test: /と言いました|と言っていました/, pattern: "「〜」と言いました", explain: "转述别人说的话。", lessonNo: 21 },
  { test: /でしょう/, pattern: "普通形でしょう", explain: "推测：大概〜吧。", lessonNo: 21 },
  { test: /について/, pattern: "名词について", explain: "表示关于〜。", lessonNo: 21 },
  { test: /(た|る|ない|ている)(本|人|店|部屋|写真|映画|ケーキ|町|教室|場所|時間|約束|予定)/, pattern: "普通形 + 名词（名詞修飾）", explain: "用句子修饰名词：買った本、住んでいる町。", lessonNo: 22 },
  { test: /(時間|約束|用事|予定)があります/, pattern: "動詞辞書形 + 時間・約束・予定", explain: "做某事的时间/约定/计划。", lessonNo: 22 },
  { test: /とき/, pattern: "〜とき", explain: "表示某个时候、情况下；辞书形+とき是做之前/路上，た形+とき是做完之后。", lessonNo: 23 },
  { test: /(押す|開ける|行く|渡る|曲がる|ある)と、/, pattern: "動詞辞書形と", explain: "一〜就〜，表示必然结果。", lessonNo: 23 },
  { test: /てくれます|てくれました|てくれて/, pattern: "動詞てくれます", explain: "别人为我做某事，带感谢。", lessonNo: 24 },
  { test: /てあげます|てあげました/, pattern: "動詞てあげます", explain: "为别人做某事。", lessonNo: 24 },
  { test: /てもらいます|てもらいました|てもらう/, pattern: "動詞てもらいます", explain: "请别人为我做某事。", lessonNo: 24 },
  { test: /もし.+たら/, pattern: "もし〜たら", explain: "万一〜的话，强调假定。", lessonNo: 25 },
  { test: /たら/, pattern: "動詞た形ら", explain: "假定：如果〜的话；也可表示做完之后。", lessonNo: 25 },
  { test: /ても、|くても/, pattern: "動詞ても", explain: "即使〜也〜，表示让步。", lessonNo: 25 },
  { test: /ではありません|じゃありません/, pattern: "〜ではありません", explain: "判断句的否定：A 不是 B。口语也说「じゃありません」。", lessonNo: 1 },
  { test: /から来ました/, pattern: "〜から来ました", explain: "表示来自某地，自我介绍常用。", lessonNo: 1 },
  { test: /誰の|何の/, pattern: "誰の〜 / 何の〜", explain: "问所属用「誰の」，问内容用「何の」。", lessonNo: 2 },
  { test: /いくらですか|いくらです/, pattern: "いくらですか", explain: "问价钱的说法。", lessonNo: 3 },
  { test: /何時|時半|時から|時まで/, pattern: "〜時 / 〜から〜まで", explain: "说时刻用「〜時」，时间范围用「〜から〜まで」。", lessonNo: 4 },
  { test: /へ行きます|へ行きました|へ帰ります/, pattern: "場所へ行きます", explain: "移动方向用助词「へ」。", lessonNo: 5 },
  { test: /で(行き|来|帰り)/, pattern: "交通手段で", explain: "交通工具作手段用「で」：電車で。", lessonNo: 5 },
  { test: /ませんか/, pattern: "動詞ませんか", explain: "委婉邀请：要不要一起〜？", lessonNo: 6 },
  { test: /ましょう/, pattern: "動詞ましょう", explain: "提议一起做某事：〜吧。", lessonNo: 6 },
  { test: /を(食べ|飲み|見|聞き|読み|書き|買い|撮り|し|勉強し)/, pattern: "名词を + 他動詞", explain: "宾语用助词「を」标记。", lessonNo: 6 },
  { test: /(?<!て)あげます|(?<!て)あげました/, pattern: "人に物をあげます", explain: "给某人某物，接受者用「に」。", lessonNo: 7 },
  { test: /もらいました|もらいます/, pattern: "人にもらいます", explain: "从某人那里得到东西。", lessonNo: 7 },
  { test: /もう|まだ/, pattern: "もう〜ました / まだです", explain: "「もう」已经做了，「まだです」还没做。", lessonNo: 7 },
  { test: /[いく]くて、|静かで、|便利で、|有名で、|ですが/, pattern: "形容詞の接続（〜くて / 〜で / 〜ですが）", explain: "い形容词去い加くて、な形容词加で连接两个形容；「ですが」表示转折。", lessonNo: 8 },
  { test: /あまり.*(ません|ない)/, pattern: "あまり〜ない", explain: "「あまり」后面接否定，表示不太〜。", lessonNo: 8 },
  { test: /が好き|が大好き/, pattern: "名词が好きです", explain: "喜欢的对象用「が」标记。", lessonNo: 9 },
  { test: /が上手|上手じゃ|上手に/, pattern: "名词が上手です", explain: "擅长某事用「上手です」，不擅长「下手です」。", lessonNo: 9 },
  { test: /ですから|ますから|から。/, pattern: "〜から", explain: "说明理由：因为〜。", lessonNo: 9 },
  { test: /があります|がありました/, pattern: "場所に名词があります", explain: "无生命物的存在用「あります」。", lessonNo: 10 },
  { test: /がいます|がいました/, pattern: "場所に名词がいます", explain: "人/动物的存在用「います」。", lessonNo: 10 },
  { test: /や.*など/, pattern: "名词や名词など", explain: "列举一部分：〜啦〜啦等等。", lessonNo: 10 },
  { test: /てください|ないでください/, pattern: "〜てください / 〜ないでください", explain: "礼貌请求做/不要做某事。", lessonNo: 14 },
  { test: /ています|ていました|ている|ていた/, pattern: "〜ています / 〜ている", explain: "表示正在进行或状态持续。", lessonNo: 15 },
  { test: /ことができます|ことができる/, pattern: "〜ことができます", explain: "表示能够做某事。", lessonNo: 18 },
  { test: /たいです|たい/, pattern: "動詞たいです", explain: "表示想做某事。", lessonNo: 13 },
  { test: /より|一番/, pattern: "比較（より / 一番）", explain: "「AはBより〜」比较，「一番」表示最。", lessonNo: 12 },
  { test: /かったです|かった/, pattern: "い形容詞の過去形", explain: "い形容词过去式去い加かった。", lessonNo: 12 },
  { test: /(て|で)から|ながら/, pattern: "て形の接続（〜てから / 〜ながら）", explain: "て形连接先后动作；「〜ながら」表示一边〜一边〜。", lessonNo: 14 },
  { test: /ましょうか|どうですか/, pattern: "〜はどうですか", explain: "问对方看法/怎么样。", lessonNo: 8 },
  { test: /階/, pattern: "〜階", explain: "楼层说法：一階・二階・三階，注意读音变化。", lessonNo: 3 },
  { test: /の(近く|隣|前|後ろ|横|上|下|間|そば)|の中に/, pattern: "位置词（〜の近く/隣/前/中/上/下）", explain: "名词 + の + 位置词表示方位。", lessonNo: 10 },
  { test: /ました|でした/, pattern: "過去形（〜ました / 〜でした）", explain: "过去发生的事用ました/でした。", lessonNo: 4 },
  { test: /てしま(いました|います|う|った)/, pattern: "〜てしまいます", explain: "表示动作完成，或带遗憾、惋惜的语气。", lessonNo: 0, level: "N4" },
  { test: /てお(きます|きました|く|いた)/, pattern: "〜ておきます", explain: "提前做好准备：事先〜好。", lessonNo: 0, level: "N4" },
  { test: /てみ(ます|ました|る|た)/, pattern: "〜てみます", explain: "试着做某事。", lessonNo: 0, level: "N4" },
  { test: /(て|で)(あげ|くれ|もらい)(ます|ました)/, pattern: "授受表現（〜てあげる/くれる/もらう）", explain: "为别人做/别人为我做/请别人做，方向要分清。", lessonNo: 0, level: "N4" },
  { test: /なければなりません|なければいけません|なきゃ/, pattern: "〜なければなりません", explain: "表示必须做某事。", lessonNo: 0, level: "N4" },
  { test: /てはいけません|てはだめ/, pattern: "〜てはいけません", explain: "表示禁止：不可以〜。", lessonNo: 0, level: "N4" },
  { test: /たことがあります/, pattern: "〜たことがあります", explain: "表示曾经有过某种经历。", lessonNo: 0, level: "N4" },
  { test: /たり.+たり/, pattern: "〜たり〜たりします", explain: "列举几个动作：又〜又〜。", lessonNo: 0, level: "N4" },
  { test: /なら、/, pattern: "条件（〜なら）", explain: "「なら」就〜而言、假设前提。", lessonNo: 0, level: "N4" },
  { test: /ても、|でも、/, pattern: "〜ても", explain: "即使〜也〜，表示逆接让步。", lessonNo: 0, level: "N4" },
  { test: /のに、|のに。/, pattern: "〜のに", explain: "明明〜却〜，带意外、不满或遗憾。", lessonNo: 0, level: "N3" },
  { test: /はずです|はずだ/, pattern: "〜はずです", explain: "按道理应该如此的推测。", lessonNo: 0, level: "N3" },
  { test: /によって|により/, pattern: "〜によって / 〜により", explain: "表示原因、手段或依据：由于〜、通过〜。", lessonNo: 0, level: "N3" },
  { test: /につれて/, pattern: "〜につれて", explain: "随着一方的变化，另一方也变化。", lessonNo: 0, level: "N3" },
  { test: /ために、|ために。|ための/, pattern: "〜ために", explain: "表示目的或原因：为了〜、因为〜。", lessonNo: 0, level: "N3" },
  { test: /ように、|ように。|ようになる|ようにする/, pattern: "〜ように", explain: "表示目的、状态变化或努力保持：以便〜、变得〜。", lessonNo: 0, level: "N3" },
  { test: /ことになりました|ことになります|ことになった/, pattern: "〜ことになります", explain: "表示事情被决定、结果变成〜。", lessonNo: 0, level: "N3" },
  { test: /そうです|そうだ|そうな/, pattern: "〜そうです", explain: "传闻（听说〜）或样态（看起来〜），看接续区分。", lessonNo: 0, level: "N3" },
  { test: /ようです|ようだ|ような/, pattern: "〜ようです", explain: "根据迹象推测：好像〜、似乎〜。", lessonNo: 0, level: "N3" },
  { test: /らしいです|らしい。|らしい、/, pattern: "〜らしい", explain: "传闻推测或典型特征：听说〜、像〜的样子。", lessonNo: 0, level: "N3" },
  { test: /べきです|べきだ|べきで/, pattern: "〜べきです", explain: "表示应该做某事的义务或建议。", lessonNo: 0, level: "N3" },
  { test: /場合/, pattern: "〜場合", explain: "表示某种情况下：〜的时候、万一〜。", lessonNo: 0, level: "N3" },
  { test: /うちに/, pattern: "〜うちに", explain: "趁着某种状态期间做某事。", lessonNo: 0, level: "N3" },
  { test: /ばかり/, pattern: "〜ばかり", explain: "表示净是、刚刚或程度：光〜、刚〜。", lessonNo: 0, level: "N3" },
  { test: /ほど/, pattern: "〜ほど", explain: "表示程度：到〜的程度、越〜越〜。", lessonNo: 0, level: "N3" },
  { test: /にもかかわらず/, pattern: "〜にもかかわらず", explain: "尽管〜却〜，书面逆接。", lessonNo: 0, level: "N2" },
  { test: /ものの/, pattern: "〜ものの", explain: "虽然〜但是〜，书面逆接。", lessonNo: 0, level: "N2" },
  { test: /に違いない/, pattern: "〜に違いない", explain: "确信的推测：一定是〜。", lessonNo: 0, level: "N2" },
  { test: /ざるを得ない|ざるをえない/, pattern: "〜ざるを得ない", explain: "不得不做某事。", lessonNo: 0, level: "N2" },
  { test: /わけにはいかない/, pattern: "〜わけにはいかない", explain: "出于情理不能做某事。", lessonNo: 0, level: "N2" },
  { test: /に伴って|にともなって/, pattern: "〜に伴って", explain: "伴随一方的变化，另一方也变化。", lessonNo: 0, level: "N2" },
  { test: /に基づいて|にもとづいて/, pattern: "〜に基づいて", explain: "以〜为依据、根据〜。", lessonNo: 0, level: "N2" },
  { test: /を通じて|を通して/, pattern: "〜を通じて", explain: "通过〜、在整个期间。", lessonNo: 0, level: "N2" },
  { test: /に関して|に関する/, pattern: "〜に関して", explain: "关于〜，书面说法。", lessonNo: 0, level: "N2" },
  { test: /一方で|一方、/, pattern: "一方で", explain: "另一方面，用于对照两种情况。", lessonNo: 0, level: "N2" },
  { test: /つつある|つつあります/, pattern: "〜つつある", explain: "正在逐渐〜，书面表达。", lessonNo: 0, level: "N2" },
  { test: /がち/, pattern: "〜がち", explain: "容易〜、往往〜，多带负面倾向。", lessonNo: 0, level: "N2" },
  { test: /かねない/, pattern: "〜かねない", explain: "有可能发生不好的事：说不定会〜。", lessonNo: 0, level: "N2" },
  { test: /だけでなく/, pattern: "〜だけでなく", explain: "不仅〜而且〜，表示追加。", lessonNo: 0, level: "N3" },
  { test: /欠かせない|が必要です|必要だ/, pattern: "欠かせない / 必要です", explain: "表示不可或缺、需要。", lessonNo: 0, level: "N3" },
  { test: /(れ|ら)れている|呼ばれ/, pattern: "受身形（〜れる / 〜られる）", explain: "被动表达：被〜、据说被称作〜。", lessonNo: 0, level: "N4" },
  { test: /と思います|と思いました/, pattern: "〜と思います", explain: "表达自己的想法：我觉得〜。", lessonNo: 0, level: "N4" },
  { test: /(る|た)前に|た後で|たあとで/, pattern: "〜前に / 〜た後で", explain: "表示动作的先后顺序。", lessonNo: 0, level: "N4" },
  { test: /とき、|ときは/, pattern: "〜とき", explain: "表示某个时候、情况下。", lessonNo: 0, level: "N4" },
  { test: /なければ|なければなりません/, pattern: "〜なければなりません", explain: "表示必须做某事。", lessonNo: 0, level: "N4" },
  { test: /で(写真を撮|音楽を聞|果物を買|勉強し|食べ|飲み|遊び|働き|買い物をし)/, pattern: "場所で + 動作", explain: "动作发生的场所用助词「で」：公園で写真を撮ります。", lessonNo: 6 },
  { test: /一緒に/, pattern: "一緒に", explain: "表示一起做某事，常和「人と」连用。", lessonNo: 6 },
  { test: /たくさん/, pattern: "たくさん", explain: "表示数量多：たくさんあります（有很多）。", lessonNo: 10 },
  { test: /は[^。]{1,12}です。/, pattern: "AはBです", explain: "判断句：A 是 B，「は」提示话题读 wa。", lessonNo: 1 },
  { test: /[いきしちにびみりえけせてねべめれ]ます。/, pattern: "動詞ます形", explain: "动词礼貌形，日常叙述常用。", lessonNo: 4 },
];

/** 把一行拆成单句（保留句末标点），原句只取真正包含该语法点的那一句。 */
function sentencesOf(jp: string): string[] {
  const parts = jp.match(/[^。！？]+[。！？]?/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  return parts.length ? parts : [jp];
}

export function grammarHitsOf(lines: ContentLine[], max = 5): GrammarHit[] {
  const hits: GrammarHit[] = [];
  const usedSentences = new Set<string>();
  const usedPatterns = new Set<string>();
  for (const rule of GRAMMAR_RULES) {
    if (usedPatterns.has(rule.pattern)) continue;
    let found: string | undefined;
    for (const line of lines) {
      found = sentencesOf(line.jp).find((sent) => rule.test.test(sent) && !usedSentences.has(sent));
      if (found) break;
    }
    // 原句必须真实包含该语法点（正则命中单句才算），且不与已选原句重复
    if (found && !usedSentences.has(found)) {
      usedSentences.add(found);
      usedPatterns.add(rule.pattern);
      hits.push({ pattern: rule.pattern, explain: rule.explain, lessonNo: rule.lessonNo, level: rule.level, sentence: found });
    }
    if (hits.length >= max) break;
  }
  return hits;
}

/** 难句拆解：取文中较长的 2–3 句，按标点/助词分块。 */
export function hardSentencesOf(lines: ContentLine[], max = 3): { jp: string; reading: string; zh: string; chunks: string[] }[] {
  return [...lines]
    .filter((l) => l.jp.length >= 12)
    .sort((a, b) => b.jp.length - a.jp.length)
    .slice(0, max)
    .map((l) => ({
      jp: l.jp, reading: l.reading, zh: l.zh,
      // 分块拼回必须等于原句（去掉句末句号）；「中国」等词内假名不切
      chunks: l.jp.replace(/。$/, "")
        .split(/(?<=[はがをにでへとも、])/)
        .filter(Boolean)
        .reduce<string[]>((acc, c) => {
          const prev = acc[acc.length - 1];
          if (prev && (prev.endsWith("中") && c.startsWith("国") || c.length === 1 && /[はがをにでへとも]/.test(c))) {
            acc[acc.length - 1] = prev + c;
          } else acc.push(c);
          return acc;
        }, []),
    }));
}
