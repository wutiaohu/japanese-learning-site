// 词书体系：《大家的日语初级1》(第1-25课) + JLPT N5-N1 分级词书
// 旧 128 词保留原 id，学习进度无缝迁移；新词例句均为原创。
import { WORDS as BASE_WORDS, KANJI } from "./data";
import { WORD_EXTRAS } from "./wordExtras";
import { MINNA_EXTRA, JLPT_EXTRA, type VocabTuple } from "./vocabData";
import { PITCH_ACCENT } from "./pitch";
import { JP_DEFS } from "./jpDefs";
import { EXAMPLE_EXTRAS } from "./exampleExtras";
import { loanwordOriginOf } from "./origins";
import { MINNA_NEW } from "./minnaNew";
import { PITCH_ACCENT2 } from "./pitch2";
import { MINNA_LESSON_OVERRIDE, MINNA_ORDER } from "./minnaOrder";
import { JLPT_EXPAND } from "./vocabExpand";
import { EXPAND_WORD_CLIPS } from "./expandAudio";

export { loanwordOriginOf };

export interface VWord {
  id: string;
  word: string;
  reading: string;
  romaji: string;
  zh: string;
  pos: string;
  level: string; // N5..N1
  lesson?: number; // 大家的日语初级1 课次
  unit: string; // 单元/课次标签
  exJp: string;
  exZh: string;
  extraExamples: { jp: string; zh: string }[];
  collocation?: string;
  collocationZh?: string;
  // 自制词书的词：customBookId 为词书 id；audioId 指向复用音频的内置词 id；
  // pendingAudio 表示中文释义/例句音频待生成（读音用内置假名音频拼读）
  customBookId?: number;
  audioId?: string;
  pendingAudio?: boolean;
  // 音调核位置（0=平板，n=第 n 音拍后下降；多个为常见异读），查不到为 undefined
  accent?: number[];
  // 日文释义（本站原创简单日语说明），没有为 undefined
  jpDef?: string;
  // 外来语词源显示串（如 "engine"、"葡 pão"），标签行显示「源 + 原词」；没有为 undefined
  origin?: string;
}

// ---------- 罗马音（假名读音 -> Hepburn） ----------
const KANA_ROMAJI: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "wo", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  じゃ: "ja", じゅ: "ju", じょ: "jo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
};
const KATA_TO_HIRA = (s: string) =>
  s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function toRomaji(reading: string): string {
  const s = KATA_TO_HIRA(reading);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    const ch = s[i] as string;
    if (ch === "っ") {
      const next = KANA_ROMAJI[s.slice(i + 1, i + 3)] ?? KANA_ROMAJI[s[i + 1] as string] ?? "";
      out += next.startsWith("ch") ? "t" : (next[0] ?? "");
      continue;
    }
    if (ch === "ー") {
      const last = out[out.length - 1];
      if (last && "aiueo".includes(last)) out += last;
      continue;
    }
    if (KANA_ROMAJI[two]) { out += KANA_ROMAJI[two]; i++; continue; }
    out += KANA_ROMAJI[ch] ?? ch;
  }
  return out;
}

// ---------- 旧词课次映射（按《大家的日语初级1》进度归课） ----------
const BASE_LESSON: Record<string, number[]> = {
  greet: [1, 1, 1, 1, 3, 6, 1, 1, 1, 4, 5, 5, 5, 6, 6, 7],
  time: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 11, 5],
  people: [1, 1, 1, 1, 1, 11, 1, 1, 1, 1, 1, 1, 10, 1, 1, 1],
  food: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 3],
  place: [3, 3, 3, 3, 3, 3, 10, 10, 10, 5, 5, 5, 5, 5, 10, 23],
  verb: [5, 5, 5, 6, 6, 6, 7, 6, 6, 7, 6, 5, 15, 21, 4, 4],
  adj: [8, 8, 8, 8, 8, 8, 8, 8, 8, 12, 8, 8, 8, 8, 8, 8],
  school: [2, 2, 7, 12, 6, 13, 4, 20, 6, 6, 6, 7, 7, 12, 14, 14],
};
const CAT_POS: Record<string, string> = {
  greet: "寒暄语", time: "名词", people: "名词", food: "名词",
  place: "名词", verb: "动词", adj: "形容词·い", school: "名词",
};

/** 第 2、3 句额外例句（exampleExtras.ts）；没有的词返回空数组 */
function exExtras(id: string): { jp: string; zh: string }[] {
  const e = EXAMPLE_EXTRAS[id];
  return e ? [{ jp: e[0], zh: e[1] }, { jp: e[2], zh: e[3] }] : [];
}

const all: VWord[] = [];
const seen = new Set<string>();
function push(w: VWord) {
  const key = `${w.word}|${w.reading}`;
  if (seen.has(key)) return;
  seen.add(key);
  all.push(w);
}

