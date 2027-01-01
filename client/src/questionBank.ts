// 题库化（2027-01-01）：每个语法点至少 6 题、课程/阅读/听力理解题扩充变式题，
// 每次随机抽取并尽量避开上次抽到的题（localStorage 记上次题号，只存本机）。
// 题目由本站已有的原创例句/课文句子生成变式（填空/排序/意思/读音/选句/说话人），
// 不复制教材习题原题。选项顺序每次抽题时再打乱，重学重测不完全一样。
import type { ContentLine, ContentQuestion } from "./contentBatch";
import type { GrammarPoint, Lesson } from "./lessons";

export interface BankQuestion extends ContentQuestion {
  id: string;
  kind: string; // 选择 / 填空 / 排序 / 意思 / 读音 / 说话人
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed || 1;
  const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}
export function shuffleArr<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i] as T; a[i] = a[j] as T; a[j] = t;
  }
  return a;
}

/** 随机抽 count 题，尽量避开上次同一题库抽到的题；选项顺序打乱。 */
export function drawFromBank<T extends { id: string; options: string[]; answer: number }>(
  bank: T[], count: number, bankKey: string,
): T[] {
  if (!bank.length) return [];
  const storeKey = `qb-last-${bankKey}`;
  let last: string[] = [];
  try { last = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as string[]; } catch { last = []; }
  const fresh = bank.filter((q) => !last.includes(q.id));
  const pool = fresh.length >= count ? fresh : [...fresh, ...shuffleArr(bank.filter((q) => last.includes(q.id)))];
  const picked = shuffleArr(pool).slice(0, Math.min(count, bank.length));
  try { localStorage.setItem(storeKey, JSON.stringify(picked.map((q) => q.id))); } catch { /* 本机存储不可用时忽略 */ }
  return picked.map((q) => {
    const order = shuffleArr(q.options.map((_, i) => i));
    return { ...q, options: order.map((i) => q.options[i] as string), answer: order.indexOf(q.answer) };
  });
}

const PARTICLES = ["は", "が", "を", "に", "で", "へ", "と", "も", "の", "から", "まで", "より"];
function uniqueOptions(correct: string, distractors: string[], seed: number): { options: string[]; answer: number } | null {
  const ds = [...new Set(distractors.filter((d) => d && d !== correct))];
  if (ds.length < 3) return null;
  const options = seededShuffle([correct, ...seededShuffle(ds, seed).slice(0, 3)], seed + 7);
  return { options, answer: options.indexOf(correct) };
}

