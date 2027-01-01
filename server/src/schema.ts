import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// 单词复习状态（SRS）：level 0-5，dueDate 为本地日期 YYYY-MM-DD
export const cardState = sqliteTable("card_state", {
  wordId: text("word_id").primaryKey(),
  level: integer("level").notNull().default(0),
  dueDate: text("due_date").notNull(),
  correct: integer("correct").notNull().default(0),
  wrong: integer("wrong").notNull().default(0),
  favorite: integer("favorite").notNull().default(0),
  // 生词本标记；learnedDay 为首次学习日期（算今日新词量）；lastGrade 为最近一次自评
  inNewbook: integer("in_newbook").notNull().default(0),
  mastered: integer("mastered").notNull().default(0),
  // 拼写拼错次数（进错词本，但不影响 SRS 等级与到期日）
  spellWrong: integer("spell_wrong").notNull().default(0),
  // 答错次数：Review/其他场合自评模糊/忘记 + 听写标记写错 + 做题选错（进错词本）。
  // wrong 只是学习尝试计数（保留已学判断），不决定错词本；
  // 只有 Learn 新学自评模糊/忘记不算答错、只进生词本。
  answerWrong: integer("answer_wrong").notNull().default(0),
  // 单词本按加入日期分组：进生词本/收藏/错词本的日期（本地日期 YYYY-MM-DD）。
  // 旧数据没有日期为 null，列表里归到「更早」，不编造日期；移出时清空、再加入记新日期。
  newbookDay: text("newbook_day"),
  favoriteDay: text("favorite_day"),
  wrongDay: text("wrong_day"),
  // 从错词本批量移出只隐藏（出错次数保留），之后再答错重新进错词本并记新日期
  wrongCleared: integer("wrong_cleared").notNull().default(0),
  learnedDay: text("learned_day"),
  lastGrade: text("last_grade"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const lessonState = sqliteTable("lesson_state", {
  lessonId: text("lesson_id").primaryKey(),
  completedAt: text("completed_at").notNull(),
});

export const quizAttempts = sqliteTable("quiz_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mode: text("mode").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  day: text("day").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// 每日学习活动：day 为本地日期，count 为当日学习动作数（算连续天数）
export const activity = sqliteTable("activity", {
  day: text("day").primaryKey(),
  count: integer("count").notNull().default(0),
});

// 学习设置：每日新词量、当前词书等键值
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// 单词笔记：一个词一条
export const notes = sqliteTable("notes", {
  wordId: text("word_id").primaryKey(),
  text: text("text").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// 自定义单词本（默认生词本用 card_state.in_newbook，这里是用户新建的）
export const wordbooks = sqliteTable("wordbooks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const wordbookWords = sqliteTable("wordbook_words", {
  bookId: integer("book_id").notNull(),
  wordId: text("word_id").notNull(),
  // 收进这个自建单词本的日期（本地日期 YYYY-MM-DD）；旧收录为 null，归「更早」
  addedDay: text("added_day"),
});

// 纠错备注：用户对某个词条的纠错/举报记录，一个词一条，保存在本站
export const corrections = sqliteTable("corrections", {
  wordId: text("word_id").primaryKey(),
  text: text("text").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// 导出历史：每次导出 PDF 词表记一条，存导出顺序的词 id 以便再次下载同一份
export const exportHistory = sqliteTable("export_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bookName: text("book_name").notNull(),
  template: text("template").notNull(),
  shuffled: integer("shuffled").notNull().default(0),
  wordIds: text("word_ids").notNull(),
  pageCount: integer("page_count").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// 自制词书：用户导入 PDF/CSV/TXT/Excel 生成的词书，可设为当前计划
export const customBooks = sqliteTable("custom_books", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// 自制词书的词：id 为 cw<bookId>-<序号>，与 card_state.word_id 对应，进度照常记录。
// reuseId 非空表示与内置词库同词同读音，复用已有释义/例句与四段内置音频；
// 为空的新词读音用内置假名音频拼读，中文释义音频标记待生成。
export const customWords = sqliteTable("custom_words", {
  id: text("id").primaryKey(),
  bookId: integer("book_id").notNull(),
  sort: integer("sort").notNull().default(0),
  word: text("word").notNull(),
  reading: text("reading").notNull().default(""),
  zh: text("zh").notNull().default(""),
  pos: text("pos").notNull().default(""),
  exJp: text("ex_jp").notNull().default(""),
  exZh: text("ex_zh").notNull().default(""),
  unit: text("unit").notNull().default("自制词书"),
  reuseId: text("reuse_id"),
  // 外来语词源（如 engine、葡 pão），用户可编辑；空串表示没填，
  // 显示时按词形查内置词源表兜底，查不到就不显示
  origin: text("origin").notNull().default(""),
});

// 出错事件：每答错一次记一笔（Review/其他场合自评模糊/忘记、听写写错、
// 拼写拼错、做题选错），day 为本地日期，错词本按今天/一周/一月/全部统计就靠它。
// Learn 新学自评模糊/忘记不记事件（只进生词本）；改版十七的旧 review 事件
// 分不清 Learn/Review，已由迁移 0010 清除，之后 Review 自评重新记。
// 这张表上线之前的旧拼写出错没有事件，只有 card_state 上的总次数与
// 首次进错词本日期（wrong_day），不回填、不编造。
export const wrongEvents = sqliteTable("wrong_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  wordId: text("word_id").notNull(),
  day: text("day").notNull(),
  kind: text("kind").notNull(), // review 非Learn自评 / dictation 听写 / spelling 拼写 / quiz 做题
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// 句库：收藏的例句
export const sentenceFavs = sqliteTable("sentence_favs", {
  id: text("id").primaryKey(),
  wordId: text("word_id").notNull(),
  jp: text("jp").notNull(),
  zh: text("zh").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
