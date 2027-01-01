// 日语学习网站：教材在客户端，服务端只存学习进度（单词 SRS / 课程 / 测验 / 每日活动）。
import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import * as schema from "./schema";

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");

// 艾宾浩斯遗忘曲线复习间隔（天）：自评「认识」后按等级拉长间隔
// 等级 1→1 天，2→2 天，3→4 天，4→7 天，5→15 天；满级再认识→30 天
const INTERVALS = [0, 1, 2, 4, 7, 15];
const MASTERED_INTERVAL = 30;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * 记一笔答错事件（错词本按今天/一周/一月统计的依据）。
 * 口径：只有 Learn 新学自评模糊/忘记不算答错（进生词本）；
 * Review/其他场合自评模糊/忘记、听写写错、拼写拼错、做题选错都算答错。
 */
async function logWrongEvent(
  ctx: Ctx, wordId: string, day: string,
  kind: "review" | "dictation" | "spelling" | "quiz",
) {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.wrongEvents).values({ wordId, day, kind });
}

/**
 * 记录一次听写写错 / 做题选错：计入错词本（answerWrong）并记带日期的出错事件，
 * 不影响 SRS 等级、到期日与生词本。wrong 同步 +1 只是保留「学过」的尝试计数，
 * 错词本归属只看 answerWrong + spellWrong。
 */
async function recordAnswerWrong(
  ctx: Ctx, wordId: string, today: string, kind: "dictation" | "quiz",
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const [existing] = await db.select().from(schema.cardState)
    .where(eq(schema.cardState.wordId, wordId));
  const answerWrong = (existing?.answerWrong ?? 0) + 1;
  // 首次真答错（或移出错词本后又答错）记进错词本日期；已在错词本里的保留原日期
  const entersWrongBook = !existing
    || (existing.answerWrong + existing.spellWrong === 0 || existing.wrongCleared === 1);
  if (existing) {
    await db.update(schema.cardState)
      .set({
        wrong: existing.wrong + 1,
        answerWrong,
        wrongDay: entersWrongBook ? today : (existing.wrongDay ?? null),
        wrongCleared: 0,
        updatedAt: new Date(),
      })
      .where(eq(schema.cardState.wordId, wordId));
  } else {
    await db.insert(schema.cardState).values({
      wordId, level: 0, dueDate: today, correct: 0, wrong: 1,
      favorite: 0, inNewbook: 0, wrongDay: today,
      mastered: 0, spellWrong: 0, answerWrong, learnedDay: null,
      lastGrade: null, updatedAt: new Date(),
    });
  }
  await logWrongEvent(ctx, wordId, today, kind);
  await logActivity(ctx, today);
  ctx.invalidateQueries();
  return answerWrong;
}

async function logActivity(ctx: Ctx, day: string) {
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.activity)
    .values({ day, count: 1 })
    .onConflictDoUpdate({
      target: schema.activity.day,
      set: { count: sql`${schema.activity.count} + 1` },
    });
}

const cardSchema = z.object({
  wordId: z.string(),
  level: z.number(),
  dueDate: z.string(),
  correct: z.number(),
  wrong: z.number(),
  favorite: z.boolean(),
  inNewbook: z.boolean(),
  mastered: z.boolean(),
  spellWrong: z.number(),
  // 答错次数（非 Learn 自评模糊/忘记 + 听写写错 + 做题选错）；
  // 错词本看 answerWrong + spellWrong，wrong 只作学习尝试计数
  answerWrong: z.number(),
  // 进生词本/收藏/错词本的日期；旧数据为 null（列表归「更早」）
  newbookDay: z.string().nullable(),
  favoriteDay: z.string().nullable(),
  wrongDay: z.string().nullable(),
  wrongCleared: z.boolean(),
  learnedDay: z.string().nullable(),
  lastGrade: z.string().nullable(),
  updatedAt: z.number(),
});

type CardRow = typeof schema.cardState.$inferSelect;
function toCard(c: CardRow) {
  return {
    wordId: c.wordId,
    level: c.level,
    dueDate: c.dueDate,
    correct: c.correct,
    wrong: c.wrong,
    favorite: c.favorite === 1,
    inNewbook: c.inNewbook === 1,
    mastered: c.mastered === 1,
    spellWrong: c.spellWrong ?? 0,
    answerWrong: c.answerWrong ?? 0,
    newbookDay: c.newbookDay ?? null,
    favoriteDay: c.favoriteDay ?? null,
    wrongDay: c.wrongDay ?? null,
    wrongCleared: c.wrongCleared === 1,
    learnedDay: c.learnedDay,
    lastGrade: c.lastGrade,
    updatedAt: c.updatedAt instanceof Date ? c.updatedAt.getTime() : Number(c.updatedAt ?? 0),
  };
}

// ---------- 自制词书单元 ----------
// 单元名直接存在每个词的 unit 字段上（按单元筛选/学习范围/刷词都读它）；
// 单元名单另存 settings（customUnits:<bookId>），这样刚建好、还没有词的空单元也不会丢。
// 「未分组」是保留名：旧数据里 unit 为「自制词书」或空的词都算未分组。
const UNGROUPED = "未分组";
const unitRawValues = (unit: string): string[] =>
  unit === UNGROUPED ? [UNGROUPED, "自制词书", ""] : [unit];

async function readSavedUnits(ctx: Ctx, bookId: number): Promise<string[]> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.settings)
    .where(eq(schema.settings.key, `customUnits:${bookId}`));
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === "string" && !!u.trim() && u !== UNGROUPED)
      : [];
  } catch { return []; }
}