for (const w of BASE_WORDS) {
  const idx = Number(w.id.split("-")[1] ?? 0);
  const lesson = BASE_LESSON[w.category]?.[idx] ?? 1;
  const extra = WORD_EXTRAS[w.id];
  const extraOk = extra && (extra.collocation.includes(w.word) || extra.examples.some((e) => e.jp.includes(w.word)));
  push({
    id: w.id, word: w.word, reading: w.reading, romaji: w.romaji, zh: w.zh,
    pos: extraOk ? extra.pos : (CAT_POS[w.category] ?? "名词"),
    level: "N5", lesson, unit: `第${lesson}课`,
    exJp: w.exJp, exZh: w.exZh,
    extraExamples: extraOk ? extra.examples : exExtras(w.id),
    collocation: extraOk ? extra.collocation : undefined,
    collocationZh: extraOk ? extra.collocationZh : undefined,
    accent: PITCH_ACCENT[w.id],
    jpDef: JP_DEFS[w.id],
    origin: loanwordOriginOf(w.word),
  });
}

function fromTuple(t: VocabTuple, id: string, level: string, unit: string, lesson?: number): VWord {
  const [word, reading, zh, pos, exJp, exZh, collo] = t;
  const [collocation, collocationZh] = collo ? collo.split("|") : [undefined, undefined];
  return {
    id, word, reading, romaji: toRomaji(reading), zh, pos, level, lesson, unit,
    exJp, exZh, extraExamples: exExtras(id), collocation, collocationZh,
    accent: PITCH_ACCENT[id],
    jpDef: JP_DEFS[id],
    origin: loanwordOriginOf(word),
  };
}

for (const [lessonStr, rows] of Object.entries(MINNA_EXTRA)) {
  const lesson = Number(lessonStr);
  rows.forEach((t, i) => push(fromTuple(t, `m${lesson}-${i}`, "N5", `第${lesson}课`, lesson)));
}
for (const [level, units] of Object.entries(JLPT_EXTRA)) {
  Object.entries(units).forEach(([unit, rows], ui) => {
    rows.forEach((t, i) => push(fromTuple(t, `${level.toLowerCase()}-${ui}-${i}`, level, unit)));
  });
}

// 2027-01-01 补到 N2：N4/N3/N2 高频扩充词（vocabExpand.ts），id 为 x<级别数字>-<序号>。
// 每 60 词一组「高频扩充（n）」单元；中文释义/例句预录音频见 expandAudio.ts，
// 三段齐全的词不再标 pendingAudio，没生成的如实标待生成；读音用假名拼读。
for (const [level, rows] of Object.entries(JLPT_EXPAND)) {
  rows.forEach((t, i) => {
    const [word, reading, zh, pos, exJp, exZh, accentCsv] = t;
    const id = `x${level.slice(1)}-${i}`;
    push({
      id, word, reading, romaji: toRomaji(reading), zh, pos,
      level, unit: `${level}高频扩充（${Math.floor(i / 60) + 1}）`,
      exJp, exZh, extraExamples: [],
      accent: accentCsv ? accentCsv.split(",").map(Number) : undefined,
      origin: loanwordOriginOf(word),
      pendingAudio: !EXPAND_WORD_CLIPS[id],
    });
  });
}

// 2026-12-30 按教材每课单词表补全的新词（minnaNew.ts），id 为 mx<课次>-<序号>
for (const [lessonStr, rows] of Object.entries(MINNA_NEW)) {
  const lesson = Number(lessonStr);
  rows.forEach((t, i) => {
    const id = `mx${lesson}-${i}`;
    const [word, reading, zh, pos, exJp, exZh, ex2Jp, ex2Zh, ex3Jp, ex3Zh, jpDef] = t;
    push({
      id, word, reading, romaji: toRomaji(reading), zh, pos,
      level: "N5", lesson, unit: `第${lesson}课`,
      exJp, exZh,
      extraExamples: [{ jp: ex2Jp, zh: ex2Zh }, { jp: ex3Jp, zh: ex3Zh }],
      accent: PITCH_ACCENT2[id],
      jpDef,
      origin: loanwordOriginOf(word),
    });
  });
}

// 已有词课次归位到教材首次出现的课（id 与学习进度不变，见 minnaOrder.ts）
for (const w of all) {
  const lesson = MINNA_LESSON_OVERRIDE[w.id];
  if (lesson !== undefined) {
    w.lesson = lesson;
    w.unit = `第${lesson}课`;
  }
}

export const ALL_WORDS: VWord[] = all;
export const wordById = new Map(ALL_WORDS.map((w) => [w.id, w]));

/**
 * 把服务端存的自制词书词注册进全站词库（查词/已学/生词本/刷词/听写等共用）。
 * 幂等：每次调用先清掉旧的自制词再按最新数据写入，内置词与进度不受影响。
 */