/** 一个语法点的题库：由该点 3 句原创例句生成填空/排序/意思/读音/选句/句型识别，至少 6 题。 */
export function grammarPointBank(lesson: Lesson, point: GrammarPoint, pointIdx: number): BankQuestion[] {
  const out: BankQuestion[] = [];
  const base = `g${lesson.lessonNo}-${pointIdx}`;
  const otherExamples = lesson.points.flatMap((p, pi) => pi === pointIdx ? [] : p.examples);
  const allExamples = lesson.points.flatMap((p) => p.examples);
  point.examples.forEach((e, ei) => {
    const seed = hash(base + e.jp);
    // 填空：挖掉句中一个助词
    const particle = PARTICLES.find((p) => e.jp.includes(p) && e.jp.indexOf(p) > 0);
    if (particle) {
      const blanked = e.jp.replace(particle, "＿＿");
      const opt = uniqueOptions(particle, PARTICLES.filter((p) => p !== particle), seed);
      if (opt) out.push({
        id: `${base}-fill${ei}`, kind: "填空",
        q: `${blanked}（${e.zh}）`, ...opt,
        explain: `完整句子是「${e.jp}」，这里用「${particle}」。`,
      });
    }
    // 意思选择
    const optZh = uniqueOptions(e.zh, otherExamples.map((o) => o.zh), seed + 1);
    if (optZh) out.push({
      id: `${base}-mean${ei}`, kind: "意思",
      q: `「${e.jp}」的意思是？`, ...optZh,
      explain: `「${e.jp}」读作 ${e.reading}，意思是「${e.zh}」。`,
    });
    // 读音选择
    const optRd = uniqueOptions(e.reading, allExamples.filter((o) => o.jp !== e.jp).map((o) => o.reading), seed + 2);
    if (optRd) out.push({
      id: `${base}-read${ei}`, kind: "读音",
      q: `「${e.jp}」的读音是？`, ...optRd,
      explain: `「${e.jp}」读作 ${e.reading}。`,
    });
    // 选正确句：把助词换错或去掉句尾
    const mutated = particle
      ? e.jp.replace(particle, particle === "は" ? "を" : particle === "を" ? "は" : particle === "に" ? "で" : "に")
      : e.jp.replace(/です。$/, "ます。");
    const optSent = uniqueOptions(e.jp, [
      mutated,
      e.jp.replace(/です。$/, "でした。"),
      ...otherExamples.map((o) => o.jp),
    ], seed + 3);
    if (optSent && mutated !== e.jp) out.push({
      id: `${base}-sent${ei}`, kind: "选择",
      q: `「${e.zh}」的日语是？`, ...optSent,
      explain: `正确说法是「${e.jp}」（${point.pattern}）。`,
    });
    // 排序：按助词/标点切块，给出正确顺序与打乱顺序
    const chunks = e.jp.replace(/。$/, "").split(/(?<=[はがをにでへとも、])/).filter(Boolean);
    if (chunks.length >= 3) {
      const correct = chunks.join(" ");
      const variants = [
        [...chunks].reverse().join(" "),
        [...chunks.slice(1), chunks[0] as string].join(" "),
        [chunks[1] as string, chunks[0] as string, ...chunks.slice(2)].join(" "),
      ];
      const optOrd = uniqueOptions(correct, variants, seed + 4);
      if (optOrd) out.push({
        id: `${base}-ord${ei}`, kind: "排序",
        q: `把词块排成正确的句子（${e.zh}）：${seededShuffle(chunks, seed).join(" / ")}`, ...optOrd,
        explain: `正确顺序是「${e.jp}」。`,
      });
    }
  });
  // 句型识别
  const first = point.examples[0];
  if (first) {
    const optPat = uniqueOptions(point.pattern,
      lesson.points.filter((_, pi) => pi !== pointIdx).map((p) => p.pattern), hash(base + "pat"));
    if (optPat) out.push({
      id: `${base}-pat`, kind: "选择",
      q: `「${first.jp}」用的句型是？`, ...optPat,
      explain: `这是「${point.pattern}」（${point.title}）。`,
    });
  }
  return out;
}

/** 一课全部语法点的题库（课后小检查从中随机抽）。 */
export function lessonCheckBank(lesson: Lesson): BankQuestion[] {
  const bank = lesson.points.flatMap((p, pi) => grammarPointBank(lesson, p, pi));
  bank.push({
    id: `g${lesson.lessonNo}-check`, kind: "选择",
    q: lesson.check.q, options: lesson.check.options,
    answer: lesson.check.answer, explain: lesson.check.explain,
  });
  return bank;
}

/**
 * 内容理解题扩充：原题 + 由课文句子生成的变式题（意思/填空/说话人/选句），
 * 使题库量大于单次出题量。vocab 为本篇生词（填空选项与错词本对应词）。
 */