async function writeSavedUnits(ctx: Ctx, bookId: number, units: string[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const clean = [...new Set(units.map((u) => u.trim()).filter((u) => u && u !== UNGROUPED))].slice(0, 200);
  const key = `customUnits:${bookId}`;
  const value = JSON.stringify(clean);
  await db.insert(schema.settings).values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
}

/** 词被分进某个单元时，确保单元名单里有它（空单元列表与词上的 unit 保持一致） */
async function ensureSavedUnit(ctx: Ctx, bookId: number, unit: string): Promise<void> {
  const name = unit.trim();
  if (!name || name === UNGROUPED || name === "自制词书") return;
  const units = await readSavedUnits(ctx, bookId);
  if (!units.includes(name)) await writeSavedUnits(ctx, bookId, [...units, name]);
}

export const Actions = {
  getState: defineAction({
    description: "读取全部学习进度：单词复习状态、已完成课程、测验历史与每日活动。",
    request: z.object({}),
    response: z.object({
      cards: z.array(cardSchema),
      lessonsDone: z.array(z.string()),
      quizzes: z.array(
        z.object({
          id: z.number(),
          mode: z.string(),
          score: z.number(),
          total: z.number(),
          day: z.string(),
        }),
      ),
      activity: z.array(z.object({ day: z.string(), count: z.number() })),
      // 答错事件按词按天汇总（错词本时间导航用）；旧拼写出错没有事件，靠卡上的总次数与 wrongDay
      wrongEvents: z.array(z.object({
        wordId: z.string(), day: z.string(), count: z.number(),
      })),
      settings: z.object({ dailyNew: z.number(), bookId: z.string() }),
      prefs: z.string(),
      lastWordId: z.string().nullable(),
      searchHistory: z.string(),
      durations: z.string(),
      notes: z.array(z.object({ wordId: z.string(), text: z.string() })),
      corrections: z.array(z.object({ wordId: z.string(), text: z.string() })),
      wordbooks: z.array(z.object({
        id: z.number(), name: z.string(), wordIds: z.array(z.string()),
        // wordId -> 收进该自建单词本的日期（旧收录为 null，列表归「更早」）
        addedDays: z.record(z.string(), z.string().nullable()),
      })),
      sentenceFavs: z.array(z.object({ id: z.string(), wordId: z.string(), jp: z.string(), zh: z.string() })),
      customBooks: z.array(z.object({
        id: z.number(), name: z.string(),
        words: z.array(z.object({
          id: z.string(), word: z.string(), reading: z.string(), zh: z.string(),
          pos: z.string(), exJp: z.string(), exZh: z.string(), unit: z.string(),
          reuseId: z.string().nullable(), origin: z.string(),
        })),
      })),
      // 自制词书的单元名单（bookId -> 单元名列表，含还没有词的空单元，顺序即创建顺序）
      customUnits: z.record(z.string(), z.array(z.string())),
      exports: z.array(z.object({
        id: z.number(), bookName: z.string(), template: z.string(),
        shuffled: z.boolean(), wordIds: z.array(z.string()),
        pageCount: z.number(), createdAt: z.number(),
      })),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const cards = await db.select().from(schema.cardState);
      const lessons = await db.select().from(schema.lessonState);
      const quizzes = await db
        .select()
        .from(schema.quizAttempts)
        .orderBy(desc(schema.quizAttempts.id))
        .limit(50);
      const acts = await db.select().from(schema.activity).orderBy(desc(schema.activity.day)).limit(120);
      const wrongEventRows = await db
        .select({
          wordId: schema.wrongEvents.wordId,
          day: schema.wrongEvents.day,
          count: sql<number>`count(*)`,
        })
        .from(schema.wrongEvents)
        .groupBy(schema.wrongEvents.wordId, schema.wrongEvents.day);
      const settingRows = await db.select().from(schema.settings);
      const settingMap = new Map(settingRows.map((r) => [r.key, r.value]));
      const dailyNewRaw = Number(settingMap.get("dailyNew") ?? "10");
      const noteRows = await db.select().from(schema.notes);
      const correctionRows = await db.select().from(schema.corrections);
      const bookRows = await db.select().from(schema.wordbooks);
      const memberRows = await db.select().from(schema.wordbookWords);
      const favRows = await db.select().from(schema.sentenceFavs).orderBy(desc(schema.sentenceFavs.createdAt));
      const customBookRows = await db.select().from(schema.customBooks);
      const customWordRows = await db.select().from(schema.customWords)
        .orderBy(schema.customWords.bookId, schema.customWords.sort);
      const exportRows = await db.select().from(schema.exportHistory)
        .orderBy(desc(schema.exportHistory.id)).limit(50);
      return {
        settings: {
          dailyNew: Number.isFinite(dailyNewRaw) ? Math.min(200, Math.max(5, Math.round(dailyNewRaw / 5) * 5)) : 10,
          bookId: settingMap.get("bookId") ?? "minna1",
        },
        cards: cards.map(toCard),
        lessonsDone: lessons.map((l) => l.lessonId),
        quizzes: quizzes.map((q) => ({
          id: q.id,
          mode: q.mode,
          score: q.score,
          total: q.total,
          day: q.day,
        })),
        activity: acts.map((a) => ({ day: a.day, count: a.count })),
        wrongEvents: wrongEventRows.map((r) => ({
          wordId: r.wordId, day: r.day, count: Number(r.count),
        })),
        prefs: settingMap.get("prefs") ?? "",
        lastWordId: settingMap.get("lastWordId") ?? null,
        searchHistory: settingMap.get("searchHistory") ?? "",
        durations: settingMap.get("durations") ?? "",
        notes: noteRows.map((n) => ({ wordId: n.wordId, text: n.text })),
        corrections: correctionRows.map((n) => ({ wordId: n.wordId, text: n.text })),
        wordbooks: bookRows.map((b) => ({
          id: b.id,
          name: b.name,
          wordIds: memberRows.filter((m) => m.bookId === b.id).map((m) => m.wordId),
          addedDays: Object.fromEntries(
            memberRows.filter((m) => m.bookId === b.id).map((m) => [m.wordId, m.addedDay ?? null]),
          ),
        })),
        sentenceFavs: favRows.map((f) => ({ id: f.id, wordId: f.wordId, jp: f.jp, zh: f.zh })),
        customBooks: customBookRows.map((b) => ({
          id: b.id, name: b.name,
          words: customWordRows.filter((w) => w.bookId === b.id).map((w) => ({
            id: w.id, word: w.word, reading: w.reading, zh: w.zh, pos: w.pos,
            exJp: w.exJp, exZh: w.exZh, unit: w.unit, reuseId: w.reuseId,
            origin: w.origin,
          })),
        })),
        customUnits: Object.fromEntries(
          settingRows
            .filter((r) => r.key.startsWith("customUnits:"))
            .map((r) => {
              let units: string[] = [];
              try {
                const parsed = JSON.parse(r.value) as unknown;
                if (Array.isArray(parsed)) {
                  units = parsed.filter((u): u is string => typeof u === "string" && !!u.trim());
                }
              } catch { units = []; }
              return [r.key.slice("customUnits:".length), units];
            }),
        ),
        exports: exportRows.map((e) => {
          let wordIds: string[] = [];
          try { wordIds = JSON.parse(e.wordIds) as string[]; } catch { wordIds = []; }
          return {
            id: e.id, bookName: e.bookName, template: e.template,
            shuffled: e.shuffled === 1, wordIds,
            pageCount: e.pageCount, createdAt: e.createdAt.getTime(),
          };
        }),
      };
    },
  }),

  reviewCard: defineAction({
    description: "记录一次单词自评（认识/模糊/忘记）并按遗忘曲线安排复习；只有 Learn 新学模糊/忘记进生词本不算答错，Review/其他场合模糊/忘记算答错进错词本并记带日期出错事件。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      grade: z.enum(["known", "fuzzy", "forgot"]),
      // 自评场合：learn 新学 / review 复习 / custom 学习这组等其他场合
      source: z.enum(["learn", "review", "custom"]),
      today: daySchema,
    }),
    response: z.object({ card: cardSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.cardState)
        .where(eq(schema.cardState.wordId, args.wordId));
      const prevLevel = existing?.level ?? 0;
      const firstStudy = !existing || existing.correct + existing.wrong === 0;
      let level = prevLevel;
      let dueDate = args.today;
      if (args.grade === "known") {
        level = Math.min(5, prevLevel + 1);
        dueDate = addDays(
          args.today,
          prevLevel >= 5 ? MASTERED_INTERVAL : (INTERVALS[level] ?? 1),
        );
      } else if (args.grade === "fuzzy") {
        level = Math.max(0, prevLevel);
        dueDate = addDays(args.today, 1);
      } else {
        level = 0;
        dueDate = args.today;
      }
      // 口径：只有 Learn 新学模糊/忘记进生词本、不算答错；
      // Review/其他场合模糊/忘记算答错，进错词本并记带日期出错事件，
      // 不自动进生词本（已在生词本里的保留原状态）。
      const notKnown = args.grade !== "known";
      const countsWrong = notKnown && args.source !== "learn";
      const inNewbook =
        notKnown && args.source === "learn"
          ? 1
          : args.grade === "known" && level >= 3
            ? 0
            : (existing?.inNewbook ?? 0);
      // 首次答错（或从错词本移出后又答错）记进错词本日期；已在错词本里的保留原日期
      const entersWrongBook = countsWrong
        && ((existing?.answerWrong ?? 0) + (existing?.spellWrong ?? 0) === 0
          || existing?.wrongCleared === 1);
      const values = {
        wordId: args.wordId,
        level,
        dueDate,
        correct: (existing?.correct ?? 0) + (args.grade === "known" ? 1 : 0),
        // wrong 只作学习尝试计数（判断学过没有）；错词本看 answerWrong + spellWrong
        wrong: (existing?.wrong ?? 0) + (notKnown ? 1 : 0),
        favorite: existing?.favorite ?? 0,
        favoriteDay: existing?.favoriteDay ?? null,
        spellWrong: existing?.spellWrong ?? 0,
        answerWrong: (existing?.answerWrong ?? 0) + (countsWrong ? 1 : 0),
        mastered: args.grade === "forgot" ? 0 : (existing?.mastered ?? 0),
        inNewbook,
        // 新进生词本记今天；一直在里面的保留原日期（旧数据为 null 归「更早」）；移出清空
        newbookDay: inNewbook === 0
          ? null
          : existing?.inNewbook === 1
            ? (existing.newbookDay ?? null)
            : args.today,
        wrongDay: entersWrongBook ? args.today : (existing?.wrongDay ?? null),
        wrongCleared: entersWrongBook ? 0 : (existing?.wrongCleared ?? 0),
        learnedDay: existing?.learnedDay ?? (firstStudy ? args.today : null),
        lastGrade: args.grade,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.cardState)
        .values(values)
        .onConflictDoUpdate({ target: schema.cardState.wordId, set: values });
      // 非 Learn 自评模糊/忘记算一次答错，记带日期事件（错词本时间统计）
      if (countsWrong) await logWrongEvent(ctx, args.wordId, args.today, "review");
      await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { card: toCard(values as CardRow) };
    },
  }),

  completeQuickGroup: defineAction({
    description: "快速背词完成一组：组内没学过的词计入已学并加入复习队列（明天到期），已学过的词不动、不重复计数。",
    request: z.object({
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(30),
      today: daySchema,
    }),
    response: z.object({ learned: z.number(), total: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      let learned = 0;
      for (const wordId of ids) {
        const [existing] = await db
          .select()
          .from(schema.cardState)
          .where(eq(schema.cardState.wordId, wordId));
        // 已学过（或已标熟）的词保持原进度，不重复计数、不重置到期日
        if (existing && (existing.correct + existing.wrong > 0 || existing.mastered === 1)) continue;
        const values = {
          wordId,
          level: 1,
          dueDate: addDays(args.today, INTERVALS[1] ?? 1),
          correct: 1,
          wrong: existing?.wrong ?? 0,
          favorite: existing?.favorite ?? 0,
          favoriteDay: existing?.favoriteDay ?? null,
          spellWrong: existing?.spellWrong ?? 0,
          answerWrong: existing?.answerWrong ?? 0,
          mastered: 0,
          inNewbook: existing?.inNewbook ?? 0,
          newbookDay: existing?.newbookDay ?? null,
          wrongDay: existing?.wrongDay ?? null,
          wrongCleared: existing?.wrongCleared ?? 0,
          learnedDay: existing?.learnedDay ?? args.today,
          lastGrade: "known",
          updatedAt: new Date(),
        };
        await db
          .insert(schema.cardState)
          .values(values)
          .onConflictDoUpdate({ target: schema.cardState.wordId, set: values });
        learned += 1;
      }
      if (learned > 0) await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { learned, total: ids.length };
    },
  }),

  toggleNewbook: defineAction({
    description: "把单词加入或移出生词本。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      today: daySchema,
    }),
    response: z.object({ inNewbook: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.cardState)
        .where(eq(schema.cardState.wordId, args.wordId));
      const inNewbook = existing?.inNewbook === 1 ? 0 : 1;
      if (existing) {
        await db
          .update(schema.cardState)
          .set({ inNewbook, newbookDay: inNewbook === 1 ? args.today : null, updatedAt: new Date() })
          .where(eq(schema.cardState.wordId, args.wordId));
      } else {
        await db.insert(schema.cardState).values({
          wordId: args.wordId,
          level: 0,
          dueDate: args.today,
          correct: 0,
          wrong: 0,
          favorite: 0,
          inNewbook,
          newbookDay: args.today,
          learnedDay: null,
          lastGrade: null,
          updatedAt: new Date(),
        });
      }
      ctx.invalidateQueries();
      return { inNewbook: inNewbook === 1 };
    },
  }),

  updateSettings: defineAction({
    description: "保存学习设置：每日新词量与当前词书。",
    request: z.object({
      dailyNew: z.number().int().min(5).max(200).refine((n) => n % 5 === 0, "每日新词只能选 5 的倍数").optional(),
      bookId: z.string().min(1).max(32).optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows: { key: string; value: string }[] = [];
      if (args.dailyNew !== undefined) rows.push({ key: "dailyNew", value: String(args.dailyNew) });
      if (args.bookId !== undefined) rows.push({ key: "bookId", value: args.bookId });
      for (const row of rows) {
        await db
          .insert(schema.settings)
          .values(row)
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: row.value } });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "收藏或取消收藏一个单词。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      today: daySchema,
    }),
    response: z.object({ favorite: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.cardState)
        .where(eq(schema.cardState.wordId, args.wordId));
      const favorite = existing?.favorite === 1 ? 0 : 1;
      if (existing) {
        await db
          .update(schema.cardState)
          .set({ favorite, favoriteDay: favorite === 1 ? args.today : null, updatedAt: new Date() })
          .where(eq(schema.cardState.wordId, args.wordId));
      } else {
        await db.insert(schema.cardState).values({
          wordId: args.wordId,
          level: 0,
          dueDate: args.today,
          correct: 0,
          wrong: 0,
          favorite,
          favoriteDay: args.today,
          updatedAt: new Date(),
        });
      }
      ctx.invalidateQueries();
      return { favorite: favorite === 1 };
    },
  }),

  completeLesson: defineAction({
    description: "标记一节语法课为已完成。",
    request: z.object({
      lessonId: z.string().min(1).max(64),
      today: daySchema,
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.lessonState)
        .values({ lessonId: args.lessonId, completedAt: args.today })
        .onConflictDoNothing();
      await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordQuiz: defineAction({
    description: "记录一轮测验的成绩。",
    request: z.object({
      mode: z.enum(["mixed", "vocab", "grammar", "kanji", "spelling", "course", "reading", "listening", "section", "mock"]),
      score: z.number().int().min(0).max(100),
      total: z.number().int().min(1).max(100),
      today: daySchema,
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.quizAttempts).values({
        mode: args.mode,
        score: args.score,
        total: args.total,
        day: args.today,
      });
      await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  checkin: defineAction({
    description: "今日签到打卡。",
    request: z.object({ today: daySchema }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setSetting: defineAction({
    description: "保存一项学习设置（偏好/搜索历史等 JSON 字符串）。",
    request: z.object({
      key: z.enum(["prefs", "searchHistory"]),
      value: z.string().max(8000),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.settings).values({ key: args.key, value: args.value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: args.value } });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setLastWord: defineAction({
    description: "记录最近学到/复习到/听到的单词 id，词书列表据此高亮当前词。",
    request: z.object({ wordId: z.string().min(1).max(64) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.settings).values({ key: "lastWordId", value: args.wordId })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: args.wordId } });
      return { ok: true };
    },
  }),

  addDuration: defineAction({
    description: "累加某天的学习时长（秒）。",
    request: z.object({ today: daySchema, seconds: z.number().int().min(1).max(86400) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, "durations"));
      let map: Record<string, number> = {};
      try { map = row ? (JSON.parse(row.value) as Record<string, number>) : {}; } catch { map = {}; }
      map[args.today] = (map[args.today] ?? 0) + args.seconds;
      const value = JSON.stringify(map);
      await db.insert(schema.settings).values({ key: "durations", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  markMastered: defineAction({
    description: "把单词标为已熟练（或取消），标熟后不再进入复习队列。",
    request: z.object({ wordId: z.string().min(1).max(64), today: daySchema }),
    response: z.object({ mastered: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.cardState).where(eq(schema.cardState.wordId, args.wordId));
      const mastered = existing?.mastered === 1 ? 0 : 1;
      if (existing) {
        await db.update(schema.cardState).set({ mastered, updatedAt: new Date() }).where(eq(schema.cardState.wordId, args.wordId));
      } else {
        await db.insert(schema.cardState).values({ wordId: args.wordId, level: 5, dueDate: args.today, correct: 0, wrong: 0, favorite: 0, inNewbook: 0, mastered, learnedDay: args.today, lastGrade: "known", updatedAt: new Date() });
      }
      ctx.invalidateQueries();
      return { mastered: mastered === 1 };
    },
  }),

  saveNote: defineAction({
    description: "保存或清空一个单词的笔记。",
    request: z.object({ wordId: z.string().min(1).max(64), text: z.string().max(2000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!args.text.trim()) {
        await db.delete(schema.notes).where(eq(schema.notes.wordId, args.wordId));
      } else {
        await db.insert(schema.notes).values({ wordId: args.wordId, text: args.text.trim(), updatedAt: new Date() })
          .onConflictDoUpdate({ target: schema.notes.wordId, set: { text: args.text.trim(), updatedAt: new Date() } });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createWordbook: defineAction({
    description: "新建一个自定义单词本。",
    request: z.object({ name: z.string().trim().min(1).max(40) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.wordbooks).values({ name: args.name }).returning({ id: schema.wordbooks.id });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  renameWordbook: defineAction({
    description: "给自定义单词本改名，收录的词和学习进度不变。",
    request: z.object({ bookId: z.number().int(), name: z.string().trim().min(1).max(40) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.update(schema.wordbooks).set({ name: args.name })
        .where(eq(schema.wordbooks.id, args.bookId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteWordbook: defineAction({
    description: "删除一个自定义单词本及其收录记录，单词本身和学习进度保留。",
    request: z.object({ bookId: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.wordbookWords).where(eq(schema.wordbookWords.bookId, args.bookId));
      await db.delete(schema.wordbooks).where(eq(schema.wordbooks.id, args.bookId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleBookWord: defineAction({
    description: "把单词加入或移出自定义单词本，加入时记录日期（列表按加入日期分组）。",
    request: z.object({
      bookId: z.number().int(),
      wordId: z.string().min(1).max(64),
      today: daySchema.optional(),
    }),
    response: z.object({ inBook: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.wordbookWords)
        .where(and(eq(schema.wordbookWords.bookId, args.bookId), eq(schema.wordbookWords.wordId, args.wordId)));
      if (existing) {
        await db.delete(schema.wordbookWords)
          .where(and(eq(schema.wordbookWords.bookId, args.bookId), eq(schema.wordbookWords.wordId, args.wordId)));
        ctx.invalidateQueries();
        return { inBook: false };
      }
      await db.insert(schema.wordbookWords).values({
        bookId: args.bookId, wordId: args.wordId, addedDay: args.today ?? null,
      });
      ctx.invalidateQueries();
      return { inBook: true };
    },
  }),

  toggleSentenceFav: defineAction({
    description: "收藏或取消收藏一条例句（句库）。",
    request: z.object({
      id: z.string().min(1).max(80),
      wordId: z.string().min(1).max(64),
      jp: z.string().min(1).max(300),
      zh: z.string().max(300),
    }),
    response: z.object({ fav: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.sentenceFavs).where(eq(schema.sentenceFavs.id, args.id));
      if (existing) {
        await db.delete(schema.sentenceFavs).where(eq(schema.sentenceFavs.id, args.id));
        ctx.invalidateQueries();
        return { fav: false };
      }
      await db.insert(schema.sentenceFavs).values({ id: args.id, wordId: args.wordId, jp: args.jp, zh: args.zh });
      ctx.invalidateQueries();
      return { fav: true };
    },
  }),

  saveCorrection: defineAction({
    description: "保存或清空对某个单词的纠错备注（保存在本站，一个词一条）。",
    request: z.object({ wordId: z.string().min(1).max(64), text: z.string().max(2000) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (!args.text.trim()) {
        await db.delete(schema.corrections).where(eq(schema.corrections.wordId, args.wordId));
      } else {
        await db.insert(schema.corrections).values({ wordId: args.wordId, text: args.text.trim(), updatedAt: new Date() })
          .onConflictDoUpdate({ target: schema.corrections.wordId, set: { text: args.text.trim(), updatedAt: new Date() } });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordSpelling: defineAction({
    description: "记录一次拼写结果：拼错计入错词本并自动进生词本，不影响复习等级与到期日。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      ok: z.boolean(),
      today: daySchema,
    }),
    response: z.object({ spellWrong: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.cardState).where(eq(schema.cardState.wordId, args.wordId));
      if (args.ok) return { spellWrong: existing?.spellWrong ?? 0 };
      const spellWrong = (existing?.spellWrong ?? 0) + 1;
      // 首次真答错（或移出错词本后又拼错）记进错词本日期；新进生词本记今天。
      // wrong 尝试计数不参与判断（Learn 自评不算答错，非 Learn 自评已计入 answerWrong）。
      const entersWrongBook = !existing
        || (existing.answerWrong + existing.spellWrong === 0 || existing.wrongCleared === 1);
      if (existing) {
        await db.update(schema.cardState)
          .set({
            spellWrong, inNewbook: 1,
            newbookDay: existing.inNewbook === 1 ? (existing.newbookDay ?? null) : args.today,
            wrongDay: entersWrongBook ? args.today : (existing.wrongDay ?? null),
            wrongCleared: 0,
            updatedAt: new Date(),
          })
          .where(eq(schema.cardState.wordId, args.wordId));
      } else {
        await db.insert(schema.cardState).values({
          wordId: args.wordId, level: 0, dueDate: args.today, correct: 0, wrong: 0,
          favorite: 0, inNewbook: 1, newbookDay: args.today, wrongDay: args.today,
          mastered: 0, spellWrong, answerWrong: 0, learnedDay: null,
          lastGrade: null, updatedAt: new Date(),
        });
      }
      await logWrongEvent(ctx, args.wordId, args.today, "spelling");
      await logActivity(ctx, args.today);
      ctx.invalidateQueries();
      return { spellWrong };
    },
  }),

  recordQuizWrong: defineAction({
    description: "记录一次做题选错：计入错词本并记带日期的出错事件，不影响复习等级与到期日。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      today: daySchema,
    }),
    response: z.object({ answerWrong: z.number() }),
    async handler(ctx, args) {
      const answerWrong = await recordAnswerWrong(ctx, args.wordId, args.today, "quiz");
      return { answerWrong };
    },
  }),

  recordDictationWrong: defineAction({
    description: "记录一次听写写错（纸上默写后用户自标）：计入错词本并记带日期的出错事件，不影响复习等级与到期日。",
    request: z.object({
      wordId: z.string().min(1).max(64),
      today: daySchema,
    }),
    response: z.object({ answerWrong: z.number() }),
    async handler(ctx, args) {
      const answerWrong = await recordAnswerWrong(ctx, args.wordId, args.today, "dictation");
      return { answerWrong };
    },
  }),

  addWordsToNewbook: defineAction({
    description: "批量把选中的单词加入生词本（已在生词本的不重复计数）。",
    request: z.object({
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(600),
      today: daySchema,
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      const existing = await db.select().from(schema.cardState);
      const byId = new Map(existing.map((c) => [c.wordId, c]));
      let added = 0;
      for (const wordId of ids) {
        const cur = byId.get(wordId);
        if (cur?.inNewbook === 1) continue;
        added += 1;
        if (cur) {
          await db.update(schema.cardState)
            .set({ inNewbook: 1, newbookDay: args.today, updatedAt: new Date() })
            .where(eq(schema.cardState.wordId, wordId));
        } else {
          await db.insert(schema.cardState).values({
            wordId, level: 0, dueDate: args.today, correct: 0, wrong: 0,
            favorite: 0, inNewbook: 1, newbookDay: args.today, learnedDay: null, lastGrade: null,
            updatedAt: new Date(),
          });
        }
      }
      ctx.invalidateQueries();
      return { added };
    },
  }),

  addWordsToWordbook: defineAction({
    description: "批量把选中的单词加入某个自定义单词本并记录加入日期（已收录的不重复计数）。",
    request: z.object({
      bookId: z.number().int(),
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(600),
      today: daySchema.optional(),
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      const members = await db.select().from(schema.wordbookWords)
        .where(eq(schema.wordbookWords.bookId, args.bookId));
      const have = new Set(members.map((m) => m.wordId));
      let added = 0;
      for (const wordId of ids) {
        if (have.has(wordId)) continue;
        await db.insert(schema.wordbookWords).values({
          bookId: args.bookId, wordId, addedDay: args.today ?? null,
        });
        added += 1;
      }
      ctx.invalidateQueries();
      return { added };
    },
  }),

  addWordsToFavorites: defineAction({
    description: "批量把选中的单词加入收藏并记录收藏日期（已收藏的不重复计数）。",
    request: z.object({
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(600),
      today: daySchema,
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      const existing = await db.select().from(schema.cardState)
        .where(inArray(schema.cardState.wordId, ids));
      const byId = new Map(existing.map((c) => [c.wordId, c]));
      let added = 0;
      for (const wordId of ids) {
        const cur = byId.get(wordId);
        if (cur?.favorite === 1) continue;
        added += 1;
        if (cur) {
          await db.update(schema.cardState)
            .set({ favorite: 1, favoriteDay: args.today, updatedAt: new Date() })
            .where(eq(schema.cardState.wordId, wordId));
        } else {
          await db.insert(schema.cardState).values({
            wordId, level: 0, dueDate: args.today, correct: 0, wrong: 0,
            favorite: 1, favoriteDay: args.today, learnedDay: null, lastGrade: null,
            updatedAt: new Date(),
          });
        }
      }
      ctx.invalidateQueries();
      return { added };
    },
  }),

  batchRemoveWords: defineAction({
    description: "批量把单词移出指定单词本（生词本/收藏/错词本/自建单词本），学习进度保留；移出错词本只隐藏，再答错会重新进来。",
    request: z.object({
      target: z.enum(["newbook", "favorite", "wrong", "wordbook"]),
      bookId: z.number().int().optional(),
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(600),
    }),
    response: z.object({ removed: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      let removed = 0;
      if (args.target === "wordbook") {
        if (args.bookId === undefined) throw new Error("移出自建单词本需要指定单词本");
        const members = await db.select().from(schema.wordbookWords)
          .where(and(
            eq(schema.wordbookWords.bookId, args.bookId),
            inArray(schema.wordbookWords.wordId, ids),
          ));
        removed = members.length;
        if (removed) {
          await db.delete(schema.wordbookWords)
            .where(and(
              eq(schema.wordbookWords.bookId, args.bookId),
              inArray(schema.wordbookWords.wordId, ids),
            ));
        }
      } else {
        const cards = await db.select().from(schema.cardState)
          .where(inArray(schema.cardState.wordId, ids));
        const hit = cards.filter((c) =>
          args.target === "newbook" ? c.inNewbook === 1
            : args.target === "favorite" ? c.favorite === 1
              : c.answerWrong + c.spellWrong > 0 && c.wrongCleared !== 1);
        removed = hit.length;
        if (removed) {
          const hitIds = hit.map((c) => c.wordId);
          const set = args.target === "newbook"
            ? { inNewbook: 0, newbookDay: null, updatedAt: new Date() }
            : args.target === "favorite"
              ? { favorite: 0, favoriteDay: null, updatedAt: new Date() }
              : { wrongCleared: 1, wrongDay: null, updatedAt: new Date() };
          await db.update(schema.cardState).set(set)
            .where(inArray(schema.cardState.wordId, hitIds));
        }
      }
      ctx.invalidateQueries();
      return { removed };
    },
  }),

  recordExport: defineAction({
    description: "记录一次 PDF 词表导出（词书名、模板、导出顺序的词 id、页数），供历史里再次下载。",
    request: z.object({
      bookName: z.string().min(1).max(80),
      template: z.enum(["a4", "zh", "jp"]),
      shuffled: z.boolean(),
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(600),
      pageCount: z.number().int().min(1).max(200),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.exportHistory).values({
        bookName: args.bookName,
        template: args.template,
        shuffled: args.shuffled ? 1 : 0,
        wordIds: JSON.stringify(args.wordIds),
        pageCount: args.pageCount,
      }).returning({ id: schema.exportHistory.id });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  deleteExport: defineAction({
    description: "删除一条导出历史记录。",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.exportHistory).where(eq(schema.exportHistory.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createCustomBook: defineAction({
    description: "导入一本自制词书（预览确认后的词表整体入库），写入后校验词数；同一导入凭证重试不会重复建书。",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      // 导入凭证：同一次预览确认重试时复用，避免「已写入但响应丢失」后重试建成两本
      clientToken: z.string().trim().min(8).max(80).optional(),
      words: z.array(z.object({
        word: z.string().trim().min(1).max(60),
        reading: z.string().trim().max(60),
        zh: z.string().trim().max(200),
        pos: z.string().trim().max(30),
        exJp: z.string().trim().max(300),
        exZh: z.string().trim().max(300),
        unit: z.string().trim().max(40),
        reuseId: z.string().max(64).nullable(),
        origin: z.string().trim().max(60),
      })).min(1).max(6000),
    }),
    response: z.object({ id: z.number(), count: z.number(), already: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const tokenKey = args.clientToken ? `importToken:${args.clientToken}` : null;
      if (tokenKey) {
        const [seen] = await db.select().from(schema.settings)
          .where(eq(schema.settings.key, tokenKey));
        const seenId = Number(seen?.value ?? 0);
        if (seenId > 0) {
          const [book] = await db.select().from(schema.customBooks)
            .where(eq(schema.customBooks.id, seenId));
          if (book) {
            const existing = await db.select().from(schema.customWords)
              .where(eq(schema.customWords.bookId, seenId));
            return { id: seenId, count: existing.length, already: true };
          }
        }
      }
      const [row] = await db.insert(schema.customBooks).values({ name: args.name })
        .returning({ id: schema.customBooks.id });
      const bookId = row?.id ?? 0;
      if (!bookId) throw new Error("词书创建失败，没有写入任何数据，请重试");
      const rows = args.words.map((w, i) => ({
        id: `cw${bookId}-${i + 1}`,
        bookId,
        sort: i,
        word: w.word, reading: w.reading, zh: w.zh, pos: w.pos,
        exJp: w.exJp, exZh: w.exZh, unit: w.unit || "自制词书",
        reuseId: w.reuseId, origin: w.origin,
      }));
      try {
        for (let i = 0; i < rows.length; i += 100) {
          await db.insert(schema.customWords).values(rows.slice(i, i + 100));
        }
        // 写入后回读校验词数，校验不过就回滚，绝不报假成功
        const written = await db.select().from(schema.customWords)
          .where(eq(schema.customWords.bookId, bookId));
        if (written.length !== rows.length) {
          throw new Error(`词数校验不一致（应写入 ${rows.length} 词，实际 ${written.length} 词）`);
        }
      } catch (e) {
        await db.delete(schema.customWords).where(eq(schema.customWords.bookId, bookId));
        await db.delete(schema.customBooks).where(eq(schema.customBooks.id, bookId));
        throw new Error(
          `导入写入失败，已回滚、没有留下半本词书：${e instanceof Error ? e.message : "未知错误"}。请重试一次。`,
        );
      }
      if (tokenKey) {
        await db.insert(schema.settings).values({ key: tokenKey, value: String(bookId) })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: String(bookId) } });
      }
      // 导入时识别出的课次/单元登记进单元名单，管理页能直接看到每个单元
      await writeSavedUnits(ctx, bookId, rows.map((r) => r.unit));
      ctx.invalidateQueries();
      return { id: bookId, count: rows.length, already: false };
    },
  }),

  renameCustomBook: defineAction({
    description: "给自制词书改名。",
    request: z.object({ bookId: z.number().int(), name: z.string().trim().min(1).max(60) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.update(schema.customBooks)
        .set({ name: args.name, updatedAt: new Date() })
        .where(eq(schema.customBooks.id, args.bookId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCustomBook: defineAction({
    description: "删除一整本自制词书，连同它的词与这些词的学习进度（二次确认后调用）。",
    request: z.object({ bookId: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const words = await db.select().from(schema.customWords)
        .where(eq(schema.customWords.bookId, args.bookId));
      const ids = words.map((w) => w.id);
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        await db.delete(schema.cardState).where(inArray(schema.cardState.wordId, chunk));
        await db.delete(schema.notes).where(inArray(schema.notes.wordId, chunk));
        await db.delete(schema.corrections).where(inArray(schema.corrections.wordId, chunk));
        await db.delete(schema.wordbookWords).where(inArray(schema.wordbookWords.wordId, chunk));
        await db.delete(schema.sentenceFavs).where(inArray(schema.sentenceFavs.wordId, chunk));
        await db.delete(schema.wrongEvents).where(inArray(schema.wrongEvents.wordId, chunk));
      }
      await db.delete(schema.customWords).where(eq(schema.customWords.bookId, args.bookId));
      await db.delete(schema.customBooks).where(eq(schema.customBooks.id, args.bookId));
      await db.delete(schema.settings).where(eq(schema.settings.key, `customUnits:${args.bookId}`));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveCustomWord: defineAction({
    description: "新增或修改自制词书里的一个词（补读音/释义/例句等）。",
    request: z.object({
      bookId: z.number().int(),
      id: z.string().max(64).nullable(),
      word: z.string().trim().min(1).max(60),
      reading: z.string().trim().max(60),
      zh: z.string().trim().max(200),
      pos: z.string().trim().max(30),
      exJp: z.string().trim().max(300),
      exZh: z.string().trim().max(300),
      unit: z.string().trim().max(40),
      reuseId: z.string().max(64).nullable(),
      origin: z.string().trim().max(60),
    }),
    response: z.object({ id: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const fields = {
        word: args.word, reading: args.reading, zh: args.zh, pos: args.pos,
        exJp: args.exJp, exZh: args.exZh, unit: args.unit || "自制词书",
        reuseId: args.reuseId, origin: args.origin,
      };
      if (args.id) {
        await db.update(schema.customWords).set(fields)
          .where(and(eq(schema.customWords.id, args.id), eq(schema.customWords.bookId, args.bookId)));
        await ensureSavedUnit(ctx, args.bookId, fields.unit);
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const existing = await db.select().from(schema.customWords)
        .where(eq(schema.customWords.bookId, args.bookId));
      const maxSort = existing.reduce((m, w) => Math.max(m, w.sort), -1);
      const id = `cw${args.bookId}-${Date.now().toString(36)}`;
      await db.insert(schema.customWords).values({
        id, bookId: args.bookId, sort: maxSort + 1, ...fields,
      });
      await ensureSavedUnit(ctx, args.bookId, fields.unit);
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteCustomWord: defineAction({
    description: "从自制词书删掉一个词，连同它的学习进度。",
    request: z.object({ bookId: z.number().int(), id: z.string().min(1).max(64) }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.customWords)
        .where(and(eq(schema.customWords.id, args.id), eq(schema.customWords.bookId, args.bookId)));
      await db.delete(schema.cardState).where(eq(schema.cardState.wordId, args.id));
      await db.delete(schema.wrongEvents).where(eq(schema.wrongEvents.wordId, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveCustomUnits: defineAction({
    description: "保存自制词书的单元名单（新建空单元、调整顺序时用；词的归属不受影响）。",
    request: z.object({
      bookId: z.number().int(),
      units: z.array(z.string().trim().min(1).max(40)).max(200),
    }),
    response: z.object({ units: z.array(z.string()) }),
    async handler(ctx, args) {
      await writeSavedUnits(ctx, args.bookId, args.units);
      ctx.invalidateQueries();
      return { units: await readSavedUnits(ctx, args.bookId) };
    },
  }),

  renameCustomUnit: defineAction({
    description: "给自制词书的单元改名，该单元下所有词一起改；改成已有单元名即合并。",
    request: z.object({
      bookId: z.number().int(),
      from: z.string().trim().min(1).max(40),
      to: z.string().trim().min(1).max(40),
    }),
    response: z.object({ moved: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const targets = await db.select().from(schema.customWords)
        .where(and(
          eq(schema.customWords.bookId, args.bookId),
          inArray(schema.customWords.unit, unitRawValues(args.from)),
        ));
      if (args.from !== args.to) {
        await db.update(schema.customWords).set({ unit: args.to })
          .where(and(
            eq(schema.customWords.bookId, args.bookId),
            inArray(schema.customWords.unit, unitRawValues(args.from)),
          ));
        const units = await readSavedUnits(ctx, args.bookId);
        const next = units.map((u) => (u === args.from ? args.to : u));
        if (!next.includes(args.to) && args.to !== UNGROUPED) next.push(args.to);
        await writeSavedUnits(ctx, args.bookId, next);
      }
      ctx.invalidateQueries();
      return { moved: targets.length };
    },
  }),

  deleteCustomUnit: defineAction({
    description: "删除自制词书的一个单元：单元本身去掉，里面的词回到「未分组」，不删词。",
    request: z.object({
      bookId: z.number().int(),
      unit: z.string().trim().min(1).max(40),
    }),
    response: z.object({ moved: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const targets = await db.select().from(schema.customWords)
        .where(and(
          eq(schema.customWords.bookId, args.bookId),
          inArray(schema.customWords.unit, unitRawValues(args.unit)),
        ));
      await db.update(schema.customWords).set({ unit: UNGROUPED })
        .where(and(
          eq(schema.customWords.bookId, args.bookId),
          inArray(schema.customWords.unit, unitRawValues(args.unit)),
        ));
      const units = await readSavedUnits(ctx, args.bookId);
      await writeSavedUnits(ctx, args.bookId, units.filter((u) => u !== args.unit));
      ctx.invalidateQueries();
      return { moved: targets.length };
    },
  }),

  deleteCustomUnits: defineAction({
    description: "批量删除自制词书的多个单元（多选删除 / 删除全部空单元）：单元去掉，里面的词回到「未分组」，不删词。",
    request: z.object({
      bookId: z.number().int(),
      units: z.array(z.string().trim().min(1).max(40)).min(1).max(200),
    }),
    response: z.object({ deleted: z.number(), moved: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const clean = [...new Set(args.units.map((u) => u.trim()).filter((u) => u && u !== UNGROUPED))];
      if (!clean.length) return { deleted: 0, moved: 0 };
      const rawValues = clean.flatMap((u) => unitRawValues(u));
      const targets = await db.select().from(schema.customWords)
        .where(and(
          eq(schema.customWords.bookId, args.bookId),
          inArray(schema.customWords.unit, rawValues),
        ));
      await db.update(schema.customWords).set({ unit: UNGROUPED })
        .where(and(
          eq(schema.customWords.bookId, args.bookId),
          inArray(schema.customWords.unit, rawValues),
        ));
      const saved = await readSavedUnits(ctx, args.bookId);
      const existing = clean.filter(
        (u) => saved.includes(u) || targets.some((t) => t.unit === u),
      );
      await writeSavedUnits(ctx, args.bookId, saved.filter((u) => !clean.includes(u)));
      ctx.invalidateQueries();
      return { deleted: existing.length, moved: targets.length };
    },
  }),

  assignCustomUnit: defineAction({
    description: "批量把自制词书里的词分进某个单元（多选移动 / 按序号范围整段划分都走这里）。",
    request: z.object({
      bookId: z.number().int(),
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(6000),
      unit: z.string().trim().min(1).max(40),
    }),
    response: z.object({ moved: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      let moved = 0;
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const targets = await db.select().from(schema.customWords)
          .where(and(eq(schema.customWords.bookId, args.bookId), inArray(schema.customWords.id, chunk)));
        moved += targets.length;
        await db.update(schema.customWords).set({ unit: args.unit })
          .where(and(eq(schema.customWords.bookId, args.bookId), inArray(schema.customWords.id, chunk)));
      }
      await ensureSavedUnit(ctx, args.bookId, args.unit);
      ctx.invalidateQueries();
      return { moved };
    },
  }),

  resetBookProgress: defineAction({
    description: "重学词书：清掉给定词的学习进度（等级/生词本/标熟等），从头再学。",
    request: z.object({
      wordIds: z.array(z.string().min(1).max(64)).min(1).max(3000),
    }),
    response: z.object({ cleared: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.wordIds)];
      let cleared = 0;
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const before = await db.select().from(schema.cardState)
          .where(inArray(schema.cardState.wordId, chunk));
        cleared += before.length;
        await db.delete(schema.cardState).where(inArray(schema.cardState.wordId, chunk));
        await db.delete(schema.wrongEvents).where(inArray(schema.wrongEvents.wordId, chunk));
      }
      ctx.invalidateQueries();
      return { cleared };
    },
  }),

} satisfies ActionsModule;