/** 自制词书未分进任何单元的词统一叫「未分组」（旧数据 unit 为「自制词书」或空） */
export const UNGROUPED = "未分组";
export function displayUnit(unit: string): string {
  const u = unit.trim();
  return !u || u === "自制词书" ? UNGROUPED : u;
}

export interface CustomWordRow {
  id: string; word: string; reading: string; zh: string; pos: string;
  exJp: string; exZh: string; unit: string; reuseId: string | null;
  // 用户填的词源（空串表示没填，显示时再按词形查词源表兜底）
  origin: string;
}
export function registerCustomWords(books: { id: number; words: CustomWordRow[] }[]): void {
  for (let i = ALL_WORDS.length - 1; i >= 0; i--) {
    const w = ALL_WORDS[i] as VWord;
    if (w.customBookId !== undefined) {
      wordById.delete(w.id);
      ALL_WORDS.splice(i, 1);
    }
  }
  for (const book of books) {
    for (const r of book.words) {
      const reuse = r.reuseId ? wordById.get(r.reuseId) : undefined;
      const w: VWord = {
        id: r.id,
        word: r.word,
        reading: r.reading || reuse?.reading || r.word,
        romaji: toRomaji(r.reading || reuse?.reading || ""),
        zh: r.zh || reuse?.zh || "",
        pos: r.pos || reuse?.pos || "名词",
        level: reuse?.level ?? "自制",
        unit: displayUnit(r.unit),
        exJp: r.exJp || reuse?.exJp || "",
        exZh: r.exZh || reuse?.exZh || "",
        extraExamples: reuse && (!r.exJp || r.exJp === reuse.exJp) ? reuse.extraExamples : [],
        collocation: reuse?.collocation,
        collocationZh: reuse?.collocationZh,
        customBookId: book.id,
        audioId: reuse?.id,
        pendingAudio: !reuse || !!reuse.pendingAudio,
        // 音调只取决于词与读音：复用词直接带过来；没复用但与内置词同词同读音的也带
        // （查不到就留空，不编造）。日文释义只跟复用走，释义不同不套用。
        accent: reuse?.accent ?? matchBuiltin(r.word, r.reading)?.accent,
        jpDef: reuse?.jpDef,
        // 词源：用户填的优先，其次复用词的，最后按词形查外来语词源表
        origin: r.origin?.trim() || reuse?.origin || loanwordOriginOf(r.word),
      };
      ALL_WORDS.push(w);
      wordById.set(w.id, w);
    }
  }
}

/** 与内置词库同词同读音的匹配（片假名/平假名等价），用于导入复用释义与音频。
 *  内置词集合固定，建一次单词索引：导入预览逐行判定复用时不用每行全库扫描，
 *  上千行预览打字/滚动才不卡。 */
let builtinByWord: Map<string, VWord[]> | null = null;
export function matchBuiltin(word: string, reading: string): VWord | undefined {
  if (!builtinByWord) {
    builtinByWord = new Map();
    for (const w of ALL_WORDS) {
      if (w.customBookId !== undefined) continue;
      const list = builtinByWord.get(w.word);
      if (list) list.push(w);
      else builtinByWord.set(w.word, [w]);
    }
  }
  const candidates = builtinByWord.get(word.trim()) ?? [];
  if (!reading.trim()) return candidates[0];
  const normReading = KATA_TO_HIRA(reading.trim());
  return candidates.find((w) => KATA_TO_HIRA(w.reading) === normReading);
}

// ---------- 词书 ----------
export interface Book {
  id: string;
  name: string;
  jp: string;
  desc: string;
}
export const BOOKS: Book[] = [
  { id: "minna1", name: "大家的日语初级1", jp: "みんなの日本語 初級I", desc: "按教材第1–25课单词表逐课补全，配合教材进度推进" },
  { id: "n5", name: "JLPT N5 核心词", jp: "N5 単語", desc: "N5 高频核心词精选，与大家的日语初级1词书同步扩充" },
  { id: "n4", name: "JLPT N4 高频核心词", jp: "N4 単語", desc: "累计词书：含 N5 基础词 + N4 本级高频词（JLPT 无官方词表，级别按公开资料标注）" },
  { id: "n3", name: "JLPT N3 高频核心词", jp: "N3 単語", desc: "累计词书：含 N5、N4 词 + N3 本级高频词（JLPT 无官方词表，级别按公开资料标注）" },
  { id: "n2", name: "JLPT N2 高频核心词", jp: "N2 単語", desc: "累计词书：含 N5–N3 词 + N2 本级高频词（JLPT 无官方词表，级别按公开资料标注）" },
  { id: "n1", name: "JLPT N1 高频核心词", jp: "N1 単語", desc: "N1 高频核心词集，按主题单元组织，持续扩充" },
];