export function expandContentBank(
  questions: ContentQuestion[], lines: ContentLine[], vocab: string[], bankKey: string,
): BankQuestion[] {
  const out: BankQuestion[] = questions.map((q, i) => ({ ...q, id: `${bankKey}-orig${i}`, kind: "理解" }));
  const whos = [...new Set(lines.map((l) => l.who).filter(Boolean))] as string[];
  lines.forEach((l, li) => {
    const seed = hash(bankKey + l.jp);
    // 意思选择
    const optZh = uniqueOptions(l.zh, lines.filter((o) => o.jp !== l.jp).map((o) => o.zh), seed);
    if (optZh) out.push({
      id: `${bankKey}-mean${li}`, kind: "意思",
      q: `「${l.jp}」的意思是？`, ...optZh,
      explain: `「${l.jp}」读作 ${l.reading}，意思是「${l.zh}」。`,
    });
    // 生词填空
    const word = vocab.find((v) => l.jp.includes(v));
    if (word) {
      const opt = uniqueOptions(word, vocab.filter((v) => v !== word), seed + 1);
      if (opt) out.push({
        id: `${bankKey}-fill${li}`, kind: "填空",
        q: `${l.jp.replace(word, "＿＿")}（${l.zh}）`, ...opt,
        explain: `完整句子是「${l.jp}」。`, word,
      });
    }
    // 说话人
    if (l.who && whos.length >= 2) {
      const opt = uniqueOptions(l.who, [...whos.filter((w) => w !== l.who), "先生", "店員", "記者"], seed + 2);
      if (opt) out.push({
        id: `${bankKey}-who${li}`, kind: "说话人",
        q: `「${l.jp}」是谁说的？`, ...opt,
        explain: `这句是${l.who}说的。`,
      });
    }
    // 选句：原文 vs 改动句
    const particle = PARTICLES.find((p) => l.jp.includes(p) && l.jp.indexOf(p) > 0);
    if (particle) {
      const mutated = l.jp.replace(particle, particle === "は" ? "を" : particle === "を" ? "は" : "に");
      const opt = uniqueOptions(l.jp, [mutated, l.jp.replace(/です。$/, "でした。"), l.jp.replace(/ます。$/, "ました。")], seed + 3);
      if (opt && mutated !== l.jp) out.push({
        id: `${bankKey}-sent${li}`, kind: "选择",
        q: `下面哪句和原文（听到的内容）一样？`, ...opt,
        explain: `原文是「${l.jp}」。`,
      });
    }
  });
  // 去重（题干相同只留一题）
  const seen = new Set<string>();
  return out.filter((q) => (seen.has(q.q) ? false : (seen.add(q.q), true)));
}

/**
 * 听力理解题扩充（盲听不泄露原文）：原题 + 关键词/人物/人数变式题，
 * 题干不引用听力原句，先盲听答题不被剧透。
 */
export function expandListeningBank(
  questions: ContentQuestion[], lines: ContentLine[], vocab: string[], bankKey: string,
): BankQuestion[] {
  const out: BankQuestion[] = questions.map((q, i) => ({ ...q, id: `${bankKey}-orig${i}`, kind: "理解" }));
  const whos = [...new Set(lines.map((l) => l.who).filter(Boolean))] as string[];
  const allText = lines.map((l) => l.jp).join("");
  const heard = vocab.filter((v) => allText.includes(v));
  heard.forEach((word, i) => {
    const opt = uniqueOptions(word, vocab.filter((v) => !allText.includes(v)), hash(bankKey + word));
    if (opt) out.push({
      id: `${bankKey}-kw${i}`, kind: "关键词",
      q: "刚才的听力里出现了哪个词？", ...opt,
      explain: `听力里出现了「${word}」。`, word,
    });
  });
  if (whos.length >= 1) {
    const opt = uniqueOptions(whos[0] as string,
      ["田中", "山田", "佐藤", "王", "李", "鈴木", "店員", "記者"].filter((n) => !whos.includes(n)),
      hash(bankKey + "who"));
    if (opt) out.push({
      id: `${bankKey}-who`, kind: "说话人",
      q: "刚才的听力里出现了谁？", ...opt,
      explain: `听力里有${whos.join("和")}。`,
    });
    const countOpt = uniqueOptions(`${whos.length}人`, ["1人", "2人", "3人", "4人"].filter((n) => n !== `${whos.length}人`), hash(bankKey + "count"));
    if (countOpt) out.push({
      id: `${bankKey}-count`, kind: "理解",
      q: "刚才的听力里有几个人说话？", ...countOpt,
      explain: `一共 ${whos.length} 个人：${whos.join("、")}。`,
    });
    const first = lines[0];
    if (first?.who && whos.length >= 2) {
      const opt = uniqueOptions(first.who, [...whos.filter((w) => w !== first.who), "先生", "店員"], hash(bankKey + "first"));
      if (opt) out.push({
        id: `${bankKey}-first`, kind: "说话人",
        q: "第一句话是谁说的？", ...opt,
        explain: `第一句是${first.who}说的。`,
      });
    }
  }
  const seen = new Set<string>();
  return out.filter((q) => (seen.has(q.q) ? false : (seen.add(q.q), true)));
}