export function bookWords(bookId: string): VWord[] {
  if (bookId.startsWith("custom-")) {
    const id = Number(bookId.slice("custom-".length));
    return ALL_WORDS.filter((w) => w.customBookId === id);
  }
  if (bookId === "minna1") {
    // 课内按教材单词表出现顺序排（MINNA_ORDER），补充词排课末
    return ALL_WORDS.filter((w) => w.lesson !== undefined)
      .sort((a, b) => (a.lesson ?? 0) - (b.lesson ?? 0)
        || (MINNA_ORDER[a.id] ?? 9999) - (MINNA_ORDER[b.id] ?? 9999));
  }
  const level = bookId.toUpperCase();
  // JLPT 词书累计制（2027-01-01 补到 N2）：考试本来就考低级别词，
  // N4 书含 N5 基础词、N3 书含 N5–N4、N2 书含 N5–N3；已学过的词进度共享、不重复学。
  // N1 保持现状（只含 N1 本级核心词）。排序：先教材课次词，再按级别从低到高。
  const LEVEL_ORDER: Record<string, number> = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 };
  const cumulative = level === "N4" || level === "N3" || level === "N2";
  // 自制词书的复用词带原级别，但不进内置 JLPT 词书，避免重复计数与重复出现
  return ALL_WORDS.filter((w) => w.customBookId === undefined && (cumulative
    ? (LEVEL_ORDER[w.level] ?? 0) >= (LEVEL_ORDER[level] ?? 0) && w.level !== "N1"
    : w.level === level))
    .sort((a, b) => (a.lesson ?? 99) - (b.lesson ?? 99)
      || (MINNA_ORDER[a.id] ?? 9999) - (MINNA_ORDER[b.id] ?? 9999)
      || (LEVEL_ORDER[b.level] ?? 0) - (LEVEL_ORDER[a.level] ?? 0));
}

export function bookUnits(bookId: string): string[] {
  const words = bookWords(bookId);
  const units = [...new Set(words.map((w) => w.unit))];
  // 「第N课」式单元按课次数字排（划分顺序乱了列表也不乱），未分组永远在最后；
  // 主题单元（JLPT）保持原有出现顺序
  const lessonNo = (u: string) => {
    const m = u.match(/^(.*·)?第(\d+)课$/);
    return m ? { prefix: m[1] ?? "", no: Number(m[2]) } : null;
  };
  return units
    .map((u, i) => ({ u, i, lesson: lessonNo(u) }))
    .sort((a, b) => {
      if (a.u === UNGROUPED) return 1;
      if (b.u === UNGROUPED) return -1;
      if (a.lesson && b.lesson) {
        return a.lesson.prefix.localeCompare(b.lesson.prefix)
          || a.lesson.no - b.lesson.no
          || a.i - b.i;
      }
      if (a.lesson) return -1;
      if (b.lesson) return 1;
      return a.i - b.i;
    })
    .map((x) => x.u);
}

// ---------- 活用变形（动词变体 / 形容词变体） ----------
// 词性判定兼容内置词（动词·一类/形容词·い 等）与自制词导入的简写
// （动1/动2/动3/形1/形2/名 等，见《标准日本语》式标记）。
export type PosKind = "verb1" | "verb2" | "verb3" | "suru" | "iAdj" | "naAdj" | "other";
export function posKindOf(w: VWord): PosKind {
  const pos = w.pos.replace(/\s/g, "");
  if (pos.includes("する") && (pos.startsWith("名词") || pos.startsWith("名"))) return "suru";
  if (/动词·一类|动1|一类动词/.test(pos)) return "verb1";
  if (/动词·二类|动2|二类动词/.test(pos)) return "verb2";
  if (/动词·三类|动3|三类动词/.test(pos)) return "verb3";
  if (pos.startsWith("动词") || pos === "动") {
    if (w.word.endsWith("する") || w.word.endsWith("来る")) return "verb3";
    // 无类别标注的动词：倒数第二拍是い段/え段 + る 多为二类，常见一类例外单列
    if (/[いきしちにひみりぎじぢびぴえけせてねへめれげぜでべぺ]る$/.test(w.reading) &&
      !["帰る", "入る", "知る", "切る", "要る", "走る", "喋る", "減る", "蹴る"].includes(w.word)) return "verb2";
    return "verb1";
  }
  if (/形容词·い|い形容词|形1|一类形容词/.test(pos)) return "iAdj";
  if (/形容词·な|な形容词|形2|二类形容词/.test(pos)) return "naAdj";
  return "other";
}

/** 词性显示名：统一简写与旧写法（い形容词 -> 形容词·い，动1 -> 动词·一类…） */
export function posLabel(w: VWord): string {
  const pos = w.pos.trim();
  const map: Record<string, string> = {
    "い形容词": "形容词·い", "な形容词": "形容词·な",
    "动1": "动词·一类", "动2": "动词·二类", "动3": "动词·三类",
    "形1": "形容词·い", "形2": "形容词·な",
    "名": "名词", "代": "代词", "副": "副词", "接": "接续词", "连体": "连体词",
  };
  return map[pos] ?? pos;
}

const GODAN_ROWS: Record<string, { a: string; i: string; e: string; o: string; te: string; ta: string }> = {
  う: { a: "わ", i: "い", e: "え", o: "お", te: "って", ta: "った" },
  つ: { a: "た", i: "ち", e: "て", o: "と", te: "って", ta: "った" },
  る: { a: "ら", i: "り", e: "れ", o: "ろ", te: "って", ta: "った" },
  む: { a: "ま", i: "み", e: "め", o: "も", te: "んで", ta: "んだ" },
  ぶ: { a: "ば", i: "び", e: "べ", o: "ぼ", te: "んで", ta: "んだ" },
  ぬ: { a: "な", i: "に", e: "ね", o: "の", te: "んで", ta: "んだ" },
  く: { a: "か", i: "き", e: "け", o: "こ", te: "いて", ta: "いた" },
  ぐ: { a: "が", i: "ぎ", e: "げ", o: "ご", te: "いで", ta: "いだ" },
  す: { a: "さ", i: "し", e: "せ", o: "そ", te: "して", ta: "した" },
};

export interface FormRow { label: string; note: string; form: string }

/** 动词变体全表；不是动词（或词形无法判定）返回 null，界面显示「不适用」 */
export function verbFormsOf(w: VWord): FormRow[] | null {
  const kind = posKindOf(w);
  const word = w.word;
  const rows = (dict: string, masu: string, te: string, nai: string, ta: string,
    tai: string, can: string, passive: string, causative: string, volitional: string,
    imperative: string, ba: string): FormRow[] => [
    { label: "辞書形", note: "基本形", form: dict },
    { label: "ます形", note: "礼貌", form: masu },
    { label: "て形", note: "连接", form: te },
    { label: "ない形", note: "否定", form: nai },
    { label: "た形", note: "过去", form: ta },
    { label: "たい形", note: "想做", form: tai },
    { label: "可能形", note: "能做", form: can },
    { label: "受身形", note: "被做", form: passive },
    { label: "使役形", note: "让做", form: causative },
    { label: "意向形", note: "打算做", form: volitional },
    { label: "命令形", note: "命令", form: imperative },
    { label: "条件形", note: "如果", form: ba },
    { label: "たら形", note: "如果 / 之后", form: `${ta}ら` },
  ];
  if (kind === "suru" || (kind === "verb3" && word.endsWith("する"))) {
    const base = kind === "suru" ? word : word.slice(0, -2);
    return rows(`${base}する`, `${base}します`, `${base}して`, `${base}しない`, `${base}した`,
      `${base}したい`, `${base}できる`, `${base}される`, `${base}させる`, `${base}しよう`,
      `${base}しろ`, `${base}すれば`);
  }
  if (word.endsWith("来る") && (kind === "verb3" || kind === "verb1" || kind === "verb2")) {
    const stem = word.slice(0, -2);
    return rows(`${stem}来る`, `${stem}来ます`, `${stem}来て`, `${stem}来ない`, `${stem}来た`,
      `${stem}来たい`, `${stem}来られる`, `${stem}来られる`, `${stem}来させる`, `${stem}来よう`,
      `${stem}来い`, `${stem}来れば`);
  }
  if (kind === "verb2") {
    if (!word.endsWith("る")) return null;
    const stem = word.slice(0, -1);
    return rows(word, `${stem}ます`, `${stem}て`, `${stem}ない`, `${stem}た`,
      `${stem}たい`, `${stem}られる`, `${stem}られる`, `${stem}させる`, `${stem}よう`,
      `${stem}ろ`, `${stem}れば`);
  }
  if (kind === "verb1") {
    const last = word[word.length - 1] as string;
    const g = GODAN_ROWS[last];
    if (!g) return null;
    const stem = word.slice(0, -1);
    const iku = word.endsWith("行く");
    return rows(word, `${stem}${g.i}ます`, `${stem}${iku ? "って" : g.te}`,
      `${stem}${g.a}ない`, `${stem}${iku ? "った" : g.ta}`,
      `${stem}${g.i}たい`, `${stem}${g.e}る`, `${stem}${g.a}れる`, `${stem}${g.a}せる`,
      `${stem}${g.o}う`, `${stem}${g.e}`, `${stem}${g.e}ば`);
  }
  return null;
}

/** 形容词变体全表；不是形容词返回 null */
export function adjFormsOf(w: VWord): FormRow[] | null {
  const kind = posKindOf(w);
  const word = w.word;
  if (kind === "iAdj") {
    if (!word.endsWith("い")) return null;
    const ii = word === "いい" || word === "良い";
    const stem = ii ? "よ" : word.slice(0, -1);
    return [
      { label: "基本形", note: "现在肯定", form: word },
      { label: "否定形", note: "不〜", form: `${stem}くない` },
      { label: "过去形", note: "过去肯定", form: `${stem}かった` },
      { label: "过去否定", note: "过去不〜", form: `${stem}くなかった` },
      { label: "て形", note: "连接", form: `${stem}くて` },
      { label: "副词形", note: "〜地 / 变得〜", form: `${stem}く` },
      { label: "条件形", note: "如果〜", form: `${stem}ければ` },
      { label: "修饰名词", note: "〜的名词", form: `${word}〜` },
      { label: "〜そう", note: "看起来〜", form: ii ? "よさそう" : `${stem}そう` },
      { label: "〜すぎる", note: "太〜", form: `${stem}すぎる` },
    ];
  }
  if (kind === "naAdj") {
    return [
      { label: "基本形", note: "现在肯定", form: `${word}だ` },
      { label: "否定形", note: "不〜", form: `${word}ではない` },
      { label: "过去形", note: "过去肯定", form: `${word}だった` },
      { label: "过去否定", note: "过去不〜", form: `${word}ではなかった` },
      { label: "て形", note: "连接", form: `${word}で` },
      { label: "副词形", note: "〜地", form: `${word}に` },
      { label: "修饰名词", note: "〜的名词", form: `${word}な〜` },
      { label: "条件形", note: "如果〜", form: `${word}なら` },
      { label: "〜そう", note: "看起来〜", form: `${word}そう` },
    ];
  }
  return null;
}

/** 旧详情页用的简表：ます/て/ない/た 或形容词三式 */
export function formsOf(w: VWord): { label: string; form: string }[] {
  const verb = verbFormsOf(w);
  if (verb) {
    return verb.filter((f) => ["ます形", "て形", "ない形", "た形"].includes(f.label))
      .map((f) => ({ label: f.label, form: f.form }));
  }
  const adj = adjFormsOf(w);
  if (adj) {
    return adj.filter((f) => ["否定形", "过去形", "て形", "修饰名词"].includes(f.label))
      .map((f) => ({ label: f.label.replace("否定形", "否定").replace("过去形", "过去"), form: f.form }));
  }
  return [];
}

// ---------- 音调（高低走向） ----------
/** 读音拆音拍：拗音（きゃ等）算一拍，っ/ん/ー 各算一拍 */
export function moraeOf(reading: string): string[] {
  const morae: string[] = [];
  for (const c of reading) {
    if ("ゃゅょぁぃぅぇぉャュョァィゥェォ".includes(c) && morae.length) {
      morae[morae.length - 1] += c;
    } else {
      morae.push(c);
    }
  }
  return morae;
}

/** 音调核 -> 每拍高低：0 平板（首拍低、其余高），1 頭高（首拍高、其余低），
 *  n 中高/尾高（首拍低、第 2..n 拍高、其余低） */
export function pitchPattern(reading: string, nucleus: number): boolean[] {
  const n = moraeOf(reading).length;
  return Array.from({ length: n }, (_, i) => {
    if (nucleus === 0) return i > 0;
    if (nucleus === 1) return i === 0;
    return i > 0 && i < nucleus;
  });
}

/** 音调型名称：平板型 / 頭高型 / 中高型 / 尾高型 */
export function pitchTypeName(reading: string, nucleus: number): string {
  if (nucleus === 0) return "平板型";
  if (nucleus === 1) return "頭高型";
  if (nucleus >= moraeOf(reading).length) return "尾高型";
  return "中高型";
}

// ---------- 汉字构成 / 派生词 ----------
const kanjiMap = new Map(KANJI.map((k) => [k.char, k]));
export function kanjiParts(w: VWord): { char: string; on: string; kun: string; zh: string }[] {
  return [...new Set([...w.word].filter((c) => /[一-鿿]/.test(c)))]
    .map((c) => {
      const k = kanjiMap.get(c);
      return { char: c, on: k?.on ?? "—", kun: k?.kun ?? "—", zh: k?.zh ?? "" };
    });
}
export function familyOf(w: VWord, limit = 6): VWord[] {
  const chars = [...w.word].filter((c) => /[一-鿿]/.test(c));
  if (!chars.length) return [];
  return ALL_WORDS.filter((o) => o.id !== w.id && o.word !== w.word && chars.some((c) => o.word.includes(c))).slice(0, limit);
}

// ---------- 易混词 ----------
const CONFUSE: Record<string, { word: string; note: string }[]> = {
  "上手": [{ word: "下手", note: "上手（じょうず）擅长，下手（へた）不擅长，读音都特殊" }],
  "下手": [{ word: "上手", note: "下手（へた）不擅长，上手（じょうず）擅长" }],
  "借りる": [{ word: "貸す", note: "借りる 是借入（我借来），貸す 是借出（我借给别人）" }],
  "貸す": [{ word: "借りる", note: "貸す 是借出，借りる 是借入，方向相反" }],
  "教える": [{ word: "習う", note: "教える 教别人，習う 跟别人学" }],
  "習う": [{ word: "教える", note: "習う 是学，教える 是教" }],
  "あげる": [{ word: "くれる", note: "あげる 给别人，くれる 别人给我，もらう 我收到" }],
  "くれる": [{ word: "あげる", note: "くれる 是别人给我，不能用来表示我给别人" }],
  "もらう": [{ word: "くれる", note: "もらう 主语是接受者，くれる 主语是给予者" }],
  "いる": [{ word: "ある", note: "いる 用于人/动物，ある 用于物品；要る（需要）也读 いる" }],
  "ある": [{ word: "いる", note: "ある 用于无生命物，有生命用 いる" }],
  "要る": [{ word: "いる", note: "要る（需要）与 いる（在）同音，看汉字区分" }],
  "易しい": [{ word: "優しい", note: "易しい（容易）与 優しい（温柔）同读 やさしい" }],
  "帰る": [{ word: "返す", note: "帰る 回家/回去，返す 归还物品" }],
  "止める": [{ word: "止まる", note: "止める 他动（使停下），止まる 自动（停下）" }],
  "止まる": [{ word: "止める", note: "止まる 自动，止める 他动" }],
  "直す": [{ word: "直る", note: "直す 他动（修理），直る 自动（修好/病好）" }],
  "直る": [{ word: "直す", note: "直る 自动，直す 他动" }],
  "暑い": [{ word: "熱い", note: "暑い 指天气热，熱い 指东西烫" }],
  "早い": [{ word: "速い", note: "早い 时间早，速い 速度快" }],
  "好き": [{ word: "嫌い", note: "好き 喜欢，嫌い 讨厌，都用「〜が」" }],
  "始める": [{ word: "終わる", note: "始める 开始（他动），終わる 结束" }],
  "増える": [{ word: "減る", note: "増える 增加，減る 减少" }],
  "開く": [{ word: "閉まる", note: "開く 打开（自动），閉まる 关上（自动）" }],
  "覚える": [{ word: "忘れる", note: "覚える 记住，忘れる 忘记" }],
  "勝つ": [{ word: "負ける", note: "勝つ 赢，負ける 输，都用「〜に」" }],
  "買う": [{ word: "売る", note: "買う 买，売る 卖" }],
  "乗る": [{ word: "降りる", note: "乗る 上车用「〜に」，降りる 下车用「〜を」" }],
  "入る": [{ word: "出る", note: "入る 进入用「〜に」，出る 出去用「〜を」" }],
};
export function confuseOf(w: VWord): { word: string; reading: string; zh: string; note: string }[] {
  const out: { word: string; reading: string; zh: string; note: string }[] = [];
  for (const c of CONFUSE[w.word] ?? []) {
    const target = ALL_WORDS.find((o) => o.word === c.word);
    out.push({ word: c.word, reading: target?.reading ?? "", zh: target?.zh ?? "", note: c.note });
  }
  for (const o of ALL_WORDS) {
    if (o.id !== w.id && o.reading === w.reading && o.word !== w.word && out.length < 3) {
      out.push({ word: o.word, reading: o.reading, zh: o.zh, note: `同音词：${w.word}（${w.zh}）/ ${o.word}（${o.zh}）` });
    }
  }
  return out.slice(0, 3);
}

// ---------- 搜索 ----------
export function searchWords(q: string): VWord[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const scored: { w: VWord; s: number }[] = [];
  for (const w of ALL_WORDS) {
    let s = -1;
    if (w.word === q.trim() || w.reading === q.trim()) s = 0;
    else if (w.word.startsWith(q.trim()) || w.reading.startsWith(q.trim())) s = 1;
    else if (w.word.includes(q.trim()) || w.reading.includes(q.trim())) s = 2;
    else if (w.romaji.toLowerCase().startsWith(query)) s = 3;
    else if (w.romaji.toLowerCase().includes(query)) s = 4;
    else if (w.zh.includes(q.trim())) s = 5;
    if (s >= 0) scored.push({ w, s });
  }
  return scored.sort((a, b) => a.s - b.s).slice(0, 60).map((x) => x.w);
}

// ---------- 关联词：反义词 / 近义词 ----------
// 反义词为本站按常用对立关系编写，只列词库里确实有的词（界面再过滤一遍）。
const ANTONYM_PAIRS: [string, string][] = [
  ["私", "あなた"], ["大きい", "小さい"], ["新しい", "古い"], ["暑い", "寒い"],
  ["難しい", "易しい"], ["高い", "安い"], ["近い", "遠い"], ["早い", "遅い"],
  ["好き", "嫌い"], ["上手", "下手"], ["便利", "不便"], ["強い", "弱い"],
  ["長い", "短い"], ["暖かい", "涼しい"], ["嬉しい", "悲しい"], ["安全", "危険"],
  ["増える", "減る"], ["始める", "終わる"], ["勝つ", "負ける"], ["買う", "売る"],
  ["乗る", "降りる"], ["入る", "出る"], ["覚える", "忘れる"], ["上", "下"],
  ["朝", "晩"], ["午前", "午後"], ["男", "女"], ["借りる", "貸す"],
  ["教える", "習う"], ["あげる", "くれる"], ["行く", "来る"], ["起きる", "寝る"],
  ["押す", "引く"], ["着く", "出かける"], ["成功", "失敗"], ["出席", "欠席"],
  ["最初", "最後"], ["去年", "来年"], ["昨日", "明日"], ["ここ", "あそこ"],
  ["これ", "あれ"], ["近く", "遠い"], ["若い", "古い"], ["明るい", "暗い"],
  ["開く", "閉まる"], ["止める", "止まる"], ["直す", "直る"], ["軽視", "重視"],
  ["需要", "供給"], ["収入", "支出"], ["利益", "損失"], ["原因", "結果"],
  ["予習", "復習"], ["入学", "卒業"], ["空く", "込む"], ["褒める", "叱る"],
  ["暑い", "涼しい"], ["甘い", "辛い"], ["忙しい", "暇"], ["丈夫", "弱い"],
];
const ANTONYMS = new Map<string, string[]>();
for (const [a, b] of ANTONYM_PAIRS) {
  ANTONYMS.set(a, [...(ANTONYMS.get(a) ?? []), b]);
  ANTONYMS.set(b, [...(ANTONYMS.get(b) ?? []), a]);
}
export function antonymsOf(w: VWord): VWord[] {
  const names = ANTONYMS.get(w.word) ?? [];
  const out: VWord[] = [];
  for (const name of names) {
    const target = ALL_WORDS.find((o) => o.id !== w.id && o.word === name);
    if (target && !out.some((o) => o.id === target.id)) out.push(target);
  }
  return out;
}

// 近义词：本站编写的常见近义对 + 中文释义义项完全相同的词（同义项启发式）
const SYNONYM_PAIRS: [string, string][] = [
  ["チャンス", "機会"], ["考える", "思う"], ["知る", "分かる"], ["嬉しい", "楽しい"],
  ["仕事", "用事"], ["全部", "すべて"], ["言葉", "意味"], ["勉強", "習う"],
  ["大切", "重要"], ["簡単", "易しい"], ["有名", "人気"], ["最近", "このごろ"],
  ["案内", "紹介"], ["説明", "紹介"], ["心配", "不安"], ["残念", "悲しい"],
  ["方法", "やり方"], ["場合", "とき"], ["目的", "目標"], ["関係", "つながり"],
  ["影響", "効果"], ["改善", "直す"], ["確認", "調べる"], ["提案", "意見"],
  ["信頼", "信用"], ["尊敬", "感謝"], ["努力", "練習"], ["経験", "体験"],
  ["情報", "記事"], ["価格", "値段"], ["顧客", "客"], ["担当", "責任"],
  ["避ける", "逃げる"], ["守る", "支える"], ["示す", "表す"], ["頼る", "任せる"],
];
const SYNONYMS = new Map<string, string[]>();
for (const [a, b] of SYNONYM_PAIRS) {
  SYNONYMS.set(a, [...(SYNONYMS.get(a) ?? []), b]);
  SYNONYMS.set(b, [...(SYNONYMS.get(b) ?? []), a]);
}
function senseTokens(zh: string): string[] {
  return zh.split(/\s*\/\s*|；|;/).map((s) => s.replace(/[（(].*?[）)]/g, "").trim()).filter(Boolean);
}
export function synonymsOf(w: VWord, limit = 6): VWord[] {
  const out: VWord[] = [];
  const seen = new Set<string>([w.id]);
  for (const name of SYNONYMS.get(w.word) ?? []) {
    const target = ALL_WORDS.find((o) => o.word === name);
    if (target && !seen.has(target.id)) { seen.add(target.id); out.push(target); }
  }
  const tokens = new Set(senseTokens(w.zh));
  if (tokens.size) {
    for (const o of ALL_WORDS) {
      if (out.length >= limit) break;
      if (seen.has(o.id) || o.word === w.word) continue;
      if (senseTokens(o.zh).some((t) => tokens.has(t))) {
        seen.add(o.id);
        out.push(o);
      }
    }
  }
  return out.slice(0, limit);
}
