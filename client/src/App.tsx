import {
  createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type PointerEvent as ReactPointerEvent, type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, Bird, BookOpen, BookOpenText, Bookmark, CalendarCheck, Check,
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, CloudRain, Delete,
  Droplets, Ear, Eye, EyeOff, FileDown, Flag, Flame, GraduationCap,
  Headphones, History, Home, Keyboard, Layers, Lightbulb, ListChecks, ListMusic,
  MessageCircle, MoonStar, Newspaper, NotebookPen, Pause, PenLine, Play, Plus, Search, Settings, Shuffle,
  Mic, SkipBack, SkipForward, Square, SlidersHorizontal, MoreHorizontal, Star, Target, Trophy, Upload, Pencil, FileText, RotateCcw,
  Trash2, Undo2, User, Volume2, VolumeX, Waves, Wheat, X, Zap,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { KANA, KANA_DAKUON, KANA_YOUON, KANJI, type Kana } from "./data";
import { KANA_STROKES } from "./kanaStrokes";
import { LESSONS, QUIZ_BANK } from "./lessons";
import { WORD_CLIPS, LESSON_CLIPS } from "./wordAudio";
import { EXPAND_WORD_CLIPS, EXPAND_GRAMMAR_CLIPS } from "./expandAudio";
import { KANA_AUDIO } from "./kanaAudio";
import {
  ALL_WORDS, BOOKS, UNGROUPED, adjFormsOf, antonymsOf, bookUnits, bookWords, confuseOf,
  displayUnit, familyOf, formsOf, kanjiParts, loanwordOriginOf, matchBuiltin,
  posLabel, registerCustomWords, searchWords, synonymsOf,
  toRomaji, verbFormsOf, wordById, type VWord,
} from "./vocab";
import { parseImportFile, type ImportProgress, type ImportRow } from "./importParse";
import homeBg from "./assets/home-bg.webp";
import {
  COURSE_CONTENT, LISTENING_ITEMS, LISTENING_EXTERNAL, N5_MOCK_ITEMS, N5_SECTION_ITEMS,
  READING_ITEMS, READING_EXTERNAL,
  type ContentLine, type ContentQuestion, type ExternalResource, type QuizContentItem,
} from "./contentBatch";
import {
  COURSE_CONTENT_2, LISTENING_ITEMS_2, N5_MOCK_ITEMS_2, N5_SECTION_ITEMS_2, READING_ITEMS_2,
} from "./contentBatch2";
import {
  LISTENING_ITEMS_3, LISTENING_ITEMS_4, N2_MOCK_ITEMS, N2_SECTION_ITEMS,
  N3_MOCK_ITEMS, N3_SECTION_ITEMS, N4_MOCK_ITEMS, N4_SECTION_ITEMS,
  READING_ITEMS_3, READING_ITEMS_4,
} from "./contentBatch3";
import { COURSE_CONTENT_3 } from "./contentBatch4";
import { CONTENT_CLIPS } from "./contentAudio";
import { drawFromBank, expandContentBank, expandListeningBank, grammarPointBank, lessonCheckBank, shuffleArr, type BankQuestion } from "./questionBank";
import { GRAMMAR_EXPAND } from "./grammarExpand";
import { LESSON_CULTURE, LESSON_CULTURE_JP } from "./lessonExtras";
import { ARTICLE_NOTES, grammarHitsOf, hardSentencesOf } from "./readingAnalysis";
import { ARTICLE_NOTES_JP } from "./readingNotesJp";

// 合并（课程第1–25课全满、阅读/听力各48含N3/N2、N5–N2分项与模拟卷）
const ALL_COURSE_CONTENT = [...COURSE_CONTENT, ...COURSE_CONTENT_2, ...COURSE_CONTENT_3];
const ALL_READING_ITEMS = [...READING_ITEMS, ...READING_ITEMS_2, ...READING_ITEMS_3, ...READING_ITEMS_4];
const ALL_LISTENING_ITEMS = [...LISTENING_ITEMS, ...LISTENING_ITEMS_2, ...LISTENING_ITEMS_3, ...LISTENING_ITEMS_4];
const ALL_N5_SECTION_ITEMS: Record<string, QuizContentItem[]> = Object.fromEntries(
  Object.keys(N5_SECTION_ITEMS).map((k) => [k, [...(N5_SECTION_ITEMS[k] ?? []), ...(N5_SECTION_ITEMS_2[k] ?? [])]]),
);
const SECTION_ITEMS_BY_LEVEL: Record<string, Record<string, QuizContentItem[]>> = {
  N5: ALL_N5_SECTION_ITEMS, N4: N4_SECTION_ITEMS, N3: N3_SECTION_ITEMS, N2: N2_SECTION_ITEMS,
};
const MOCK_BY_LEVEL: Record<string, { label: string; items: QuizContentItem[] }[]> = {
  N5: [
    { label: "模拟试卷 · 第一套", items: N5_MOCK_ITEMS },
    { label: "模拟试卷 · 第二套", items: N5_MOCK_ITEMS_2 },
  ],
  N4: [{ label: "模拟试卷", items: N4_MOCK_ITEMS }],
  N3: [{ label: "模拟试卷", items: N3_MOCK_ITEMS }],
  N2: [{ label: "模拟试卷", items: N2_MOCK_ITEMS }],
};

type State = ApiResponse<typeof api, "getState">;
type Card = State["cards"][number];
type Grade = "known" | "fuzzy" | "forgot";
type Tab = "home" | "library" | "course" | "special" | "mine";

// 配套课程表：只有列在这里的词书有配套课程（课程与词书默认联动，换词书时弹窗问是否同步）。
// 目前只有《大家的日语初级1》一套三本配套教材；JLPT 词书、自制词书没有配套课程，换过去保留原课程。
const COURSE_BOOKS: Record<string, { name: string; range: string }> = {
  minna1: { name: "大家的日语初级1", range: "第1–25课" },
};

interface ListenSettings {
  mode: "basic" | "advanced" | "speed"; // 基础=单词+词义 / 进阶=单词+例句 / 速刷=仅单词
  spellOut: boolean; // 单词拼读：逐假名读一遍
  repeat: number; // 单词播放次数，0 = 无限
  slowExample: boolean; // 慢速重播例句
  playMeaning: boolean; // 播放单词释义（中文）
  playExZh: boolean; // 播放例句译文（中文）
  speed: number; // 1.0 / 1.2 / 1.4
}
interface DictationSettings {
  mode: "sound" | "meaning"; // 听发音（写单词/释义）/ 听释义（写单词）
  plays: number; // 每词播放次数 1/2/3
  interval: number; // 播放间隔秒 2/4/6/8
  autoNext: boolean; // 自动播放下一词
}
interface Prefs {
  autoplay: boolean;
  spelling: boolean;
  groupSize: number;
  reviewGroup: number; // 0 = 全部
  listenChoose: boolean;
  mnemonicOrder: "example" | "kanji";
  mnemonicSeq?: string[]; // 旧版助记页签顺序（已停用，仅兼容旧偏好 JSON）
  tabSeq?: string[]; // 背词页选项卡顺序（关联词/动词变体/形容词变体/词组）
  splitMnemonic: boolean;
  confusion: boolean;
  scene: string; // 沉浸场景 id，"off" 为关闭
  browseMode?: "browse" | "recall"; // 沉浸刷词：浏览 / 回想
  quickGroupSize?: number; // 快速背词一次背多少个（组大小），缺省 15
  wrongRanges?: string[]; // 错词本时间导航显示的档位 key；缺省 = 今天/一周/全部，只留一个时整栏隐藏
  includeNewbook?: boolean; // 生词本的词是否加入 Learn/Review 队列（计划卡勾选）
  showAllBooks?: boolean; // 词库页是否显示「全部词书」板块；缺省显示，隐藏后在学习偏好里重新打开
  courseBookId?: string; // 当前课程对应的词书 id（与在学词书默认联动，换词书弹窗确认后才同步）；缺省 minna1
  learnScope?: { bookId: string; units: string[] } | null; // 选择学习范围（课次/单元）
  listen?: ListenSettings;
  dictation?: DictationSettings;
  grammarExamples?: "one" | "all" | "none"; // 语法例句显示：只显1句（默认）/全部显示/全部隐藏
  listenSpeed?: number; // 听力倍速 0.5/0.75/1/1.25/1.5，记住选择
  shadowGap?: number; // 影子跟读留白秒数，记住选择
  reviewChecks?: Record<string, boolean>; // 每课复习清单自检勾选
}
const DEFAULT_LISTEN: ListenSettings = {
  mode: "basic", spellOut: false, repeat: 1, slowExample: false,
  playMeaning: true, playExZh: false, speed: 1,
};
const DEFAULT_DICTATION: DictationSettings = {
  mode: "sound", plays: 2, interval: 4, autoNext: true,
};
const DEFAULT_PREFS: Prefs = {
  autoplay: true, spelling: true, groupSize: 5, reviewGroup: 20,
  listenChoose: false, mnemonicOrder: "example", splitMnemonic: true, confusion: true,
  scene: "off", browseMode: "browse", includeNewbook: true, showAllBooks: true, learnScope: null,
  listen: DEFAULT_LISTEN, dictation: DEFAULT_DICTATION,
};

// 背词页下方四个选项卡（形式参考识日，只借鉴形式）：顺序可在
// 「选项卡排序设置」里拖拽/上下箭头调整，存 prefs.tabSeq 记住。
const TAB_LABELS: Record<string, string> = {
  related: "关联词", verbForms: "动词变体", adjForms: "形容词变体", phrases: "词组",
};
const TAB_KEYS = ["related", "verbForms", "adjForms", "phrases"];
function tabSeqOf(prefs: Prefs): string[] {
  const seq = (prefs.tabSeq ?? []).filter((k) => k in TAB_LABELS);
  for (const k of TAB_KEYS) if (!seq.includes(k)) seq.push(k);
  return seq;
}

/** 从词书列表进入刷词/听写/拼写时：从当前词开始，进度回写列表高亮 */
interface SessionSync {
  startId?: string;
  onProgress?: (wordId: string) => void;
}
type Screen =
  | { kind: "tab" }
  | { kind: "search" }
  | { kind: "word"; id: string }
  | { kind: "book"; bookId: string }
  | { kind: "switchBook" }
  | { kind: "allBooks" }
  | { kind: "importBook" }
  | { kind: "manageCustom"; bookId: number }
  | { kind: "learnedList"; which: "recent" | "all" }
  | { kind: "study"; mode: "learn" | "review" | "custom"; words: VWord[]; title: string;
      progressBase?: number; progressTotal?: number; free?: boolean }
  | ({ kind: "browse"; words: VWord[]; title: string } & SessionSync)
  | { kind: "quick"; words: VWord[]; title: string }
  | ({ kind: "listen"; words: VWord[]; title: string } & SessionSync)
  | ({ kind: "dictation"; words: VWord[]; title: string } & SessionSync)
  | ({ kind: "spelling"; words: VWord[]; title: string } & SessionSync)
  | { kind: "export"; words: VWord[]; title: string }
  | { kind: "list"; words: VWord[]; title: string; customBookId?: number }
  | { kind: "sentences" }
  | { kind: "notes" }
  | { kind: "prefs" }
  | { kind: "grammar" }
  | { kind: "grammarUnit"; level: string; unitIdx: number }
  | { kind: "courseLesson"; lessonNo: number }
  | { kind: "courseSection"; lessonNo: number; section: "dialogue" | "listening" | "reading" | "exercise" | "kanji" | "culture" | "review" }
  | { kind: "hall"; hall: "reading" | "listening" }
  | { kind: "hallItem"; hall: "reading" | "listening"; id: string }
  | { kind: "quizHub" }
  | { kind: "quizHistory" }
  | { kind: "quizSection"; level: string; section: string }
  | { kind: "lesson"; id: string }
  | { kind: "lessonWords"; lessonNo: number }
  | { kind: "quiz" }
  | { kind: "unitTest" }
  | { kind: "kana" }
  | { kind: "kanji" };

interface AppCtx {
  state: State;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  bookId: string;
  courseBookId: string;
  /** 换在学词书：新词书有配套课程且与当前课程不同时弹窗问是否同步课程；无配套课程保留原课程 */
  switchBook: (bookId: string, onDone?: () => void) => void;
  setCourseBookId: (bookId: string) => void;
  cardMap: Map<string, Card>;
  push: (s: Screen) => void;
  pop: () => void;
  replace: (s: Screen) => void;
  goTab: (t: Tab) => void;
  lastWordId: string | null;
  markLastWord: (wordId: string) => void;
  startLearn: (exclude?: Set<string>, opts?: { free?: boolean }) => void;
  startReview: () => void;
  notify: (msg: string) => void;
}
const Ctx = createContext<AppCtx | null>(null);
function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("ctx");
  return c;
}

// ---------- 工具 ----------
export function todayStr(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}
function isStudied(c: Card | undefined): boolean {
  return !!c && c.correct + c.wrong > 0;
}
/**
 * 是否在错词本里：答错过（非 Learn 自评模糊/忘记、听写写错、做题选错计入
 * answerWrong，拼写拼错计入 spellWrong），且没有被批量移出（移出只隐藏，次数保留）。
 * 只有 Learn 新学自评模糊/忘记不算答错、只进生词本。
 */
function isInWrongBook(c: Card | undefined): boolean {
  return !!c && c.answerWrong + c.spellWrong > 0 && !c.wrongCleared;
}
function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} 分钟`;
  return `${Math.floor(m / 60)} 小时 ${m % 60} 分`;
}

// ---------- 音频：全部内置预录，不依赖设备语音合成 ----------
// 每个词四段内置音频：日语读音 / 中文释义 / 例句 / 例句译文（另有额外例句），
// 见 wordAudio.ts 与 DATA-PLAN.md。平板 WebView 没有日语/中文语音包时旧版
// speechSynthesis 会静默无声，所以这里只播文件，失败时可见提示并继续队列。
export interface ClipSeg {
  src?: string; // 内置音频地址；缺省时只停顿 pauseMs
  rate?: number;
  pauseMs?: number; // 段后停顿
  label?: string; // 失败提示用的人话标签，如「释义」
  notice?: string; // 播到待生成音频时的可见提示（不静默跳过）
}
export interface PlayToken {
  cancelled: boolean;
  paused: boolean;
}
export function newPlayToken(): PlayToken {
  return { cancelled: false, paused: false };
}

let playerEl: HTMLAudioElement | null = null;
let audioEpoch = 0; // stopAudio 自增，作废所有进行中的一次性播放
let audioErrorHandler: ((msg: string) => void) | null = null;
export function setAudioErrorHandler(fn: ((msg: string) => void) | null) {
  audioErrorHandler = fn;
}
function reportAudioError(label?: string) {
  audioErrorHandler?.(label ? `「${label}」这段音频没能播放，已跳过继续` : "这段音频没能播放，已跳过继续");
}
function getPlayer(): HTMLAudioElement {
  if (!playerEl) {
    playerEl = new Audio();
    playerEl.preload = "auto";
  }
  return playerEl;
}
/**
 * 在点击手势内同步「解锁」共享音频元素：随身听/听写点入口直接开播时，
 * 挂载后的自动播放才不会被 WebView 的自动播放策略拦下。
 */
export function primeAudio() {
  const el = getPlayer();
  const anyClip = KANA_AUDIO["あ"]?.kana;
  if (!anyClip || !el.paused) return;
  el.muted = true;
  el.src = anyClip;
  void el.play().then(() => {
    el.pause();
    el.currentTime = 0;
    el.muted = false;
  }).catch(() => { el.muted = false; });
}
export function stopAudio() {
  audioEpoch += 1;
  if (playerEl) playerEl.pause();
}

/** 可暂停的等待：暂停期间不计时，取消立即返回 false */
export async function waitMs(ms: number, token: PlayToken): Promise<boolean> {
  let waited = 0;
  while (waited < ms) {
    if (token.cancelled) return false;
    if (!token.paused) waited += 60;
    await new Promise((r) => setTimeout(r, 60));
  }
  return !token.cancelled;
}

/** 播一段内置音频；失败可见提示后照常 resolve，队列不卡死。返回 false = 已取消 */
async function playOne(seg: ClipSeg, token: PlayToken): Promise<boolean> {
  if (seg.notice) audioErrorHandler?.(seg.notice);
  if (!seg.src) return waitMs(seg.pauseMs ?? 0, token);
  const el = getPlayer();
  duckAmbient();
  el.muted = false;
  el.volume = 1;
  el.playbackRate = seg.rate ?? 1;
  if (el.src !== new URL(seg.src, window.location.href).href) el.src = seg.src;
  else el.currentTime = 0;
  let started = false;
  let failed = false;
  try {
    await el.play();
    started = true;
  } catch {
    failed = true;
  }
  if (failed) {
    if (!token.cancelled) reportAudioError(seg.label);
    return waitMs(250, token);
  }
  void started;
  const startedAt = Date.now();
  let pausedAccum = 0;
  let pauseStart = 0;
  for (;;) {
    if (token.cancelled) { el.pause(); return false; }
    if (token.paused) {
      if (!el.paused) { el.pause(); pauseStart = Date.now(); }
    } else if (el.paused && !el.ended) {
      if (pauseStart) { pausedAccum += Date.now() - pauseStart; pauseStart = 0; }
      try { await el.play(); } catch { reportAudioError(seg.label); return true; }
    }
    if (el.ended) break;
    if (el.error) { reportAudioError(seg.label); break; }
    // 防卡死上限：按真实时长估算，超时就继续下一段
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 8;
    const budget = (dur * 1000) / Math.max(0.4, seg.rate ?? 1) + 4000;
    if (Date.now() - startedAt - pausedAccum > budget) break;
    await new Promise((r) => setTimeout(r, 60));
  }
  if (seg.pauseMs) return waitMs(seg.pauseMs, token);
  return !token.cancelled;
}

/** 顺序播放一段队列，预加载下一条；返回 false = 被取消（切词/暂停外的新队列） */
export async function playQueue(segs: ClipSeg[], token: PlayToken): Promise<boolean> {
  for (let i = 0; i < segs.length; i++) {
    if (token.cancelled) return false;
    const next = segs[i + 1]?.src;
    if (next) { const pre = new Audio(); pre.preload = "auto"; pre.src = next; }
    if (!await playOne(segs[i] as ClipSeg, token)) return false;
  }
  return !token.cancelled;
}

/** 一次性播放（按钮朗读）：新播放自动打断旧的 */
function playOnce(segs: ClipSeg[], onEnd?: () => void) {
  stopAudio();
  const epoch = audioEpoch;
  const token = newPlayToken();
  const watcher = setInterval(() => {
    if (epoch !== audioEpoch) { token.cancelled = true; clearInterval(watcher); }
  }, 80);
  void playQueue(segs, token).then(() => { clearInterval(watcher); onEnd?.(); });
}

function clipsOf(w: VWord) {
  const id = w.audioId ?? w.id;
  const full = WORD_CLIPS[id];
  if (full) return full;
  // N4/N3/N2 扩充词：中文释义/例句/译文三段预录，读音 r 为空、走假名拼读
  const ex = EXPAND_WORD_CLIPS[id];
  return ex ? { r: "", z: ex.z, e: ex.e, ez: ex.ez, x: [] as string[] } : undefined;
}
/**
 * 读音播放段：有内置音频直接播；自制词书的新词没有预录读音时，
 * 用内置假名音频按读音逐音拼读（有读音才拼得出来），不依赖设备语音。
 */
function readingSegs(w: VWord, rate = 1): ClipSeg[] {
  const c = clipsOf(w);
  if (c?.r) return [{ src: c.r, rate, pauseMs: 300, label: `${w.word}读音` }];
  if (w.reading && /[぀-ゟ゠-ヿ]/.test(w.reading)) return spellOutSegs(w, rate);
  return [{ notice: `「${w.word}」还没填假名读音，补上读音后就能拼读发音`, pauseMs: 400 }];
}
/** 单词读音 + 例句朗读（学习页自动发音） */
export function playWord(w: VWord, rate = 1, onEnd?: () => void) {
  const c = clipsOf(w);
  if (!c) {
    const segs = readingSegs(w, rate);
    if (w.exJp) {
      segs.push({ notice: `「${w.word}」例句音频待生成，先看文字例句`, pauseMs: 500 });
    }
    playOnce(segs, onEnd);
    return;
  }
  playOnce([
    ...readingSegs(w, rate),
    { src: c.e, rate, label: `${w.word}例句` },
  ], onEnd);
}
/** 只读单词读音（听写/听音选义/拼写） */
export function playReading(w: VWord, rate = 1, onEnd?: () => void) {
  playOnce(readingSegs(w, rate), onEnd);
}
/** 朗读某个词的第 idx 条例句（0 = 主例句，1.. = 额外例句） */
export function playExample(w: VWord, idx = 0, rate = 1) {
  const c = clipsOf(w);
  const src = c ? (idx === 0 ? c.e : c.x[idx - 1]) : undefined;
  if (!src) {
    audioErrorHandler?.(`「${w.word}」例句音频待生成，先看文字例句`);
    return;
  }
  playOnce([{ src, rate, label: `${w.word}例句` }]);
}
/** 句库例句：按词 + 例句原文找回内置音频 */
export function playSentence(wordId: string, jp: string) {
  const w = wordById.get(wordId);
  if (w) {
    if (w.exJp === jp) { playExample(w, 0); return; }
    const i = w.extraExamples.findIndex((e) => e.jp === jp);
    if (i >= 0) { playExample(w, i + 1); return; }
  }
  const src = LESSON_CLIPS[jp] ?? EXPAND_GRAMMAR_CLIPS[jp];
  if (src) { playOnce([{ src, label: "例句" }]); return; }
  reportAudioError("例句");
}
/** 语法课例句朗读 */
export function playLessonExample(jp: string) {
  const src = LESSON_CLIPS[jp] ?? EXPAND_GRAMMAR_CLIPS[jp];
  if (!src) { audioErrorHandler?.("这句例句音频待生成，先看文字例句"); return; }
  playOnce([{ src, label: "例句" }]);
}

const KATA_TO_HIRA_AUDIO = (s: string) =>
  s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** 单词拼读：用内置假名音频逐个音拍读一遍（っ/ー 以短停顿代替） */
export function spellOutSegs(w: VWord, rate = 1): ClipSeg[] {
  const reading = KATA_TO_HIRA_AUDIO(w.reading);
  const units: string[] = [];
  for (const c of reading) {
    if ("ゃゅょぁぃぅぇぉ".includes(c) && units.length) units[units.length - 1] += c;
    else units.push(c);
  }
  return units.map((u) => {
    const src = KANA_AUDIO[u]?.kana;
    return src
      ? { src, rate: Math.min(1, rate), pauseMs: 140, label: `拼读${u}` }
      : { pauseMs: 220, label: `拼读${u}` };
  });
}

/**
 * 五十音发音：播内置预录 mp3，不依赖设备日语语音包。
 * 必须在点击手势内同步调用；失败时回调 onFail 给出可见提示。
 */
function playKana(kana: Kana, kind: "kana" | "ex", onFail: () => void) {
  const src = KANA_AUDIO[kana.hira]?.[kind];
  if (!src) { onFail(); return; }
  stopAudio();
  duckAmbient();
  const el = getPlayer();
  el.muted = false;
  el.volume = 1;
  el.playbackRate = 1;
  el.src = src;
  void el.play().catch(() => onFail());
}

// ---------- 沉浸场景环境音（WebAudio 合成，原创音效，音量克制） ----------
interface SceneDef { id: string; name: string; desc: string; grad: string }
const SCENES: SceneDef[] = [
  { id: "off", name: "关闭场景", desc: "安静学习", grad: "linear-gradient(145deg,#e8e6e1,#cfccc4)" },
  { id: "waves", name: "白浪逐沙", desc: "海浪一层层漫上沙滩", grad: "linear-gradient(145deg,#a8c8dc,#5b84a0)" },
  { id: "rain", name: "闲时听雨", desc: "窗外的雨声", grad: "linear-gradient(145deg,#b9c4cc,#71828e)" },
  { id: "wheat", name: "风吹麦浪", desc: "风过麦田的沙沙声", grad: "linear-gradient(145deg,#e6d29a,#b89b57)" },
  { id: "birds", name: "林间鸟语", desc: "清晨林子里的鸟鸣", grad: "linear-gradient(145deg,#b5d2ae,#6d9471)" },
  { id: "fire", name: "暖意篝火", desc: "柴火噼啪作响", grad: "linear-gradient(145deg,#eebd93,#c07a45)" },
  { id: "crickets", name: "夏夜虫鸣", desc: "夏夜的蟋蟀声", grad: "linear-gradient(145deg,#8d97b8,#4c5578)" },
  { id: "stream", name: "潺潺流溪", desc: "山间小溪的水声", grad: "linear-gradient(145deg,#a9d4cf,#5e9991)" },
];
function sceneName(id: string): string {
  return SCENES.find((s) => s.id === id)?.name ?? "关闭场景";
}

let ambientCtx: AudioContext | null = null;
let ambientMaster: GainNode | null = null;
let ambientBase = 0.05;
let ambientScene = "off";
let ambientCleanup: (() => void)[] = [];
let ambientRefs = 0;
let duckTimer: ReturnType<typeof setTimeout> | null = null;

function noiseSource(ctx: AudioContext, brown = false): AudioBufferSourceNode {
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    } else {
      data[i] = white;
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

function buildScene(ctx: AudioContext, out: GainNode, scene: string): () => void {
  const stops: (() => void)[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const noiseLayer = (opts: {
    brown?: boolean; type: BiquadFilterType; freq: number; q?: number; gain: number;
    lfoFreq?: number; lfoDepth?: number; sweepTo?: number;
  }) => {
    const src = noiseSource(ctx, opts.brown);
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.frequency.value = opts.freq;
    filter.Q.value = opts.q ?? 0.6;
    const g = ctx.createGain();
    g.gain.value = opts.gain;
    src.connect(filter).connect(g).connect(out);
    src.start();
    stops.push(() => { try { src.stop(); } catch { /* 已停 */ } });
    if (opts.lfoFreq && opts.lfoDepth) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = opts.lfoFreq;
      const depth = ctx.createGain();
      depth.gain.value = opts.lfoDepth;
      lfo.connect(depth).connect(g.gain);
      lfo.start();
      stops.push(() => { try { lfo.stop(); } catch { /* 已停 */ } });
    }
    if (opts.sweepTo) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const depth = ctx.createGain();
      depth.gain.value = (opts.sweepTo - opts.freq) / 2;
      const offset = ctx.createConstantSource();
      offset.offset.value = (opts.sweepTo + opts.freq) / 2;
      lfo.connect(depth).connect(filter.frequency);
      offset.connect(filter.frequency);
      lfo.start(); offset.start();
      stops.push(() => { try { lfo.stop(); offset.stop(); } catch { /* 已停 */ } });
    }
  };
  const chirp = (f0: number, f1: number, dur: number, vol: number, type: OscillatorType = "sine") => {
    const osc = ctx.createOscillator();
    osc.type = type;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  };
  const schedule = (fn: () => void, minMs: number, maxMs: number) => {
    const tick = () => {
      fn();
      timers.push(setTimeout(tick, minMs + Math.random() * (maxMs - minMs)));
    };
    timers.push(setTimeout(tick, minMs + Math.random() * (maxMs - minMs)));
  };

  switch (scene) {
    case "waves":
      ambientBase = 0.075;
      noiseLayer({ brown: true, type: "lowpass", freq: 520, gain: 0.85, lfoFreq: 0.09, lfoDepth: 0.4 });
      noiseLayer({ type: "bandpass", freq: 900, q: 0.4, gain: 0.12, lfoFreq: 0.09, lfoDepth: 0.09 });
      break;
    case "rain":
      ambientBase = 0.05;
      noiseLayer({ type: "bandpass", freq: 1700, q: 0.35, gain: 0.5 });
      noiseLayer({ brown: true, type: "lowpass", freq: 380, gain: 0.5 });
      break;
    case "wheat":
      ambientBase = 0.05;
      noiseLayer({ type: "bandpass", freq: 480, q: 0.8, gain: 0.55, sweepTo: 950, lfoFreq: 0.07, lfoDepth: 0.22 });
      noiseLayer({ type: "highpass", freq: 3200, gain: 0.05, lfoFreq: 0.11, lfoDepth: 0.03 });
      break;
    case "birds":
      ambientBase = 0.055;
      noiseLayer({ type: "bandpass", freq: 600, q: 0.5, gain: 0.16, sweepTo: 900, lfoFreq: 0.06, lfoDepth: 0.07 });
      schedule(() => {
        const base = 2200 + Math.random() * 1400;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          timers.push(setTimeout(
            () => chirp(base, base * (1.15 + Math.random() * 0.25), 0.14, 0.16),
            i * (170 + Math.random() * 90),
          ));
        }
      }, 900, 3400);
      break;
    case "fire":
      ambientBase = 0.065;
      noiseLayer({ brown: true, type: "lowpass", freq: 420, gain: 0.8, lfoFreq: 0.35, lfoDepth: 0.18 });
      schedule(() => chirp(90 + Math.random() * 160, 45, 0.05, 0.5, "triangle"), 120, 900);
      schedule(() => chirp(1400 + Math.random() * 1800, 700, 0.03, 0.1, "square"), 300, 1600);
      break;
    case "crickets": {
      ambientBase = 0.05;
      noiseLayer({ brown: true, type: "lowpass", freq: 300, gain: 0.22 });
      for (const freq of [4250, 4680]) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.028;
        const gate = ctx.createOscillator();
        gate.type = "square";
        gate.frequency.value = freq === 4250 ? 17 : 13;
        const gateDepth = ctx.createGain();
        gateDepth.gain.value = 0.026;
        gate.connect(gateDepth).connect(g.gain);
        osc.connect(g).connect(out);
        osc.start(); gate.start();
        stops.push(() => { try { osc.stop(); gate.stop(); } catch { /* 已停 */ } });
      }
      break;
    }
    case "stream":
      ambientBase = 0.045;
      noiseLayer({ type: "bandpass", freq: 1150, q: 0.45, gain: 0.5, lfoFreq: 6.5, lfoDepth: 0.1 });
      noiseLayer({ type: "highpass", freq: 3800, gain: 0.1, lfoFreq: 9, lfoDepth: 0.05 });
      noiseLayer({ brown: true, type: "lowpass", freq: 500, gain: 0.35 });
      break;
    default:
      ambientBase = 0.05;
  }
  return () => {
    timers.forEach(clearTimeout);
    stops.forEach((fn) => fn());
  };
}

function startAmbient(scene: string) {
  if (scene === "off") { stopAmbient(); return; }
  if (typeof window === "undefined" || !("AudioContext" in window)) return;
  if (!ambientCtx) ambientCtx = new AudioContext();
  const ctx = ambientCtx;
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  if (ambientScene === scene && ambientMaster) return;
  ambientCleanup.forEach((fn) => fn());
  ambientCleanup = [];
  if (ambientMaster) { try { ambientMaster.disconnect(); } catch { /* 已断开 */ } }
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  ambientMaster = master;
  ambientScene = scene;
  ambientCleanup = [buildScene(ctx, master, scene)];
  master.gain.setTargetAtTime(ambientBase, ctx.currentTime, 0.7);
}

function stopAmbient() {
  ambientScene = "off";
  if (ambientCtx && ambientMaster) {
    const master = ambientMaster;
    const cleanup = ambientCleanup;
    master.gain.setTargetAtTime(0, ambientCtx.currentTime, 0.35);
    setTimeout(() => {
      cleanup.forEach((fn) => fn());
      try { master.disconnect(); } catch { /* 已断开 */ }
    }, 900);
  } else {
    ambientCleanup.forEach((fn) => fn());
  }
  ambientCleanup = [];
  ambientMaster = null;
}

/** 单词发音时把环境音压低，避免盖过读音 */
function duckAmbient() {
  if (!ambientCtx || !ambientMaster || ambientScene === "off") return;
  ambientMaster.gain.setTargetAtTime(ambientBase * 0.28, ambientCtx.currentTime, 0.12);
  if (duckTimer) clearTimeout(duckTimer);
  duckTimer = setTimeout(() => {
    if (ambientCtx && ambientMaster && ambientScene !== "off") {
      ambientMaster.gain.setTargetAtTime(ambientBase, ambientCtx.currentTime, 0.5);
    }
  }, 2800);
}

/** 学习页/拼写页挂载期间播放所选场景，离开自动停 */
function useAmbient(scene: string) {
  useEffect(() => {
    if (scene === "off") return;
    ambientRefs += 1;
    startAmbient(scene);
    return () => {
      ambientRefs -= 1;
      if (ambientRefs <= 0) { ambientRefs = 0; stopAmbient(); }
    };
  }, [scene]);
}

function AudioBtn({ w, readingOnly, label }: { w: VWord; readingOnly?: boolean; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label ?? `朗读 ${w.word}`}
      onClick={(e) => { e.stopPropagation(); if (readingOnly) playReading(w); else playWord(w); }}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--accent)] transition hover:bg-[var(--surface-alt)]"
    >
      <Volume2 size={18} strokeWidth={1.5} />
    </button>
  );
}

// ---------- 说明书：每页标题旁「? 说明书」，点开底部弹层看用法 ----------
// 页面上只留标题、计数和操作控件；原来散在各页的说明文字都收进这里。
interface ManualSection { heading?: string; items: string[] }
interface Manual { title: string; sections: ManualSection[] }
// 扩充词/语法例句音频待生成实际计数（说明书与页面共用，生成多少算多少）
const EXPAND_PENDING_BY_LEVEL: Record<string, number> = { N4: 0, N3: 0, N2: 0 };
for (const w of ALL_WORDS) {
  if (w.pendingAudio && w.id.startsWith("x")) {
    EXPAND_PENDING_BY_LEVEL[w.level] = (EXPAND_PENDING_BY_LEVEL[w.level] ?? 0) + 1;
  }
}
const EXPAND_PENDING_TOTAL = Object.values(EXPAND_PENDING_BY_LEVEL).reduce((n, v) => n + v, 0);
function grammarPendingOf(level?: string): number {
  let n = 0;
  for (const [lv, units] of Object.entries(GRAMMAR_EXPAND)) {
    if (level && lv !== level) continue;
    for (const u of units) for (const t of u.points) {
      for (const s of [t[3], t[6], t[9]]) {
        if (!LESSON_CLIPS[s] && !EXPAND_GRAMMAR_CLIPS[s]) n++;
      }
    }
  }
  return n;
}
const GRAMMAR_PENDING_TOTAL = grammarPendingOf();
const MANUALS = {
  home: { title: "首页", sections: [{ items: [
    "Learn 学今日新词，Review 按遗忘曲线复习到期词；数字是待学/待复习个数。",
    "点在学词书名进词书列表；下拉或点放大镜搜词。",
    "签到打卡记连续天数；底部可进课程、测验、五十音、汉字。",
    "底部导航：首页 / 词库 / 课程 / 专项 / 我的。",
    "每日新词量在「词库 · 计划」里改，首页 Learn 同步。",
  ] }] },
  library: { title: "词库", sections: [
    { heading: "当前计划", items: [
      "计划卡是正在学的词书：点封面看单词表，右上角「…」里可选学习范围、导出词表、管理词书（自制词书）、重学词书。",
      "勾选「生词本」后，生词本的词会加入 Learn / Review 队列；取消勾选则不进队列，生词本本身保留。",
      "「每日自由学」不受每日计划限制学一组；「制定计划」改每日新词（只能选 5 的倍数，首页 Learn 同步）。",
      "选择学习范围：只学勾选的课次/单元，Learn 只从这些范围出新词；全选等于不限定。",
      `JLPT 词书是累计制：N4 含 N5+N4、N3 含 N5–N3、N2 含 N5–N2（考试也考低级别词，已学词共用进度不重复学），词数如实显示；JLPT 无官方词表，级别按公开资料标注，N1 保持现状。N4–N2 扩充词共 2120 个，中文释义/例句预录音频${EXPAND_PENDING_TOTAL === 0 ? "已全部生成" : `还差 ${EXPAND_PENDING_TOTAL} 个词待生成（N4 ${EXPAND_PENDING_BY_LEVEL.N4}、N3 ${EXPAND_PENDING_BY_LEVEL.N3}、N2 ${EXPAND_PENDING_BY_LEVEL.N2}）`}，读音用假名拼读；橙色提示是当前词书里待生成的词数${EXPAND_PENDING_TOTAL === 0 ? "" : "，可导出待生成词表发给 Theodore 批量生成"}。`,
    ] },
    { heading: "查单词、全部词书与单词本", items: [
      "查单词在计划上方，可搜汉字、假名、罗马音、中文意思。",
      "全部词书默认露两本，点「查看全部词书」单独跳转到词书列表页（搜索、全部/学过/单词本/自制页签），返回回到词库；点词书卡进单词表，「设为在学词书」切换当前计划，进度各自保留。",
      "词书与课程默认联动：换到有配套课程的词书时会弹窗问是否同步课程；换到 JLPT、自制等没有配套课程的词书，只换词书、保留原课程。两边进度分别保存。",
      "「换本词书」搜索/按分类切换；「自制词书」导入自己的词表。",
      "全部词书板块可隐藏：点板块标题旁的眼睛图标隐藏，隐藏后词库页不再显示，「换本词书」照常可用；想恢复显示去「我的学习 → 学习偏好」打开「全部词书板块」。",
      "生词本：Learn 新学自评模糊/忘记自动加入。错词本：Review 模糊/忘记、听写写错、拼写拼错、做题选错记入；Learn 新学模糊/忘记不算答错。",
    ] },
  ] },
  book: { title: "词书列表", sections: [{ items: [
    "点单词展开/收起读音与释义并高亮当前词；眼睛图标显示/隐藏全部释义（点开的词保留）。",
    "状态页签按未学习/复习中/复习完成/已标熟筛选；「按单元筛选」可只看某些单元，或自定义选词圈一批词。",
    "筛选之后底部会出现「快速背词」；没筛选时只有沉浸刷词、随身听、听写、随手拼、导出。",
    "底部工具都只作用于当前筛选出的词，从高亮的当前词开始。",
    "右上角「…」：批量编辑（多选加入单词本）、设为在学词书、管理词书（自制词书）、学习偏好。",
    "展开的词行右侧：星标收藏、书本图标看详情；自制词书的词还有铅笔可改读音/释义。",
    "橙字「音频待生成」是中文释义音频还没生成，读音用假名拼读，可导出待生成词表。",
  ] }] },
  wordbook: { title: "单词本", sections: [{ items: [
    "按加入日期分组，最新在前；旧记录没有日期的归「更早」。",
    "点单词展开释义；状态页签和「按日期筛选」缩小范围，底部工具只作用于筛选出的词。",
    "「学习这组」把当前这组词（最多 30 个）送进背词流程。",
    "右上角「…」批量编辑：多选后添加至其他单词本，或移出本本（学习进度保留）。",
    "展开的词行右侧 × 是移出本本；自建单词本还能在「…」里改名、删除（单词和进度保留）。",
  ] }] },
  newbook: { title: "生词本", sections: [{ items: [
    "Learn 新学自评「模糊 / 忘记」的词自动进来，也可以手动加入；这不算答错，不进错词本。",
    "词库计划卡勾选「生词本」时，这里的词会加入 Learn / Review 队列。",
    "按加入日期分组；点词展开释义，底部工具只作用于当前筛选出的词。",
    "「学习这组」最多取 30 个词背一遍；批量编辑可添加至其他本或移出生词本（进度保留）。",
  ] }] },
  favorite: { title: "收藏", sections: [{ items: [
    "点星标收藏的词都在这里，按收藏日期分组，最新在前。",
    "点词展开释义；底部沉浸刷词、随身听、听写、随手拼、导出只作用于当前筛选出的词。",
    "「学习这组」最多取 30 个词背一遍；移出收藏不影响学习进度。",
  ] }] },
  wrong: { title: "错词本", sections: [
    { items: [
      "Review 复习模糊/忘记、听写写错、随手拼拼错、做题选错的词记到这里；Learn 新学模糊/忘记只进生词本，不算答错。",
      "顶部时间档位按遗忘曲线复习节点分：今天、近2天、近4天、一周、近15天、一月、全部。默认只显示今天/一周/全部，点齿轮可勾选要显示的档位；只留一个档位时整栏省略。",
      "每档小字是该时段总出错次数；列表按这段时间错得越多的越靠前，每行小字是本段错几次、最近哪天错的。",
      "遗忘曲线提醒：错过的词在 1 天、2 天、4 天、7 天后各复习一次，记得最牢。",
      "更早的旧出错没有逐次日期记录，只在「全部」里显示。",
      "「学习这组」把当前档位的错词（最多 30 个）送进背词流程；移出错词本只隐藏，出错次数保留，再答错会重新进来。",
    ] },
  ] },
  learned: { title: "已学列表", sections: [{ items: [
    "学过的词按首次学习日期分组，最新在前；旧记录没有日期的归「更早」。",
    "点词展开释义；状态页签和「按日期筛选」缩小范围，底部工具只作用于筛选出的词。",
    "批量编辑可把选中的词添加至单词本。",
  ] }] },
  groupFilter: { title: "筛选与自定义选词", sections: [
    { heading: "按单元/日期选", items: [
      "勾选要看的单元（或日期），点箭头展开预览里面的词；右上角全选/取消全选。",
      "确定后列表和底部工具都只作用于选中的范围；全选等于不限定。",
    ] },
    { heading: "自定义选词", items: [
      "没有单元也能自己圈一批词：按序号范围选，或逐个勾选。序号就是书里的顺序，选好后沉浸刷词、快速背词等都只作用于这批词。",
      "一页 100 个词；翻页、搜索后已选的不会丢。全选本页/取消全选本页只动本页，清空全部才清掉所有勾选。",
      "搜索框输入单词、读音、释义或序号（如 1901），点结果（或回车）翻到那个词所在的页并高亮；点它一次取消高亮，点其它单词高亮会移过去，勾选照常。",
      "「只看这些词（筛选）」只显示匹配词，还能全选筛选结果；底部确定保存这批词，「清除自定义」取消自定义筛选。",
    ] },
  ] },
  manage: { title: "管理词书", sections: [
    { heading: "改词", items: [
      "读音或释义错了：点「单词」页签每行右边的铅笔就能改。背词时点右上角「…」→「编辑这个词」，词书列表里点开单词也有铅笔。改完立刻生效，学习进度不动。",
      "顶部计数是词数、单元数、未分组词数和中文释义音频待生成数；待生成的读音先用假名拼读，可导出待生成词表发给 Theodore 批量生成。",
    ] },
    { heading: "单元", items: [
      "建好单元后，按序号范围整段划分，或在「单词」页签里多选移动。分好后「按单元筛选」、学习范围、沉浸刷词都会按单元走。",
      "点单元名跳到该单元的单词；铅笔改名，垃圾桶删除单元（里面的词回到未分组，不删词）。",
      "「批量删除」多选单元一起删；「删除全部空单元」只删没词的单元。",
      "一次建多课：填课数点「一次建好」，自动建第1课、第2课……",
      "按序号范围划分：单词列表每个词前面有序号（导入顺序）。比如第1课有 46 个词，就把第 1–46 个词划到「第1课」，划完起始序号自动接到下一个词，顺着往下划就行。",
    ] },
    { heading: "单词", items: [
      "一页 100 个词。搜索框输入单词、读音、释义或序号（如 1901），点结果（或回车）翻到那个词所在的页并高亮；点它一次取消高亮，点其它单词高亮移过去。",
      "「只看这些词（筛选）」只显示匹配词；单元条按单元看单词。",
      "「多选移动」勾选单词（翻页后已选不丢），底部全选本页/全选筛选结果，再「移到单元」；取消全选本页只取消本页。",
      "「添加单词」手动加词；每行铅笔编辑、垃圾桶删词（进度一起清掉）。",
      "最底部「删除整本词书」会删掉整本书和进度，不能撤销。",
    ] },
  ] },
  quick: { title: "快速背词", sections: [{ items: [
    "只在按单元筛选或自定义选词之后出现，背的就是筛选出的这批词。",
    "一组词数自己选（10/15/20/30/50 或自定义 1–500），选择会被记住，下次还是这个数。",
    "点浅色块看词义，再点收起；点单词朗读，右边依次是收藏、单词详情、标熟。",
    "点「已完成」才计入已学并加入复习队列（明天复习）；中途退出未完成的组不计入。",
    "底部「拼写」拼这一组的读音；拼错的词进错词本和生词本。",
  ] }] },
  browse: { title: "沉浸刷词", sections: [{ items: [
    "纯预习：只看不计入已学，不改列表高亮和学习进度；只有你主动点的收藏、标熟、拼写才写记录。",
    "浏览模式直接显示释义和例句译文；回想模式隐藏释义，只看日语和例句想中文，点「查看释义」揭晓。右上角「…」里切换模式、打乱顺序。",
    "「换一句」切换例句，喇叭朗读例句，书签收藏例句到句库。",
    "顶栏星标加入单词本，abc 拼写这个词，「熟」标熟后不再复习；「…」里还能编辑自制词、纠错。",
    "小窍门里有界面标注和键盘快捷键对照。",
  ] }] },
  listen: { title: "随身听", sections: [{ items: [
    "点入口直接按上次保存的设置开播；齿轮改播放设置，改动会保存。",
    "基础模式：单词 + 词义。进阶模式：单词 + 例句（可慢速重播例句、播例句译文）。速刷模式：仅单词。",
    "单词拼读：读完单词后逐假名再拼读一遍。播放次数可设 1/2/3/无限，倍速 1.0/1.2/1.4。",
    "盲听藏起文字先听再想意思；列表循环播完回到第一个；点播放列表任意词跳过去听。",
    "中文释义音频待生成的词会给出提示，读音用假名拼读。",
  ] }] },
  dictation: { title: "听写", sections: [{ items: [
    "准备好纸笔，听完写下来，再点眼睛对答案；写错了点「我写错了」记入错词本（同一轮不重复记）。",
    "听发音：听日语读音，写单词或释义。听释义：听中文释义，写日语单词。齿轮里切换，改动会保存。",
    "播放次数每个词读几遍；播放间隔是两遍之间、换词前留出的书写时间；自动播放下一词可关。",
    "底部：播放列表跳词、上一词/下一词、暂停/继续、看答案/藏答案。顶栏星标收藏当前词。",
    "释义音频待生成的词读音用假名拼读，听释义模式会直接显示释义默写。",
  ] }] },
  spelling: { title: "随手拼", sections: [{ items: [
    "看中文意思、听读音，拼出这个词的假名读音，点确认（或回车）判对错。",
    "假名键盘或实体键盘（罗马音）都能输入；提示按钮显示罗马音提示（不显示假名，不直接给答案）。",
    "拼错的词记入错词本和生词本；成绩会记录。左下 × 退出。",
  ] }] },
  search: { title: "搜索", sections: [{ items: [
    "汉字、假名、罗马音、中文意思都能搜，比如「勉強」「べんきょう」「benkyou」「学习」。",
    "点结果进单词详情；喇叭朗读，书签加入/移出生词本。",
    "搜索历史点一下重搜，可清空。首页下拉也能唤起搜索。",
  ] }] },
  kana: { title: "五十音", sections: [{ items: [
    "清音、浊音、拗音三页签；每格是平假名、片假名、罗马音，底部开关可藏片假名。",
    "点任意一格听发音并打开详情：读音、笔画动画（可重播、切换平/片假名）、例词。",
    "详情里上一个/下一个切换假名；は、へ、を 作助词时读音不同，详情里有标注。",
  ] }] },
  kanji: { title: "N5 常用汉字", sections: [{ items: [
    "每行是汉字、音读/训读、中文意思和一个例词；点例词跳到单词详情。",
  ] }] },
  mine: { title: "我的", sections: [{ items: [
    "顶部页签：我的学习（统计与签到日历）/ 我的内容（随身听、听写、单元测、单词本、句库、笔记）/ 学习偏好。",
    "统计：今日学习&复习、累计学习、今日/累计时长、今日待复习、连续打卡、今日新学。",
    "签到日历橙色是有学习活动的日子，描边是今天。",
    "下方进大家的日语语法课和测验。",
  ] }] },
  prefs: { title: "学习偏好", sections: [{ items: [
    "自动发音：进入单词时自动朗读单词与例句。",
    "拼写测试：每组新词学完后做假名拼写（最多 20 个）。",
    "每日新词在词库计划卡「制定计划」里改；Learn 每组和进度分母都按这个数走。",
    "复习节奏：每轮复习最多词数（10/20/全部）。",
    "听音选义：复习时先听读音选意思，再自评。",
    "选项卡顺序：背词页关联词/动词变体/形容词变体/词组四个页签的顺序，排在最前面的先打开；在背词页页签行右侧排序图标里拖拽调整。",
    "沉浸场景：学习时播放轻环境音，单词发音时自动变小。",
    "拆分助记：「关联词」里看汉字构成与同汉字词。混淆项辨析：显示易混词，听音选义时显示错误选项对应的单词。",
    "全部词书板块：关掉后词库页不显示「全部词书」板块（计划里的「换本词书」照常可用）；在词库页点板块旁眼睛图标隐藏后，也是在这里重新打开显示。",
    "设置自动保存，下次打开仍然生效。",
  ] }] },
  content: { title: "我的内容", sections: [{ items: [
    "随身听·回顾听已学词，预习听在学词书接下来 30 个新词；听写用已学词出题（纸上写、对答案）。",
    "单元测按在学词书的课次/单元出 10 题；近日已学/全部已学按学习日期看学过的词。",
    "单词本：生词本（Learn 模糊/忘记自动加入）、收藏、错词本（按出错时间看）和自建单词本；下方可新建单词本。",
    "句库是收藏的例句，笔记是给单词写的助记。",
  ] }] },
  import: { title: "自制词书导入", sections: [
    { heading: "支持的格式", items: [
      "Word（.docx）：段落或表格词表都能认，单词 假名 释义，例句另起一行；旧版 .doc 请先另存为 .docx。",
      "PDF（文字版）：逐页解析并显示进度，四列表格（假名/日本汉字/词性/中文）按列识别，水印和页眉页脚自动过滤；扫描图片版会明确提示。",
      "CSV / TXT：每行一个词，单词 假名 释义，例句另起一行；带表头也能认。",
      "Excel（.xlsx）：第一张工作表，表头含单词/假名/释义时按列对应。",
    ] },
    { items: [
      "导入后设为当前计划，Learn / Review / 沉浸刷词 / 随身听 / 听写 / 随手拼 / 导出都能正常用。",
      "和现有词库同词同读音的词自动复用释义、例句和四段内置音频；全新词先用假名拼读发音，中文释义音频标记「待生成」，之后导出待生成词表发给 Theodore 批量生成。",
      "也可以不导入文件，手动建一本逐个加词。",
      "解析可随时取消；中断后回来会说明上次结果，不会装作完成。",
    ] },
  ] },
  importPreview: { title: "导入预览", sections: [{ items: [
    "每行是一个词：日文单词必填，假名读音和中文释义尽量补上；词性、所属单元、例句选填，空着不影响导入。错行可以直接删。",
    "顶部计数：总行数、有日文单词的行数、复用现有音频和释义音频待生成的词数；没日文单词的行确认导入时会跳过。",
    "问题行面板点任意一条只看那几行，红框是要补的地方，补好数字自动减少；已匹配词库的行红框空着也可以，导入时自动补读音/释义。",
    "没分出课次/单元时词先放「未分组」，导入后在「管理词书」建单元、按序号范围整段划分，不用重新导入。",
    "警告条（缺日文单词/缺读音）是重要提醒：缺词太多时确认按钮禁用，补好或换完整文件再导入。",
    "底部勾选导入后设为当前计划；确认导入会写入并校验词数，失败停留在预览页可重试，不会重复建书。",
  ] }] },
  export: { title: "导出词表", sections: [{ items: [
    "导出的是进入本页前筛选出的这批词；预览是 A4 第一页的样子，每页 24 词。",
    "A4默写：双向默写，单数行看日语写释义、双数行看释义写单词。中文词表：只给释义和词性，单词与读音留空。日语词表：只给单词和读音，释义留空。",
    "乱序导出打乱顺序，避免按课次背答案。",
    "生成后自动下载 PDF；右上角「历史」里可再次下载同一份或删记录。",
  ] }] },
  switchBook: { title: "换本词书", sections: [{ items: [
    "搜索或按全部/学过/自制筛选，点一本切换为在学词书，计划和 Learn 同步；各本进度各自保留。",
    "词书与课程默认联动：新词书有配套课程时会弹窗问是否同步课程；没有配套课程（如 JLPT、自制词书）只换词书，保留原课程。",
    "单词本不是计划词书：生词本的词通过词库计划卡勾选加入学习队列；点开任意单词本可沉浸刷词、随身听、听写、导出，也可新建单词本收词。",
    "自制词书右侧铅笔进管理词书；底部「自制词书」导入自己的词表。",
  ] }] },
  allBooks: { title: "全部词书", sections: [{ items: [
    "搜索或按全部/学过/自制筛选；点一本看它的单词表，点「设为在学」切换当前计划，进度各自保留；返回回到词库。",
    "词书与课程默认联动：新词书有配套课程时会弹窗问是否同步课程；没有配套课程只换词书，保留原课程。",
    "单词本页签打开生词本/收藏/错词本/自建单词本，也可新建单词本收词。",
    "自制词书右侧铅笔进管理词书；底部「自制词书」导入自己的词表。",
    "词库页的全部词书板块可以隐藏（板块旁眼睛图标），在「我的学习 → 学习偏好」里重新打开显示；隐藏不影响这里和「换本词书」。",
  ] }] },
  study: { title: "背词", sections: [{ items: [
    "先在例句里猜意思，再点底部自评揭晓详情：认识拉长复习间隔，模糊/忘记本组还会再出现。",
    "Learn 新学模糊/忘记进生词本，不算答错；Review 和其他场合模糊/忘记算答错，进错词本。复习按遗忘曲线 1 → 2 → 4 → 7 → 15 天安排。",
    "顶栏：撤销回上一个词、星标加入单词本、abc 拼写、「熟」标熟不再复习；「…」里改学习偏好、沉浸场景、纠错、编辑自制词。",
    "标签行是词性、课次/单元，外来语标「源」+原词，音调只在大字右上角标序号。朗读按钮读单词与例句，「换一句」切换例句，书签收藏例句到句库。",
    "详情四个页签：关联词、动词变体、形容词变体、词组，顺序可在页签行右侧排序图标里拖拽调整；笔记图标给词加助记。",
    "键盘：Q/W/E 认识/模糊/忘记，空格或回车看答案/下一词，P 朗读，S 例句，F 拼写，C 收藏，J/K 切页签，N 笔记，Del 标熟，Esc 返回。完整对照在「…」小窍门里。",
    "每组新词学完后（偏好开启时）做拼写测试，最多 20 个。",
  ] }] },
  word: { title: "单词详情", sections: [{ items: [
    "页签：释义、例句（列表里点开时）、派生、汉字、近义、考试、笔记。",
    "释义栏中文一行、日文一行；例句喇叭朗读、书签收藏到句库。",
    "下方按钮加入生词本/收藏/标熟/加入单词本；自制词书的词可点铅笔改读音、释义、单元，保存立刻生效，进度不动。",
    "考试页是原创 JLPT 题型模拟题（非历年真题），可按等级切换；选错不记错词本。",
    "顶部搜索框可直接换一个词看。",
  ] }] },
  sentences: { title: "句库", sections: [{ items: [
    "收藏的例句都在这里：点句子进单词详情，喇叭朗读，垃圾桶移出句库。",
    "在背词、沉浸刷词、单词详情的例句旁点书签/星标收藏例句。",
  ] }] },
  notes: { title: "笔记", sections: [{ items: [
    "给单词写的助记都在这里，点一条进单词详情；在详情「笔记」页签或背词页笔记图标里编辑。",
  ] }] },
  course: { title: "课程", sections: [
    { items: [
      "按《大家的日语初级1》三本配套教材走：第1–25课，主教材定主线（句型、会话场景、听力、阅读），辅导用书补每课单词与讲解，标准习题集对应每课小练习。",
      "点任意一课，里面依次是本课单词、语法、课文会话、听力、阅读、小练习、本课汉字、生活文化、复习清单。第1–25课九个维度已全部填满。",
      "课次、词目、语法点和练习范围按教材对齐；例句与讲解为本站原创，不逐字复制教材原文。",
    ] },
    { heading: "与词书联动", items: [
      "课程与在学词书默认联动：换到有配套课程的词书时弹窗问是否同步课程；换到没有配套课程的词书（JLPT、自制等）保留原课程，只换词书。",
      "词书进度与课程进度分别保存，换回去都还在原来的位置。",
    ] },
  ] },
  courseLesson: { title: "课程 · 每一课", sections: [{ items: [
    "本课单词：词书《大家的日语初级1》同课全部词，和词库背词进度一致。",
    "语法：同课语法点，每点 3 句例句（默认只显 1 句，可换一句/展开另外 2 句；例句显示可设显示1句/全部显示/全部隐藏并记住），带读音、翻译和朗读；课后小检查从本题库随机抽 3 题（每语法点至少 6 题：填空/排序/意思/读音/选句），重学题目不一样。",
    "课文会话带注音、翻译和逐句朗读，不同人物用不同声音（王、山田、田中老师各一把声线）；课内听力是双人双声对话，说话人用具体人名，不读 A/B 标签。听力原文、注音、翻译三个开关分开控制（默认全关先盲听），倍速 0.5–1.5 倍可调并记住；会话与听力顶部是同一张播放器卡（播放/倍速/原文·注音·翻译开关），点任意句选中进精听·跟读三段流程（精听听写对照、跟读留白倒计时可暂停、录音回放交替对比，录音只在本机不上传）。阅读可开关注音与翻译，文末文章解析的主旨与文化小注是日文在上（注音跟阅读开关）、中文在下；小练习与理解题都是题库随机抽题，答错的单词记入错词本。本课汉字整理该课生词涉及的汉字与读音、笔顺入口；生活文化（日文在上、中文在下，注音可开关）与复习清单第1–25课已全部填满，课程页每课标明各维度状态。",
  ] }] },
  special: { title: "专项", sections: [{ items: [
    "四个入口：阅读馆、听力馆、语法库、测验，不受教材课次限制，专门集中练一种。",
    "阅读馆、听力馆各 48 篇/组（N5、N4、N3、N2 各 12），可按分类和难度筛选，另有外部资源精选外链；语法库含教材 25 课 106 个语法点，加 N4 24 点、N3 30 点、N2 36 点；测验含 N5–N2 分项练习与模拟试卷（原创模拟，N1 分批填充中）、成绩与错题记录。",
    "阅读里的生词点开可查、加入生词本；听力和练习答错的单词记入错词本。理解题与分项练习都是题库随机抽题，重做题目不一样。",
  ] }] },
  reading: { title: "阅读馆", sections: [{ items: [
    "分类：短篇、长篇、新闻（日刊·周刊式）、人物访谈、科普、故事、生活；可再按难度（N5 / N4 / N3 / N2）筛选。共 48 篇，每级 12 篇。",
    "每篇标难度、长度和生词量；注音与翻译可开关，读完做理解题（题库随机抽题）。文末「文章解析」分板块卡片：主旨卡、重点语法卡（每点一张小卡，文中原句定位，可跳语法库）、难句拆解卡、文化注卡，各自折叠；主旨与文化小注是日文在上（难度贴本篇等级，注音跟阅读页开关）、中文在下。生词只在文末统一一张表，点开可查详情，也可直接加入生词本。",
    "「新闻」是本站编写的新闻式练习短文，不是真实新闻报道。页面下方有外部资源精选（Irodori 免费教材），只外链、不搬运，标明来源。",
  ] }] },
  listening: { title: "听力馆", sections: [{ items: [
    "分类：日常会话、新闻、访谈、科普、故事、考试听力；可再按难度（N5 / N4 / N3 / N2）筛选。共 48 组，每级 12 组，音频为本站内置预录，不依赖设备语音。",
    "对话逐句按说话人换声，说话人用具体人名或身份，不读 A/B 标签；N3/N2 材料共 16 种日语声线轮换（年轻/成熟/明亮/温柔/播音等男女声），独白、新闻、科普单人朗读。靠声音和称呼分辨谁在说话。",
    "顶部播放器卡：播放、倍速（0.5–1.5 倍，记住选择）、原文/注音/翻译三个开关（默认全关先盲听）都在一张卡里。句子列表点任意句即选中进入练习，当前句高亮。精听·跟读三段流程：精听（听原声→听写→揭晓对照→下一句，可单句循环）、跟读（原声→留白跟读倒计时→自动下一句，可暂停/继续/重来本句，留白可调）、录音（录我的跟读→回放→与原声交替对比，录音只在本机不上传）。句号选择器和上一句/下一句可自选第几句。理解题题库随机抽题，答错的单词记入错词本。生词可加入生词本。",
    "页面下方有外部资源精选（NHK 简明日语与 YouTube 分级频道），只外链、不搬运，标明来源。",
  ] }] },
  quizHub: { title: "测验", sections: [{ items: [
    "N5–N2 已填：每级文字·词汇、语法、阅读、听力四项分项练习（题库随机抽题，每次尽量不与上次重复），N5 两套、N4/N3/N2 各一套模拟试卷，全部为本站原创模拟题，不冒充历年真题；N1 分批填充中。",
    "做错的单词记入错词本并记出错日期；成绩记入成绩记录。",
    "历年试卷：JLPT 官方样题入口待官网恢复（jlpt.jp 维护中），恢复前不放链接、不搬真题。",
  ] }] },
  quizHistory: { title: "成绩记录", sections: [{ items: [
    "历次测验的分数与日期都在这里，最新在前；做错的单词在错词本里，按出错时间复习。",
  ] }] },
  grammar: { title: "语法库", sections: [{ items: [
    "页签分教材 / N4 / N3 / N2。教材按《大家的日语初级1》第1–25课逐课学（106 个语法点），和词书同课进度配合；N4 共 24 点、N3 共 30 点、N2 共 36 点，按单元成体系学。JLPT 无官方语法表，级别为约数标注。",
    `每点含句型、接续、讲解和 3 句例句（带假名读音与中文翻译）；例句默认只显 1 句，可换一句/展开另外 2 句，设置可改显示1句/全部显示/全部隐藏并记住。课后小测从题库随机抽题（每点至少 6 题），重学题目不一样。N4–N2 共 90 个语法点、270 句例句，朗读音频${GRAMMAR_PENDING_TOTAL === 0 ? "已全部生成，点喇叭就能听" : `还差 ${GRAMMAR_PENDING_TOTAL} 句待生成（N4 ${grammarPendingOf("N4")}、N3 ${grammarPendingOf("N3")}、N2 ${grammarPendingOf("N2")}），没生成的先看注音和翻译`}。`,
  ] }] },
  lesson: { title: "语法课", sections: [{ items: [
    "先看句型和讲解，每个语法点三句例句，点喇叭朗读；课后小检查选完看解析，最后标记为已完成。",
    "顶部「本课单词」进词书同课的单词表，语法和单词一起学。",
  ] }] },
  quiz: { title: "测验", sections: [{ items: [
    "每轮 10 题，选完看解析再下一题；成绩会记录。",
    "单词题选错记入错词本；语法题没有对应单词，不记。",
  ] }] },
  unitTest: { title: "单元测", sections: [{ items: [
    "选在学词书的一个课次/单元，出 10 题：听音选义 + 词义选择。",
    "选错记入错词本；成绩会记录。单元词太少（少于 4 个）不能出题。",
  ] }] },
} satisfies Record<string, Manual>;
function ManualButton({ manual, compact, onOpenChange }: {
  manual: Manual; compact?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const set = (v: boolean) => { setOpen(v); onOpenChange?.(v); };
  return (
    <>
      <button type="button" aria-label={`${manual.title}说明书`} title="说明书"
        onClick={() => set(true)}
        className={compact
          ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)]"
          : "flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] py-1 pl-1.5 pr-2.5 text-[13px] text-[var(--dim)] transition active:scale-95"}>
        <span aria-hidden className="flex h-[18px] w-[18px] items-center justify-center rounded-full border border-current text-[11px] font-semibold leading-none">?</span>
        {!compact && "说明书"}
      </button>
      {open && (
        <BottomSheet title={`${manual.title}说明书`} onClose={() => set(false)}>
          <div className="pb-8 pt-1">
            {manual.sections.map((sec, si) => (
              <div key={si} className={si > 0 ? "mt-5" : ""}>
                {sec.heading && <h3 className="pb-1.5 text-[15px] font-medium">{sec.heading}</h3>}
                <ul className="space-y-2">
                  {sec.items.map((item, i) => (
                    <li key={i} className="flex gap-2.5 text-[14.5px] leading-relaxed text-[var(--text)]">
                      <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ORANGE }} />
                      <span className="min-w-0 flex-1">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </BottomSheet>
      )}
    </>
  );
}

function BackBar({ title, right, manual }: { title: string; right?: ReactNode; manual?: Manual }) {
  const { pop } = useApp();
  return (
    <div className="sticky top-0 z-20 -mx-5 flex items-center gap-1 border-b border-[var(--border)]/70 bg-[var(--bg)] px-3 py-2">
      <button type="button" aria-label="返回" onClick={() => { stopAudio(); pop(); }}
        className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-alt)]">
        <ChevronLeft size={22} strokeWidth={1.5} />
      </button>
      <div className="min-w-0 flex-1 truncate text-base font-medium">{title}</div>
      {manual && <ManualButton manual={manual} />}
      {right}
    </div>
  );
}

function ProgressLine({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--border)]" aria-label={`进度 ${pct}%`}>
      <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

function Highlighted({ w, sentence }: { w: VWord; sentence: string }) {
  // 动词/い形容词例句多用活用形（歩きます/暖かくて），词干也算高亮候选
  const stem = (w.pos.includes("动词") || w.pos === "形容词·い" || w.pos === "表达") && w.word.length >= 2
    ? w.word.slice(0, -1) : "";
  const candidates = [w.word, w.word.replace(/[るい]$/, ""), stem, w.reading].filter((s) => s.length >= 1);
  for (const c of candidates) {
    const idx = sentence.indexOf(c);
    if (idx >= 0) {
      return (
        <span className="jp">
          {sentence.slice(0, idx)}
          <span className="font-bold text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4">{c}</span>
          {sentence.slice(idx + c.length)}
        </span>
      );
    }
  }
  return <span className="jp">{sentence}</span>;
}

/** 学习时长记录：组件挂载期间计时，卸载时上报 */
function useDurationTimer() {
  const start = useRef(Date.now());
  useEffect(() => {
    start.current = Date.now();
    return () => {
      const sec = Math.round((Date.now() - start.current) / 1000);
      if (sec >= 3) void api.addDuration({ today: todayStr(), seconds: sec }).catch(() => undefined);
    };
  }, []);
}

// ---------- 单词详情（学习揭晓 / 查词共用） ----------
function useInvalidate() {
  const qc = useQueryClient();
  return useCallback(() => { void qc.invalidateQueries({ queryKey: ["state"] }); }, [qc]);
}

/** 收藏时选目标单词本：收藏 / 生词本 / 自建单词本（可多选收录）+ 新建并加入 */
function AddToWordbookSheet({ w, onClose }: { w: VWord; onClose: () => void }) {
  const { state, cardMap, notify } = useApp();
  const invalidate = useInvalidate();
  const card = cardMap.get(w.id);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); invalidate(); notify(msg); } catch { notify("保存失败，请重试"); }
  };
  const row = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-[var(--surface-alt)] ${
      active ? "bg-[rgba(242,122,26,0.07)]" : ""
    }`;
  const check = (active: boolean) => (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition"
      style={active
        ? { background: ORANGE, color: "#fff" }
        : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
      <Check size={14} strokeWidth={2.5} />
    </span>
  );
  const createAndAdd = async () => {
    if (!newName.trim()) { setNameError("先给单词本起个名字"); return; }
    try {
      const { id } = await api.createWordbook({ name: newName.trim() });
      await api.toggleBookWord({ bookId: id, wordId: w.id, today: todayStr() });
      invalidate();
      notify(`已新建「${newName.trim()}」并加入这个词`);
      setNewName("");
      setNameError(null);
    } catch { notify("创建失败，请重试"); }
  };
  return (
    <BottomSheet title="加入单词本" onClose={onClose}>
      <p className="pt-1 text-sm text-[var(--dim)]">
        <span className="jp font-medium text-[var(--text)]">{w.word}</span>
      </p>
      <div className="pb-2 pt-2">
        <button type="button" className={row(!!card?.favorite)} aria-pressed={!!card?.favorite}
          onClick={() => void run(
            () => api.toggleFavorite({ wordId: w.id, today: todayStr() }),
            card?.favorite ? "已取消收藏" : "已收藏",
          )}>
          <Star size={18} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"}
            style={card?.favorite ? { color: ORANGE } : undefined} className="shrink-0 text-[var(--dim)]" />
          <span className="flex-1 text-base">收藏</span>
          {check(!!card?.favorite)}
        </button>
        <button type="button" className={row(!!card?.inNewbook)} aria-pressed={!!card?.inNewbook}
          onClick={() => void run(
            () => api.toggleNewbook({ wordId: w.id, today: todayStr() }),
            card?.inNewbook ? "已移出生词本" : "已加入生词本",
          )}>
          <Bookmark size={18} strokeWidth={1.5} fill={card?.inNewbook ? "currentColor" : "none"}
            style={card?.inNewbook ? { color: ORANGE } : undefined} className="shrink-0 text-[var(--dim)]" />
          <span className="flex-1 text-base">生词本</span>
          {check(!!card?.inNewbook)}
        </button>
        {state.wordbooks.map((b) => {
          const inBook = b.wordIds.includes(w.id);
          return (
            <button key={b.id} type="button" className={row(inBook)} aria-pressed={inBook}
              onClick={() => void run(
                () => api.toggleBookWord({ bookId: b.id, wordId: w.id, today: todayStr() }),
                inBook ? `已从「${b.name}」移出` : `已加入「${b.name}」`,
              )}>
              <BookOpen size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]"
                style={inBook ? { color: ORANGE } : undefined} />
              <span className="min-w-0 flex-1 truncate text-base">{b.name}</span>
              <span className="shrink-0 text-sm text-[var(--dim)]">{b.wordIds.length} 词</span>
              {check(inBook)}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2 border-t border-[var(--border)] pb-7 pt-4">
        <input {...FIELDS.createWordbook.name} value={newName}
          onChange={(e) => { setNewName(e.target.value); setNameError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") void createAndAdd(); }}
          aria-label="新单词本名称" placeholder="新建单词本，如：考试易错词"
          className="h-11 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 text-sm outline-none focus:border-[var(--accent)]" />
        <button type="button" onClick={() => void createAndAdd()}
          className="shrink-0 rounded-full px-5 text-sm font-medium text-white" style={{ background: ORANGE }}>
          新建并加入
        </button>
      </div>
      {nameError && <p className="-mt-5 pb-6 text-sm" style={{ color: "var(--bad)" }}>{nameError}</p>}
    </BottomSheet>
  );
}

/** 新建单词本：起名后直接打开这个本子 */
function CreateWordbookSheet({ onClose, onCreated }: {
  onClose: () => void; onCreated: (id: number, name: string) => void;
}) {
  const { notify } = useApp();
  const invalidate = useInvalidate();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    if (!name.trim()) { setError("先给单词本起个名字"); return; }
    try {
      const { id } = await api.createWordbook({ name: name.trim() });
      invalidate();
      notify(`单词本「${name.trim()}」已创建`);
      onCreated(id, name.trim());
    } catch { notify("创建失败，请重试"); }
  };
  return (
    <BottomSheet title="新建单词本" onClose={onClose}>
      <input {...FIELDS.createWordbook.name} value={name} autoFocus
        onChange={(e) => { setName(e.target.value); setError(null); }}
        onKeyDown={(e) => { if (e.key === "Enter") void create(); }}
        aria-label="新单词本名称" placeholder="单词本名字"
        className="mt-4 h-12 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 text-base outline-none focus:border-[var(--accent)]" />
      {error && <p className="pt-2 text-sm" style={{ color: "var(--bad)" }}>{error}</p>}
      <div className="pb-7 pt-5">
        <OrangeButton onClick={() => void create()}>创建并打开</OrangeButton>
      </div>
    </BottomSheet>
  );
}

function WordToggles({ w }: { w: VWord }) {
  const { state, cardMap, notify } = useApp();
  const invalidate = useInvalidate();
  const card = cardMap.get(w.id);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); invalidate(); notify(msg); } catch { notify("保存失败，请重试"); }
  };
  const btn = (active: boolean) =>
    `flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition ${
      active ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--dim)]"
    }`;
  void state;
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={btn(!!card?.inNewbook)}
        onClick={() => void run(() => api.toggleNewbook({ wordId: w.id, today: todayStr() }), card?.inNewbook ? "已移出生词本" : "已加入生词本")}>
        <Bookmark size={15} strokeWidth={1.5} fill={card?.inNewbook ? "currentColor" : "none"} />生词本
      </button>
      <button type="button" className={btn(!!card?.favorite)}
        onClick={() => void run(() => api.toggleFavorite({ wordId: w.id, today: todayStr() }), card?.favorite ? "已取消收藏" : "已收藏")}>
        <Star size={15} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />收藏
      </button>
      <button type="button" className={btn(!!card?.mastered)}
        onClick={() => void run(() => api.markMastered({ wordId: w.id, today: todayStr() }), card?.mastered ? "已取消标熟" : "已标熟，不再复习")}>
        <Check size={15} strokeWidth={1.5} />标熟
      </button>
      <button type="button" className={btn(state.wordbooks.some((b) => b.wordIds.includes(w.id)))}
        onClick={() => setBookSheetOpen(true)}>
        <BookOpen size={15} strokeWidth={1.5} />加入单词本
      </button>
      {bookSheetOpen && <AddToWordbookSheet w={w} onClose={() => setBookSheetOpen(false)} />}
    </div>
  );
}

/** 常用搭配行：词条搭配优先，其次词性句型，最后例句兜底 */
function usageLinesOf(w: VWord): { jp: string; zh: string }[] {
  const lines: { jp: string; zh: string }[] = [];
  if (w.collocation) lines.push({ jp: w.collocation, zh: w.collocationZh ?? "" });
  if (w.pos.includes("する")) lines.push({ jp: `${w.word}する`, zh: `做${w.zh.split("/")[0]}` });
  if (w.pos === "形容词·な") lines.push({ jp: `${w.word}な＋名词`, zh: `${w.zh}的〜` });
  if (w.pos === "形容词·い") lines.push({ jp: `${w.word}＋名词`, zh: `${w.zh}的〜` });
  for (const e of w.extraExamples) lines.push({ jp: e.jp, zh: e.zh });
  if (!lines.length) lines.push({ jp: w.exJp, zh: w.exZh });
  return lines;
}

// ---------- 音调 / 词源 / 释义 / 选项卡排序（背词页词头区） ----------
const CIRCLED = ["⓪", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
const PITCH_RED = "#c73e2e";

/**
 * 大字单词字号：适中为主（参考词典词头），长词自动缩小保证完整显示。
 * 单词连写，不加圆点分隔。
 */
function wordFontSize(word: string): number {
  const n = [...word].length;
  if (n <= 2) return 46;
  if (n <= 4) return 44;
  if (n <= 6) return 40;
  if (n <= 8) return 35;
  if (n <= 10) return 31;
  if (n <= 12) return 28;
  return 25;
}

/** 音调核序号上标（大字单词右上角，如 すみません④、私⓪）；查不到音调不显示 */
function PitchSup({ w, className = "text-[0.34em]" }: { w: VWord; className?: string }) {
  if (!w.accent || w.accent.length === 0) return null;
  return (
    <sup className={`ml-1 align-super font-medium ${className}`} style={{ color: PITCH_RED }} aria-hidden>
      {w.accent.map((n) => CIRCLED[n] ?? `(${n})`).join("・")}
    </sup>
  );
}

/**
 * 单词列表里的音调序号：小号红色上标紧跟单词常显（释义显示/隐藏、点开/收起都不影响）。
 * 内置词查不到音调标小字「待补」；自制词只有匹配到内置音调才标，匹配不到不标、不编造。
 */
function PitchMark({ w }: { w: VWord | undefined }) {
  if (!w) return null;
  if (w.accent && w.accent.length > 0) {
    return (
      <sup className="ml-[3px] align-super text-[12px] font-medium leading-none"
        style={{ color: PITCH_RED }} aria-hidden>
        {w.accent.map((n) => CIRCLED[n] ?? `(${n})`).join("・")}
      </sup>
    );
  }
  if (w.customBookId !== undefined) return null;
  return (
    <sup className="ml-[3px] align-super text-[10px] font-normal leading-none text-[var(--dim)]" aria-hidden>
      待补
    </sup>
  );
}

/** 标签行词源小标签：片假名外来语标「源 + 原词」（如 源 engine、源 葡 pão） */
function OriginChip({ w }: { w: VWord }) {
  if (!w.origin) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-2.5 py-1">
      <span className="rounded bg-black/8 px-1 text-[10px] leading-4 text-[var(--dim)] dark:bg-white/12" aria-hidden>源</span>
      <span className="text-[var(--text)]">{w.origin}</span>
    </span>
  );
}

/**
 * 释义栏：中文释义一行（多义项 ①② 分行）、日文释义一行，
 * 带中/日小标记，浅灰底框（本站纸面风格）。词性在词头标签行，不在这里重复。
 */
function SenseRows({ w, large = true }: { w: VWord; large?: boolean }) {
  const senses = (w.zh || "").split(/\s*\/\s*|；|;/).map((x) => x.trim()).filter(Boolean);
  const marker = (t: string) => (
    <span className="mt-1 shrink-0 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white dark:bg-white/25"
      aria-hidden>{t}</span>
  );
  return (
    <div className="rounded-2xl bg-[var(--surface-alt)]/70 px-4 py-3.5">
      {senses.length ? senses.map((sense, i) => (
        <div key={i} className="flex items-start gap-2.5">
          {i === 0 ? marker("中") : <span className="invisible mt-1 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-none" aria-hidden>中</span>}
          <span className={large ? "text-[19px] font-medium leading-relaxed" : "text-[16px] leading-relaxed"}>
            {senses.length > 1 && (
              <span className="mr-1.5 text-[0.72em] text-[var(--dim)]" aria-hidden>{CIRCLED[i + 1] ?? i + 1}</span>
            )}
            {sense}
          </span>
        </div>
      )) : (
        <div className="flex items-start gap-2.5">
          {marker("中")}
          <span className="text-[15px] leading-relaxed text-[var(--dim)]">（释义待补充）</span>
        </div>
      )}
      {w.jpDef && (
        <div className="mt-2 flex items-start gap-2.5">
          {marker("日")}
          <span className={`jp leading-relaxed ${large ? "text-[16px]" : "text-[15px]"}`}>{w.jpDef}</span>
        </div>
      )}
    </div>
  );
}

/** 选项卡排序设置：拖拽把手或上下箭头调整四个页签顺序，立即保存记住 */
function TabSortSheet({ onClose }: { onClose: () => void }) {
  const { prefs, setPrefs } = useApp();
  const seq = tabSeqOf(prefs);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const dragRef = useRef<{ startY: number; idx: number; rowH: number } | null>(null);
  useEscapeClose(onClose);
  const apply = (next: string[]) => setPrefs({ ...prefs, tabSeq: next });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= seq.length) return;
    const next = [...seq];
    [next[i], next[j]] = [next[j] as string, next[i] as string];
    apply(next);
  };
  const onHandleDown = (i: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    const row = e.currentTarget.closest("[data-tab-row]") as HTMLElement | null;
    dragRef.current = { startY: e.clientY, idx: i, rowH: row?.offsetHeight ?? 56 };
    setDragIdx(i);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const steps = Math.round((e.clientY - drag.startY) / drag.rowH);
    const target = Math.max(0, Math.min(seq.length - 1, drag.idx + steps));
    if (target !== drag.idx) {
      const next = [...seq];
      const [item] = next.splice(drag.idx, 1);
      next.splice(target, 0, item as string);
      dragRef.current = { ...drag, idx: target, startY: drag.startY + (target - drag.idx) * drag.rowH };
      setDragIdx(target);
      apply(next);
    }
  };
  const onHandleUp = () => { dragRef.current = null; setDragIdx(null); };
  return (
    <div className="fixed inset-0 z-50 bg-black/35" role="dialog" aria-modal="true" aria-label="选项卡排序设置"
      onClick={onClose}>
      <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto w-full max-w-xl rounded-t-[26px] bg-[var(--surface)] px-6 pb-safe text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden />
        <div className="flex items-center pt-3">
          <h2 className="text-lg font-medium">选项卡排序设置</h2>
          <button type="button" aria-label="关闭选项卡排序设置" onClick={onClose}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <X size={19} strokeWidth={1.5} />
          </button>
        </div>
        <div className="divide-y divide-[var(--border)] pb-2 pt-1">
          {seq.map((k, i) => (
            <div key={k} data-tab-row
              className={`flex items-center gap-1 py-2 transition ${dragIdx === i ? "opacity-60" : ""}`}>
              <span className="min-w-0 flex-1 text-base">{TAB_LABELS[k]}</span>
              <button type="button" aria-label={`拖拽调整${TAB_LABELS[k]}顺序`}
                onPointerDown={onHandleDown(i)} onPointerMove={onHandleMove}
                onPointerUp={onHandleUp} onPointerCancel={onHandleUp}
                className="flex h-10 w-10 touch-none cursor-grab items-center justify-center rounded-full text-[var(--dim)] active:cursor-grabbing">
                <span className="text-lg leading-none" aria-hidden>=</span>
              </button>
              <button type="button" aria-label={`${TAB_LABELS[k]}上移`} disabled={i === 0}
                onClick={() => move(i, -1)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] disabled:opacity-25">
                <ArrowUp size={19} strokeWidth={1.5} />
              </button>
              <button type="button" aria-label={`${TAB_LABELS[k]}下移`} disabled={i === seq.length - 1}
                onClick={() => move(i, 1)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] disabled:opacity-25">
                <ArrowDown size={19} strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
        <div className="pb-7" />
      </div>
    </div>
  );
}

interface WordPageActions {
  overlayOpen: boolean;
  cycleTab: (dir: 1 | -1) => void;
  playExample: () => void;
  openNotes: () => void;
}

// 背词页（本站原创和纸纸面风格，与五十音/词库同一套暖米白配色）：
// 顶部细进度条 + 标签行（词性/课次/词源/音调型）+ 大字单词带音调序号上标
// + 朗读栏（读音只出现一次）+ 中/日释义栏 + 白色例句卡
// + 四个选项卡（关联词/动词变体/形容词变体/词组）+ 底部胶囊自评
function WordPage({
  w: wProp, progress, showMeaning, onNext, nextLabel, onUndo, footer, actionsRef, manual,
}: {
  w: VWord;
  progress?: string;
  manual?: Manual;
  showMeaning: boolean;
  onNext?: () => void;
  nextLabel?: string;
  onUndo?: () => void;
  footer?: ReactNode;
  actionsRef?: { current: WordPageActions | null };
}) {
  const { state, prefs, push, pop, cardMap, notify } = useApp();
  const invalidate = useInvalidate();
  // 自制词在背词页改完后立刻用新内容显示（队列里的词对象还是旧的）
  const [editedWord, setEditedWord] = useState<VWord | null>(null);
  const w = editedWord && editedWord.id === wProp.id ? editedWord : wProp;
  const card = cardMap.get(w.id);
  const verbForms = verbFormsOf(w);
  const adjForms = adjFormsOf(w);
  const parts = kanjiParts(w);
  const familyAll = familyOf(w, 50);
  const confuse = confuseOf(w);
  const antonyms = antonymsOf(w);
  const synonyms = synonymsOf(w);
  const examples = [{ jp: w.exJp, zh: w.exZh }, ...w.extraExamples];
  const [exIdx, setExIdx] = useState(0);
  const [showAllFamily, setShowAllFamily] = useState(false);
  const [showAllSame, setShowAllSame] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [overlay, setOverlay] = useState<null | "prefs" | "scene" | "tips" | "correction" | "editWord" | "wordbook" | "tabSort">(null);
  const playedExRef = useRef(-1);
  useAmbient(prefs.scene);
  // 四个选项卡固定显示（非动词/非形容词时页签内说明不适用），顺序按偏好
  const tabs = tabSeqOf(prefs).map((k) => ({ key: k, label: TAB_LABELS[k] as string }));
  const [tab, setTab] = useState<string>(tabs[0]?.key ?? "related");
  const effectiveTab = tabs.some((t) => t.key === tab) ? tab : (tabs[0]?.key ?? "related");
  useEffect(() => {
    setExIdx(0); setShowAllFamily(false); setShowAllSame(false); setMenuOpen(false); setNoteOpen(false);
    setOverlay(null); setEditedWord(null);
    playedExRef.current = -1;
    setTab(tabSeqOf(prefs)[0] ?? "related");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.id]);
  if (actionsRef) {
    actionsRef.current = {
      overlayOpen: overlay !== null || menuOpen || manualOpen,
      cycleTab: (dir) => {
        const i = tabs.findIndex((t) => t.key === effectiveTab);
        const next = tabs[(i + dir + tabs.length) % tabs.length];
        if (next) setTab(next.key);
      },
      playExample: () => {
        if (playedExRef.current === exIdx && examples.length > 1) {
          const n = (exIdx + 1) % examples.length;
          setExIdx(n);
          playedExRef.current = n;
          playExample(w, n);
        } else {
          playedExRef.current = exIdx;
          playExample(w, exIdx);
        }
      },
      openNotes: () => { if (showMeaning) setNoteOpen(true); },
    };
  }
  const ex = examples[Math.min(exIdx, examples.length - 1)] as { jp: string; zh: string };
  const exFavId = `${w.id}#${Math.min(exIdx, examples.length - 1)}`;
  const exFav = state.sentenceFavs.some((f) => f.id === exFavId);
  const teal = ORANGE;
  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition hover:text-[var(--text)]";
  const progressPct = (() => {
    const m = (progress ?? "").match(/^(\d+)\/(\d+)$/);
    return m && Number(m[2]) > 0 ? Math.min(100, (Number(m[1]) / Number(m[2])) * 100) : 0;
  })();
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); invalidate(); notify(msg); } catch { notify("保存失败，请重试"); }
  };

  const usageLines = usageLinesOf(w);
  const relatedRow = (f: VWord) => (
    <button key={f.id} type="button" onClick={() => push({ kind: "word", id: f.id })}
      aria-label={`查看关联词 ${f.word}`}
      className="flex w-full items-baseline py-1.5 text-left text-[16px]">
      <span className="jp font-medium" style={{ color: "var(--accent)" }}>{f.word}<PitchMark w={f} /></span>
      <span className="jp ml-2.5 text-sm opacity-55">{f.reading}</span>
      <span className="ml-2.5 truncate opacity-85">{f.zh}</span>
      <span className="ml-auto shrink-0 rounded-md bg-black/6 px-1.5 py-0.5 text-xs opacity-60 dark:bg-white/10">{f.level}</span>
    </button>
  );
  const sectionTitle = (t: string) => (
    <div className="pb-1 pt-4 text-sm font-medium first:pt-0">{t}</div>
  );
  const formsTable = (rows: { label: string; note: string; form: string }[], kindLabel: string) => (
    <div className="fade-in" aria-label={`${kindLabel}变体表`}>
      <div className="divide-y divide-[var(--border)]/70">
        {rows.map((f) => (
          <div key={f.label} className="flex items-baseline py-2 text-[16px]">
            <span className="w-20 shrink-0 text-sm opacity-60">{f.label}</span>
            <span className="jp font-medium">{f.form}</span>
            <span className="ml-auto shrink-0 text-[13px] opacity-55">{f.note}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="word-bg -mx-5 min-h-[calc(100dvh)] px-5 pb-10">
      {/* 顶栏：返回 + n/N / 撤销·收藏·拼写·标熟·更多，下方细进度条 */}
      <div className="flex items-center gap-1.5 pt-3">
        <button type="button" aria-label="返回" onClick={() => { stopAudio(); pop(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]">
          <ChevronLeft size={22} strokeWidth={1.5} />
        </button>
        <span className="ml-1 text-sm tabular-nums text-[var(--dim)]">{progress ?? ""}</span>
        {manual && <ManualButton manual={manual} compact onOpenChange={setManualOpen} />}
        <div className="relative ml-auto flex items-center gap-1.5">
          <button type="button" aria-label="撤销，回到上一个词" disabled={!onUndo} onClick={onUndo}
            className={`${iconBtn} disabled:opacity-35`}>
            <Undo2 size={20} strokeWidth={1.5} />
          </button>
          <button type="button" aria-label="收藏 / 加入单词本"
            onClick={() => setOverlay("wordbook")}
            className={iconBtn} style={card?.favorite ? { color: teal, opacity: 1 } : undefined}>
            <Star size={20} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
          </button>
          <button type="button" aria-label="拼写这个词"
            onClick={() => push({ kind: "spelling", words: [w], title: `拼写 · ${w.word}` })}
            className={`${iconBtn} text-[15px] font-medium underline decoration-dotted underline-offset-4`}>
            abc
          </button>
          <button type="button" aria-label={card?.mastered ? "取消标熟" : "标熟这个词"}
            onClick={() => void run(() => api.markMastered({ wordId: w.id, today: todayStr() }), card?.mastered ? "已取消标熟" : "已标熟，不再复习")}
            className={`${iconBtn} text-[17px] font-medium`} style={card?.mastered ? { color: teal, opacity: 1 } : undefined}>
            熟
          </button>
          <button type="button" aria-label="更多操作" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}
            className={iconBtn}>
            <MoreHorizontal size={20} strokeWidth={1.5} />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="关闭菜单" style={{ WebkitTapHighlightColor: "transparent" }}
                className="fixed inset-0 z-20 cursor-default bg-transparent"
                onClick={() => setMenuOpen(false)} />
              <div className="fade-in absolute right-0 top-11 z-30 w-52 rounded-2xl bg-[var(--surface)] p-1.5 text-[var(--text)] shadow-xl ring-1 ring-black/5">
                {w.customBookId !== undefined && (
                  <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                    onClick={() => { setMenuOpen(false); setOverlay("editWord"); }}>
                    <Pencil size={16} strokeWidth={1.5} />编辑这个词
                    <span className="ml-auto text-xs text-[var(--dim)]">改读音/释义</span>
                  </button>
                )}
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("prefs"); }}>
                  <SlidersHorizontal size={16} strokeWidth={1.5} />学习偏好
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("scene"); }}>
                  <Waves size={16} strokeWidth={1.5} />沉浸场景
                  <span className="ml-auto text-xs text-[var(--dim)]">{sceneName(prefs.scene)}</span>
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("tips"); }}>
                  <Lightbulb size={16} strokeWidth={1.5} />小窍门
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("correction"); }}>
                  <Flag size={16} strokeWidth={1.5} />纠错｜举报
                  {state.corrections.some((c) => c.wordId === w.id) && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full" style={{ background: ORANGE }} aria-label="已有纠错记录" />
                  )}
                </button>
                <div className="mx-3 my-1 border-t border-[var(--border)]" aria-hidden />
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("wordbook"); }}>
                  <BookOpen size={16} strokeWidth={1.5} />
                  加入单词本
                  <span className="ml-auto text-xs text-[var(--dim)]">收藏 / 生词本 / 自建本</span>
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); push({ kind: "search" }); }}>
                  <Search size={16} strokeWidth={1.5} />搜索其他单词
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mx-auto mt-3 h-[3px] max-w-md overflow-hidden rounded-full bg-[var(--border)]"
        role="progressbar" aria-label={`学习进度 ${progress ?? ""}`} aria-valuenow={Math.round(progressPct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progressPct}%`, background: ORANGE }} />
      </div>

      <div className="mx-auto max-w-md pt-9">
        {/* 标签行：词性 / 等级课次 / 外来语词源（源+原词）/ 待生成；音调只在大字旁标序号 */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--dim)]">
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{posLabel(w)}</span>
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">
            {w.level}{w.lesson ? ` · 第${w.lesson}课` : ` · ${w.unit}`}
          </span>
          <OriginChip w={w} />
          {w.pendingAudio && (
            <span className="rounded-full px-2.5 py-1" style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
              释义音频待生成 · 读音拼读
            </span>
          )}
        </div>
        {/* 大字单词（连写、适中字号、长词自动缩小）+ 音调序号上标；
            读音只在下方朗读栏出现一次 */}
        <h1 className="jp mt-6 font-bold leading-tight tracking-tight [overflow-wrap:anywhere]" aria-label={w.word}
          style={{ fontSize: wordFontSize(w.word) }}>
          {w.word}
          <PitchSup w={w} />
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => playWord(w)}
            className="flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition active:scale-95"
            style={{ borderColor: "rgba(242,122,26,0.45)", color: ORANGE, background: "rgba(242,122,26,0.06)" }}>
            <Volume2 size={15} strokeWidth={1.8} />朗读
          </button>
          <span className="jp text-[15px] text-[var(--dim)]">{w.reading}</span>
          <span className="text-sm tracking-wide text-[var(--dim)]">{w.romaji}</span>
        </div>

        {/* 释义栏：揭晓后中文一行 + 日文一行（中/日标记）；未揭晓时虚线猜词框 */}
        <div className="mt-7 border-t border-[var(--border)] pt-5">
          {showMeaning ? (
            <SenseRows w={w} />
          ) : (
            <p className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-3.5 text-[15px] text-[var(--dim)]">
              猜一猜意思
            </p>
          )}
        </div>

        {/* 例句卡 */}
        {ex.jp && (
        <section className="word-card relative mt-6 rounded-[20px] px-5 py-5" aria-label="例句">
          <div className="text-xs tracking-[0.3em] text-[var(--dim)]">例句</div>
          {/* key 随例句变：旧句立即卸载、新句直接显示，不做交叉淡入，避免文字重叠残影 */}
          <div key={`${w.id}-${exIdx}`}>
            <div className="jp mt-2.5 text-[18px] leading-relaxed">
              <Highlighted w={w} sentence={ex.jp} />
            </div>
            {showMeaning && ex.zh && <div className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">{ex.zh}</div>}
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border)] pt-3">
            {examples.length > 1 ? (
              <button type="button" onClick={() => setExIdx((exIdx + 1) % examples.length)}
                style={{ WebkitTapHighlightColor: "transparent" }}
                className="select-none bg-transparent text-[13px] text-[var(--dim)] active:bg-transparent focus:bg-transparent">换一句 {exIdx + 1}/{examples.length}</button>
            ) : <span />}
            <div className="flex items-center gap-1">
              <button type="button" aria-label="朗读例句" onClick={() => playExample(w, exIdx)}
                className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)] active:bg-transparent">
                <Volume2 size={17} strokeWidth={1.5} />
              </button>
              <button type="button" aria-label={exFav ? "取消收藏例句" : "收藏例句到句库"}
                onClick={() => void run(
                  () => api.toggleSentenceFav({ id: exFavId, wordId: w.id, jp: ex.jp, zh: ex.zh }),
                  exFav ? "已移出句库" : "已收藏到句库")}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] active:bg-transparent"
                style={exFav ? { color: ORANGE } : undefined}>
                <Bookmark size={16} strokeWidth={1.5} fill={exFav ? "currentColor" : "none"} />
              </button>
            </div>
          </div>
        </section>
        )}

        {/* 页签大卡 */}
        {showMeaning && (
          <section className="word-card mt-3.5 flex min-h-[280px] flex-col rounded-[20px] px-4 pb-5 pt-2">
            <div className="flex items-center gap-1 border-b border-[var(--border)]">
              <div className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto" role="tablist" aria-label="单词详情页签">
                {tabs.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={effectiveTab === t.key}
                    onClick={() => setTab(t.key)}
                    className={`relative whitespace-nowrap px-1 py-3 text-[13px] transition ${
                      effectiveTab === t.key ? "font-medium text-[var(--text)]" : "text-[var(--dim)]"
                    }`}>
                    {t.label}
                    {effectiveTab === t.key && (
                      <span className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-full" style={{ background: ORANGE }} aria-hidden />
                    )}
                  </button>
                ))}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button type="button" aria-label="选项卡排序设置" onClick={() => setOverlay("tabSort")}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]">
                  <ArrowUpDown size={16} strokeWidth={1.5} />
                </button>
                <button type="button" aria-label="给这个词加笔记" aria-expanded={noteOpen}
                  onClick={() => setNoteOpen(!noteOpen)}
                  className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]">
                  <NotebookPen size={18} strokeWidth={1.5} />
                </button>
                <button type="button" aria-label="查词详情" onClick={() => push({ kind: "word", id: w.id })}
                  className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]">
                  <Search size={17} strokeWidth={1.5} />
                </button>
              </div>
            </div>
            <div className="flex-1 pt-4">
              {effectiveTab === "related" && (
                <div className="fade-in">
                  {antonyms.length > 0 && (
                    <>
                      {sectionTitle("反义词")}
                      {antonyms.map(relatedRow)}
                    </>
                  )}
                  {synonyms.length > 0 && (
                    <>
                      {sectionTitle("近义词")}
                      {synonyms.map(relatedRow)}
                    </>
                  )}
                  {prefs.confusion && confuse.length > 0 && (
                    <>
                      {sectionTitle("易混词")}
                      {confuse.map((c, i) => (
                        <p key={i} className="py-1.5 text-[15px] leading-relaxed">
                          <span className="jp font-medium" style={{ color: "var(--accent)" }}>{c.word}<PitchMark w={matchBuiltin(c.word, c.reading)} /></span>
                          {c.reading && <span className="jp ml-2 text-sm opacity-55">{c.reading}</span>}
                          {c.zh && <span className="ml-2 opacity-85">{c.zh}</span>}
                          <span className="block text-sm opacity-65">{c.note}</span>
                        </p>
                      ))}
                    </>
                  )}
                  {familyAll.length > 0 && (
                    <>
                      {sectionTitle("同汉字词")}
                      {(showAllFamily ? familyAll : familyAll.slice(0, 4)).map(relatedRow)}
                      {familyAll.length > 4 && !showAllFamily && (
                        <button type="button" onClick={() => setShowAllFamily(true)}
                          className="mt-2 text-sm opacity-70">查看全部 {familyAll.length} 个同汉字词 ›</button>
                      )}
                    </>
                  )}
                  {prefs.splitMnemonic && (
                    <>
                      {sectionTitle("汉字构成")}
                      {parts.length > 0 ? (
                        <div className="space-y-2.5">
                          {parts.map((p) => (
                            <div key={p.char} className="flex items-baseline text-[16px]">
                              <span className="mr-2.5 rounded-md border border-black/15 px-1.5 py-0.5 text-xs opacity-60 dark:border-white/20">字</span>
                              <span className="jp text-xl font-medium">{p.char}</span>
                              <span className="ml-2.5 opacity-85">= {p.zh || w.zh}</span>
                              {(p.on !== "—" || p.kun !== "—") && (
                                <span className="jp ml-auto text-sm opacity-55">音 {p.on} · 训 {p.kun}</span>
                              )}
                            </div>
                          ))}
                          <div className="pt-1 text-[16px]">
                            <span className="jp font-medium">{w.word}</span>
                            <span className="ml-2.5 opacity-85">= {w.zh}</span>
                          </div>
                          {familyAll.length > 0 && !showAllSame && (
                            <button type="button" onClick={() => setShowAllSame(true)}
                              className="mt-1 text-sm opacity-70">查看更多同汉字词 ›</button>
                          )}
                          {showAllSame && familyAll.slice(4).map(relatedRow)}
                        </div>
                      ) : (
                        <div className="text-[16px] leading-relaxed">
                          <span className="mr-2.5 rounded-md border border-black/15 px-1.5 py-0.5 text-xs opacity-60 dark:border-white/20">假名</span>
                          <span className="jp tracking-[0.2em]">{[...w.reading].join("・")}</span>
                        </div>
                      )}
                    </>
                  )}
                  {antonyms.length === 0 && synonyms.length === 0 && familyAll.length === 0 &&
                    !(prefs.confusion && confuse.length > 0) && !prefs.splitMnemonic && (
                    <p className="text-sm opacity-60">暂时没有关联词记录。</p>
                  )}
                </div>
              )}
              {effectiveTab === "verbForms" && (
                verbForms ? formsTable(verbForms, "动词") : (
                  <div className="fade-in py-2">
                    <p className="text-[15px] leading-relaxed">
                      <span className="jp font-medium">{w.word}</span> 是{posLabel(w)}，没有动词变体。
                    </p>
                  </div>
                )
              )}
              {effectiveTab === "adjForms" && (
                adjForms ? formsTable(adjForms, "形容词") : (
                  <div className="fade-in py-2">
                    <p className="text-[15px] leading-relaxed">
                      <span className="jp font-medium">{w.word}</span> 是{posLabel(w)}，没有形容词变体。
                    </p>
                  </div>
                )
              )}
              {effectiveTab === "phrases" && (
                <div className="fade-in space-y-3">
                  {usageLines.map((u, i) => (
                    <div key={i} className="text-[16px] leading-relaxed">
                      <span className="jp underline decoration-dashed decoration-black/25 underline-offset-[5px] dark:decoration-white/25">{u.jp}</span>
                      {u.zh && <span className="ml-2.5 opacity-80">{u.zh}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {noteOpen && showMeaning && (
          <div className="word-card fade-in mt-3.5 rounded-[20px] px-5 py-4">
            <NoteEditor w={w} />
          </div>
        )}

        {footer}

        {/* 底部：下一词橙色胶囊 */}
        {onNext && (
          <div className="pb-safe pt-8">
            <button type="button" onClick={onNext}
              className="flex w-full items-center justify-center gap-1.5 rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
              style={{ background: ORANGE }}>
              {nextLabel ?? "下一词"}
              <ArrowRight size={17} strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      {overlay === "prefs" && <PrefsSheet word={w} onClose={() => setOverlay(null)} />}
      {overlay === "tabSort" && <TabSortSheet onClose={() => setOverlay(null)} />}
      {overlay === "scene" && <ScenePage onClose={() => setOverlay(null)} />}
      {overlay === "tips" && <TipsPage onClose={() => setOverlay(null)} />}
      {overlay === "correction" && <CorrectionSheet w={w} onClose={() => setOverlay(null)} />}
      {overlay === "wordbook" && <AddToWordbookSheet w={w} onClose={() => setOverlay(null)} />}
      {overlay === "editWord" && (
        <EditCustomWordSheet w={w} onClose={() => setOverlay(null)} onSaved={setEditedWord} />
      )}
    </div>
  );
}

function NoteEditor({ w }: { w: VWord }) {
  const { state, notify } = useApp();
  const invalidate = useInvalidate();
  const existing = state.notes.find((n) => n.wordId === w.id)?.text ?? "";
  const [text, setText] = useState(existing);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setText(existing); }, [existing, w.id]);
  if (!editing) {
    return (
      <section>
        <h3 className="mb-2 text-xs tracking-widest text-[var(--dim)]">我的笔记</h3>
        {existing ? (
          <button type="button" onClick={() => setEditing(true)} className="w-full rounded-xl bg-[var(--surface-alt)] px-3.5 py-3 text-left text-sm leading-relaxed">
            {existing}
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)}
            className="flex w-full items-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-3.5 py-3 text-sm text-[var(--dim)]">
            <NotebookPen size={16} strokeWidth={1.5} />给这个词写一条笔记（助记、联想都可以）
          </button>
        )}
      </section>
    );
  }
  return (
    <section>
      <h3 className="mb-2 text-xs tracking-widest text-[var(--dim)]">我的笔记</h3>
      <textarea {...FIELDS.saveNote.text} value={text} onChange={(e) => setText(e.target.value)} rows={3}
        aria-label="单词笔记" placeholder="写下你的助记或联想…"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm outline-none focus:border-[var(--accent)]" />
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm text-[var(--on-accent)]"
          onClick={async () => {
            try { await api.saveNote({ wordId: w.id, text }); invalidate(); setEditing(false); notify("笔记已保存"); }
            catch { notify("保存失败，请重试"); }
          }}>保存笔记</button>
        <button type="button" className="rounded-full border border-[var(--border)] px-5 py-2 text-sm text-[var(--dim)]"
          onClick={() => { setText(existing); setEditing(false); }}>取消</button>
      </div>
    </section>
  );
}

// ---------- 学习页「…」菜单浮层：偏好 / 沉浸场景 / 小窍门 / 纠错 ----------
const ORANGE = "#f27a1a";

function OrangeSwitch({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onToggle}
      className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
      style={{ background: on ? ORANGE : "var(--border)" }}>
      <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
        style={{ left: on ? 22 : 2 }} />
    </button>
  );
}

function useEscapeClose(onClose: () => void) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
}

function PrefsSheet({ onClose, word }: { onClose: () => void; word?: VWord }) {
  const { prefs, setPrefs } = useApp();
  const [seqOpen, setSeqOpen] = useState(false);
  useEscapeClose(onClose);
  const seq = tabSeqOf(prefs);
  const toggle = (key: "confusion" | "splitMnemonic" | "spelling" | "autoplay") => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    if (key === "autoplay" && next.autoplay && word) playWord(word);
  };
  const moveSeq = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= seq.length) return;
    const next = [...seq];
    [next[i], next[j]] = [next[j] as string, next[i] as string];
    setPrefs({ ...prefs, tabSeq: next });
  };
  const row = (label: string, sub: string, control: ReactNode) => (
    <div className="flex items-center gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-base">{label}</div>
        {sub && <div className="mt-0.5 text-[13px] text-[var(--dim)]">{sub}</div>}
      </div>
      {control}
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 bg-black/35" role="dialog" aria-modal="true" aria-label="学习偏好"
      onClick={onClose}>
      <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-[26px] bg-[var(--surface)] px-6 pb-safe text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden />
        <div className="flex items-center pt-3">
          <h2 className="text-lg font-medium">学习偏好</h2>
          <button type="button" aria-label="关闭学习偏好" onClick={onClose}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <X size={19} strokeWidth={1.5} />
          </button>
        </div>
        <div className="divide-y divide-[var(--border)] pb-6">
          {row("混淆项辨析", "",
            <OrangeSwitch on={prefs.confusion} label="混淆项辨析" onToggle={() => toggle("confusion")} />)}
          {row("拆分助记", "",
            <OrangeSwitch on={prefs.splitMnemonic} label="拆分助记" onToggle={() => toggle("splitMnemonic")} />)}
          {row("拼写", "",
            <OrangeSwitch on={prefs.spelling} label="拼写测试" onToggle={() => toggle("spelling")} />)}
          {row("自动发音", "",
            <OrangeSwitch on={prefs.autoplay} label="自动发音" onToggle={() => toggle("autoplay")} />)}
          <div className="py-3.5">
            <button type="button" aria-expanded={seqOpen} onClick={() => setSeqOpen(!seqOpen)}
              className="flex w-full items-center gap-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-base">选项卡顺序</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">
                  {seq.map((k) => TAB_LABELS[k]).join(" - ")}
                </span>
              </span>
              {seqOpen
                ? <ChevronUp size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
                : <ChevronDown size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />}
            </button>
            {seqOpen && (
              <div className="fade-in mt-2 space-y-1">
                {seq.map((k, i) => (
                  <div key={k} className="flex items-center gap-2 rounded-xl bg-[var(--surface-alt)] px-3.5 py-2">
                    <span className="w-5 text-sm text-[var(--dim)]">{i + 1}</span>
                    <span className="flex-1 text-sm">{TAB_LABELS[k]}</span>
                    <button type="button" aria-label={`${TAB_LABELS[k]}上移`} disabled={i === 0}
                      onClick={() => moveSeq(i, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-25">
                      <ChevronUp size={16} strokeWidth={1.5} />
                    </button>
                    <button type="button" aria-label={`${TAB_LABELS[k]}下移`} disabled={i === seq.length - 1}
                      onClick={() => moveSeq(i, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-25">
                      <ChevronDown size={16} strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <p className="py-3.5 text-xs leading-relaxed text-[var(--dim)]">
            音调数据来源：Kanjium 声调数据库（CC BY-SA 4.0），个别词经东京大学 OJAD 声调词典核对。
          </p>
        </div>
      </div>
    </div>
  );
}

const SCENE_ICONS: Record<string, typeof Waves> = {
  off: VolumeX, waves: Waves, rain: CloudRain, wheat: Wheat,
  birds: Bird, fire: Flame, crickets: MoonStar, stream: Droplets,
};

function ScenePage({ onClose, previewOnly }: { onClose: () => void; previewOnly?: boolean }) {
  const { prefs, setPrefs, notify } = useApp();
  useEscapeClose(onClose);
  const select = (id: string) => {
    setPrefs({ ...prefs, scene: id });
    if (id === "off") { stopAmbient(); notify("沉浸场景已关闭"); }
    else { startAmbient(id); notify(`已开启「${sceneName(id)}」，学习时会播放`); }
  };
  const close = () => {
    if (previewOnly) stopAmbient();
    onClose();
  };
  return (
    <div className="fade-in fixed inset-0 z-50 overflow-y-auto bg-[var(--surface)] text-[var(--text)]"
      role="dialog" aria-modal="true" aria-label="沉浸场景">
      <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-6">
        <div className="relative flex items-center justify-center pt-5">
          <h2 className="text-lg font-medium">沉浸场景</h2>
          <button type="button" aria-label="关闭沉浸场景页" onClick={close}
            className="absolute right-0 flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 pb-8 pt-8 sm:grid-cols-4">
          {SCENES.map((s) => {
            const Icon = SCENE_ICONS[s.id] ?? Waves;
            const selected = prefs.scene === s.id;
            return (
              <button key={s.id} type="button" aria-pressed={selected} aria-label={`场景 ${s.name}`}
                onClick={() => select(s.id)}
                className="flex flex-col items-center gap-2.5 rounded-3xl px-1 py-3 transition"
                style={selected ? { boxShadow: `inset 0 0 0 2px ${ORANGE}` } : undefined}>
                <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full text-white shadow-inner"
                  style={{ background: s.grad }}>
                  <Icon size={30} strokeWidth={1.4} />
                  {selected && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full text-white"
                      style={{ background: ORANGE }}>
                      <Check size={12} strokeWidth={2.5} />
                    </span>
                  )}
                </span>
                <span className={`text-sm ${selected ? "font-medium" : "text-[var(--dim)]"}`}>{s.name}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-auto pb-safe pt-2">
          <p className="pb-3 text-center text-[13px] text-[var(--dim)]">
            {prefs.scene === "off" ? "未开启" : sceneName(prefs.scene)}
          </p>
          <button type="button" disabled={prefs.scene === "off"} onClick={() => select("off")}
            className="mb-6 w-full rounded-full py-3.5 text-base font-medium text-white transition disabled:opacity-35"
            style={{ background: ORANGE }}>
            关闭场景
          </button>
        </div>
      </div>
    </div>
  );
}

function CorrectionSheet({ w, onClose }: { w: VWord; onClose: () => void }) {
  const { state, notify } = useApp();
  const invalidate = useInvalidate();
  const existing = state.corrections.find((c) => c.wordId === w.id)?.text ?? "";
  const [text, setText] = useState(existing);
  const [editing, setEditing] = useState(false);
  useEscapeClose(onClose);
  const save = async (value: string, msg: string) => {
    try {
      await api.saveCorrection({ wordId: w.id, text: value });
      invalidate();
      notify(msg);
      onClose();
    } catch { notify("保存失败，请重试"); }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/35" role="dialog" aria-modal="true" aria-label="纠错"
      onClick={onClose}>
      <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto w-full max-w-xl rounded-t-[26px] bg-[var(--surface)] px-6 pb-safe text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden />
        <div className="flex items-center pt-3">
          <h2 className="text-lg font-medium">纠错｜举报</h2>
          <button type="button" aria-label="关闭纠错" onClick={onClose}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <X size={19} strokeWidth={1.5} />
          </button>
        </div>
        <p className="pt-1 text-sm leading-relaxed text-[var(--dim)]">
          当前词：<span className="jp font-medium text-[var(--text)]">{w.word}（{w.reading}）</span>
          {w.pos} · {w.zh}
        </p>
        {w.customBookId !== undefined && (
          <button type="button" onClick={() => setEditing(true)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-medium transition active:scale-[0.99]"
            style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
            <Pencil size={15} strokeWidth={1.8} />这是自制词书的词，直接编辑改掉
          </button>
        )}
        <textarea {...FIELDS.saveCorrection.text} value={text} onChange={(e) => setText(e.target.value)}
          rows={4} aria-label="纠错内容" placeholder="例如：这个词的读音应该是… / 例句翻译不太对…"
          className="mt-4 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm leading-relaxed outline-none focus:border-[var(--accent)]" />
        <div className="flex gap-2.5 pb-7 pt-4">
          <button type="button" disabled={!text.trim()} onClick={() => void save(text, "纠错已保存")}
            className="flex-1 rounded-full py-3 text-base font-medium text-white disabled:opacity-35"
            style={{ background: ORANGE }}>
            保存纠错
          </button>
          {existing && (
            <button type="button" onClick={() => void save("", "纠错已清除")}
              className="rounded-full border border-[var(--border)] px-5 py-3 text-base text-[var(--dim)]">
              清除
            </button>
          )}
        </div>
        <p className="pb-6 text-center text-xs text-[var(--dim)]">纠错只保存在本站，不会发送到任何地方。</p>
      </div>
      {editing && <EditCustomWordSheet w={w} onClose={() => { setEditing(false); onClose(); }} />}
    </div>
  );
}

// 小窍门：深灰整页 + 三页签，示意图用本站界面元素原创绘制
function TipsPage({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"meaning" | "example" | "keys">("meaning");
  useEscapeClose(onClose);
  const anno = (mock: ReactNode, label: string) => (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{mock}</div>
      <span className="h-px w-5 shrink-0 bg-white/25" aria-hidden />
      <span className="w-[104px] shrink-0 text-xs leading-relaxed text-white/60">{label}</span>
    </div>
  );
  const keyRow = (keys: string, desc: string) => (
    <div className="flex items-center gap-3 py-2">
      <span className="flex w-32 shrink-0 flex-wrap gap-1">
        {keys.split(" ").map((k) => (
          <kbd key={k} className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[13px] text-white/90 shadow-[0_2px_0_rgba(255,255,255,0.12)]">{k}</kbd>
        ))}
      </span>
      <span className="text-sm text-white/75">{desc}</span>
    </div>
  );
  return (
    <div className="fade-in fixed inset-0 z-50 overflow-y-auto bg-[#26282d] text-[#eceef1]"
      role="dialog" aria-modal="true" aria-label="小窍门">
      <div className="mx-auto w-full max-w-xl px-6 pb-16">
        <div className="relative flex items-center justify-center pt-5">
          <div className="flex gap-7" role="tablist" aria-label="小窍门页签">
            {([["meaning", "词义页面"], ["example", "例句卡片"], ["keys", "键盘快捷键"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`pb-2 text-[15px] transition ${tab === k ? "font-medium text-white" : "text-white/45"}`}
                style={tab === k ? { boxShadow: `inset 0 -2px 0 ${ORANGE}` } : undefined}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" aria-label="关闭小窍门" onClick={onClose}
            className="absolute right-0 flex h-9 w-9 items-center justify-center rounded-full text-white/60 hover:bg-white/10">
            <X size={20} strokeWidth={1.5} />
          </button>
        </div>

        {tab === "meaning" && (
          <div className="fade-in mx-auto max-w-md pt-8">
            <div className="space-y-5 rounded-[24px] border border-white/10 bg-white/[0.04] px-5 py-6">
              {anno(
                <div className="flex items-center justify-between text-white/50">
                  <span className="text-sm">‹ 0/5</span>
                  <span className="flex items-center gap-2.5 text-sm">
                    <Undo2 size={15} strokeWidth={1.5} /><Star size={15} strokeWidth={1.5} />
                    <span className="underline decoration-dotted underline-offset-4">abc</span>
                    <span>熟</span><MoreHorizontal size={15} strokeWidth={1.5} />
                  </span>
                </div>,
                "撤销 · 收藏 · 拼写 · 标熟 · 更多菜单",
              )}
              {anno(
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-white/55">
                    <span className="rounded-full bg-white/10 px-2.5 py-1">名词</span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">N5 · 第3课</span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">源 engine</span>
                  </div>
                  <div className="jp mt-3 whitespace-nowrap text-[32px] font-bold leading-tight">図書館<sup className="ml-1 align-super text-[13px] font-medium text-[#e88a7a]">⓪</sup></div>
                </div>,
                "标签行是词性、课次，片假名外来语还会标「源」+原词；音调只在大字右上角标序号，如 ⓪",
              )}
              {anno(
                <div className="flex items-center gap-2 text-sm text-white/60">
                  <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs">日 <Volume2 size={12} strokeWidth={1.5} /></span>
                  <span className="jp">としょかん · toshokan</span>
                </div>,
                "点胶囊朗读单词与例句",
              )}
              {anno(
                <div className="rounded-2xl bg-white/[0.07] px-4 py-3 text-[15px]">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 rounded-md bg-white/25 px-1.5 py-0.5 text-[11px] font-medium leading-none">中</span>
                    <span className="font-medium">图书馆</span>
                  </div>
                  <div className="mt-1.5 flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 rounded-md bg-white/25 px-1.5 py-0.5 text-[11px] font-medium leading-none">日</span>
                    <span className="jp text-white/80">本を借りたり読んだりできる場所。</span>
                  </div>
                </div>,
                "释义栏中文一行、日文一行；先在例句里猜意思，自评后才揭晓",
              )}
              {anno(
                <div className="flex items-center justify-center gap-3 text-[15px]">
                  <span className="text-white/55">忘记</span><span className="text-white/25">·</span>
                  <span className="text-white/75">模糊</span><span className="text-white/25">·</span>
                  <span className="font-medium">认识</span>
                </div>,
                "自评决定下次复习：Learn 忘记进生词本，Review 忘记算答错进错词本，认识拉长间隔",
              )}
              {anno(
                <div className="text-center">
                  <div className="text-[15px] font-medium">下一词</div>
                  <div className="mx-auto mt-1.5 h-[3px] w-4 rounded-full" style={{ background: "#0f8a7d" }} />
                </div>,
                "看完详情点这里，或按空格 / 回车",
              )}
            </div>
            <p className="pt-5 text-center text-[13px] leading-relaxed text-white/45">
              右上角「…」里可以改学习偏好、开沉浸场景、给词条纠错。
            </p>
          </div>
        )}

        {tab === "example" && (
          <div className="fade-in mx-auto max-w-md pt-8">
            <div className="space-y-5 rounded-[24px] border border-white/10 bg-white/[0.04] px-5 py-6">
              {anno(
                <div className="rounded-[18px] bg-white/[0.07] px-4 py-4">
                  <div className="jp text-[15px] leading-relaxed">
                    “<span className="font-bold text-[#9fc6d8] underline decoration-[#9fc6d8]/40 underline-offset-4">図書館</span>で本を借りました。”
                  </div>
                  <div className="mt-1.5 text-sm text-white/65">“我在图书馆借了书。”</div>
                </div>,
                "目标词高亮，先靠语境猜意思；日文释义在上方释义栏的「日」那一行",
              )}
              {anno(
                <div className="flex items-center justify-between text-[13px] text-white/50">
                  <span>换一句 1/3</span>
                  <span className="flex items-center gap-2">
                    <Volume2 size={15} strokeWidth={1.5} />
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10"><Bookmark size={13} strokeWidth={1.5} /></span>
                  </span>
                </div>,
                "换例句 · 朗读例句 · 收藏到句库",
              )}
              {anno(
                <div className="rounded-[18px] bg-white/[0.07] px-4 py-4">
                  <div className="jp text-[15px] underline decoration-dashed decoration-white/30 underline-offset-[5px]">図書館で勉強する</div>
                  <div className="mt-1 text-sm text-white/65">在图书馆学习</div>
                  <div className="mt-4 flex flex-wrap gap-1 text-[11px]">
                    <span className="whitespace-nowrap rounded-lg bg-white/15 px-1.5 py-1 font-medium">关联词</span>
                    <span className="whitespace-nowrap px-1.5 py-1 text-white/45">动词变体</span>
                    <span className="whitespace-nowrap px-1.5 py-1 text-white/45">形容词变体</span>
                    <span className="whitespace-nowrap px-1.5 py-1 text-white/45">词组</span>
                  </div>
                </div>,
                "四个选项卡的顺序可在页签行右侧的排序图标里拖拽调整，J / K 切换",
              )}
              {anno(
                <div className="flex items-center justify-end gap-2 text-white/55">
                  <NotebookPen size={16} strokeWidth={1.5} />
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><Search size={14} strokeWidth={1.5} /></span>
                </div>,
                "给这个词加笔记 · 打开查词详情",
              )}
            </div>
            <p className="pt-5 text-center text-[13px] leading-relaxed text-white/45">
              例句收藏后在「我的内容 · 句库」里随时回看。
            </p>
          </div>
        )}

        {tab === "keys" && (
          <div className="fade-in mx-auto max-w-md pt-6">
            <div className="divide-y divide-white/[0.07]">
              {keyRow("Esc", "关闭面板 / 返回上一页")}
              {keyRow("1 2 3 4", "听音选义时选选项")}
              {keyRow("Q W E", "认识 / 模糊 / 忘记")}
              {keyRow("S", "朗读例句，再按换一句")}
              {keyRow("D", "打开查词详情")}
              {keyRow("F", "拼写这个词的读音")}
              {keyRow("C", "收藏 / 取消收藏")}
              {keyRow("J K", "切换选项卡页签")}
              {keyRow("Del", "标熟 / 取消标熟")}
              {keyRow("P", "朗读单词与例句")}
              {keyRow("Enter", "猜词时看答案，详情时下一词")}
              {keyRow("N", "给这个词记笔记")}
              {keyRow("Backspace", "猜词时看答案，详情时下一词")}
              {keyRow("空格", "猜词时看答案，详情时下一词")}
            </div>
            <p className="pt-5 text-center text-[13px] leading-relaxed text-white/45">
              在输入框里打字时快捷键不会触发，放心写笔记。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- 假名拼写（沉浸式） ----------
const KANA_KEYS = [
  "あいうえお", "かきくけこ", "さしすせそ", "たちつてと", "なにぬねの",
  "はひふへほ", "まみむめも", "やゆよ", "らりるれろ", "わをん",
  "がぎぐげご", "ざじずぜぞ", "だぢづでど", "ばびぶべぼ", "ぱぴぷぺぽ",
  "ぁぃぅぇぉ", "ゃゅょっー",
];
function kataToHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

const ROMAJI_KANA: Record<string, string> = {
  a: "あ", i: "い", u: "う", e: "え", o: "お",
  ka: "か", ki: "き", ku: "く", ke: "け", ko: "こ",
  sa: "さ", shi: "し", si: "し", su: "す", se: "せ", so: "そ",
  ta: "た", chi: "ち", ti: "ち", tsu: "つ", tu: "つ", te: "て", to: "と",
  na: "な", ni: "に", nu: "ぬ", ne: "ね", no: "の",
  ha: "は", hi: "ひ", fu: "ふ", hu: "ふ", he: "へ", ho: "ほ",
  ma: "ま", mi: "み", mu: "む", me: "め", mo: "も",
  ya: "や", yu: "ゆ", yo: "よ",
  ra: "ら", ri: "り", ru: "る", re: "れ", ro: "ろ",
  wa: "わ", wo: "を", n: "ん",
  ga: "が", gi: "ぎ", gu: "ぐ", ge: "げ", go: "ご",
  za: "ざ", ji: "じ", zi: "じ", zu: "ず", ze: "ぜ", zo: "ぞ",
  da: "だ", di: "ぢ", du: "づ", de: "で", do: "ど",
  ba: "ば", bi: "び", bu: "ぶ", be: "べ", bo: "ぼ",
  pa: "ぱ", pi: "ぴ", pu: "ぷ", pe: "ぺ", po: "ぽ",
  kya: "きゃ", kyu: "きゅ", kyo: "きょ",
  sha: "しゃ", shu: "しゅ", sho: "しょ", sya: "しゃ", syu: "しゅ", syo: "しょ",
  cha: "ちゃ", chu: "ちゅ", cho: "ちょ", tya: "ちゃ", tyu: "ちゅ", tyo: "ちょ",
  nya: "にゃ", nyu: "にゅ", nyo: "にょ",
  hya: "ひゃ", hyu: "ひゅ", hyo: "ひょ",
  mya: "みゃ", myu: "みゅ", myo: "みょ",
  rya: "りゃ", ryu: "りゅ", ryo: "りょ",
  gya: "ぎゃ", gyu: "ぎゅ", gyo: "ぎょ",
  ja: "じゃ", ju: "じゅ", jo: "じょ", jya: "じゃ", jyu: "じゅ", jyo: "じょ",
  bya: "びゃ", byu: "びゅ", byo: "びょ",
  pya: "ぴゃ", pyu: "ぴゅ", pyo: "ぴょ",
  xa: "ぁ", xi: "ぃ", xu: "ぅ", xe: "ぇ", xo: "ぉ",
  xya: "ゃ", xyu: "ゅ", xyo: "ょ", xtsu: "っ", xtu: "っ",
};

/** 实体键盘罗马音转假名：已成音节的转掉，未打完的字母原样保留在末尾 */
function romajiToKana(input: string): string {
  let out = "";
  let rest = input.toLowerCase();
  while (rest.length) {
    const c = rest[0] as string;
    if (!/[a-z-]/.test(c)) { out += c; rest = rest.slice(1); continue; }
    if (c === "-") { out += "ー"; rest = rest.slice(1); continue; }
    // 双写辅音 -> っ（如 gakkou）
    if (rest.length >= 2 && rest[0] === rest[1] && !"aiueon".includes(c)) {
      out += "っ"; rest = rest.slice(1); continue;
    }
    // n 后跟辅音或词尾（且不是 na/ni/nu/ne/no/nya…）-> ん
    if (c === "n" && rest.length >= 2 && !"aiueoy".includes(rest[1] as string)) {
      out += "ん"; rest = rest.slice(1); continue;
    }
    let matched = "";
    for (const len of [4, 3, 2, 1]) {
      const part = rest.slice(0, len);
      if (part.length === len && ROMAJI_KANA[part] && !(part === "n" && rest.length > 1)) {
        matched = part; break;
      }
    }
    if (matched) { out += ROMAJI_KANA[matched]; rest = rest.slice(matched.length); }
    else { out += rest; break; }
  }
  return out;
}

function ImmersiveSpelling({ words, onDone, onClose, onProgress }: {
  words: VWord[];
  onDone: (score: number, total: number) => void;
  onClose: () => void;
  onProgress?: (wordId: string) => void;
}) {
  const { prefs, cardMap, notify, markLastWord } = useApp();
  const invalidate = useInvalidate();
  useAmbient(prefs.scene);
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState("");
  const [result, setResult] = useState<null | boolean>(null);
  const [showHint, setShowHint] = useState(false);
  const [showKana, setShowKana] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const scoreRef = useRef(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const w = words[idx] as VWord;
  const card = cardMap.get(w.id);

  useEffect(() => {
    setInput(""); setResult(null); setShowHint(false);
    onProgress?.(w.id);
    markLastWord(w.id);
    playReading(w);
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, w.id]);

  const confirm = useCallback(() => {
    if (result !== null) {
      if (idx + 1 >= words.length) onDone(scoreRef.current, words.length);
      else setIdx(idx + 1);
      return;
    }
    const answer = kataToHira(romajiToKana(input.trim()).replace(/n$/, "ん"));
    if (!answer) return;
    const ok = answer === kataToHira(w.reading);
    setResult(ok);
    if (ok) scoreRef.current += 1;
    void api.recordSpelling({ wordId: w.id, ok, today: todayStr() })
      .then(invalidate).catch(() => undefined);
    if (!ok) notify("已记入错词本和生词本");
  }, [result, idx, words.length, onDone, input, w, invalidate, notify]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (prefsOpen || manualOpen || e.isComposing) return;
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      else if (e.key === "Enter") { e.preventDefault(); confirm(); }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [prefsOpen, manualOpen, confirm, onClose]);

  const hint = () => setShowHint((v) => !v);
  const backspace = () => { if (result === null) setInput((s) => [...s].slice(0, -1).join("")); };
  const capsule = "flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm shadow-sm transition active:scale-95";

  return (
    <div className="word-bg fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="拼写读音">
      {/* 顶栏：进度 / 收藏 · 设置 */}
      <div className="flex items-center px-5 pt-3">
        <span className="text-sm opacity-55">{idx + 1} / {words.length}</span>
        <span className="ml-1"><ManualButton manual={MANUALS.spelling} compact onOpenChange={setManualOpen} /></span>
        <div className="ml-auto flex items-center">
          <button type="button" aria-label={card?.favorite ? "取消收藏" : "收藏这个词"}
            onClick={() => void api.toggleFavorite({ wordId: w.id, today: todayStr() })
              .then(invalidate).catch(() => notify("保存失败，请重试"))}
            className="flex h-10 w-10 items-center justify-center rounded-full opacity-70 hover:opacity-100"
            style={card?.favorite ? { color: ORANGE, opacity: 1 } : undefined}>
            <Star size={20} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
          </button>
          <button type="button" aria-label="学习偏好" onClick={() => setPrefsOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full opacity-70 hover:opacity-100">
            <Settings size={20} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* 左侧竖排胶囊：删除 / 确认 / 提示 */}
      <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col items-start gap-2.5">
        <button type="button" aria-label="删除一个假名" onClick={backspace} className={capsule}>
          <Delete size={16} strokeWidth={1.5} />删除
        </button>
        <button type="button" onClick={confirm}
          className="flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium text-white shadow-sm transition active:scale-95"
          style={{ background: result === true ? "var(--good)" : ORANGE }}>
          {result === null ? "确认" : idx + 1 >= words.length ? "完成" : <>下一词<ArrowRight size={15} strokeWidth={2} /></>}
        </button>
        <button type="button" aria-label="提示罗马音" aria-pressed={showHint} onClick={hint} className={capsule}>
          <Lightbulb size={16} strokeWidth={1.5} />提示
        </button>
      </div>

      {/* 中央：词义 + 输入光标 */}
      <div className="absolute inset-x-0 top-[30%] pl-28 pr-6 text-center">
        <div className="text-lg">{w.zh}</div>
        <div className="mt-1 flex items-center justify-center gap-2 text-sm opacity-55">
          <span>{w.pos} · {w.level} · 拼出读音</span>
          <button type="button" aria-label="再听一遍读音" onClick={() => playReading(w)}
            className="flex h-8 w-8 items-center justify-center rounded-full opacity-80 hover:opacity-100">
            <Volume2 size={17} strokeWidth={1.5} />
          </button>
        </div>
        {showHint && result === null && (
          <div className="mt-5 text-[22px] font-medium tracking-[0.12em] opacity-55" aria-label="罗马音提示">
            {w.romaji}
          </div>
        )}
        <input ref={inputRef} value={input} aria-label="输入假名读音"
          onChange={(e) => { if (result === null) setInput(romajiToKana(e.target.value)); }}
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          className={`jp mx-auto mt-4 block w-full max-w-[240px] bg-transparent pb-2 text-center text-[40px] leading-tight tracking-[0.15em] ${result === false ? "shake" : ""}`}
          style={{
            borderWidth: "0 0 2px 0",
            borderStyle: "solid",
            borderColor: result === null ? "var(--border)" : result ? "var(--good)" : "var(--bad)",
            borderRadius: 0,
            outline: "none",
            boxShadow: "none",
            color: result === null ? undefined : result ? "var(--good)" : "var(--bad)",
            caretColor: ORANGE,
          }} />
        <div className="mt-4 min-h-7 text-[15px]">
          {result === true && <span style={{ color: "var(--good)" }}>拼对了</span>}
          {result === false && (
            <span style={{ color: "var(--bad)" }}>
              正确读音：<span className="jp font-medium">{w.word}（{w.reading}）</span>
            </span>
          )}
        </div>
      </div>

      {/* 假名键盘 */}
      {showKana && (
        <div className="sheet-up absolute inset-x-0 bottom-24 z-10 mx-auto max-w-md px-4">
          <div className="word-card max-h-[40dvh] space-y-1 overflow-y-auto rounded-[22px] px-3 py-3 shadow-lg">
            {KANA_KEYS.map((row) => (
              <div key={row} className="flex justify-center gap-1.5">
                {[...row].map((k) => (
                  <button key={k} type="button" aria-label={`假名 ${k}`}
                    onClick={() => { if (result === null) setInput((s) => romajiToKana(s) + k); }}
                    className="jp flex h-9 w-10 select-none items-center justify-center rounded-lg bg-[var(--surface-alt)] text-base transition active:scale-95">
                    {k}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 底栏：关闭 × / 提示灯泡 · 假名键盘 / 确认对勾 */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-6 pb-safe pt-4">
        <button type="button" aria-label="退出拼写" onClick={onClose}
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-full opacity-65 transition hover:opacity-100">
          <X size={26} strokeWidth={1.5} />
        </button>
        <div className="mb-4 flex items-center gap-2">
          <button type="button" aria-label="提示罗马音" aria-pressed={showHint} onClick={hint}
            className="flex h-12 w-12 items-center justify-center rounded-full opacity-65 transition hover:opacity-100"
            style={showHint ? { color: ORANGE, opacity: 1 } : undefined}>
            <Lightbulb size={24} strokeWidth={1.5} />
          </button>
          <button type="button" aria-label={showKana ? "收起假名键盘" : "打开假名键盘"}
            aria-expanded={showKana} onClick={() => setShowKana(!showKana)}
            className="flex h-12 w-12 items-center justify-center rounded-full opacity-65 transition hover:opacity-100"
            style={showKana ? { color: ORANGE, opacity: 1 } : undefined}>
            <Keyboard size={24} strokeWidth={1.5} />
          </button>
        </div>
        <button type="button" aria-label={result === null ? "确认拼写" : idx + 1 >= words.length ? "完成拼写" : "下一词"} onClick={confirm}
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-md transition active:scale-95"
          style={{ background: result === true ? "var(--good)" : ORANGE }}>
          {result === null
            ? <Check size={24} strokeWidth={2} />
            : idx + 1 >= words.length
              ? <Check size={24} strokeWidth={2} />
              : <ArrowRight size={24} strokeWidth={2} />}
        </button>
      </div>

      {prefsOpen && <PrefsSheet word={w} onClose={() => setPrefsOpen(false)} />}
    </div>
  );
}


// ---------- 学习会话：语境猜词义 -> 自评 -> 揭晓详情 ----------
function StudySession({ mode, words, title, progressBase = 0, progressTotal, free }: {
  mode: "learn" | "review" | "custom"; words: VWord[]; title: string;
  progressBase?: number; progressTotal?: number; free?: boolean;
}) {
  const { prefs, pop, push, cardMap, startLearn, startReview, notify, markLastWord } = useApp();
  const invalidate = useInvalidate();
  useDurationTimer();
  const [queue, setQueue] = useState<VWord[]>(words);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"guess" | "choose" | "detail" | "spelling" | "done">(
    mode === "review" && prefs.listenChoose ? "choose" : "guess",
  );
  const [lastGrade, setLastGrade] = useState<Grade | null>(null);
  const [counts, setCounts] = useState({ known: 0, fuzzy: 0, forgot: 0 });
  const [doneCount, setDoneCount] = useState(0); // 本组已自评的不同词数（算今日进度）
  const [spellScore, setSpellScore] = useState<{ s: number; t: number } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const requeued = useRef(new Set<string>());
  const studiedIds = useRef(new Set<string>());
  const wordActions = useRef<WordPageActions | null>(null);
  const w = queue[idx] as VWord | undefined;

  const options = useMemo(() => {
    if (!w) return [];
    const others = shuffle(ALL_WORDS.filter((o) => o.id !== w.id && o.zh !== w.zh)).slice(0, 3);
    return shuffle([w, ...others]);
  }, [w?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!w) return;
    markLastWord(w.id);
    setChosen(null);
    if (phase === "guess" && prefs.autoplay) playWord(w);
    if (phase === "choose") playReading(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, phase === "choose"]);

  const grade = (g: Grade) => {
    if (!w) return;
    setRevealed(false);
    setLastGrade(g);
    setCounts((c) => ({ ...c, [g]: c[g] + 1 }));
    if (!studiedIds.current.has(w.id)) setDoneCount((n) => n + 1);
    studiedIds.current.add(w.id);
    void api.reviewCard({ wordId: w.id, grade: g, source: mode, today: todayStr() })
      .then(invalidate).catch(() => notify("进度保存失败，请检查网络"));
    if (g !== "known" && !requeued.current.has(w.id)) {
      requeued.current.add(w.id);
      setQueue((q) => [...q, w]);
    }
    setPhase("detail");
  };

  const next = () => {
    stopAudio();
    setRevealed(false);
    if (idx + 1 >= queue.length) {
      if (mode === "learn" && prefs.spelling) setPhase("spelling");
      else setPhase("done");
    } else {
      setIdx(idx + 1);
      setPhase(mode === "review" && prefs.listenChoose ? "choose" : "guess");
    }
  };

  // 键盘快捷键（小窍门页有对照表）；输入框聚焦或浮层打开时不误触发
  const keyHandler = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA"
      || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (!w || phase === "spelling" || phase === "done") return;
    if (wordActions.current?.overlayOpen) return; // 浮层自己的 Esc 处理关闭
    const key = e.key;
    const lower = key.toLowerCase();
    if (key === "Escape") { e.preventDefault(); pop(); return; }
    if (phase === "choose" && ["1", "2", "3", "4"].includes(key)) {
      const opt = options[Number(key) - 1];
      if (opt && !chosen) setChosen(opt.id);
      return;
    }
    if (lower === "q" || lower === "w" || lower === "e") {
      if (phase === "guess" || (phase === "choose" && chosen)) {
        grade(lower === "q" ? "known" : lower === "w" ? "fuzzy" : "forgot");
      }
      return;
    }
    switch (lower) {
      case "s": wordActions.current?.playExample(); break;
      case "d": push({ kind: "word", id: w.id }); break;
      case "f": push({ kind: "spelling", words: [w], title: `拼写 · ${w.word}` }); break;
      case "c": {
        const fav = cardMap.get(w.id)?.favorite;
        void api.toggleFavorite({ wordId: w.id, today: todayStr() }).then(invalidate)
          .then(() => notify(fav ? "已取消收藏" : "已收藏")).catch(() => notify("保存失败，请重试"));
        break;
      }
      case "j": wordActions.current?.cycleTab(1); break;
      case "k": wordActions.current?.cycleTab(-1); break;
      case "p": playWord(w); break;
      case "n": wordActions.current?.openNotes(); break;
      case "delete": {
        const mastered = cardMap.get(w.id)?.mastered;
        void api.markMastered({ wordId: w.id, today: todayStr() }).then(invalidate)
          .then(() => notify(mastered ? "已取消标熟" : "已标熟，不再复习")).catch(() => notify("保存失败，请重试"));
        break;
      }
      case "enter":
      case "backspace":
      case " ": {
        e.preventDefault();
        if (phase === "guess") setRevealed(true);
        else if (phase === "detail") next();
        break;
      }
      default: break;
    }
  };
  const keyHandlerRef = useRef(keyHandler);
  keyHandlerRef.current = keyHandler;
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);

  if (!words.length) {
    return (
      <div>
        <BackBar title={title} manual={MANUALS.study} />
        <p className="py-20 text-center text-[var(--dim)]">这一组暂时没有单词。</p>
      </div>
    );
  }

  if (phase === "spelling") {
    // 每日新词量大时拼写测试最多拼 20 个，避免一组拼到天荒地老
    const unique = [...new Map(words.map((x) => [x.id, x])).values()].slice(0, 20);
    return (
      <ImmersiveSpelling words={unique} onClose={pop} onDone={(s, t) => {
        setSpellScore({ s, t });
        void api.recordQuiz({ mode: "spelling", score: s, total: t, today: todayStr() }).then(invalidate).catch(() => undefined);
        setPhase("done");
      }} />
    );
  }

  if (phase === "done" || !w) {
    return (
      <div className="fade-in">
        <BackBar title={title} manual={MANUALS.study} />
        <div className="py-14 text-center">
          <div className="jp text-2xl">
            {mode === "review" ? "复习完了"
              : progressTotal && !free && progressBase + doneCount >= progressTotal
                ? `今日计划完成（${progressTotal}/${progressTotal}）`
                : "这一组学完了"}
          </div>
          <div className="mt-4 flex justify-center gap-8 text-sm text-[var(--dim)]">
            <span>认识 <b className="text-[var(--text)]">{counts.known}</b></span>
            <span>模糊 <b className="text-[var(--text)]">{counts.fuzzy}</b></span>
            <span>忘记 <b className="text-[var(--text)]">{counts.forgot}</b></span>
          </div>
          {spellScore && (
            <div className="mt-3 text-sm text-[var(--dim)]">拼写测试 {spellScore.s} / {spellScore.t} 正确</div>
          )}
          <div className="mx-auto mt-8 flex max-w-xs flex-col gap-2.5">
            {mode === "learn" && (
              <button type="button" onClick={() => {
                pop();
                const todayDone = progressTotal && progressBase + doneCount >= progressTotal;
                startLearn(studiedIds.current, todayDone || free ? { free: true } : undefined);
              }}
                className="rounded-full bg-[var(--accent)] py-3.5 text-base text-[var(--on-accent)]">
                {progressTotal && progressBase + doneCount >= progressTotal ? "自由再学一组" : "再学一组"}
              </button>
            )}
            {mode === "review" && (
              <button type="button" onClick={() => { pop(); startReview(); }}
                className="rounded-full bg-[var(--accent)] py-3.5 text-base text-[var(--on-accent)]">继续复习</button>
            )}
            <button type="button" onClick={pop}
              className="rounded-full border border-[var(--border)] py-3.5 text-base">返回</button>
          </div>
        </div>
      </div>
    );
  }

  // Learn 进度分母 = 每日新词量，分子含今日已学（如设 10 就显示 0/10 起步）
  const progress = progressTotal
    ? `${Math.min(progressTotal, progressBase + doneCount)}/${progressTotal}`
    : `${idx}/${queue.length}`;
  const undo = idx > 0 ? () => { setIdx(idx - 1); setRevealed(false); setPhase("guess"); } : undefined;

  if (phase === "choose") {
    return (
      <div className="word-bg fade-in -mx-5 min-h-dvh px-5 pb-10">
        <div className="flex items-center pt-2">
          <button type="button" aria-label="返回" onClick={pop} className="flex h-10 w-10 items-center justify-center rounded-full">
            <ChevronLeft size={26} strokeWidth={1.5} />
          </button>
          <span className="text-sm opacity-60">{progress}</span>
          <span className="ml-1"><ManualButton manual={MANUALS.study} compact /></span>
        </div>
        <div className="mx-auto max-w-md pt-10">
          <div className="text-center text-sm opacity-60">听读音，选出正确意思</div>
          <button type="button" aria-label="再听一遍" onClick={() => playReading(w)}
            className="word-card mx-auto mt-6 flex h-20 w-20 items-center justify-center rounded-full">
            <Volume2 size={32} strokeWidth={1.5} />
          </button>
          <div className="mt-8 space-y-2.5">
            {options.map((o) => {
              const isRight = o.id === w.id;
              const picked = chosen === o.id;
              return (
                <button key={o.id} type="button" disabled={!!chosen} onClick={() => setChosen(o.id)}
                  className="word-card w-full rounded-[18px] px-5 py-3.5 text-left text-base"
                  style={chosen && isRight ? { color: "var(--good)", fontWeight: 600 } : picked ? { color: "var(--bad)" } : undefined}>
                  {o.zh}
                  {chosen && prefs.confusion && (
                    <span className="jp mt-0.5 block text-sm font-normal opacity-60">
                      {o.word}（{o.reading}）· {o.pos}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {chosen && (
            <div className="mt-7 text-center">
              <div className="jp text-lg font-medium">{w.word}（{w.reading}）</div>
              <div className="mt-1 text-sm opacity-60">
                {chosen === w.id ? "选对了。凭这个印象给自己评一下：" : "没选对，看完详情再评："}
              </div>
              <GradeButtons onGrade={grade} mode={mode} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (phase === "guess") {
    return (
      <WordPage w={w} progress={progress} showMeaning={revealed} onUndo={undo} actionsRef={wordActions} manual={MANUALS.study}
        footer={<GradeButtons onGrade={grade} mode={mode} />} />
    );
  }

  return (
    <WordPage w={w} progress={progress} showMeaning onUndo={undo} onNext={next} actionsRef={wordActions} manual={MANUALS.study}
      nextLabel={idx + 1 >= queue.length ? (mode === "learn" && prefs.spelling ? "开始拼写测试" : "完成") : "下一词"}
      footer={
        <p className="pt-4 text-center text-[13px] opacity-55">
          {lastGrade === "known" ? "认识 · 下次复习间隔已拉长"
            : mode === "learn"
              ? lastGrade === "fuzzy" ? "模糊 · 已进生词本，明天再复习" : "忘记 · 已进生词本，本组还会再出现"
              : lastGrade === "fuzzy" ? "模糊 · 算答错，已记入错词本，明天再复习" : "忘记 · 算答错，已记入错词本，本组还会再出现"}
        </p>
      } />
  );
}

function GradeButtons({ onGrade, mode }: { onGrade: (g: Grade) => void; mode: "learn" | "review" | "custom" }) {
  return (
    <div className="pb-safe pt-8">
      <div className="flex gap-2.5" role="group" aria-label={mode === "learn" ? "自评（新学，模糊/忘记进生词本）" : "自评（模糊/忘记算答错进错词本）"}>
        <button type="button" onClick={() => onGrade("forgot")}
          className="flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] py-3.5 text-base transition active:scale-[0.98]"
          style={{ color: "var(--bad)" }}>
          忘记
        </button>
        <button type="button" onClick={() => onGrade("fuzzy")}
          className="flex-1 rounded-full bg-[var(--surface-alt)] py-3.5 text-base text-[var(--text)] transition active:scale-[0.98]">
          模糊
        </button>
        <button type="button" onClick={() => onGrade("known")}
          className="flex-1 rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.98]"
          style={{ background: ORANGE }}>
          认识
        </button>
      </div>
    </div>
  );
}

// ---------- 会话设置小组件（随身听 / 听写共用） ----------
function Segmented<T extends string | number>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="flex rounded-full bg-[var(--surface-alt)] p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-w-11 flex-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm transition ${
            value === o.value ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
          }`}
          style={value === o.value ? { color: ORANGE } : undefined}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SettingRow({ label, sub, control, disabled }: {
  label: string; sub?: string; control: ReactNode; disabled?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 py-3 ${disabled ? "opacity-40" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="text-[15px]">{label}</div>
        {sub && <div className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{sub}</div>}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function ModeCard({ selected, title, desc, onClick }: {
  selected: boolean; title: string; desc: string; onClick: () => void;
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onClick}
      className="flex-1 rounded-2xl px-3.5 py-3.5 text-left transition"
      style={selected
        ? { background: "rgba(242,122,26,0.08)", boxShadow: `inset 0 0 0 1.5px ${ORANGE}` }
        : { background: "var(--surface-alt)" }}>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-[15px] font-medium"
        style={selected ? { color: ORANGE } : undefined}>
        {title}
        {selected && <Check size={15} strokeWidth={2.5} className="shrink-0" />}
      </span>
      <span className="mt-1 block text-[12.5px] leading-relaxed text-[var(--dim)]">{desc}</span>
    </button>
  );
}

function BottomSheet({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  useEscapeClose(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/35" role="dialog" aria-modal="true" aria-label={title}
      onClick={onClose}>
      <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-[26px] bg-[var(--surface)] px-6 pb-safe text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden />
        <div className="flex items-center pt-3">
          <h2 className="text-lg font-medium">{title}</h2>
          <button type="button" aria-label={`关闭${title}`} onClick={onClose}
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <X size={19} strokeWidth={1.5} />
          </button>
        </div>
        {children}
        {footer}
      </div>
    </div>
  );
}

function OrangeButton({ children, onClick, disabled }: {
  children: ReactNode; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="w-full rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99] disabled:opacity-35"
      style={{ background: ORANGE }}>
      {children}
    </button>
  );
}

// ---------- 沉浸刷词（纯预习：只看不计入已学/进度，也不改高亮当前词；
    // 只有用户主动点的收藏/标熟/拼写等才写记录） ----------
function BrowseSession({ words, title, startId, onProgress }: {
  words: VWord[]; title: string;
} & SessionSync) {
  const { state, prefs, setPrefs, pop, push, cardMap, notify } = useApp();
  const invalidate = useInvalidate();
  useDurationTimer();
  const [list, setList] = useState(words);
  const [exIdx, setExIdx] = useState(0);
  const [idx, setIdx] = useState(() => {
    const i = startId ? words.findIndex((w) => w.id === startId) : 0;
    return i >= 0 ? i : 0;
  });
  const [mode, setMode] = useState<"browse" | "recall">(prefs.browseMode ?? "browse");
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [overlay, setOverlay] = useState<null | "mode" | "tips" | "correction" | "editWord" | "wordbook">(null);
  const w = list[idx] as VWord | undefined;
  const card = w ? cardMap.get(w.id) : undefined;

  useEffect(() => {
    setRevealed(false);
    setExIdx(0);
    // 纯预习：刷到哪个词都不回写列表高亮、不记「最近学到」，已学计数纹丝不动
    if (w && prefs.autoplay) playWord(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, list]);

  if (!w) return <div><BackBar title={title} manual={MANUALS.browse} /><p className="py-20 text-center text-[var(--dim)]">没有单词可刷。</p></div>;
  const prev = list[idx - 1] as VWord | undefined;
  const next = list[idx + 1] as VWord | undefined;
  const hidden = mode === "recall" && !revealed;
  const usage = usageLinesOf(w).slice(0, 2);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); invalidate(); notify(msg); } catch { notify("保存失败，请重试"); }
  };
  const switchMode = (m: "browse" | "recall") => {
    setMode(m);
    setRevealed(false);
    setPrefs({ ...prefs, browseMode: m });
    setOverlay(null);
  };
  // 图标按钮不用 transition/hover 背景：触摸点按后 hover 态会粘住变灰
  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)]";

  return (
    <div>
      {/* 顶栏：返回 + 进度 / 收藏·拼写·标熟·更多 */}
      <div className="sticky top-0 z-20 -mx-5 flex items-center border-b border-[var(--border)]/70 bg-[var(--bg)] px-3 py-2">
        <button type="button" aria-label="返回" onClick={() => { stopAudio(); pop(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full">
          <ChevronLeft size={22} strokeWidth={1.5} />
        </button>
        <span className="text-sm text-[var(--dim)]">{idx + 1} / {list.length}</span>
        <span className="ml-2 hidden truncate text-sm text-[var(--dim)] sm:block">{title}</span>
        <div className="relative ml-auto flex items-center">
          <ManualButton manual={MANUALS.browse} compact />
          <button type="button" aria-label="收藏 / 加入单词本"
            onClick={() => setOverlay("wordbook")}
            className={iconBtn} style={card?.favorite ? { color: ORANGE } : undefined}>
            <Star size={20} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
          </button>
          <button type="button" aria-label="拼写这个词"
            onClick={() => push({ kind: "spelling", words: [w], title: `拼写 · ${w.word}`, onProgress })}
            className={`${iconBtn} text-[15px] font-medium underline decoration-dotted underline-offset-4`}>
            abc
          </button>
          <button type="button" aria-label={card?.mastered ? "取消标熟" : "标熟这个词"}
            onClick={() => void run(() => api.markMastered({ wordId: w.id, today: todayStr() }), card?.mastered ? "已取消标熟" : "已标熟，不再复习")}
            className={`${iconBtn} text-[17px] font-medium`} style={card?.mastered ? { color: "#0f8a7d" } : undefined}>
            熟
          </button>
          <button type="button" aria-label="更多操作" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}
            className={iconBtn}>
            <MoreHorizontal size={20} strokeWidth={1.5} />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="关闭菜单" className="fixed inset-0 z-20 cursor-default"
                onClick={() => setMenuOpen(false)} />
              <div className="fade-in absolute right-0 top-11 z-30 w-56 rounded-2xl bg-[var(--surface)] p-1.5 shadow-xl ring-1 ring-black/5">
                {w.customBookId !== undefined && (
                  <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                    onClick={() => { setMenuOpen(false); setOverlay("editWord"); }}>
                    <Pencil size={16} strokeWidth={1.5} />编辑这个词
                    <span className="ml-auto text-xs text-[var(--dim)]">改读音/释义</span>
                  </button>
                )}
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("mode"); }}>
                  <Layers size={16} strokeWidth={1.5} />切换刷词模式
                  <span className="ml-auto text-xs text-[var(--dim)]">{mode === "recall" ? "回想模式" : "浏览模式"}</span>
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setList(shuffle(list)); setIdx(0); notify("已打乱顺序"); }}>
                  <Shuffle size={16} strokeWidth={1.5} />打乱顺序
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("tips"); }}>
                  <Lightbulb size={16} strokeWidth={1.5} />小窍门
                </button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("correction"); }}>
                  <Flag size={16} strokeWidth={1.5} />纠错｜举报
                </button>
                <div className="mx-3 my-1 border-t border-[var(--border)]" aria-hidden />
                <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                  onClick={() => { setMenuOpen(false); setOverlay("wordbook"); }}>
                  <BookOpen size={16} strokeWidth={1.5} />
                  加入单词本
                  <span className="ml-auto text-xs text-[var(--dim)]">收藏 / 生词本 / 自建本</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--border)]" aria-label={`进度 ${idx + 1}/${list.length}`}>
        <div className="h-full rounded-full transition-all" style={{ width: `${((idx + 1) / list.length) * 100}%`, background: ORANGE }} />
      </div>

      {/* 单词区：普通容器，不承接点击。整块可点会让安卓 WebView 把整片
          背景刷灰（tap highlight/按下态），回想模式改用明确的「查看释义」按钮揭晓 */}
      <div className="pb-36 pt-10">
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-[var(--dim)]">
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{posLabel(w)}</span>
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{w.level} · {w.unit}</span>
          <OriginChip w={w} />
          <span className="rounded-full px-2.5 py-1" style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>纯预习 · 不计入已学</span>
        </div>
        <h1 className="jp mt-5 text-center font-bold leading-tight [overflow-wrap:anywhere]" aria-label={w.word}
          style={{ color: ORANGE, fontSize: wordFontSize(w.word) }}>{w.word}<PitchSup w={w} /></h1>
        <div className="mt-3 flex items-center justify-center">
          <button type="button" aria-label={`朗读 ${w.word}`}
            onClick={() => playWord(w)}
            className="flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-sm font-medium dark:border-orange-900/60 dark:bg-orange-950/30"
            style={{ color: ORANGE }}>
            <Volume2 size={15} strokeWidth={1.5} />朗读
          </button>
        </div>
        <div className="mx-auto mt-5 max-w-md text-left">
          {hidden ? (
            <div className="py-1">
              <div className="space-y-2.5" aria-hidden>
                <div className="h-4 w-3/5 rounded-full bg-[var(--surface-alt)]" />
                <div className="h-4 w-2/5 rounded-full bg-[var(--surface-alt)]" />
              </div>
              <button type="button" onClick={() => setRevealed(true)}
                className="mt-4 flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
                style={{ color: ORANGE }}>
                <Eye size={15} strokeWidth={1.8} />查看释义
              </button>
            </div>
          ) : (
            <SenseRows w={w} large={false} />
          )}
        </div>

        {(() => {
          const examples = [{ jp: w.exJp, zh: w.exZh }, ...w.extraExamples]
            .map((e, i) => ({ e, i })).filter(({ e }) => e.jp.trim());
          const cur = examples[Math.min(exIdx, examples.length - 1)];
          const favId = cur ? `${w.id}#${cur.i}` : "";
          const fav = !!cur && state.sentenceFavs.some((f) => f.id === favId);
          return (
        <section className="mt-8 rounded-[22px] bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]" aria-label="例句">
          <div className="mb-2.5 text-xs tracking-widest text-[var(--dim)]">例句</div>
          {cur ? (
            <>
              {/* key 随例句变：旧句立即卸载、新句直接显示，不做交叉淡入，避免文字重叠残影 */}
              <div key={`${w.id}-${cur.i}`}>
                <div className="text-[17px] leading-relaxed">“<Highlighted w={w} sentence={cur.e.jp} />”</div>
                {!hidden && cur.e.zh.trim() && (
                  <div className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">“{cur.e.zh}”</div>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between">
                {examples.length > 1 ? (
                  <button type="button"
                    onClick={() => setExIdx((exIdx + 1) % examples.length)}
                    style={{ WebkitTapHighlightColor: "transparent" }}
                    className="select-none bg-transparent text-[13px] text-[var(--dim)] active:bg-transparent focus:bg-transparent">换一句 {Math.min(exIdx, examples.length - 1) + 1}/{examples.length}</button>
                ) : <span />}
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="朗读例句"
                    onClick={() => playExample(w, cur.i)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] active:bg-transparent">
                    <Volume2 size={16} strokeWidth={1.5} />
                  </button>
                  <button type="button" aria-label={fav ? "取消收藏例句" : "收藏例句到句库"}
                    onClick={() => void run(
                      () => api.toggleSentenceFav({ id: favId, wordId: w.id, jp: cur.e.jp, zh: cur.e.zh }),
                      fav ? "已移出句库" : "已收藏到句库")}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] active:bg-transparent"
                    style={fav ? { color: ORANGE } : undefined}>
                    <Bookmark size={15} strokeWidth={1.5} fill={fav ? "currentColor" : "none"} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="text-[15px] leading-relaxed text-[var(--dim)]">
              这个词还没有例句。
            </p>
          )}
        </section>
          );
        })()}

        {hidden ? null : (
          <section className="mt-3.5 rounded-[22px] bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]" aria-label="常用搭配">
            <div className="mb-2.5 text-xs tracking-widest text-[var(--dim)]">常用搭配</div>
            <div className="space-y-2.5">
              {usage.map((u, i) => (
                <div key={i} className="text-[16px] leading-relaxed">
                  <span className="jp underline decoration-dashed decoration-black/25 underline-offset-[5px] dark:decoration-white/25">{u.jp}</span>
                  {u.zh && <span className="ml-2.5 text-[var(--dim)]">{u.zh}</span>}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* 底部：上一个 / 下一个（显示下一个词） */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--bg)]/92 pb-safe backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-2.5 px-5 py-3">
          <button type="button" disabled={!prev} onClick={() => setIdx(idx - 1)}
            aria-label={prev ? `上一个：${prev.word}` : "已经是第一个"}
            className="flex flex-1 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left disabled:opacity-35">
            <ChevronLeft size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
            <span className="min-w-0">
              <span className="block text-[13px] text-[var(--dim)]">上一个</span>
              <span className="jp block truncate text-[15px] font-medium">{prev ? prev.word : "—"}</span>
            </span>
          </button>
          <button type="button" disabled={!next} onClick={() => setIdx(idx + 1)}
            aria-label={next ? `下一个：${next.word}` : "已经是最后一个"}
            className="flex flex-1 items-center justify-end gap-2 rounded-full px-4 py-3 text-right text-white disabled:opacity-35"
            style={{ background: ORANGE }}>
            <span className="min-w-0">
              <span className="block text-[13px] text-white/80">下一个</span>
              <span className="jp block truncate text-[15px] font-medium">{next ? next.word : "已刷完"}</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.5} className="shrink-0" />
          </button>
        </div>
      </div>

      {overlay === "mode" && (
        <BottomSheet title="切换刷词模式" onClose={() => setOverlay(null)}>
          <div className="flex gap-2.5 pb-8 pt-2" role="radiogroup" aria-label="刷词模式">
            <ModeCard selected={mode === "browse"} title="浏览模式"
              desc="直接显示释义和例句译文，快速过一遍"
              onClick={() => switchMode("browse")} />
            <ModeCard selected={mode === "recall"} title="回想模式"
              desc="看日语和例句想中文，释义隐藏，点「查看释义」揭晓"
              onClick={() => switchMode("recall")} />
          </div>
        </BottomSheet>
      )}
      {overlay === "tips" && <TipsPage onClose={() => setOverlay(null)} />}
      {overlay === "correction" && <CorrectionSheet w={w} onClose={() => setOverlay(null)} />}
      {overlay === "wordbook" && <AddToWordbookSheet w={w} onClose={() => setOverlay(null)} />}
      {overlay === "editWord" && (
        <EditCustomWordSheet w={w} onClose={() => setOverlay(null)}
          onSaved={(updated) => setList((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))} />
      )}
    </div>
  );
}

// ---------- 快速背词（筛选后才出现：一组词数自己选并记住，点开看词义，完成一组才计入已学） ----------
const QUICK_GROUP_OPTIONS = [10, 15, 20, 30, 50];
const QUICK_GROUP_MAX = 500;
function quickGroupSizeOf(prefs: Prefs): number {
  const n = prefs.quickGroupSize;
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= QUICK_GROUP_MAX
    ? (n as number) : 15;
}
function QuickSession({ words, title }: { words: VWord[]; title: string }) {
  const { prefs, setPrefs, pop, push, cardMap, notify, markLastWord } = useApp();
  const invalidate = useInvalidate();
  useDurationTimer();
  const [start, setStart] = useState(0); // 已完成词数 = 当前组在总表里的起始序号
  const [groupsDone, setGroupsDone] = useState(0); // 已完成的组数（改组大小后组号仍对得上）
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [groupSize, setGroupSize] = useState(() => quickGroupSizeOf(prefs));
  const [customSize, setCustomSize] = useState(() => {
    const n = quickGroupSizeOf(prefs);
    return QUICK_GROUP_OPTIONS.includes(n) ? "" : String(n);
  });
  const [sizeError, setSizeError] = useState<string | null>(null);
  const group = words.slice(start, start + groupSize);
  const groupNo = groupsDone + 1;
  const groupTotal = groupsDone + Math.max(1, Math.ceil((words.length - start) / groupSize));
  const isLast = start + groupSize >= words.length;
  const progressEnd = Math.min(start + group.length, words.length);

  // 改组大小：当前组从已完成处重新划，进度/组数随之变化；选择存偏好，下次进来还是这个数
  const applyGroupSize = (n: number) => {
    setGroupSize(n);
    if (QUICK_GROUP_OPTIONS.includes(n)) setCustomSize("");
    setSizeError(null);
    setPrefs({ ...prefs, quickGroupSize: n });
    notify(`一次背 ${n} 个，已记住`);
  };
  const applyCustomSize = () => {
    const n = Number(customSize);
    if (!Number.isInteger(n) || n < 1 || n > QUICK_GROUP_MAX) {
      setSizeError(`填 1–${QUICK_GROUP_MAX} 之间的整数，比如 25`);
      return;
    }
    applyGroupSize(n);
  };

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); invalidate(); notify(msg); } catch { notify("保存失败，请重试"); }
  };
  const toggleReveal = (id: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  // 完成一组才计入：组内新词进已学+复习队列；中途退出未完成的组什么都不写
  const completeGroup = async () => {
    if (busy || !group.length) return;
    setBusy(true);
    try {
      const res = await api.completeQuickGroup({
        wordIds: group.map((w) => w.id), today: todayStr(),
      });
      invalidate();
      const last = group[group.length - 1] as VWord;
      markLastWord(last.id);
      notify(res.learned > 0
        ? `本组完成，${res.learned} 个新词已计入已学，明天复习`
        : "本组完成（这些词都已学过）");
      if (isLast) {
        setFinished(true);
      } else {
        setStart(start + group.length);
        setGroupsDone(groupsDone + 1);
        setRevealed(new Set());
        window.scrollTo(0, 0);
      }
    } catch {
      notify("保存失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  if (!words.length) {
    return <div><BackBar title={title} manual={MANUALS.quick} /><p className="py-20 text-center text-[var(--dim)]">当前筛选下没有单词。</p></div>;
  }
  if (finished) {
    return (
      <div className="fade-in">
        <BackBar title={title} manual={MANUALS.quick} />
        <div className="py-14 text-center">
          <div className="text-2xl font-medium">这一组筛选的词背完了</div>
          <p className="mx-auto mt-3 max-w-xs text-sm text-[var(--dim)]">共 {words.length} 词</p>
          <div className="mx-auto mt-8 flex max-w-xs flex-col gap-2.5">
            <button type="button"
              onClick={() => { setStart(0); setGroupsDone(0); setRevealed(new Set()); setFinished(false); window.scrollTo(0, 0); }}
              className="rounded-full py-3.5 text-base font-medium text-white" style={{ background: ORANGE }}>
              再背一遍
            </button>
            <button type="button" onClick={pop}
              className="rounded-full border border-[var(--border)] py-3.5 text-base">返回词书</button>
          </div>
        </div>
      </div>
    );
  }

  const iconBtn = "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]";
  return (
    <div className="fade-in">
      {/* 顶栏：返回 + 进度（本组末尾/总词数） */}
      <div className="sticky top-0 z-20 -mx-5 flex items-center border-b border-[var(--border)]/70 bg-[var(--bg)] px-3 py-2">
        <button type="button" aria-label="返回（未完成的组不计入）" onClick={() => { stopAudio(); pop(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full">
          <ChevronLeft size={22} strokeWidth={1.5} />
        </button>
        <span className="text-base font-medium">{progressEnd}<span className="text-[var(--dim)]">/{words.length}</span></span>
        <span className="ml-2 truncate text-sm text-[var(--dim)]">快速背词 · 第 {groupNo}/{groupTotal} 组</span>
        <span className="ml-auto"><ManualButton manual={MANUALS.quick} compact /></span>
      </div>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--border)]"
        aria-label={`进度 ${progressEnd}/${words.length}`}>
        <div className="h-full rounded-full transition-all"
          style={{ width: `${words.length ? (progressEnd / words.length) * 100 : 0}%`, background: ORANGE }} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pt-2.5" role="radiogroup" aria-label="一次背多少个">
        <span className="mr-0.5 text-[13px] text-[var(--dim)]">一次背</span>
        {QUICK_GROUP_OPTIONS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={groupSize === n}
            aria-label={`一次背 ${n} 个`}
            onClick={() => applyGroupSize(n)}
            className="min-w-11 rounded-full px-3 py-1.5 text-sm tabular-nums transition active:scale-95"
            style={groupSize === n
              ? { background: ORANGE, color: "#fff", fontWeight: 600 }
              : { background: "var(--surface-alt)", color: "var(--dim)" }}>
            {n}
          </button>
        ))}
        <span className="ml-1 flex items-center gap-1.5">
          <input value={customSize} inputMode="numeric"
            onChange={(e) => { setCustomSize(e.target.value); setSizeError(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") applyCustomSize(); }}
            aria-label="自定义一次背多少个" placeholder="自定义"
            className="w-[76px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-center text-sm outline-none focus:border-[var(--accent)]" />
          <span className="text-[13px] text-[var(--dim)]">个</span>
          <button type="button" onClick={applyCustomSize}
            className="rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
            style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
            就这个数
          </button>
        </span>
      </div>
      {sizeError && <p role="alert" className="pt-1.5 text-sm" style={{ color: "var(--bad)" }}>{sizeError}</p>}

      <div className="pb-32 pt-1">
        {group.map((w, i) => {
          const card = cardMap.get(w.id);
          const open = revealed.has(w.id);
          return (
            <div key={w.id} className="border-b border-[var(--border)]/70 py-3.5">
              <div className="flex items-center gap-1">
                <span className="w-7 shrink-0 text-[13px] text-[var(--dim)]">{start + i + 1}</span>
                <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => playWord(w)}
                  className="jp min-w-0 flex-1 text-left text-[19px] font-medium leading-snug [overflow-wrap:anywhere]">
                  {w.word}<PitchMark w={w} />
                </button>
                {isStudied(card) && !card?.mastered && (
                  <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[11px] text-[var(--dim)]">已学</span>
                )}
                <button type="button" aria-label={card?.favorite ? `取消收藏 ${w.word}` : `收藏 ${w.word}`}
                  aria-pressed={!!card?.favorite}
                  onClick={() => void run(
                    () => api.toggleFavorite({ wordId: w.id, today: todayStr() }),
                    card?.favorite ? "已取消收藏" : "已收藏",
                  )}
                  className={iconBtn} style={card?.favorite ? { color: ORANGE } : undefined}>
                  <Star size={19} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
                </button>
                <button type="button" aria-label={`查看 ${w.word} 详情`}
                  onClick={() => setDetailId(w.id)}
                  className={iconBtn}>
                  <BookOpenText size={19} strokeWidth={1.5} />
                </button>
                <button type="button" aria-label={card?.mastered ? `取消标熟 ${w.word}` : `标熟 ${w.word}`}
                  aria-pressed={!!card?.mastered}
                  onClick={() => void run(
                    () => api.markMastered({ wordId: w.id, today: todayStr() }),
                    card?.mastered ? "已取消标熟" : "已标熟，不再复习",
                  )}
                  className={iconBtn} style={card?.mastered ? { color: "#0f8a7d" } : undefined}>
                  <Check size={20} strokeWidth={card?.mastered ? 2.4 : 1.6} />
                </button>
              </div>
              <div className="pl-7 pr-1 pt-2">
                {open ? (
                  <button type="button" onClick={() => toggleReveal(w.id)}
                    aria-label={`收起 ${w.word} 的词义`}
                    className="block w-full rounded-2xl bg-[var(--surface-alt)]/70 px-4 py-3 text-left">
                    <span className="jp block text-[15px]">
                      {w.reading}
                      <span className="mx-2 text-[var(--dim)]">|</span>
                      <span className="text-[var(--dim)]">{w.romaji}</span>
                    </span>
                    <span className="mt-1 block text-[15px] leading-relaxed">
                      <span className="mr-2 text-[13px] text-[var(--dim)]">{posLabel(w)}</span>
                      {w.zh || "（释义待补充）"}
                    </span>
                  </button>
                ) : (
                  <button type="button" onClick={() => toggleReveal(w.id)}
                    aria-label={`查看 ${w.word} 的词义`}
                    className="block w-full rounded-2xl bg-[var(--surface-alt)]/70 px-4 py-3 text-left text-sm text-[var(--dim)]">
                    点击查看词义
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 底部：拼写本组 / 已完成下一组 */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--bg)]/92 pb-safe backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2.5 px-5 py-3">
          <button type="button"
            onClick={() => push({ kind: "spelling", words: group, title: `${title} · 拼写` })}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-base font-medium">
            <Keyboard size={18} strokeWidth={1.6} style={{ color: ORANGE }} />拼写
          </button>
          <button type="button" disabled={busy} onClick={() => void completeGroup()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full py-3 text-base font-medium text-white transition active:scale-[0.99] disabled:opacity-50"
            style={{ background: ORANGE }}>
            {busy ? "保存中…" : isLast ? "已完成，背完这一组" : "已完成，下一组"}
            <ArrowRight size={17} strokeWidth={2} />
          </button>
        </div>
      </div>

      {detailId && <WordDetailSheet id={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}

// ---------- 随身听 ----------
function ListenSettingsSheet({ value, onChange, onStart, onClose, startLabel }: {
  value: ListenSettings;
  onChange: (s: ListenSettings) => void;
  onStart: () => void;
  onClose: () => void;
  startLabel: string;
}) {
  const setMode = (mode: ListenSettings["mode"]) => {
    if (mode === "basic") onChange({ ...value, mode, playMeaning: true, playExZh: false, slowExample: false });
    else if (mode === "advanced") onChange({ ...value, mode });
    else onChange({ ...value, mode, playMeaning: false, playExZh: false, slowExample: false });
  };
  return (
    <BottomSheet title="随身听设置" onClose={onClose}
      footer={<div className="pb-7 pt-3"><OrangeButton onClick={onStart}>{startLabel}</OrangeButton></div>}>
      <div className="flex gap-2.5 pt-2" role="radiogroup" aria-label="播放模式">
        <ModeCard selected={value.mode === "basic"} title="基础模式" desc="播放单词 + 词义"
          onClick={() => setMode("basic")} />
        <ModeCard selected={value.mode === "advanced"} title="进阶模式" desc="播放单词 + 例句"
          onClick={() => setMode("advanced")} />
        <ModeCard selected={value.mode === "speed"} title="速刷模式" desc="仅播放单词"
          onClick={() => setMode("speed")} />
      </div>
      <div className="divide-y divide-[var(--border)] pt-2">
        <SettingRow label="单词拼读"
          control={<OrangeSwitch on={value.spellOut} label="单词拼读"
            onToggle={() => onChange({ ...value, spellOut: !value.spellOut })} />} />
        <SettingRow label="单词播放次数"
          control={<Segmented label="单词播放次数" value={value.repeat}
            options={[
              { value: 1, label: "1" }, { value: 2, label: "2" },
              { value: 3, label: "3" }, { value: 0, label: "无限" },
            ]}
            onChange={(repeat) => onChange({ ...value, repeat })} />} />
        <SettingRow label="慢速重播例句"
          disabled={value.mode !== "advanced"}
          control={<OrangeSwitch on={value.slowExample} label="慢速重播例句"
            onToggle={() => { if (value.mode === "advanced") onChange({ ...value, slowExample: !value.slowExample }); }} />} />
        <SettingRow label="播放单词释义"
          disabled={value.mode === "speed"}
          control={<OrangeSwitch on={value.playMeaning} label="播放单词释义"
            onToggle={() => { if (value.mode !== "speed") onChange({ ...value, playMeaning: !value.playMeaning }); }} />} />
        <SettingRow label="播放例句译文"
          disabled={value.mode !== "advanced"}
          control={<OrangeSwitch on={value.playExZh} label="播放例句译文"
            onToggle={() => { if (value.mode === "advanced") onChange({ ...value, playExZh: !value.playExZh }); }} />} />
        <SettingRow label="倍速"
          control={<Segmented label="倍速" value={value.speed}
            options={[
              { value: 1, label: "1.0" }, { value: 1.2, label: "1.2" }, { value: 1.4, label: "1.4" },
            ]}
            onChange={(speed) => onChange({ ...value, speed })} />} />
      </div>
    </BottomSheet>
  );
}

function ListenSession({ words, title, startId, onProgress }: {
  words: VWord[]; title: string;
} & SessionSync) {
  const { prefs, setPrefs, markLastWord } = useApp();
  useDurationTimer();
  const [settings, setSettingsState] = useState<ListenSettings>(prefs.listen ?? DEFAULT_LISTEN);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [idx, setIdx] = useState(() => {
    const i = startId ? words.findIndex((w) => w.id === startId) : 0;
    return i >= 0 ? i : 0;
  });
  // 点入口直接按上次保存的设置开播，不先弹设置
  const [playing, setPlaying] = useState(true);
  const [blind, setBlind] = useState(false);
  const [loop, setLoop] = useState(true);
  const [ended, setEnded] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const tokenRef = useRef<PlayToken | null>(null);
  const w = words[idx] as VWord | undefined;

  useEffect(() => {
    if (w) { onProgress?.(w.id); markLastWord(w.id); }
  }, [idx]); // eslint-disable-line
  useEffect(() => {
    if (tokenRef.current) tokenRef.current.paused = !playing;
  }, [playing]);

  const applySettings = (s: ListenSettings) => {
    setSettingsState(s);
    setPrefs({ ...prefs, listen: s });
  };

  // 播放引擎：单词×次数（+拼读）→ 例句/释义/慢速例句/译文，全部内置音频
  useEffect(() => {
    if (!w || ended) return;
    const token = newPlayToken();
    token.paused = !playingRef.current;
    tokenRef.current = token;
    const s = settingsRef.current;
    const cur = w;
    const c = clipsOf(cur);
    // 预加载下一个词的音频
    const nextWord = words[idx + 1] as VWord | undefined;
    const nc = nextWord ? clipsOf(nextWord) : undefined;
    if (nc) for (const src of [nc.r, nc.z, nc.e]) { if (!src) continue; const pre = new Audio(); pre.preload = "auto"; pre.src = src; }
    const run = async () => {
      {
        const times = s.repeat === 0 ? Number.POSITIVE_INFINITY : s.repeat;
        for (let r = 0; r < times; r++) {
          // 新词无预录读音时用内置假名音频拼读，不静默跳过
          const segs: ClipSeg[] = readingSegs(cur, s.speed);
          if (s.spellOut && r === 0 && c?.r) segs.push(...spellOutSegs(cur, s.speed));
          if (!await playQueue(segs, token)) return;
        }
        const tail: ClipSeg[] = [];
        if (s.mode === "advanced") {
          tail.push(c
            ? { src: c.e, rate: s.speed, pauseMs: 340, label: `${cur.word}例句` }
            : { notice: `「${cur.word}」例句音频待生成`, pauseMs: 700 });
        }
        if (s.mode !== "speed" && s.playMeaning) {
          tail.push(c
            ? { src: c.z, rate: s.speed, pauseMs: 340, label: `${cur.word}释义` }
            : { notice: `「${cur.word}」中文释义音频待生成：${cur.zh}`, pauseMs: 900 });
        }
        if (s.mode === "advanced" && s.slowExample && c) {
          tail.push({ src: c.e, rate: 0.65 * s.speed, pauseMs: 340, label: `${cur.word}例句慢速` });
        }
        if (s.mode === "advanced" && s.playExZh) {
          tail.push(c
            ? { src: c.ez, rate: s.speed, label: `${cur.word}例句译文` }
            : { notice: `「${cur.word}」例句译文音频待生成`, pauseMs: 700 });
        }
        if (tail.length && !await playQueue(tail, token)) return;
      }
      if (!await waitMs(450, token)) return;
      if (idx + 1 >= words.length) {
        if (loopRef.current) setIdx(0);
        else { setEnded(true); setPlaying(false); }
      } else {
        setIdx(idx + 1);
      }
    };
    void run();
    return () => { token.cancelled = true; stopAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, restartNonce, ended]);

  if (!w) return <div><BackBar title={title} manual={MANUALS.listen} /><p className="py-20 text-center text-[var(--dim)]">没有可听的单词。</p></div>;

  const jump = (i: number) => {
    const clamped = Math.min(words.length - 1, Math.max(0, i));
    setEnded(false);
    if (clamped === idx) setRestartNonce((n) => n + 1);
    setIdx(clamped);
    setPlaying(true);
  };
  const togglePlay = () => {
    if (ended) { jump(0); return; }
    setPlaying(!playing);
  };
  const modeLabel = settings.mode === "basic" ? "基础模式" : settings.mode === "advanced" ? "进阶模式" : "速刷模式";
  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm transition ${active ? "font-medium text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`;

  return (
    <div className="fade-in">
      <BackBar title={title} manual={MANUALS.listen} right={
        <button type="button" aria-label="播放设置" onClick={() => setSettingsOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
          <Settings size={20} strokeWidth={1.5} />
        </button>
      } />
      <div className="pt-6 text-center">
        <div className="text-sm text-[var(--dim)]">
          {idx + 1} / {words.length} · {modeLabel} · {settings.speed.toFixed(1)}x
          {ended ? " · 已播完" : playing ? "" : " · 已暂停"}
        </div>
        {blind ? (
          <div className="py-10">
            <Headphones size={48} strokeWidth={1} className="mx-auto" style={{ color: ORANGE }} />
            <div className="mt-3 text-sm text-[var(--dim)]">盲听中</div>
          </div>
        ) : (
          <div className="py-5">
            <div className="jp text-[44px] font-bold leading-tight" style={{ color: ORANGE }}>{w.word}</div>
            <div className="jp mt-2 text-[var(--dim)]">{w.reading} · {w.romaji}</div>
            <div className="mt-2.5 text-lg">{w.zh}</div>
            {settings.mode === "advanced" && (
              <div className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--dim)]">
                <Highlighted w={w} sentence={w.exJp} />　{w.exZh}
              </div>
            )}
          </div>
        )}
        <div className="mt-3 flex items-center justify-center gap-4">
          <button type="button" aria-label="上一个" onClick={() => jump(idx - 1)} disabled={idx === 0}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] disabled:opacity-35">
            <SkipBack size={19} strokeWidth={1.5} />
          </button>
          <button type="button" aria-label={playing ? "暂停" : "播放"} onClick={togglePlay}
            className="flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md transition active:scale-95"
            style={{ background: ORANGE }}>
            {playing ? <Pause size={26} strokeWidth={1.5} /> : <Play size={26} strokeWidth={1.5} className="ml-1" />}
          </button>
          <button type="button" aria-label="下一个" onClick={() => jump(idx + 1)} disabled={idx >= words.length - 1}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] disabled:opacity-35">
            <SkipForward size={19} strokeWidth={1.5} />
          </button>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={chip(blind)} style={blind ? { background: ORANGE } : undefined}
            aria-pressed={blind} onClick={() => setBlind(!blind)}>
            {blind ? <EyeOff size={14} className="mr-1 inline" /> : <Eye size={14} className="mr-1 inline" />}盲听
          </button>
          <button type="button" className={chip(loop)} style={loop ? { background: ORANGE } : undefined}
            aria-pressed={loop} onClick={() => setLoop(!loop)}>列表循环</button>
          <button type="button" className={chip(false)} onClick={() => setSettingsOpen(true)}>
            <Settings size={14} className="mr-1 inline" />播放设置
          </button>
        </div>
      </div>
      <div className="mt-8 divide-y divide-[var(--border)] pb-10" aria-label="播放列表">
        {words.map((x, i) => (
          <button key={x.id} type="button" onClick={() => jump(i)}
            aria-current={i === idx ? "true" : undefined}
            className="flex w-full items-center gap-3 py-3 text-left">
            {i === idx
              ? <Volume2 size={16} strokeWidth={1.5} className="shrink-0" style={{ color: ORANGE }} />
              : <span className="w-4 shrink-0" aria-hidden />}
            <span className="jp max-w-[42%] truncate text-base font-medium" style={i === idx ? { color: ORANGE } : undefined}>
              {blind && i !== idx ? "···" : <>{x.word}<PitchMark w={x} /></>}
            </span>
            <span className="jp min-w-0 truncate text-sm text-[var(--dim)]">{blind && i !== idx ? "" : x.reading}</span>
            <span className="ml-auto truncate text-sm text-[var(--dim)]">{blind && i !== idx ? "" : x.zh}</span>
          </button>
        ))}
      </div>
      {settingsOpen && (
        <ListenSettingsSheet value={settings} onChange={applySettings}
          onStart={() => { setSettingsOpen(false); setEnded(false); setPlaying(true); setRestartNonce((n) => n + 1); }}
          onClose={() => setSettingsOpen(false)} startLabel="应用设置并重播当前词" />
      )}
    </div>
  );
}

// ---------- 听写 ----------
function DictationSettingsSheet({ value, onChange, onStart, onClose, startLabel }: {
  value: DictationSettings;
  onChange: (s: DictationSettings) => void;
  onStart: () => void;
  onClose: () => void;
  startLabel: string;
}) {
  return (
    <BottomSheet title="听写设置" onClose={onClose}
      footer={<div className="pb-7 pt-3"><OrangeButton onClick={onStart}>{startLabel}</OrangeButton></div>}>
      <div className="flex gap-2.5 pt-2" role="radiogroup" aria-label="听写方式">
        <ModeCard selected={value.mode === "sound"} title="听发音"
          desc="听日语读音，写出单词或释义"
          onClick={() => onChange({ ...value, mode: "sound" })} />
        <ModeCard selected={value.mode === "meaning"} title="听释义"
          desc="听中文释义，写出日语单词"
          onClick={() => onChange({ ...value, mode: "meaning" })} />
      </div>
      <div className="divide-y divide-[var(--border)] pt-2">
        <SettingRow label="播放次数"
          control={<Segmented label="播放次数" value={value.plays}
            options={[{ value: 1, label: "1" }, { value: 2, label: "2" }, { value: 3, label: "3" }]}
            onChange={(plays) => onChange({ ...value, plays })} />} />
        <SettingRow label="播放间隔"
          control={<Segmented label="播放间隔" value={value.interval}
            options={[
              { value: 2, label: "2秒" }, { value: 4, label: "4秒" },
              { value: 6, label: "6秒" }, { value: 8, label: "8秒" },
            ]}
            onChange={(interval) => onChange({ ...value, interval })} />} />
        <SettingRow label="自动播放下一词"
          control={<OrangeSwitch on={value.autoNext} label="自动播放下一词"
            onToggle={() => onChange({ ...value, autoNext: !value.autoNext })} />} />
      </div>
    </BottomSheet>
  );
}

function DictationSession({ words, title, startId, onProgress }: {
  words: VWord[]; title: string;
} & SessionSync) {
  const { prefs, setPrefs, pop, cardMap, notify, markLastWord } = useApp();
  const invalidate = useInvalidate();
  useDurationTimer();
  const [settings, setSettingsState] = useState<DictationSettings>(prefs.dictation ?? DEFAULT_DICTATION);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [idx, setIdx] = useState(() => {
    const i = startId ? words.findIndex((w) => w.id === startId) : 0;
    return i >= 0 ? i : 0;
  });
  // 点入口直接按上次保存的设置开播，不先弹设置
  const [playing, setPlaying] = useState(true);
  const [playsDone, setPlaysDone] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [finished, setFinished] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);
  // 本轮听写已自标写错的词（对答案后点「我写错了」记入错词本，同一轮不重复记）
  const [markedWrong, setMarkedWrong] = useState<Set<string>>(new Set());
  const [markingWrong, setMarkingWrong] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const tokenRef = useRef<PlayToken | null>(null);
  const w = words[idx] as VWord | undefined;
  const card = w ? cardMap.get(w.id) : undefined;

  useEffect(() => {
    setPlaysDone(0);
    setShowAnswer(false);
    if (w) { onProgress?.(w.id); markLastWord(w.id); }
  }, [idx]); // eslint-disable-line
  useEffect(() => {
    if (tokenRef.current) tokenRef.current.paused = !playing;
  }, [playing]);

  const applySettings = (s: DictationSettings) => {
    setSettingsState(s);
    setPrefs({ ...prefs, dictation: s });
  };

  // 播放引擎：每词读 plays 遍（听发音=日语读音内置音频，听释义=中文释义内置音频），
  // 遍间间隔 interval 秒；自动下一词同理。暂停真实停住，继续从原处接着播。
  useEffect(() => {
    if (!w || finished) return;
    const token = newPlayToken();
    token.paused = !playingRef.current;
    tokenRef.current = token;
    const s = settingsRef.current;
    const cur = w;
    const c = clipsOf(cur);
    const nextWord = words[idx + 1] as VWord | undefined;
    const nc = nextWord ? clipsOf(nextWord) : undefined;
    if (nc) for (const src of [nc.r, nc.z]) { if (!src) continue; const pre = new Audio(); pre.preload = "auto"; pre.src = src; }
    const run = async () => {
      setPlaysDone(0);
      for (let p = 0; p < s.plays; p++) {
        // 听发音：新词用假名拼读；听释义：待生成时可见提示，不静默
        const segs: ClipSeg[] = s.mode === "sound"
          ? readingSegs(cur)
          : c
            ? [{ src: c.z, label: `${cur.word}释义` }]
            : [{ notice: `「${cur.word}」中文释义音频待生成，先看答案区的释义默写`, pauseMs: 1200 }];
        if (!await playQueue(segs, token)) return;
        setPlaysDone(p + 1);
        if (p + 1 < s.plays) {
          if (!await waitMs(s.interval * 1000, token)) return;
        }
      }
      if (!s.autoNext) { setPlaying(false); return; }
      if (!await waitMs(s.interval * 1000, token)) return;
      if (idx + 1 >= words.length) {
        setPlaying(false);
        setFinished(true);
      } else {
        setIdx(idx + 1);
      }
    };
    void run();
    return () => { token.cancelled = true; stopAudio(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, restartNonce, finished]);

  if (!w) return <div><BackBar title={title} manual={MANUALS.dictation} /><p className="py-20 text-center text-[var(--dim)]">没有可听写的单词。</p></div>;

  const jump = (i: number) => {
    const clamped = Math.min(words.length - 1, Math.max(0, i));
    if (clamped === idx) setRestartNonce((n) => n + 1);
    setIdx(clamped);
    setFinished(false);
    setPlaylistOpen(false);
    setPlaying(true);
  };
  const ctrlBtn = "flex flex-col items-center gap-1 py-1 text-xs text-[var(--dim)] disabled:opacity-35";
  const ctrlIcon = "flex h-11 w-11 items-center justify-center rounded-full hover:bg-[var(--surface-alt)]";

  return (
    <div className="fade-in">
      {/* 顶栏：进度 / 收藏 · 设置 */}
      <div className="sticky top-0 z-20 -mx-5 flex items-center border-b border-[var(--border)]/70 bg-[var(--bg)] px-3 py-2">
        <button type="button" aria-label="返回" onClick={() => { stopAudio(); pop(); }}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--surface-alt)]">
          <ChevronLeft size={22} strokeWidth={1.5} />
        </button>
        <span className="text-sm text-[var(--dim)]">{idx + 1} / {words.length}</span>
        <span className="ml-2 hidden truncate text-sm text-[var(--dim)] sm:block">
          {settings.mode === "sound" ? "听发音" : "听释义"}
        </span>
        <div className="ml-auto flex items-center">
          <ManualButton manual={MANUALS.dictation} compact />
          <button type="button" aria-label={card?.favorite ? "取消收藏" : "收藏这个词"}
            onClick={async () => {
              try {
                await api.toggleFavorite({ wordId: w.id, today: todayStr() });
                invalidate(); notify(card?.favorite ? "已取消收藏" : "已收藏");
              } catch { notify("保存失败，请重试"); }
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
            style={card?.favorite ? { color: ORANGE } : undefined}>
            <Star size={20} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
          </button>
          <button type="button" aria-label="听写设置" onClick={() => setSettingsOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
            <Settings size={20} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {w.pendingAudio && (
        <p className="mx-auto mt-3 w-fit rounded-full px-3.5 py-1.5 text-[13px]"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          {settings.mode === "meaning"
            ? `「${w.word}」中文释义音频待生成：${w.zh}`
            : `「${w.word}」读音用假名拼读，释义音频待生成`}
        </p>
      )}

      {/* 中央圆盘：刻度旋转动画 + 播放次数圆点 */}
      <div className="flex flex-col items-center pt-14">
        <div className="relative h-56 w-56" aria-hidden>
          <svg viewBox="0 0 200 200" className="h-full w-full"
            style={{
              animation: "spin 10s linear infinite",
              animationPlayState: playing ? "running" : "paused",
            }}>
            {Array.from({ length: 60 }, (_, i) => {
              const long = i % 5 === 0;
              const angle = (i * 6 * Math.PI) / 180;
              const r1 = long ? 84 : 90;
              const r2 = 97;
              return (
                <line key={i}
                  x1={100 + r1 * Math.cos(angle)} y1={100 + r1 * Math.sin(angle)}
                  x2={100 + r2 * Math.cos(angle)} y2={100 + r2 * Math.sin(angle)}
                  stroke={long ? ORANGE : "var(--border)"}
                  strokeWidth={long ? 2 : 1.2} strokeLinecap="round" opacity={long ? 0.75 : 1} />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {finished ? (
              <>
                <Check size={40} strokeWidth={1.5} style={{ color: "#0f8a7d" }} />
                <div className="mt-2 text-sm text-[var(--dim)]">听写完成</div>
              </>
            ) : (
              <>
                {playing
                  ? <Volume2 size={40} strokeWidth={1.5} style={{ color: ORANGE }} />
                  : <Ear size={40} strokeWidth={1.5} className="text-[var(--dim)]" />}
                <div className="mt-2 px-6 text-center text-sm text-[var(--dim)]">
                  {settings.mode === "sound" ? "听读音，写下单词或释义" : "听释义，写下日语单词"}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="mt-6 flex items-center gap-2" aria-label={`已播放 ${playsDone} / ${settings.plays} 次`}>
          {Array.from({ length: settings.plays }, (_, i) => (
            <span key={i} className="h-2 w-2 rounded-full transition"
              style={{ background: i < playsDone ? ORANGE : "var(--border)" }} />
          ))}
          <span className="ml-1.5 text-[13px] text-[var(--dim)]">
            {finished ? "全部读完" : playing ? "播放中" : playsDone >= settings.plays ? "本词读完" : "已暂停"}
          </span>
        </div>

        {showAnswer && (
          <div className="fade-in mt-6 text-center" aria-label="答案">
            <span className="jp text-3xl font-bold" style={{ color: ORANGE }}>{w.word}</span>
            <span className="jp ml-3 text-[var(--dim)]">{w.reading} · {w.romaji}</span>
            <div className="mt-1.5 text-[15px]">{w.pos}　{w.zh}</div>
            <button type="button"
              disabled={markedWrong.has(w.id) || markingWrong}
              onClick={async () => {
                setPlaying(false);
                setMarkingWrong(true);
                try {
                  await api.recordDictationWrong({ wordId: w.id, today: todayStr() });
                  setMarkedWrong((s) => new Set(s).add(w.id));
                  invalidate();
                  notify(`已把 ${w.word} 记入错词本`);
                } catch { notify("保存失败，请重试"); }
                setMarkingWrong(false);
              }}
              className="mt-4 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2.5 text-sm transition active:scale-95 disabled:opacity-55"
              style={{ color: markedWrong.has(w.id) ? "var(--dim)" : "var(--bad)" }}>
              {markedWrong.has(w.id) ? "已记入错词本" : "我写错了，记入错词本"}
            </button>
          </div>
        )}
        {finished && (
          <div className="mt-7 flex gap-2.5">
            <button type="button" onClick={() => jump(0)}
              className="rounded-full border border-[var(--border)] px-6 py-2.5 text-sm">再来一遍</button>
            <button type="button" onClick={pop}
              className="rounded-full px-6 py-2.5 text-sm font-medium text-white" style={{ background: ORANGE }}>
              返回词表
            </button>
          </div>
        )}
      </div>

      {/* 底部控制：播放列表 / 上一词 / 暂停播放 / 下一词 / 看答案 */}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--bg)]/92 pb-safe backdrop-blur">
        <div className="mx-auto flex max-w-xl items-end justify-between px-6 py-3">
          <button type="button" className={ctrlBtn} onClick={() => setPlaylistOpen(true)}>
            <span className={ctrlIcon}><ListMusic size={21} strokeWidth={1.5} /></span>播放列表
          </button>
          <button type="button" className={ctrlBtn} disabled={idx === 0} onClick={() => jump(idx - 1)}>
            <span className={ctrlIcon}><SkipBack size={21} strokeWidth={1.5} /></span>上一词
          </button>
          <button type="button" className={ctrlBtn}
            aria-label={playing ? "暂停播放" : "继续播放"}
            onClick={() => {
              if (finished) jump(0);
              else if (!playing && playsDone >= settings.plays) {
                setRestartNonce((n) => n + 1);
                setPlaying(true);
              } else setPlaying(!playing);
            }}>
            <span className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-md transition active:scale-95"
              style={{ background: ORANGE }}>
              {playing ? <Pause size={24} strokeWidth={1.5} /> : <Play size={24} strokeWidth={1.5} className="ml-0.5" />}
            </span>
            {playing ? "暂停" : "播放"}
          </button>
          <button type="button" className={ctrlBtn} disabled={idx >= words.length - 1} onClick={() => jump(idx + 1)}>
            <span className={ctrlIcon}><SkipForward size={21} strokeWidth={1.5} /></span>下一词
          </button>
          <button type="button" className={ctrlBtn} aria-pressed={showAnswer}
            onClick={() => setShowAnswer(!showAnswer)}>
            <span className={ctrlIcon} style={showAnswer ? { color: ORANGE } : undefined}>
              {showAnswer ? <EyeOff size={21} strokeWidth={1.5} /> : <Eye size={21} strokeWidth={1.5} />}
            </span>
            {showAnswer ? "藏答案" : "看答案"}
          </button>
        </div>
      </div>

      {/* 播放列表 */}
      {playlistOpen && (
        <div className="fade-in fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] text-[var(--text)]"
          role="dialog" aria-modal="true" aria-label="听写播放列表">
          <div className="mx-auto w-full max-w-xl px-5 pb-16">
            <div className="sticky top-0 z-10 -mx-5 flex items-center bg-[var(--bg)] px-5 py-3">
              <h2 className="text-lg font-medium">播放列表</h2>
              <span className="ml-2 text-sm text-[var(--dim)]">{words.length} 词 · 当前第 {idx + 1} 个</span>
              <button type="button" aria-label="关闭播放列表" onClick={() => setPlaylistOpen(false)}
                className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {words.map((x, i) => (
                <button key={x.id} type="button" onClick={() => jump(i)}
                  aria-current={i === idx ? "true" : undefined}
                  className="flex w-full items-center gap-3 py-3.5 text-left">
                  <span className="w-8 shrink-0 text-sm text-[var(--dim)]">{i + 1}</span>
                  <span className="jp max-w-[55%] truncate text-base font-medium" style={i === idx ? { color: ORANGE } : undefined}>
                    {x.word}<PitchMark w={x} />
                  </span>
                  <span className="jp min-w-0 truncate text-sm text-[var(--dim)]">{x.reading}</span>
                  {i === idx && (
                    <Volume2 size={17} strokeWidth={1.5} className="ml-auto shrink-0" style={{ color: ORANGE }} />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <DictationSettingsSheet value={settings} onChange={applySettings}
          onStart={() => { setSettingsOpen(false); setFinished(false); setPlaying(true); setRestartNonce((n) => n + 1); }}
          onClose={() => setSettingsOpen(false)} startLabel="应用设置并重播当前词" />
      )}
    </div>
  );
}

// ---------- 错词本时间导航：按遗忘曲线复习节点分档 ----------
// 今天 / 近2天 / 近4天 / 近7天（一周）/ 近15天 / 近30天（一月）/ 全部（到目前为止），
// 天数都含今天（近2天 = 今天+昨天）。档位对齐复习间隔 1/2/4/7/15/30 天，不是任意天数。
// 出错次数按带日期的出错事件统计；事件上线之前的旧出错没有逐次日期，
// 只知道首次进错词本的日期（wrongDay）的归到那天，完全没日期的只进「全部」标「更早」。
type WrongRange = "today" | "d2" | "d4" | "week" | "d15" | "month" | "all";
const WRONG_RANGES: {
  key: WrongRange; label: string; span: string; node: string; tip: string;
  /** 往前数几天（含今天）；null = 全部 */
  days: number | null;
}[] = [
  { key: "today", label: "今天", span: "今天", node: "当天复习点", days: 1,
    tip: "遗忘曲线提醒：今天错的词今天内再练一遍，记得最牢。" },
  { key: "d2", label: "近2天", span: "近 2 天", node: "隔天复习点", days: 2,
    tip: "遗忘曲线提醒：昨天错的词，今天正好是隔天复习点，再过一遍。" },
  { key: "d4", label: "近4天", span: "近 4 天", node: "4 天复习点", days: 4,
    tip: "遗忘曲线提醒：4 天内错的词，趁还没忘透集中过一遍。" },
  { key: "week", label: "一周", span: "近 7 天", node: "7 天复习点", days: 7,
    tip: "遗忘曲线提醒：近一周错的词，这周内再过一遍。" },
  { key: "d15", label: "近15天", span: "近 15 天", node: "15 天复习点", days: 15,
    tip: "遗忘曲线提醒：半个月内错的词，复习一次能记更久。" },
  { key: "month", label: "一月", span: "近 30 天", node: "30 天复习点", days: 30,
    tip: "遗忘曲线提醒：近一月错的词，月底前集中复习一次。" },
  { key: "all", label: "全部", span: "到目前为止", node: "全部错词", days: null,
    tip: "遗忘曲线提醒：错过的词在 1 天、2 天、4 天、7 天后各复习一次。" },
];
/** 默认只显示 3 档：今天 + 一周（中间档）+ 全部，不挤一栏 */
const DEFAULT_WRONG_RANGES: WrongRange[] = ["today", "week", "all"];
/** 用户勾选要显示的档位（按遗忘曲线顺序排）；没设置过或存的值无效时用默认 3 档 */
function visibleWrongRanges(prefs: Prefs): WrongRange[] {
  const picked = (prefs.wrongRanges ?? []).filter(
    (k): k is WrongRange => WRONG_RANGES.some((r) => r.key === k),
  );
  if (!picked.length) return DEFAULT_WRONG_RANGES;
  return WRONG_RANGES.map((r) => r.key).filter((k) => picked.includes(k));
}
interface WrongInfo {
  total: number; // 累计答错次数（卡上 answerWrong + spellWrong，Learn 自评不算）
  undated: number; // 没有日期记录的旧出错次数（只出现在「全部」）
  byRange: Record<WrongRange, { count: number; lastDay: string | null }>;
}

// ---------- 单词本列表（生词本 / 收藏 / 错词本 / 自建单词本） ----------
// 带时间的列表：状态页签、按加入日期分组（最新在前，旧数据没日期归「更早」）、
// 按日期筛选、点词展开、批量编辑「添加至 / 删除」、
// 底部悬浮胶囊工具栏（沉浸刷词/随身听/听写/随手拼/导出）。
// 词集从服务端状态实时派生，改名/移出/新收录立刻反映，不用退出重进。
function ListScreen({ title, customBookId }: { words: VWord[]; title: string; customBookId?: number }) {
  const { state, prefs, setPrefs, cardMap, push, pop, notify } = useApp();
  const invalidate = useInvalidate();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rangesOpen, setRangesOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const isWrongBook = customBookId === undefined && title === "错词本";
  const [wrongRange, setWrongRange] = useState<WrongRange>("today");
  // 时间导航只显示用户勾选的档位（默认今天/一周/全部）；当前选中档被取消
  // 显示时自动落到「全部」（没勾全部就落到第一个显示的档），不出现看不见的选中档
  const visibleRanges = visibleWrongRanges(prefs);
  const effRange: WrongRange = visibleRanges.includes(wrongRange)
    ? wrongRange
    : visibleRanges.includes("all") ? "all" : (visibleRanges[0] as WrongRange);

  const book = customBookId !== undefined
    ? state.wordbooks.find((b) => b.id === customBookId)
    : undefined;
  const wrongCount = (id: string) => (cardMap.get(id)?.answerWrong ?? 0) + (cardMap.get(id)?.spellWrong ?? 0);
  const allWords = useMemo(() => {
    if (customBookId !== undefined) {
      return (book?.wordIds ?? [])
        .map((id) => wordById.get(id))
        .filter((w): w is VWord => !!w);
    }
    if (title === "生词本") return ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook);
    if (title === "收藏") return ALL_WORDS.filter((w) => cardMap.get(w.id)?.favorite);
    if (title === "错词本") {
      return ALL_WORDS.filter((w) => isInWrongBook(cardMap.get(w.id)))
        .sort((a, b) => wrongCount(b.id) - wrongCount(a.id));
    }
    return [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customBookId, book, title, cardMap]);

  // 错词本：每个词在各时间档位里错了几次、最近一次是哪天
  const wrongInfo = useMemo(() => {
    if (!isWrongBook) return null;
    const eventsByWord = new Map<string, { day: string; count: number }[]>();
    for (const e of state.wrongEvents) {
      const list = eventsByWord.get(e.wordId) ?? [];
      list.push({ day: e.day, count: e.count });
      eventsByWord.set(e.wordId, list);
    }
    const info = new Map<string, WrongInfo>();
    for (const w of allWords) {
      const card = cardMap.get(w.id);
      const total = wrongCount(w.id);
      const entries = [...(eventsByWord.get(w.id) ?? [])];
      const eventTotal = entries.reduce((n, e) => n + e.count, 0);
      // 事件上线前的旧出错：有首次进错词本日期的归到那天，完全没日期的记为更早
      const legacy = Math.max(0, total - eventTotal);
      let undated = 0;
      if (legacy > 0) {
        if (card?.wrongDay) {
          const hit = entries.find((e) => e.day === card.wrongDay);
          if (hit) hit.count += legacy;
          else entries.push({ day: card.wrongDay, count: legacy });
        } else {
          undated = legacy;
        }
      }
      const byRange = {} as WrongInfo["byRange"];
      for (const r of WRONG_RANGES) {
        if (r.days === null) {
          const lastDay = entries.reduce<string | null>(
            (m, e) => (m === null || e.day > m ? e.day : m), null,
          );
          byRange[r.key] = { count: total, lastDay };
        } else {
          const from = todayStr(-(r.days - 1));
          const inRange = entries.filter((e) => e.day >= from);
          byRange[r.key] = {
            count: inRange.reduce((n, e) => n + e.count, 0),
            lastDay: inRange.reduce<string | null>(
              (m, e) => (m === null || e.day > m ? e.day : m), null,
            ),
          };
        }
      }
      info.set(w.id, { total, undated, byRange });
    }
    return info;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWrongBook, allWords, cardMap, state.wrongEvents]);

  // 当前档位实际显示的词（错词本按档位过滤，这段时间错得越多的越靠前）
  const words = useMemo(() => {
    if (!isWrongBook || !wrongInfo) return allWords;
    return allWords
      .filter((w) => (wrongInfo.get(w.id)?.byRange[effRange].count ?? 0) > 0)
      .sort((a, b) => {
        const ia = wrongInfo.get(a.id)?.byRange[effRange];
        const ib = wrongInfo.get(b.id)?.byRange[effRange];
        return (ib?.count ?? 0) - (ia?.count ?? 0)
          || (ib?.lastDay ?? "").localeCompare(ia?.lastDay ?? "");
      });
  }, [isWrongBook, wrongInfo, effRange, allWords]);

  // 每个档位的总出错次数与涉及词数（页签小字 + 顶部统计）
  const rangeStats = useMemo(() => {
    const stats = {} as Record<WrongRange, { times: number; words: number }>;
    for (const r of WRONG_RANGES) {
      let times = 0;
      let count = 0;
      if (wrongInfo) {
        for (const w of allWords) {
          const c = wrongInfo.get(w.id)?.byRange[r.key].count ?? 0;
          if (c > 0) { times += c; count += 1; }
        }
      }
      stats[r.key] = { times, words: count };
    }
    return stats;
  }, [wrongInfo, allWords]);
  const undatedTimes = wrongInfo
    ? allWords.reduce((n, w) => n + (wrongInfo.get(w.id)?.undated ?? 0), 0)
    : 0;
  const activeRange = WRONG_RANGES.find((r) => r.key === effRange) ?? WRONG_RANGES[0] as (typeof WRONG_RANGES)[number];

  const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  const bookTitle = book?.name ?? title;
  const listManual = customBookId !== undefined ? MANUALS.wordbook
    : title === "生词本" ? MANUALS.newbook
    : title === "收藏" ? MANUALS.favorite
    : MANUALS.wrong;
  // 分组日期：进这个本子的日期；错词本用当前档位里最近一次出错的日期；
  // 旧数据没有日期为 null，列表归「更早」
  const dateOf = useCallback((w: VWord): string | null => {
    if (customBookId !== undefined) return book?.addedDays[w.id] ?? null;
    const card = cardMap.get(w.id);
    if (title === "生词本") return card?.newbookDay ?? null;
    if (title === "收藏") return card?.favoriteDay ?? null;
    return wrongInfo?.get(w.id)?.byRange[effRange].lastDay ?? card?.wrongDay ?? null;
  }, [customBookId, book, title, cardMap, wrongInfo, effRange]);
  const emptyText = customBookId !== undefined
    ? "这个单词本还没有词。\n在单词详情点「加入单词本」、背词页点星标选这个本子，或在词书列表批量编辑「添加至」里收词。"
    : title === "生词本"
      ? "生词本还是空的。\nLearn 新学时自评「模糊 / 忘记」的词会自动进来，也可以手动加入。"
      : title === "收藏"
        ? "还没有收藏的词。\n在单词详情或背词页点星标，就会收进这里。"
        : allWords.length === 0
          ? "错词本是空的，继续保持。\nReview 复习时模糊/忘记、听写写错、随手拼拼错、做题选错的词会记到这里；Learn 新学时模糊/忘记只进生词本，不算答错。"
          : effRange === "today"
            ? `今天还没有答错的词。\n切到「${WRONG_RANGES.filter((r) => visibleRanges.includes(r.key) && r.key !== "today").map((r) => r.label).join(" / ") || "全部"}」看看之前的错词。`
            : visibleRanges.includes("all") && effRange !== "all"
              ? `${activeRange.span}没有答错的词。\n更早的错词在「全部」里。`
              : `${activeRange.span}没有答错的词。`;

  const studyThisGroup = () => {
    if (!words.length) {
      notify(isWrongBook
        ? visibleRanges.length > 1 ? `${activeRange.span}没有错词，换个档位看看` : `${activeRange.span}没有错词`
        : "这个单词本还没有单词");
      return;
    }
    push({
      kind: "study", mode: "custom", words: words.slice(0, 30),
      title: isWrongBook ? `错词本 · ${activeRange.label}` : `${bookTitle} · 学习`,
    });
  };
  const removeWord = customBookId !== undefined
    ? {
        label: `从「${bookTitle}」移出`,
        fn: async (w: VWord) => {
          try {
            await api.toggleBookWord({ bookId: customBookId, wordId: w.id, today: todayStr() });
            invalidate(); notify(`已把 ${w.word} 移出「${bookTitle}」`);
          } catch { notify("移出失败，请重试"); }
        },
      }
    : title === "生词本"
      ? {
          label: "移出生词本",
          fn: async (w: VWord) => {
            try {
              await api.toggleNewbook({ wordId: w.id, today: todayStr() });
              invalidate(); notify(`已把 ${w.word} 移出生词本`);
            } catch { notify("移出失败，请重试"); }
          },
        }
      : title === "收藏"
        ? {
            label: "取消收藏",
            fn: async (w: VWord) => {
              try {
                await api.toggleFavorite({ wordId: w.id, today: todayStr() });
                invalidate(); notify(`已取消收藏 ${w.word}`);
              } catch { notify("取消失败，请重试"); }
            },
          }
        : {
            label: "移出错词本",
            fn: async (w: VWord) => {
              try {
                await api.batchRemoveWords({ target: "wrong", wordIds: [w.id] });
                invalidate(); notify(`已把 ${w.word} 移出错词本`);
              } catch { notify("移出失败，请重试"); }
            },
          };

  // 批量编辑「删除」：只移出这个本子，单词与学习进度保留
  const batchRemove = {
    confirmBody: (n: number) => customBookId !== undefined
      ? `这 ${n} 个词会从「${bookTitle}」移出，单词本身和学习进度保留，之后还能再加回来。`
      : title === "生词本"
        ? `这 ${n} 个词会移出生词本，学习进度保留；之后 Learn 新学时自评模糊 / 忘记还会自动进来。`
        : title === "收藏"
          ? `这 ${n} 个词会取消收藏，学习进度保留，之后点星标还能再收藏。`
          : `这 ${n} 个词会移出错词本，出错次数记录保留；之后再答错还会重新进来。`,
    fn: async (ids: string[]) => {
      const res = customBookId !== undefined
        ? await api.batchRemoveWords({ target: "wordbook", bookId: customBookId, wordIds: ids })
        : title === "生词本"
          ? await api.batchRemoveWords({ target: "newbook", wordIds: ids })
          : title === "收藏"
            ? await api.batchRemoveWords({ target: "favorite", wordIds: ids })
            : await api.batchRemoveWords({ target: "wrong", wordIds: ids });
      invalidate();
      notify(`已把 ${res.removed} 个词移出「${bookTitle}」`);
    },
  };

  const menuItem = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]";

  return (
    <>
      <WordListScreen
        listKey={customBookId !== undefined ? `wordbook-${customBookId}` : `list-${title}`}
        title={bookTitle}
        manual={listManual}
        subtitle={
          <>
            <span className="shrink-0">已学 {learned} / {words.length} 词</span>
            <button type="button" onClick={studyThisGroup}
              className="ml-auto flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium text-white transition active:scale-95"
              style={{ background: ORANGE }}>
              <GraduationCap size={14} strokeWidth={1.8} />学习这组
            </button>
          </>
        }
        headerExtra={isWrongBook ? (
          <div className="mt-3.5">
            {/* 时间导航：只显示勾选的遗忘曲线档位（默认今天/一周/全部），
                每档小字是该时段总出错次数；只勾了一个档位时整栏省略，
                直接显示那个档位的错词。齿轮随时能改勾选。 */}
            <div className="flex items-center gap-1.5">
              {visibleRanges.length > 1 && (
                <div className="flex min-w-0 flex-1 rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="按出错时间筛选（遗忘曲线复习节点）">
                  {WRONG_RANGES.filter((r) => visibleRanges.includes(r.key)).map((r) => (
                    <button key={r.key} type="button" role="tab" aria-selected={effRange === r.key}
                      aria-label={`${r.label}，${r.node}，共错 ${rangeStats[r.key].times} 次，涉及 ${rangeStats[r.key].words} 个词`}
                      onClick={() => setWrongRange(r.key)}
                      className={`min-w-0 flex-1 whitespace-nowrap rounded-full px-0.5 py-1.5 leading-tight ${
                        effRange === r.key ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
                      }`}
                      style={effRange === r.key ? { color: ORANGE } : undefined}>
                      <span className="block text-[13px]">{r.label}</span>
                      <span className="block text-[11px] opacity-70">{rangeStats[r.key].times} 次</span>
                    </button>
                  ))}
                </div>
              )}
              <button type="button" aria-label="自定义时间档位" onClick={() => setRangesOpen(true)}
                className={`${visibleRanges.length > 1 ? "" : "ml-auto "}flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]`}>
                <Settings size={17} strokeWidth={1.5} />
              </button>
            </div>
            <div className={`${visibleRanges.length > 1 ? "mt-3" : "mt-1"} flex flex-wrap items-baseline gap-x-2 gap-y-0.5`}>
              <span className="text-[15px]">
                {activeRange.span}一共错了{" "}
                <span className="text-lg font-semibold" style={{ color: ORANGE }}>
                  {rangeStats[effRange].times}
                </span>{" "}
                次 · 涉及 {rangeStats[effRange].words} 个词
              </span>
            </div>
            {undatedTimes > 0 && effRange !== "all" && (
              <p className="mt-1 text-[13px] text-[var(--dim)]">另有 {undatedTimes} 次更早出错（无日期记录）</p>
            )}
          </div>
        ) : undefined}
        rowMeta={isWrongBook ? (w) => {
          const info = wrongInfo?.get(w.id);
          if (!info) return null;
          const cur = info.byRange[effRange];
          if (effRange === "all") {
            if (!cur.lastDay) return `共错 ${info.total} 次 · 更早（没有日期记录）`;
            return `共错 ${info.total} 次 · 最近 ${dateGroupLabel(cur.lastDay)}`
              + (info.undated > 0 ? ` · 另有 ${info.undated} 次更早` : "");
          }
          if (effRange === "today") return `今天错 ${cur.count} 次`;
          return `${activeRange.span}错 ${cur.count} 次`
            + (cur.lastDay ? ` · 最近 ${dateGroupLabel(cur.lastDay)}` : "");
        } : undefined}
        words={words}
        groupBy="date"
        dateOf={dateOf}
        statusTabs={["all", "new", "reviewing", "done", "mastered"]}
        progress={{ learned, total: words.length }}
        emptyText={emptyText}
        onRemoveWord={removeWord}
        batchRemove={batchRemove}
        menuExtra={(close) => (
          <>
            <button type="button" className={menuItem}
              onClick={() => { close(); studyThisGroup(); }}>
              <GraduationCap size={16} strokeWidth={1.5} />学习这组
            </button>
            {isWrongBook && (
              <button type="button" className={menuItem}
                onClick={() => { close(); setRangesOpen(true); }}>
                <Settings size={16} strokeWidth={1.5} />自定义时间档位
                <span className="ml-auto text-xs text-[var(--dim)]">
                  {WRONG_RANGES.filter((r) => visibleRanges.includes(r.key)).map((r) => r.label).join(" / ")}
                </span>
              </button>
            )}
            {customBookId !== undefined && (
              <>
                <button type="button" className={menuItem}
                  onClick={() => { close(); setDraftName(bookTitle); setNameError(null); setRenameOpen(true); }}>
                  <Pencil size={16} strokeWidth={1.5} />改名单词本
                </button>
                <button type="button" className={menuItem} style={{ color: "var(--bad)" }}
                  onClick={() => { close(); setDeleteOpen(true); }}>
                  <Trash2 size={16} strokeWidth={1.5} />删除单词本
                </button>
              </>
            )}
          </>
        )}
      />
      {renameOpen && customBookId !== undefined && (
        <BottomSheet title="改名单词本" onClose={() => setRenameOpen(false)}>
          <input {...FIELDS.renameWordbook.name} value={draftName} autoFocus
            onChange={(e) => { setDraftName(e.target.value); setNameError(null); }}
            aria-label="单词本新名字" placeholder="单词本名字"
            className="mt-3 h-12 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 text-base outline-none focus:border-[var(--accent)]" />
          {nameError && <p className="pt-2 text-sm" style={{ color: "var(--bad)" }}>{nameError}</p>}
          <div className="pb-7 pt-5">
            <OrangeButton onClick={async () => {
              if (!draftName.trim()) { setNameError("名字不能为空"); return; }
              try {
                await api.renameWordbook({ bookId: customBookId, name: draftName.trim() });
                invalidate();
                setRenameOpen(false);
                notify(`已改名为「${draftName.trim()}」`);
              } catch { notify("改名失败，请重试"); }
            }}>保存新名字</OrangeButton>
          </div>
        </BottomSheet>
      )}
      {deleteOpen && customBookId !== undefined && (
        <ConfirmSheet title={`删除「${bookTitle}」？`} danger confirmLabel="删除单词本"
          body={`这个单词本和它收录的 ${words.length} 个词的归属会被删掉，但单词本身、学习进度、生词本和收藏都不受影响。这个操作不能撤销。`}
          onClose={() => setDeleteOpen(false)}
          onConfirm={async () => {
            try {
              await api.deleteWordbook({ bookId: customBookId });
              invalidate();
              setDeleteOpen(false);
              notify("单词本已删除，单词和进度都保留");
              pop();
            } catch { notify("删除失败，请重试"); }
          }} />
      )}
      {rangesOpen && isWrongBook && (
        <BottomSheet title="自定义时间档位" onClose={() => setRangesOpen(false)}>
          <div className="divide-y divide-[var(--border)] pt-1">
            {WRONG_RANGES.map((r) => {
              const on = visibleRanges.includes(r.key);
              return (
                <div key={r.key} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-base">{r.label}</div>
                    <div className="mt-0.5 text-[13px] text-[var(--dim)]">
                      {r.span} · {r.node} · 共错 {rangeStats[r.key].times} 次
                    </div>
                  </div>
                  <OrangeSwitch on={on} label={`显示「${r.label}」档位`}
                    onToggle={() => {
                      const next = on
                        ? visibleRanges.filter((k) => k !== r.key)
                        : WRONG_RANGES.map((x) => x.key).filter((k) => k === r.key || visibleRanges.includes(k));
                      if (!next.length) { notify("至少保留一个档位"); return; }
                      setPrefs({ ...prefs, wrongRanges: next });
                    }} />
                </div>
              );
            })}
          </div>
          <div className="pb-7 pt-4">
            <button type="button"
              onClick={() => setPrefs({ ...prefs, wrongRanges: [...DEFAULT_WRONG_RANGES] })}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 text-[15px] font-medium active:scale-[0.99]">
              恢复默认（今天 / 一周 / 全部）
            </button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

// ---------- 查词（下拉唤起 / 搜索入口） ----------
function SearchScreen() {
  const { state, push, cardMap, notify } = useApp();
  const invalidate = useInvalidate();
  const [q, setQ] = useState("");
  const history: string[] = useMemo(() => {
    try { return JSON.parse(state.searchHistory || "[]") as string[]; } catch { return []; }
  }, [state.searchHistory]);
  const results = useMemo(() => searchWords(q), [q]);

  const saveHistory = (term: string) => {
    const t = term.trim();
    if (!t) return;
    const next = [t, ...history.filter((h) => h !== t)].slice(0, 12);
    void api.setSetting({ key: "searchHistory", value: JSON.stringify(next) }).then(invalidate).catch(() => undefined);
  };

  const { pop } = useApp();
  return (
    <div className="fade-in">
      <div className="sticky top-0 z-10 -mx-5 flex items-center gap-3 bg-[var(--bg)] px-5 py-3">
        <div className="flex flex-1 items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-4 py-1">
          <Search size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus
            onKeyDown={(e) => { if (e.key === "Enter") saveHistory(q); }}
            aria-label="搜索单词" placeholder="汉字 / 假名 / 罗马音 / 中文意思"
            className="h-11 w-full bg-transparent text-base outline-none" />
          {q && (
            <button type="button" aria-label="清空搜索" onClick={() => setQ("")}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 text-[var(--dim)] dark:bg-white/15">
              <X size={14} strokeWidth={2} />
            </button>
          )}
        </div>
        <ManualButton manual={MANUALS.search} compact />
        <button type="button" onClick={pop} className="shrink-0 py-2 text-base">取消</button>
      </div>
      {!q.trim() && (
        <div className="pt-4">
          {history.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-xs tracking-widest text-[var(--dim)]">搜索历史</h3>
                <button type="button" className="text-xs text-[var(--dim)]"
                  onClick={() => void api.setSetting({ key: "searchHistory", value: "[]" }).then(invalidate)}>
                  清空
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {history.map((h) => (
                  <button key={h} type="button" onClick={() => setQ(h)}
                    className="jp rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-sm">{h}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {q.trim() && results.length === 0 && (
        <p className="py-16 text-center text-sm text-[var(--dim)]">词库里没找到「{q}」，换个写法试试。</p>
      )}
      <div className="divide-y divide-[var(--border)] pb-10">
        {results.map((w) => {
          const inNew = cardMap.get(w.id)?.inNewbook;
          return (
            <div key={w.id} className="flex items-center gap-2 py-3">
              <button type="button" className="min-w-0 flex-1 text-left"
                onClick={() => { saveHistory(q); push({ kind: "word", id: w.id }); }}>
                <span className="jp text-base font-medium">{w.word}<PitchMark w={w} /></span>
                <span className="jp ml-2 text-sm text-[var(--dim)]">{w.reading} · {w.romaji}</span>
                <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">{w.zh} · {w.pos} · {w.level}{w.lesson ? ` · 第${w.lesson}课` : ""}</span>
              </button>
              <AudioBtn w={w} />
              <button type="button" aria-label={inNew ? "移出生词本" : "加入生词本"}
                onClick={async () => {
                  await api.toggleNewbook({ wordId: w.id, today: todayStr() });
                  invalidate(); notify(inNew ? "已移出生词本" : "已加入生词本");
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-alt)] ${inNew ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                <Bookmark size={17} strokeWidth={1.5} fill={inNew ? "currentColor" : "none"} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- 单词详情页 ----------
// 搜词详情：通栏搜索框 + 释义/派生/汉字/近义/考试/笔记 页签
// 考试页为原创 JLPT 题型模拟题（明确标注模拟，不编造真题出处与次数）
function MockQuestion({ title, level, q, options, answer, explain }: {
  title: string; level: string; q: ReactNode; options: string[]; answer: number; explain: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="py-5">
      <div className="text-[16px] leading-relaxed">{q}</div>
      <div className="mt-3 space-y-1.5">
        {options.map((o, i) => (
          <button key={i} type="button" disabled={picked !== null} onClick={() => setPicked(i)}
            className="block w-full rounded-xl px-3 py-2 text-left text-[15px] transition hover:bg-black/4 dark:hover:bg-white/6"
            style={picked !== null && i === answer ? { color: "#0f8a7d", fontWeight: 600 }
              : picked === i ? { color: "#b06a5e" } : undefined}>
            {i + 1}　<span className="jp">{o}</span>
          </button>
        ))}
      </div>
      {picked !== null && <p className="mt-2 text-sm leading-relaxed opacity-70">{explain}</p>}
      <div className="mt-2.5 text-[13px] opacity-45">JLPT {level} · {title}（模拟）</div>
    </div>
  );
}

function WordScreen({ id, embedded, onClose }: {
  id: string;
  /** 嵌入词书列表底部详情面板：无搜索框，页签含例句，可关闭 */
  embedded?: boolean;
  onClose?: () => void;
}) {
  const { state, prefs, push, pop, notify } = useApp();
  const invalidate = useInvalidate();
  const w = wordById.get(id);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"mean" | "example" | "derive" | "kanji" | "near" | "exam" | "note">("mean");
  const [examLevel, setExamLevel] = useState<string>("N5");
  const [showAllFamily, setShowAllFamily] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (w) { setQuery(w.word); setExamLevel(w.level); setTab("mean"); setShowAllFamily(false); }
    if (w && prefs.autoplay) playWord(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const results = useMemo(
    () => (w && query.trim() && query.trim() !== w.word ? searchWords(query).slice(0, 8) : []),
    [query, w],
  );
  if (!w) return <div><BackBar title="单词" manual={MANUALS.word} /><p className="py-20 text-center text-[var(--dim)]">这个词不在词库里。</p></div>;

  const orange = "#e8762d";
  const forms = formsOf(w);
  const parts = kanjiParts(w);
  const familyAll = familyOf(w, 50);
  const confuse = confuseOf(w);
  const examples = [{ jp: w.exJp, zh: w.exZh }, ...w.extraExamples];
  // 本站真实计数：该词在全部词条例句中出现的次数
  const occurrences = ALL_WORDS.reduce(
    (n, o) => n + [o.exJp, ...o.extraExamples.map((e) => e.jp)].filter((s) => s.includes(w.word)).length, 0,
  );
  const distractors = shuffle(ALL_WORDS.filter((o) => o.id !== w.id && o.level === w.level));
  const readingOptions = shuffle([w, ...distractors.filter((o) => o.reading !== w.reading).slice(0, 3)]);
  const meaningOptions = shuffle([w, ...distractors.filter((o) => o.zh !== w.zh).slice(0, 3)]);
  const blankSentence = w.exJp.includes(w.word) ? w.exJp.replace(w.word, "＿＿＿") : null;
  const tabs = [
    { key: "mean" as const, label: "释义" },
    ...(embedded ? [{ key: "example" as const, label: "例句" }] : []),
    { key: "derive" as const, label: "派生" },
    { key: "kanji" as const, label: "汉字" },
    { key: "near" as const, label: "近义" },
    { key: "exam" as const, label: "考试" },
    { key: "note" as const, label: "笔记" },
  ];

  const shownExamples = examples.map((e, i) => ({ e, i })).filter(({ e }) => e.jp.trim());
  const examplesBlock = shownExamples.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-[var(--border)] px-4 py-3.5 text-[15px] leading-relaxed text-[var(--dim)]">
          这个词还没有例句。
        </p>
  ) : (
        <div className="mt-5 divide-y divide-[var(--border)]">
          {shownExamples.map(({ e, i }) => {
            const favId = `${w.id}#${i}`;
            const fav = state.sentenceFavs.some((f) => f.id === favId);
            return (
              <div key={i} className="flex items-start gap-1 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[16px] leading-relaxed">“<Highlighted w={w} sentence={e.jp} />”</div>
                  <div className="mt-1 text-sm text-[var(--dim)]">“{e.zh}”</div>
                </div>
                <button type="button" aria-label="朗读例句" onClick={() => playExample(w, i)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                  <Volume2 size={16} strokeWidth={1.5} />
                </button>
                <button type="button" aria-label={fav ? "取消收藏例句" : "收藏例句到句库"}
                  onClick={async () => {
                    await api.toggleSentenceFav({ id: favId, wordId: w.id, jp: e.jp, zh: e.zh });
                    invalidate(); notify(fav ? "已移出句库" : "已收藏到句库");
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
                  style={fav ? { color: "#0f8a7d" } : undefined}>
                  <Bookmark size={15} strokeWidth={1.5} fill={fav ? "currentColor" : "none"} />
                </button>
              </div>
            );
          })}
        </div>
  );

  return (
    <div className="fade-in pb-12">
      {/* 通栏搜索框 + 取消（嵌入面板时换成词条头 + 关闭） */}
      <div className={embedded
        ? "sticky top-0 z-20 -mx-6 bg-[var(--surface)] px-6 pb-1 pt-1"
        : "sticky top-0 z-20 -mx-5 bg-[var(--bg)] px-5 pb-1 pt-3"}>
        {embedded ? (
          <div className="flex items-start gap-3 pt-1">
            <div className="min-w-0 flex-1">
              <span className="jp text-[26px] font-bold leading-tight">{w.word}<PitchSup w={w} className="text-[13px]" /></span>
              <span className="jp ml-2.5 text-sm text-[var(--dim)]">{w.reading} · {w.romaji}</span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--dim)]">
                <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{posLabel(w)}</span>
                <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{w.level}{w.lesson ? ` · 第${w.lesson}课` : ` · ${w.unit}`}</span>
                <OriginChip w={w} />
              </span>
            </div>
            <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => playWord(w)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
              <Volume2 size={19} strokeWidth={1.5} />
            </button>
            {w.customBookId !== undefined && (
              <button type="button" aria-label={`编辑 ${w.word}（改读音/释义）`} onClick={() => setEditing(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                <Pencil size={18} strokeWidth={1.5} />
              </button>
            )}
            <button type="button" aria-label="关闭单词详情" onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
              <X size={20} strokeWidth={1.5} />
            </button>
          </div>
        ) : (
        <div className="flex items-center gap-3">
          <div className="flex flex-1 items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-4 py-1">
            <Search size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索单词" placeholder="汉字 / 假名 / 罗马音 / 中文意思"
              className="jp h-11 w-full bg-transparent text-base outline-none" />
            {query && (
              <button type="button" aria-label="清除搜索" onClick={() => setQuery("")}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/10 text-[var(--dim)] dark:bg-white/15">
                <X size={14} strokeWidth={2} />
              </button>
            )}
          </div>
          <button type="button" onClick={pop} className="shrink-0 py-2 text-base">取消</button>
        </div>
        )}
        {!embedded && results.length > 0 && (
          <div className="mt-2 divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-4 shadow-[0_0_0_1px_var(--border)]">
            {results.map((r) => (
              <button key={r.id} type="button" onClick={() => push({ kind: "word", id: r.id })}
                className="flex w-full items-baseline gap-2 py-3 text-left">
                <span className="jp font-medium">{r.word}<PitchMark w={r} /></span>
                <span className="jp text-sm text-[var(--dim)]">{r.reading}</span>
                <span className="truncate text-sm text-[var(--dim)]">{r.zh}</span>
              </button>
            ))}
          </div>
        )}
        {/* 页签 */}
        <div className="mt-3 flex items-start">
        <div className={`flex min-w-0 flex-1 overflow-x-auto ${embedded ? "gap-[18px]" : "gap-6"}`} role="tablist" aria-label="单词详情页签">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`relative shrink-0 pb-2.5 text-[16px] transition ${
                tab === t.key ? "font-bold text-[var(--text)]" : "text-[var(--dim)]"
              }`}>
              {t.label}
              {tab === t.key && (
                <span className="absolute inset-x-1/2 bottom-0 h-[3px] w-4 -translate-x-1/2 rounded-full" style={{ background: orange }} aria-hidden />
              )}
            </button>
          ))}
        </div>
        <ManualButton manual={MANUALS.word} compact />
        </div>
        <div className="border-b border-[var(--border)]" />
      </div>

      {tab === "mean" && (
        <div className="fade-in pt-6">
          {!embedded && (
            <>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--dim)]">
                <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">{posLabel(w)}</span>
                <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1">
                  {w.level}{w.lesson ? ` · 大家的日语初级1 第${w.lesson}课` : ` · ${w.unit}`}
                </span>
                <OriginChip w={w} />
              </div>
              <h1 className="jp mt-4 font-bold leading-tight [overflow-wrap:anywhere]" aria-label={w.word}
                style={{ fontSize: wordFontSize(w.word) }}>
                {w.word}
                <PitchSup w={w} />
              </h1>
              <div className="mt-3 flex items-center gap-2.5">
                <button type="button" aria-label={`朗读 ${w.word}`} onClick={() => playWord(w)}
                  className="flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs text-[var(--dim)]">
                  日 <Volume2 size={13} strokeWidth={1.5} />
                </button>
                <span className="jp text-[15px] text-[var(--dim)]">{w.reading} · {w.romaji}</span>
              </div>
            </>
          )}
          <div className="mt-4">
            <SenseRows w={w} large={false} />
          </div>
          {w.collocation && (
            <p className="mt-4 text-[15px]">
              <span className="text-[var(--dim)]">搭配　</span>
              <span className="jp underline decoration-dashed decoration-black/25 underline-offset-[5px] dark:decoration-white/25">{w.collocation}</span>
              {w.collocationZh && <span className="ml-2.5 text-[var(--dim)]">{w.collocationZh}</span>}
            </p>
          )}
          {!embedded && examplesBlock}
          <div className="mt-5"><WordToggles w={w} /></div>
          {w.customBookId !== undefined && (
            <div className="mt-4">
              <button type="button" onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition active:scale-95"
                style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
                <Pencil size={15} strokeWidth={1.8} />编辑这个词（改读音/释义/单元）
              </button>
            </div>
          )}
          {state.wordbooks.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {state.wordbooks.map((b) => {
                const inBook = b.wordIds.includes(w.id);
                return (
                  <button key={b.id} type="button"
                    onClick={async () => {
                      await api.toggleBookWord({ bookId: b.id, wordId: w.id, today: todayStr() });
                      invalidate(); notify(inBook ? `已移出「${b.name}」` : `已加入「${b.name}」`);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-sm ${inBook ? "bg-[var(--surface-alt)] font-medium" : "text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"}`}>
                    {inBook ? "✓ " : "+ "}{b.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "example" && (
        <div className="fade-in pt-2">{examplesBlock}</div>
      )}

      {tab === "derive" && (
        <div className="fade-in pt-6">
          {forms.length > 0 && (
            <div className="mb-5 space-y-2.5">
              {forms.map((f) => (
                <div key={f.label} className="flex items-baseline text-[16px]">
                  <span className="jp font-medium">{f.form}</span>
                  <span className="ml-2.5 text-sm text-[var(--dim)]">{f.label}</span>
                  <span className="ml-auto rounded-md bg-[var(--surface-alt)] px-1.5 py-0.5 text-xs text-[var(--dim)]">{w.level}</span>
                </div>
              ))}
            </div>
          )}
          {(showAllFamily ? familyAll : familyAll.slice(0, 6)).map((f) => (
            <button key={f.id} type="button" onClick={() => push({ kind: "word", id: f.id })}
              className="flex w-full items-baseline py-1.5 text-left text-[16px]">
              <span className="jp font-medium">{f.word}<PitchMark w={f} /></span>
              <span className="ml-2.5 text-sm text-[var(--dim)]">{f.pos}</span>
              <span className="ml-2 truncate">{f.zh}</span>
              <span className="ml-auto shrink-0 rounded-md bg-[var(--surface-alt)] px-1.5 py-0.5 text-xs text-[var(--dim)]">{f.level}</span>
            </button>
          ))}
          {familyAll.length > 6 && !showAllFamily && (
            <button type="button" onClick={() => setShowAllFamily(true)} className="mt-3 text-sm text-[var(--dim)]">
              查看全部 {familyAll.length} 个派生词 ›
            </button>
          )}
          {forms.length === 0 && familyAll.length === 0 && (
            <p className="text-sm text-[var(--dim)]">这个词暂时没有派生词记录。</p>
          )}
        </div>
      )}

      {tab === "kanji" && (
        <div className="fade-in pt-6">
          {parts.length > 0 ? (
            <>
              <div className="space-y-3">
                {parts.map((p) => (
                  <div key={p.char} className="flex items-baseline text-[16px]">
                    <span className="mr-2.5 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-xs text-[var(--dim)]">字</span>
                    <span className="jp text-xl font-medium">{p.char}</span>
                    <span className="ml-2.5">= {p.zh || "—"}</span>
                    <span className="jp ml-auto text-sm text-[var(--dim)]">音 {p.on} · 训 {p.kun}</span>
                  </div>
                ))}
                <div className="pt-1 text-[16px]">
                  <span className="jp font-medium">{w.word}</span>
                  <span className="ml-2.5">= {w.zh}</span>
                </div>
              </div>
              <h3 className="mb-1 mt-7 text-xs tracking-widest text-[var(--dim)]">同汉字词</h3>
              {familyAll.map((f) => (
                <button key={f.id} type="button" onClick={() => push({ kind: "word", id: f.id })}
                  className="flex w-full items-baseline py-1.5 text-left text-[15px]">
                  <span className="jp font-medium">{f.word}<PitchMark w={f} /></span>
                  <span className="jp ml-2 text-sm text-[var(--dim)]">{f.reading}</span>
                  <span className="ml-2 truncate">{f.zh}</span>
                  <span className="ml-auto shrink-0 rounded-md bg-[var(--surface-alt)] px-1.5 py-0.5 text-xs text-[var(--dim)]">{f.level}</span>
                </button>
              ))}
              {familyAll.length === 0 && <p className="text-sm text-[var(--dim)]">词库里暂时没有同汉字词。</p>}
            </>
          ) : (
            <div className="text-[16px] leading-relaxed">
              <span className="mr-2.5 rounded-md border border-[var(--border)] px-1.5 py-0.5 text-xs text-[var(--dim)]">假名</span>
              <span className="jp tracking-[0.2em]">{[...w.reading].join("・")}</span>
            </div>
          )}
        </div>
      )}

      {tab === "near" && (
        <div className="fade-in pt-6">
          {confuse.length > 0 ? (
            <div className="space-y-5">
              {confuse.map((c, i) => (
                <div key={i}>
                  <div className="text-[16px]">
                    <span className="jp font-medium">{c.word}<PitchMark w={matchBuiltin(c.word, c.reading)} /></span>
                    {c.reading && <span className="jp ml-2 text-sm text-[var(--dim)]">{c.reading}</span>}
                    {c.zh && <span className="ml-2">{c.zh}</span>}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{c.note}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--dim)]">这个词暂时没有近义/易混记录。</p>
          )}
        </div>
      )}

      {tab === "exam" && (
        <div className="fade-in pt-5">
          <div className="flex flex-wrap gap-2" aria-label="按 JLPT 等级筛选模拟题">
            {["N5", "N4", "N3", "N2", "N1"].map((lv) => (
              <button key={lv} type="button" onClick={() => setExamLevel(lv)}
                className={`rounded-full px-5 py-2 text-sm transition ${
                  examLevel === lv ? "font-medium text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"
                }`}
                style={examLevel === lv ? { background: orange } : undefined}>
                {lv}
              </button>
            ))}
          </div>
          <p className="mt-5 text-sm text-[var(--dim)]">
            「{w.word}」在本站例句中共出现{" "}
            <span className="font-medium" style={{ color: orange }}>{occurrences}</span>{" "}
            次 · 以下为原创模拟题（非历年真题）
            {examLevel !== w.level && ` · 该词为 ${w.level} 词，按 ${examLevel} 题型模拟`}
          </p>
          <div className="divide-y divide-[var(--border)]">
            <MockQuestion title="文字·词汇 汉字读音" level={examLevel}
              q={<>「<span className="jp font-bold">{w.word}</span>」の読み方として最もよいものを選びなさい。</>}
              options={readingOptions.map((o) => o.reading)}
              answer={readingOptions.findIndex((o) => o.id === w.id)}
              explain={`${w.word} 读作 ${w.reading}（${w.romaji}），意思是${w.zh}。`} />
            <MockQuestion title="文字·词汇 词义" level={examLevel}
              q={<>「<span className="jp font-bold">{w.word}</span>」の意味として最もよいものを選びなさい。</>}
              options={meaningOptions.map((o) => o.zh)}
              answer={meaningOptions.findIndex((o) => o.id === w.id)}
              explain={`${w.word}（${w.reading}）= ${w.zh}。`} />
            {blankSentence && (
              <MockQuestion title="文字·词汇 用法" level={examLevel}
                q={<span className="jp">{blankSentence}</span>}
                options={meaningOptions.map((o) => o.word)}
                answer={meaningOptions.findIndex((o) => o.id === w.id)}
                explain={`原句：${w.exJp}（${w.exZh}）`} />
            )}
            <div className="py-5">
              <div className="text-[16px] leading-relaxed">“<Highlighted w={w} sentence={w.exJp} />”</div>
              <div className="mt-1.5 text-sm text-[var(--dim)]">“{w.exZh}”</div>
              <div className="mt-2.5 text-[13px] text-[var(--dim)]">JLPT {examLevel} · 阅读语境句（本站原创例句）</div>
            </div>
          </div>
        </div>
      )}

      {tab === "note" && (
        <div className="fade-in pt-6">
          <NoteEditor w={w} />
        </div>
      )}
      {editing && <EditCustomWordSheet w={w} onClose={() => setEditing(false)} />}
    </div>
  );
}

// ---------- 词书详情 ----------
type StatusFilter = "all" | "new" | "reviewing" | "done" | "mastered";
const STATUS_LABEL: Record<StatusFilter, string> = {
  all: "全部", new: "未学习", reviewing: "复习中", done: "复习完成", mastered: "已标熟",
};
function statusOf(card: Card | undefined): Exclude<StatusFilter, "all"> {
  if (card?.mastered) return "mastered";
  if (!isStudied(card)) return "new";
  if ((card as Card).level >= 5) return "done";
  return "reviewing";
}

/** 词书列表 UI 状态跨页面保留：去刷词/听写/拼写回来时筛选与当前词高亮不丢 */
interface BookUiState {
  status: StatusFilter;
  units: string[] | null; // null = 全部分组（单元或日期，取决于列表）
  knownGroups: string[]; // 上次见过的分组键：新出现的日期/单元默认加入筛选，不会被旧筛选藏起来
  showAll: boolean; // 眼睛：全部显示释义
  revealed: Set<string>; // 逐个点开的词（眼睛关闭后仍保持）
  currentId: string | null;
  scrollPending: boolean;
  custom: string[] | null; // 自定义选词的词 id（词书列表）；null = 没启用
}
const bookUiStore = new Map<string, BookUiState>();
function bookUi(bookId: string): BookUiState {
  let st = bookUiStore.get(bookId);
  if (!st) {
    st = {
      status: "all", units: null, knownGroups: [], showAll: false,
      revealed: new Set(), currentId: null, scrollPending: false, custom: null,
    };
    bookUiStore.set(bookId, st);
  }
  return st;
}

/** 日期分组：没记录日期的旧数据归「更早」，不编造日期 */
const EARLIER_KEY = "__earlier__";
function dateGroupKey(day: string | null | undefined): string {
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : EARLIER_KEY;
}
function dateGroupLabel(key: string): string {
  if (key === EARLIER_KEY) return "更早";
  const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
  const base = y === new Date().getFullYear() ? `${m}月${d}日` : `${y}年${m}月${d}日`;
  if (key === todayStr()) return `今天 · ${base}`;
  if (key === todayStr(-1)) return `昨天 · ${base}`;
  return base;
}

/** 按单元 / 按日期筛选页：列出每个分组及词数，可多选、全选，展开看词。
 *  词书（按单元）多一个「自定义选词」页签：自己导入的词书没有单元时，
 *  按序号范围和/或列表勾选自己圈一批词，沉浸刷词/快速背词等就作用于这批词。 */
function GroupFilterPage({ bookName, title, groupNoun, groups, wordsOfGroup, initial, onClose, onConfirm, customWords, customInitial, onConfirmCustom }: {
  bookName: string;
  title: string; // 「按单元筛选」/「按日期筛选」
  groupNoun: string; // 「单元」/「日期」
  groups: { key: string; label: string }[];
  wordsOfGroup: (key: string) => VWord[];
  initial: string[] | null;
  onClose: () => void;
  onConfirm: (keys: string[] | null) => void;
  /** 自定义选词（仅词书列表传）：全书单词按书内顺序，序号从 1 起 */
  customWords?: VWord[];
  customInitial?: string[] | null;
  onConfirmCustom?: (ids: string[] | null) => void;
}) {
  const hasCustom = !!customWords && !!onConfirmCustom;
  const [tab, setTab] = useState<"group" | "custom">(
    hasCustom && customInitial && customInitial.length > 0 ? "custom" : "group",
  );
  const [draft, setDraft] = useState<Set<string>>(
    () => new Set(initial ?? groups.map((g) => g.key)),
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  // 自定义选词草稿：勾选集合 + 序号范围输入 + 搜索
  const [customDraft, setCustomDraft] = useState<Set<string>>(
    () => new Set(customInitial ?? []),
  );
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [customQuery, setCustomQuery] = useState(""); // 输入单词定位跳转（出候选，点选跳到所在页）
  const [customFilter, setCustomFilter] = useState(""); // 只看匹配词的筛选
  const [customPage, setCustomPage] = useState(1); // 一页 100 个
  const [customPageInput, setCustomPageInput] = useState("");
  const [customPageError, setCustomPageError] = useState<string | null>(null);
  const [customLocated, setCustomLocated] = useState<{ id: string; no: number; word: string; page: number } | null>(null);
  // 只有搜索跳转才滚到高亮行；点其它单词转移高亮时不滚动，免得页面跳动
  const customLocateScrollRef = useRef(false);
  const customListTopRef = useRef<HTMLDivElement | null>(null);
  // 本页是全屏弹窗、自己滚动：手动算弹窗的 scrollTop，比 scrollIntoView 可靠
  const scrollCustomTo = (el: HTMLElement | null, center = false) => {
    if (!el) return;
    const scroller = el.closest<HTMLElement>('[role="dialog"]');
    if (!scroller) { el.scrollIntoView({ block: center ? "center" : "start" }); return; }
    const er = el.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    const top = scroller.scrollTop + er.top - sr.top
      - (center ? (sr.height - er.height) / 2 : 64);
    scroller.scrollTo({ top: Math.max(0, top) });
  };
  // 跳转定位后滚动到那一行（页已切好、行已渲染再滚；多滚两次防布局变化把位置顶回去）
  useEffect(() => {
    if (!customLocated || tab !== "custom" || !customLocateScrollRef.current) return;
    customLocateScrollRef.current = false;
    const scroll = () => {
      const el = document.getElementById(`custom-pick-${customLocated.id}`);
      scrollCustomTo(el, true);
      el?.scrollIntoView({ block: "center" });
    };
    const t1 = setTimeout(scroll, 60);
    const t2 = setTimeout(scroll, 320);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customLocated, tab]);
  useEscapeClose(onClose);
  const selectedCount = groups
    .filter((g) => draft.has(g.key))
    .reduce((n, g) => n + wordsOfGroup(g.key).length, 0);
  const allSelected = draft.size === groups.length;
  const toggle = (key: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const toggleCustom = (id: string, no?: number, word?: string) => {
    setCustomDraft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    setCustomLocated((prev) => {
      if (!prev) return prev;
      if (prev.id === id) return null;
      return no !== undefined && word !== undefined
        ? { id, no, word, page: Math.ceil(no / 100) }
        : prev;
    });
  };
  const applyRange = () => {
    if (!customWords) return;
    const total = customWords.length;
    const from = Number.parseInt(rangeFrom, 10);
    const to = Number.parseInt(rangeTo, 10);
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      setRangeError("填一下起止序号，比如 1 和 50");
      return;
    }
    const lo = Math.max(1, Math.min(from, to));
    const hi = Math.min(total, Math.max(from, to));
    if (lo > total || hi < 1) {
      setRangeError(`这本词书共 ${total} 词，序号要在 1–${total} 之间`);
      return;
    }
    setRangeError(null);
    setCustomDraft(new Set(customWords.slice(lo - 1, hi).map((w) => w.id)));
    setCustomFilter("");
    setCustomQuery("");
    setCustomLocated(null);
    setCustomPage(Math.ceil(lo / 100));
    setCustomPageInput("");
    setCustomPageError(null);
    setTimeout(() => scrollCustomTo(customListTopRef.current), 80);
  };
  // 自定义选词列表同管理词书单词页：一页 100 个、上一页/下一页、页码跳转、
  // 输入单词/读音/释义（或序号）跳到所在页并高亮；勾选跨页保留。
  const CUSTOM_PAGE_SIZE = 100;
  const customIndexed = useMemo(
    () => (customWords ?? []).map((w, i) => ({ w, no: i + 1 })),
    [customWords],
  );
  const customTotal = customIndexed.length;
  const cfq = customFilter.trim();
  const customFiltered = !cfq ? customIndexed : customIndexed.filter(({ w }) =>
    w.word.includes(cfq)
    || kataToHira(w.reading).includes(kataToHira(cfq))
    || w.zh.includes(cfq)
    || w.romaji.toLowerCase().includes(cfq.toLowerCase()));
  const customTotalPages = Math.max(1, Math.ceil(customFiltered.length / CUSTOM_PAGE_SIZE));
  const customFullPages = Math.max(1, Math.ceil(customTotal / CUSTOM_PAGE_SIZE));
  const customCurrentPage = Math.min(Math.max(1, customPage), customTotalPages);
  const customVisible = customFiltered.slice(
    (customCurrentPage - 1) * CUSTOM_PAGE_SIZE, customCurrentPage * CUSTOM_PAGE_SIZE);
  const goCustomPage = (pg: number) => {
    setCustomLocated(null);
    setCustomPage(Math.min(Math.max(1, pg), customTotalPages));
    setCustomPageInput("");
    setCustomPageError(null);
    scrollCustomTo(customListTopRef.current);
  };
  // 按单词定位：在整本词书里找（不受当前筛选影响），候选带序号和所在页
  const cq = customQuery.trim();
  const cqHira = kataToHira(cq);
  const cqLower = cq.toLowerCase();
  const customNumberJump = /^\d+$/.test(cq) ? Number(cq) : null;
  const customJumpMatches = !cq ? [] : customIndexed
    .map(({ w, no }) => {
      const readingHira = kataToHira(w.reading);
      let score = 99;
      if (customNumberJump !== null && no === customNumberJump) score = -1;
      else if (w.word === cq || readingHira === cqHira) score = 0;
      else if (w.word.startsWith(cq) || readingHira.startsWith(cqHira) || w.zh === cq) score = 1;
      else if (w.word.includes(cq) || readingHira.includes(cqHira)) score = 2;
      else if (w.zh.includes(cq) || w.romaji.toLowerCase().startsWith(cqLower)) score = 3;
      else if (w.romaji.toLowerCase().includes(cqLower)) score = 4;
      return { w, no, score, page: Math.ceil(no / CUSTOM_PAGE_SIZE) };
    })
    .filter((m) => m.score < 99)
    .sort((a, b) => a.score - b.score || a.no - b.no);
  const jumpToCustomWord = (m: { w: VWord; no: number; page: number }) => {
    customLocateScrollRef.current = true;
    setCustomFilter("");
    setCustomQuery("");
    setCustomPage(m.page);
    setCustomPageInput("");
    setCustomPageError(null);
    setCustomLocated({ id: m.w.id, no: m.no, word: m.w.word, page: m.page });
  };
  const applyCustomFilter = () => {
    if (!cq) return;
    setCustomLocated(null);
    setCustomFilter(cq);
    setCustomQuery("");
    setCustomPage(1);
    setCustomPageInput("");
    setCustomPageError(null);
  };
  const jumpCustomPage = () => {
    const pg = Number(customPageInput);
    if (!Number.isInteger(pg) || pg < 1 || pg > customTotalPages) {
      setCustomPageError(`页码填 1–${customTotalPages} 之间的整数`);
      return;
    }
    goCustomPage(pg);
  };
  // 页码条：1 … 当前页附近 … 最后一页
  const customPageNumbers: (number | "…")[] = [];
  {
    const wanted = [...new Set([1, 2, customCurrentPage - 1, customCurrentPage, customCurrentPage + 1, customTotalPages - 1, customTotalPages])]
      .filter((pg) => pg >= 1 && pg <= customTotalPages)
      .sort((a, b) => a - b);
    let prev = 0;
    for (const pg of wanted) {
      if (prev && pg - prev > 1) customPageNumbers.push("…");
      customPageNumbers.push(pg);
      prev = pg;
    }
  }
  const customPaginationBar = (where: string) => customFiltered.length > 0 && (
    <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label={`自定义选词分页（${where}）`}>
      <button type="button" disabled={customCurrentPage <= 1} onClick={() => goCustomPage(customCurrentPage - 1)}
        aria-label={`上一页（${where}）`}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95 disabled:opacity-35">
        上一页
      </button>
      {customPageNumbers.map((pg, i) => pg === "…" ? (
        <span key={`gap-${i}`} className="px-0.5 text-sm text-[var(--dim)]">…</span>
      ) : (
        <button key={pg} type="button" onClick={() => goCustomPage(pg)}
          aria-label={`第 ${pg} 页（${where}）`} aria-current={pg === customCurrentPage ? "page" : undefined}
          className="min-w-9 rounded-full px-2 py-1.5 text-sm tabular-nums transition active:scale-95"
          style={pg === customCurrentPage
            ? { background: ORANGE, color: "#fff", fontWeight: 600 }
            : { background: "var(--surface-alt)", color: "var(--dim)" }}>
          {pg}
        </button>
      ))}
      <button type="button" disabled={customCurrentPage >= customTotalPages} onClick={() => goCustomPage(customCurrentPage + 1)}
        aria-label={`下一页（${where}）`}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95 disabled:opacity-35">
        下一页
      </button>
      <span className="ml-1 text-sm tabular-nums text-[var(--dim)]">{customCurrentPage}/{customTotalPages} 页</span>
      <span className="ml-auto flex items-center gap-1.5">
        <input value={customPageInput} inputMode="numeric" type="number" min={1} max={customTotalPages}
          onChange={(e) => { setCustomPageInput(e.target.value); setCustomPageError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") jumpCustomPage(); }}
          aria-label={`输入页码跳转（${where}）`} placeholder="页码"
          className="w-20 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-center text-sm outline-none focus:border-[var(--accent)]" />
        <button type="button" onClick={jumpCustomPage}
          className="rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          跳转
        </button>
      </span>
    </div>
  );
  // 音调：词本身带音调就标它，自制词没带时同管理词书一样查内置同词同读音兜底，查不到不编造
  const pitchOf = (w: VWord) => (w.accent && w.accent.length > 0 ? w : matchBuiltin(w.word, w.reading) ?? w);
  const checkBox = (checked: boolean) => (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
      style={checked
        ? { background: ORANGE, color: "#fff" }
        : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
      <Check size={15} strokeWidth={2.5} />
    </span>
  );

  return (
    <div className="fade-in fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] text-[var(--text)]"
      role="dialog" aria-modal="true" aria-label={title}>
      <div className="mx-auto w-full max-w-xl px-5 pb-52">
        <div className="sticky top-0 z-10 -mx-5 flex items-center gap-2 bg-[var(--bg)] px-3 py-2">
          <button type="button" aria-label="返回" onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--surface-alt)]">
            <ChevronLeft size={22} strokeWidth={1.5} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-medium">{title}</div>
            <div className="truncate text-[13px] text-[var(--dim)]">{bookName}</div>
          </div>
          <ManualButton manual={MANUALS.groupFilter} compact />
          {tab === "group" ? (
            <button type="button"
              onClick={() => setDraft(allSelected ? new Set() : new Set(groups.map((g) => g.key)))}
              className="shrink-0 rounded-full px-3 py-1.5 text-sm font-medium" style={{ color: ORANGE }}>
              {allSelected ? "取消全选" : "全选"}
            </button>
          ) : null}
        </div>

        {hasCustom && (
          <div className="mt-1 flex rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="筛选方式">
            {([
              { key: "group", label: `按${groupNoun}选` },
              { key: "custom", label: "自定义选词" },
            ] as const).map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`flex-1 rounded-full px-1 py-2 text-[13.5px] transition ${
                  tab === t.key ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
                }`}
                style={tab === t.key ? { color: ORANGE } : undefined}>
                {t.label}
                {t.key === "custom" && customDraft.size > 0 && (
                  <span className="ml-1 text-[12px]">· 已选 {customDraft.size} 词</span>
                )}
              </button>
            ))}
          </div>
        )}

        {tab === "group" ? (
          <>
            <p className="pt-3 text-sm text-[var(--dim)]">
              已选 <span className="font-medium" style={{ color: ORANGE }}>{selectedCount}</span> 词
              <span className="ml-2">（{draft.size} / {groups.length} 个{groupNoun}）</span>
            </p>
            <div className="mt-3 divide-y divide-[var(--border)]">
              {groups.map((g) => {
                const groupWords = wordsOfGroup(g.key);
                const checked = draft.has(g.key);
                const open = expanded === g.key;
                return (
                  <div key={g.key}>
                    <div className="flex items-center gap-3 py-3.5">
                      <button type="button" role="checkbox" aria-checked={checked}
                        aria-label={`选择${g.label}`}
                        onClick={() => toggle(g.key)}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
                        style={checked
                          ? { background: ORANGE, color: "#fff" }
                          : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
                        <Check size={15} strokeWidth={2.5} />
                      </button>
                      <button type="button" onClick={() => toggle(g.key)} className="min-w-0 flex-1 text-left">
                        <span className="text-base">{g.label}</span>
                        <span className="ml-2 text-sm text-[var(--dim)]">{groupWords.length} 词</span>
                      </button>
                      <button type="button" aria-label={open ? `收起${g.label}的单词` : `展开${g.label}的单词`}
                        aria-expanded={open}
                        onClick={() => setExpanded(open ? null : g.key)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                        {open ? <ChevronUp size={18} strokeWidth={1.5} /> : <ChevronDown size={18} strokeWidth={1.5} />}
                      </button>
                    </div>
                    {open && (
                      <div className="fade-in pb-4 pl-9 pr-1">
                        {groupWords.length === 0 ? (
                          <p className="text-sm text-[var(--dim)]">当前状态筛选下这个{groupNoun}没有单词。</p>
                        ) : (
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {groupWords.map((w) => (
                              <span key={w.id} className="text-sm">
                                <span className="jp font-medium">{w.word}<PitchMark w={w} /></span>
                                <span className="ml-1.5 text-[var(--dim)]">{w.zh}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-2">
              <span className="shrink-0 text-sm text-[var(--dim)]">第</span>
              <input value={rangeFrom} onChange={(e) => { setRangeFrom(e.target.value); setRangeError(null); }}
                inputMode="numeric" aria-label="起始序号" placeholder="1"
                className="h-10 w-[72px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-center text-sm outline-none focus:border-[var(--accent)]" />
              <span className="shrink-0 text-sm text-[var(--dim)]">–</span>
              <input value={rangeTo} onChange={(e) => { setRangeTo(e.target.value); setRangeError(null); }}
                inputMode="numeric" aria-label="结束序号" placeholder="50"
                className="h-10 w-[72px] rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-center text-sm outline-none focus:border-[var(--accent)]" />
              <span className="shrink-0 text-sm text-[var(--dim)]">词</span>
              <button type="button" onClick={applyRange}
                className="ml-auto shrink-0 rounded-full px-4 py-2 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                按范围选
              </button>
            </div>
            <p className="pt-1.5 text-[13px] text-[var(--dim)]">共 {customWords?.length ?? 0} 词</p>
            {rangeError && <p className="pt-1 text-sm" style={{ color: "var(--bad)" }}>{rangeError}</p>}
            <p className="mt-3 text-sm text-[var(--dim)]">
              已选 <span className="font-medium" style={{ color: ORANGE }}>{customDraft.size}</span> 词
            </p>
            <div className="mt-2.5 flex gap-2">
              <input value={customQuery} onChange={(e) => setCustomQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && customJumpMatches[0]) jumpToCustomWord(customJumpMatches[0]);
                  if (e.key === "Escape") setCustomQuery("");
                }}
                aria-label="输入单词、读音或释义，跳到它所在位置"
                placeholder="输入单词 / 读音 / 释义，跳到它所在位置"
                className="h-11 min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm outline-none focus:border-[var(--accent)]" />
              <button type="button" disabled={!customJumpMatches.length}
                onClick={() => customJumpMatches[0] && jumpToCustomWord(customJumpMatches[0])}
                className="shrink-0 rounded-full px-4 text-sm font-medium text-white transition active:scale-95 disabled:opacity-35"
                style={{ background: ORANGE }}>
                跳到这个词
              </button>
            </div>
            {cq && (customJumpMatches.length > 0 ? (
              <div className="mt-2.5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                  <span className="text-sm text-[var(--dim)]">
                    找到 <span className="font-medium" style={{ color: ORANGE }}>{customJumpMatches.length}</span> 个匹配，点一个跳过去
                  </span>
                  <button type="button" onClick={applyCustomFilter}
                    className="ml-auto rounded-full px-3 py-1 text-[13px] font-medium transition active:scale-95"
                    style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
                    只看这些词（筛选）
                  </button>
                </div>
                <div className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto border-t border-[var(--border)]">
                  {customJumpMatches.slice(0, 30).map((m) => (
                    <button key={m.w.id} type="button" onClick={() => jumpToCustomWord(m)}
                      aria-label={`跳到第 ${m.no} 个词 ${m.w.word}，在第 ${m.page} 页`}
                      className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left transition hover:bg-[var(--surface-alt)]/60">
                      <span className="w-11 shrink-0 text-xs tabular-nums text-[var(--dim)]">#{m.no}</span>
                      <span className="min-w-0 flex-1">
                        <span className="jp text-[15px] font-medium">{m.w.word}<PitchMark w={pitchOf(m.w)} /></span>
                        <span className="jp ml-2 text-sm text-[var(--dim)]">{m.w.reading}</span>
                        <span className="block truncate text-sm text-[var(--dim)]">
                          {m.w.zh || "（释义待补充）"} · {m.w.unit}
                        </span>
                      </span>
                      {customDraft.has(m.w.id) && (
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{ background: "rgba(242,122,26,0.12)", color: ORANGE }}>已选</span>
                      )}
                      <span className="shrink-0 text-sm font-medium tabular-nums" style={{ color: ORANGE }}>
                        第 {m.page} 页
                      </span>
                      <ChevronRight size={16} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
                    </button>
                  ))}
                  {customJumpMatches.length > 30 && (
                    <p className="px-3.5 py-2.5 text-sm text-[var(--dim)]">
                      还有 {customJumpMatches.length - 30} 个没列出来，多输几个字缩小范围，或点「只看这些词」筛选。
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p role="alert" className="mt-2.5 rounded-2xl px-3.5 py-3 text-sm leading-relaxed"
                style={{ background: "rgba(176,72,58,0.07)", color: "var(--bad)" }}>
                没找到「{cq}」。检查一下写法，或换个找法：日文单词、假名读音、中文释义、序号（1–{customTotal}）都可以搜。
              </p>
            ))}
            {cfq && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full px-3 py-1.5 text-sm"
                  style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
                  只看含「{cfq}」的词 · {customFiltered.length} 个
                </span>
                <button type="button" onClick={() => { setCustomFilter(""); setCustomPage(1); setCustomLocated(null); }}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm">
                  清除筛选，看全部
                </button>
              </div>
            )}
            {customLocated && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2.5"
                style={{ background: "rgba(242,122,26,0.1)" }}>
                <span className="text-sm">
                  已定位 <span className="font-semibold tabular-nums" style={{ color: ORANGE }}>#{customLocated.no}</span>
                  「<span className="jp font-medium">{customLocated.word}</span>」· 第 {customLocated.page}/{customFullPages} 页
                </span>
              </div>
            )}
            <div ref={customListTopRef} className="scroll-mt-16">
              <p className="mt-3 text-sm text-[var(--dim)]">
                共 {customFiltered.length} 词
                {customFiltered.length > 0
                  ? ` · 本页 ${(customCurrentPage - 1) * CUSTOM_PAGE_SIZE + 1}–${(customCurrentPage - 1) * CUSTOM_PAGE_SIZE + customVisible.length}`
                  : ""}
                {" "}· 已选 <span className="font-medium" style={{ color: ORANGE }}>{customDraft.size}</span> 词
              </p>
              {customPaginationBar("列表上方")}
              {customPageError && <p role="alert" className="mt-1.5 text-sm" style={{ color: "var(--bad)" }}>{customPageError}</p>}
            </div>
            <div className="mt-1 divide-y divide-[var(--border)]">
              {customVisible.map(({ w, no }) => {
                const checked = customDraft.has(w.id);
                const isLocated = customLocated?.id === w.id;
                return (
                  <button key={w.id} id={`custom-pick-${w.id}`} type="button" role="checkbox" aria-checked={checked}
                    aria-label={`${checked ? "取消选择" : "选择"}第 ${no} 词 ${w.word}`}
                    onClick={() => toggleCustom(w.id, no, w.word)}
                    className={`flex w-full scroll-mt-36 items-center gap-2.5 py-3 text-left ${isLocated ? "locate-highlight -mx-2 rounded-xl px-2" : ""}`}>
                    {checkBox(checked)}
                    <span className="w-10 shrink-0 text-xs tabular-nums text-[var(--dim)]">#{no}</span>
                    <span className="min-w-0 flex-1">
                      <span className="jp text-[16px] font-medium">{w.word}<PitchMark w={pitchOf(w)} /></span>
                      <span className="jp ml-2 text-sm text-[var(--dim)]">{w.reading}</span>
                      <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                        {w.zh || "（释义待补充）"} · {w.unit}
                      </span>
                    </span>
                  </button>
                );
              })}
              {customFiltered.length === 0 && (
                <p className="py-12 text-center text-sm leading-relaxed text-[var(--dim)]">
                  {customTotal === 0 ? "这本词书还没有词。" : "这个筛选下没有单词，清空搜索看看。"}
                </p>
              )}
            </div>
            {customPaginationBar("列表下方")}
          </>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 bg-[var(--bg)]/92 pb-safe backdrop-blur">
        <div className="mx-auto max-w-xl px-5 py-3">
          {tab === "group" ? (
            <>
              {draft.size === 0 && (
                <p className="pb-2 text-center text-[13px] text-[var(--dim)]">至少选一个{groupNoun}，或点右上角全选</p>
              )}
              <OrangeButton disabled={draft.size === 0}
                onClick={() => onConfirm(allSelected ? null : groups.filter((g) => draft.has(g.key)).map((g) => g.key))}>
                确定（已选 {selectedCount} 词）
              </OrangeButton>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 pb-2.5">
                <span className="shrink-0 text-sm tabular-nums text-[var(--dim)]">
                  已选 <span className="font-medium" style={{ color: ORANGE }}>{customDraft.size}</span> 词
                </span>
                {(() => {
                  const pageAllSelected = customVisible.length > 0
                    && customVisible.every(({ w }) => customDraft.has(w.id));
                  return (
                    <button type="button" disabled={customVisible.length === 0}
                      aria-label={pageAllSelected ? "取消全选本页，只取消本页的勾选" : "全选本页"}
                      onClick={() => setCustomDraft((prev) => {
                        const next = new Set(prev);
                        for (const { w } of customVisible) {
                          if (pageAllSelected) next.delete(w.id); else next.add(w.id);
                        }
                        return next;
                      })}
                      className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95 disabled:opacity-35">
                      {pageAllSelected ? "取消全选本页" : "全选本页"}
                    </button>
                  );
                })()}
                {cfq && (
                  <button type="button"
                    onClick={() => setCustomDraft((prev) => new Set([...prev, ...customFiltered.map(({ w }) => w.id)]))}
                    className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95">
                    全选筛选结果（{customFiltered.length}）
                  </button>
                )}
                <button type="button" disabled={customDraft.size === 0}
                  aria-label="清空全部勾选"
                  onClick={() => setCustomDraft(new Set())}
                  className="ml-auto shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition active:scale-95 disabled:opacity-35"
                  style={{ color: ORANGE }}>
                  清空全部
                </button>
              </div>
              {customDraft.size === 0 && (
                <p className="pb-2 text-center text-[13px] text-[var(--dim)]">先选几个词</p>
              )}
              <div className="flex gap-2.5">
                {customInitial && customInitial.length > 0 && (
                  <button type="button" onClick={() => onConfirmCustom?.(null)}
                    className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-3.5 text-base font-medium">
                    清除自定义
                  </button>
                )}
                <div className="flex-1">
                  <OrangeButton disabled={customDraft.size === 0}
                    onClick={() => onConfirmCustom?.(
                      (customWords ?? []).filter((w) => customDraft.has(w.id)).map((w) => w.id),
                    )}>
                    确定（已选 {customDraft.size} 词）
                  </OrangeButton>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function WordDetailSheet({ id, onClose }: { id: string; onClose: () => void }) {
  useEscapeClose(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/35" role="dialog" aria-modal="true" aria-label="单词详情"
      onClick={onClose}>
      <div className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[26px] bg-[var(--surface)] px-6 pb-safe text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden />
        <WordScreen id={id} embedded onClose={onClose} />
      </div>
    </div>
  );
}

function WordListScreen({ listKey, title, subtitle, headerExtra, rowMeta, words, units, groupBy = "unit", dateOf, statusTabs, progress, menuExtra, emptyText, fallbackCurrentId, onRemoveWord, batchRemove, manual }: {
  listKey: string;
  title: string;
  manual?: Manual;
  subtitle: ReactNode;
  /** 概况行与状态页签之间的一块（错词本的时间导航 + 出错统计） */
  headerExtra?: ReactNode;
  /** 每行单词名下的一行小字（错词本：本段错几次 · 最近出错日期） */
  rowMeta?: (w: VWord) => string | null;
  words: VWord[];
  /** 按单元分组时的单元顺序（词书列表）；按日期分组时不用 */
  units?: string[];
  /** unit = 按单元/课次分组（词书）；date = 按日期分组、最新在前（单词本/已学） */
  groupBy?: "unit" | "date";
  /** 按日期分组时每个词的日期（加入/学习日期）；null 归「更早」 */
  dateOf?: (w: VWord) => string | null;
  statusTabs: StatusFilter[];
  progress?: { learned: number; total: number } | null;
  menuExtra?: ReactNode | ((closeMenu: () => void) => ReactNode);
  emptyText: string;
  fallbackCurrentId?: string | null;
  /** 单词本列表：点开的词行右侧多一个移出按钮 */
  onRemoveWord?: { label: string; fn: (w: VWord) => void };
  /** 单词本列表：批量编辑底部多一个「删除」（移出本本，二次确认） */
  batchRemove?: { confirmBody: (n: number) => string; fn: (ids: string[]) => Promise<void> };
}) {
  const { state, cardMap, push, pop, notify, lastWordId, markLastWord } = useApp();
  const invalidate = useInvalidate();
  const saved = bookUi(listKey);
  const [status, setStatus] = useState<StatusFilter>(
    statusTabs.includes(saved.status) ? saved.status : "all",
  );
  const byDate = groupBy === "date";
  const groupNoun = byDate ? "日期" : "单元";
  const groupKeyOf = useCallback(
    (w: VWord) => (byDate ? dateGroupKey(dateOf?.(w)) : w.unit),
    [byDate, dateOf],
  );
  // 全部分组（不受状态筛选影响）：日期最新在前、「更早」最后；单元按词书顺序
  const groups = useMemo<{ key: string; label: string }[]>(() => {
    if (!byDate) return (units ?? []).map((u) => ({ key: u, label: u }));
    const keys = [...new Set(words.map((w) => groupKeyOf(w)))];
    keys.sort((a, b) => (b === EARLIER_KEY ? "" : b).localeCompare(a === EARLIER_KEY ? "" : a));
    return keys.map((key) => ({ key, label: dateGroupLabel(key) }));
  }, [byDate, units, words, groupKeyOf]);
  const [groupsSel, setGroupsSel] = useState<string[] | null>(() => {
    if (!saved.units) return null;
    // 旧筛选保留，但新出现的日期/单元默认加入，不被旧筛选藏起来
    const known = new Set(saved.knownGroups);
    const sel = groups.map((g) => g.key)
      .filter((key) => (saved.units as string[]).includes(key) || !known.has(key));
    return sel.length === groups.length ? null : sel;
  });
  const [showAll, setShowAll] = useState(saved.showAll);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set(saved.revealed));
  const [currentId, setCurrentId] = useState<string | null>(() => {
    // 高亮 = 最近学到/复习到/听到的词；不在本列表时退回上次位置/最近已学
    if (lastWordId && words.some((w) => w.id === lastWordId)) return lastWordId;
    if (saved.currentId && words.some((w) => w.id === saved.currentId)) return saved.currentId;
    return fallbackCurrentId ?? null;
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  // 自定义选词（仅词书/按单元列表）：选中的词 id，null = 没启用
  const [customIds, setCustomIds] = useState<string[] | null>(byDate ? null : saved.custom);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editWord, setEditWord] = useState<VWord | null>(null);
  const [batch, setBatch] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [newBookName, setNewBookName] = useState("");
  const [newBookError, setNewBookError] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  const statusWords = useMemo(
    () => words.filter((w) => status === "all" || statusOf(cardMap.get(w.id)) === status),
    [words, status, cardMap],
  );
  // 自定义选词只保留还在本列表里的 id；一个都不剩就当没启用
  const customSet = useMemo(() => {
    if (byDate || !customIds) return null;
    const present = new Set(words.map((w) => w.id));
    const ids = customIds.filter((id) => present.has(id));
    return ids.length ? new Set(ids) : null;
  }, [byDate, customIds, words]);
  const filtered = useMemo(() => {
    const list = statusWords.filter((w) =>
      (!groupsSel || groupsSel.includes(groupKeyOf(w)))
      && (!customSet || customSet.has(w.id)));
    if (!byDate) return list;
    // 按日期从新到旧排（「更早」最后），刷词/随身听/听写也按这个顺序走
    const rank = new Map(groups.map((g, i) => [g.key, i]));
    return [...list].sort((a, b) => (rank.get(groupKeyOf(a)) ?? 0) - (rank.get(groupKeyOf(b)) ?? 0));
  }, [statusWords, groupsSel, groupKeyOf, byDate, groups, customSet]);
  const grouped = useMemo(
    () => customSet
      ? [{ key: "__custom__", label: "自定义筛选", words: filtered }]
      : groups
        .filter((g) => !groupsSel || groupsSel.includes(g.key))
        .map((g) => ({ ...g, words: filtered.filter((w) => groupKeyOf(w) === g.key) }))
        .filter((g) => g.words.length > 0),
    [groups, groupsSel, filtered, groupKeyOf, customSet],
  );
  const current = filtered.find((w) => w.id === currentId) ?? filtered[0] as VWord | undefined;

  // UI 状态写回 store，离开再回来不丢（点开的释义集合也保留）
  useEffect(() => {
    const st = bookUi(listKey);
    st.status = status;
    st.units = groupsSel;
    st.knownGroups = groups.map((g) => g.key);
    st.showAll = showAll;
    st.revealed = new Set(revealed);
    st.custom = customIds;
    if (current) st.currentId = current.id;
  }, [listKey, status, groupsSel, groups, showAll, revealed, current, customIds]);

  // 进列表就滚动到高亮的当前词（刚学到的词）附近
  useEffect(() => {
    const id = currentId && filtered.some((w) => w.id === currentId)
      ? currentId
      : (filtered[0] as VWord | undefined)?.id;
    if (!id) return;
    const t = setTimeout(() => {
      rowRefs.current.get(id)?.scrollIntoView({ block: "center" });
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncProgress = useCallback((wordId: string) => {
    const st = bookUi(listKey);
    st.currentId = wordId;
    st.scrollPending = true;
    setCurrentId(wordId);
  }, [listKey]);

  const pickCurrent = (w: VWord) => {
    setCurrentId(w.id);
    bookUi(listKey).currentId = w.id;
  };
  // 点词行：展开/收起这个词的读音与释义（多个点开的各自锁定，再点单独取消），
  // 并成为高亮当前词。眼睛全显/全隐不清除点开记录。
  const tapWord = (w: VWord) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(w.id)) next.delete(w.id); else next.add(w.id);
      return next;
    });
    pickCurrent(w);
    markLastWord(w.id);
  };
  const changeStatus = (s: StatusFilter) => {
    setStatus(s);
    const first = words.find((w) =>
      (s === "all" || statusOf(cardMap.get(w.id)) === s) &&
      (!groupsSel || groupsSel.includes(groupKeyOf(w))));
    if (first) pickCurrent(first);
  };
  const confirmGroups = (sel: string[] | null) => {
    setGroupsSel(sel);
    setGroupFilterOpen(false);
    const first = statusWords.find((w) => !sel || sel.includes(groupKeyOf(w)));
    if (first) pickCurrent(first);
  };
  const confirmCustom = (ids: string[] | null) => {
    setCustomIds(ids);
    setGroupFilterOpen(false);
    if (ids && ids.length) {
      const first = words.find((w) => ids.includes(w.id));
      if (first) pickCurrent(first);
      notify(`自定义筛选已保存，已选 ${ids.length} 词`);
    } else {
      notify("已清除自定义筛选");
    }
  };
  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const exitBatch = () => {
    setBatch(false);
    setSelected(new Set());
    setAddSheetOpen(false);
  };
  const addSelectedTo = async (target: "newbook" | "favorite" | number, label: string) => {
    const ids = [...selected];
    try {
      const res = target === "newbook"
        ? await api.addWordsToNewbook({ wordIds: ids, today: todayStr() })
        : target === "favorite"
          ? await api.addWordsToFavorites({ wordIds: ids, today: todayStr() })
          : await api.addWordsToWordbook({ bookId: target, wordIds: ids, today: todayStr() });
      invalidate();
      notify(res.added === ids.length
        ? `已把 ${ids.length} 个词加入「${label}」`
        : `已加入 ${res.added} 个新词到「${label}」（其余原本就在里面）`);
      exitBatch();
    } catch {
      notify("添加失败，请重试");
    }
  };
  const createAndAdd = async () => {
    if (!newBookName.trim()) { setNewBookError("先给单词本起个名字"); return; }
    try {
      const { id } = await api.createWordbook({ name: newBookName.trim() });
      setNewBookName("");
      setNewBookError(null);
      await addSelectedTo(id, newBookName.trim());
    } catch {
      notify("创建失败，请重试");
    }
  };

  const guard = (fn: () => void) => () => {
    if (!filtered.length) { notify("当前筛选下没有单词"); return; }
    fn();
  };
  const startIdx = current ? filtered.findIndex((w) => w.id === current.id) : 0;
  // 快速背词只在筛选之后出现：按单元筛过（groupsSel 非空）或自定义选了词；
  // 没筛选时底部导航不显示它。单词本（按日期）不出现。
  const showQuick = !byDate && (groupsSel !== null || customSet !== null);
  const tools = [
    {
      label: "沉浸刷词", Icon: Layers,
      // 纯预习：从当前词开始看，但不回写高亮、不计入已学
      fn: guard(() => push({
        kind: "browse", words: filtered, title: `${title} · 沉浸刷词`,
        startId: current?.id,
      })),
    },
    ...(showQuick ? [{
      label: "快速背词", Icon: Zap,
      fn: guard(() => push({
        kind: "quick", words: filtered, title: `${title} · 快速背词`,
      })),
    }] : []),
    {
      label: "随身听", Icon: Headphones,
      fn: guard(() => push({
        kind: "listen", words: filtered, title: `${title} · 随身听`,
        startId: current?.id, onProgress: syncProgress,
      })),
    },
    {
      label: "听写", Icon: PenLine,
      fn: guard(() => push({
        kind: "dictation", words: filtered, title: `${title} · 听写`,
        startId: current?.id, onProgress: syncProgress,
      })),
    },
    {
      label: "随手拼", Icon: ListChecks,
      fn: guard(() => push({
        kind: "spelling",
        words: filtered.slice(Math.max(0, startIdx), Math.max(0, startIdx) + 20),
        title: `${title} · 随手拼`,
        onProgress: syncProgress,
      })),
    },
    {
      label: "导出", Icon: FileDown,
      fn: guard(() => push({ kind: "export", words: filtered, title })),
    },
  ];
  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]";
  const newbookCount = ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook).length;
  const favoriteCount = ALL_WORDS.filter((w) => cardMap.get(w.id)?.favorite).length;

  return (
    <div className="fade-in">
      {/* 顶栏：标题 / 搜索 · 眼睛 · 更多（批量编辑时换成多选栏） */}
      {batch ? (
        <div className="sticky top-0 z-20 -mx-5 flex items-center border-b border-[var(--border)]/70 bg-[var(--bg)] px-5 py-2.5">
          <button type="button" className="shrink-0 py-1.5 text-sm font-medium" style={{ color: ORANGE }}
            onClick={() => setSelected(
              selected.size === filtered.length ? new Set() : new Set(filtered.map((w) => w.id)),
            )}>
            {selected.size === filtered.length && filtered.length > 0 ? "取消全选" : "选择全部"}
          </button>
          <div className="flex-1 text-center text-base font-medium">
            已选 <span style={{ color: ORANGE }}>{selected.size}</span> 词
          </div>
          <button type="button" onClick={exitBatch} className="shrink-0 py-1.5 text-sm text-[var(--dim)]">
            取消编辑
          </button>
        </div>
      ) : (
        <div className="sticky top-0 z-20 -mx-5 flex items-center border-b border-[var(--border)]/70 bg-[var(--bg)] px-3 py-2">
          <button type="button" aria-label="返回" onClick={() => { stopAudio(); pop(); }}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--surface-alt)]">
            <ChevronLeft size={22} strokeWidth={1.5} />
          </button>
          <div className="min-w-0 flex-1 truncate text-base font-medium">{title}</div>
          {manual && <ManualButton manual={manual} compact />}
          <div className="relative flex items-center">
            <button type="button" aria-label="搜索单词" onClick={() => push({ kind: "search" })} className={iconBtn}>
              <Search size={20} strokeWidth={1.5} />
            </button>
            <button type="button"
              aria-label={showAll ? "隐藏全部释义（保留点开的词）" : "显示全部读音与释义"}
              aria-pressed={showAll}
              onClick={() => setShowAll(!showAll)}
              className={iconBtn} style={showAll ? { color: ORANGE } : undefined}>
              {showAll ? <Eye size={20} strokeWidth={1.5} /> : <EyeOff size={20} strokeWidth={1.5} />}
            </button>
            <button type="button" aria-label="更多操作" aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)} className={iconBtn}>
              <MoreHorizontal size={20} strokeWidth={1.5} />
            </button>
            {menuOpen && (
              <>
                <button type="button" aria-label="关闭菜单" className="fixed inset-0 z-20 cursor-default"
                  onClick={() => setMenuOpen(false)} />
                <div className="fade-in absolute right-0 top-11 z-30 w-52 rounded-2xl bg-[var(--surface)] p-1.5 shadow-xl ring-1 ring-black/5">
                  <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                    onClick={() => { setMenuOpen(false); setBatch(true); setSelected(new Set()); }}>
                    <ListChecks size={16} strokeWidth={1.5} />批量编辑
                  </button>
                  {typeof menuExtra === "function" ? menuExtra(() => setMenuOpen(false)) : menuExtra}
                  <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
                    onClick={() => { setMenuOpen(false); push({ kind: "prefs" }); }}>
                    <Settings size={16} strokeWidth={1.5} />学习偏好
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 概况一行 */}
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-1 text-[13px] text-[var(--dim)]">
        {subtitle}
      </div>
      {progress && (
        <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[var(--border)]"
          aria-label={`已学进度 ${progress.total ? Math.round((progress.learned / progress.total) * 100) : 0}%`}>
          <div className="h-full rounded-full transition-all"
            style={{ width: `${progress.total ? (progress.learned / progress.total) * 100 : 0}%`, background: ORANGE }} />
        </div>
      )}

      {headerExtra}

      {/* 分段页签：全部 / 未学习 / 复习中 / 复习完成 / 已标熟（已学列表无未学习） */}
      <div className="mt-4 flex rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="按学习状态筛选">
        {statusTabs.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={status === s}
            onClick={() => changeStatus(s)}
            className={`flex-1 whitespace-nowrap rounded-full px-1 py-2 text-[13.5px] transition ${
              status === s ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
            }`}
            style={status === s ? { color: ORANGE } : undefined}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      {/* 词数 + 按单元/日期筛选 */}
      <div className="mt-3.5 flex items-center">
        <span className="text-sm text-[var(--dim)]">
          共 <span className="font-medium text-[var(--text)]">{filtered.length}</span> 词
          {groupsSel && <span className="ml-1.5">· 已选 {groupsSel.length} 个{groupNoun}</span>}
          {customSet && (
            <span className="ml-1.5">
              · 自定义 {customSet.size} 词
              <button type="button" onClick={() => confirmCustom(null)}
                aria-label="清除自定义筛选"
                className="ml-1 font-medium" style={{ color: ORANGE }}>清除</button>
            </span>
          )}
        </span>
        <button type="button" onClick={() => setGroupFilterOpen(true)}
          className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          按{groupNoun}筛选
          <ChevronDown size={15} strokeWidth={2} />
        </button>
      </div>

      {/* 分组单词列表（词书按单元，单词本/已学按日期）：点词展开/收起释义并高亮 */}
      {filtered.length === 0 ? (
        <p className="whitespace-pre-line py-16 text-center text-sm leading-relaxed text-[var(--dim)]">
          {words.length === 0 ? emptyText : `这个筛选下还没有单词。换个状态或${groupNoun}看看。`}
        </p>
      ) : (
        <div className="-mx-5 pb-32">
          {grouped.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h3 className="sticky top-[57px] z-10 flex items-baseline gap-2 bg-[var(--bg)]/95 px-5 pb-1.5 pt-4 text-[13px] font-medium text-[var(--dim)] backdrop-blur">
                {g.label}
                {g.key === EARLIER_KEY && (
                  <span className="font-normal">更早</span>
                )}
                <span className="font-normal">{g.words.length} 词</span>
              </h3>
              <div>
                {g.words.map((w) => {
                  const isCurrent = !batch && current?.id === w.id;
                  const checked = selected.has(w.id);
                  const card = cardMap.get(w.id);
                  const visible = showAll || revealed.has(w.id);
                  return (
                    <div key={w.id}
                      ref={(el) => {
                        if (el) rowRefs.current.set(w.id, el);
                        else rowRefs.current.delete(w.id);
                      }}
                      className="flex items-center gap-3 px-5 transition-colors"
                      style={isCurrent ? { background: "rgba(242,122,26,0.09)" } : undefined}>
                      {batch && (
                        <button type="button" role="checkbox" aria-checked={checked}
                          aria-label={`勾选 ${w.word}`}
                          onClick={() => toggleSelect(w.id)}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
                          style={checked
                            ? { background: ORANGE, color: "#fff" }
                            : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
                          <Check size={15} strokeWidth={2.5} />
                        </button>
                      )}
                      <button type="button"
                        aria-current={isCurrent ? "true" : undefined}
                        aria-expanded={batch ? undefined : visible}
                        aria-label={batch
                          ? `${checked ? "取消选择" : "选择"} ${w.word}`
                          : visible
                            ? `${w.word}（${w.reading}）${w.zh}，再点隐藏释义`
                            : `${w.word}，点开显示读音与释义`}
                        onClick={() => { if (batch) toggleSelect(w.id); else tapWord(w); }}
                        className="min-w-0 flex-1 py-3 text-left">
                        <span className="jp text-[17px] font-medium"
                          style={isCurrent ? { color: ORANGE } : undefined}>
                          {w.word}<PitchMark w={w} />
                        </span>
                        {rowMeta?.(w) && (
                          <span className="mt-0.5 block truncate text-[13px] text-[var(--dim)]">
                            {rowMeta(w)}
                          </span>
                        )}
                        {visible && (
                          <>
                            <span className="jp mt-0.5 block truncate text-sm text-[var(--dim)]">{w.reading} · {w.romaji}</span>
                            <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                              {w.pos}　{w.zh}
                            </span>
                          </>
                        )}
                      </button>
                      {visible && !batch && (
                        <>
                          <button type="button" aria-label={card?.favorite ? `取消收藏 ${w.word}` : `收藏 ${w.word}`}
                            onClick={async () => {
                              try {
                                await api.toggleFavorite({ wordId: w.id, today: todayStr() });
                                invalidate();
                                notify(card?.favorite ? "已取消收藏" : "已收藏");
                              } catch { notify("保存失败，请重试"); }
                            }}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]"
                            style={card?.favorite ? { color: ORANGE } : undefined}>
                            <Star size={18} strokeWidth={1.5} fill={card?.favorite ? "currentColor" : "none"} />
                          </button>
                          <button type="button" aria-label={`查看 ${w.word} 详情`}
                            onClick={() => { pickCurrent(w); setDetailId(w.id); }}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                            <BookOpenText size={18} strokeWidth={1.5} />
                          </button>
                          {w.customBookId !== undefined && (
                            <button type="button" aria-label={`编辑 ${w.word}（改读音/释义）`}
                              onClick={() => setEditWord(w)}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                              <Pencil size={17} strokeWidth={1.5} />
                            </button>
                          )}
                          {onRemoveWord && (
                            <button type="button" aria-label={`${onRemoveWord.label}：${w.word}`}
                              onClick={() => onRemoveWord.fn(w)}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                              <X size={17} strokeWidth={1.5} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 底部悬浮工具栏 / 批量编辑栏（添加至 / 删除） */}
      {batch ? (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--bg)]/92 pb-safe backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-3">
            <span className="shrink-0 text-sm text-[var(--dim)]">已选 {selected.size} 词</span>
            <div className="ml-auto flex items-center gap-2.5">
              {batchRemove && (
                <button type="button" disabled={selected.size === 0}
                  onClick={() => setRemoveConfirmOpen(true)}
                  className="rounded-full border px-7 py-3 text-base font-medium transition disabled:opacity-35"
                  style={{ borderColor: "var(--bad)", color: "var(--bad)" }}>
                  删除
                </button>
              )}
              <button type="button" disabled={selected.size === 0}
                onClick={() => setAddSheetOpen(true)}
                className="rounded-full px-8 py-3 text-base font-medium text-white transition disabled:opacity-35"
                style={{ background: ORANGE }}>
                添加至
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-safe pointer-events-none">
          <nav aria-label="词表工具"
            className="pointer-events-auto mb-3 flex w-full max-w-md items-stretch rounded-full bg-[var(--surface)] px-2 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.14)] ring-1 ring-black/5">
            {tools.map(({ label, Icon, fn }) => (
              <button key={label} type="button" onClick={fn}
                className="flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] text-[var(--dim)] transition active:scale-95">
                <Icon size={20} strokeWidth={1.6} style={{ color: ORANGE }} />
                {label}
              </button>
            ))}
          </nav>
        </div>
      )}

      {groupFilterOpen && (
        <GroupFilterPage
          bookName={title}
          title={`按${groupNoun}筛选`}
          groupNoun={groupNoun}
          groups={groups}
          wordsOfGroup={(key) => statusWords.filter((w) => groupKeyOf(w) === key)}
          initial={groupsSel}
          onClose={() => setGroupFilterOpen(false)}
          onConfirm={confirmGroups}
          customWords={byDate ? undefined : words}
          customInitial={customSet ? [...customSet] : null}
          onConfirmCustom={byDate ? undefined : confirmCustom}
        />
      )}
      {removeConfirmOpen && batchRemove && (
        <ConfirmSheet title={`删除已选 ${selected.size} 个词？`} danger confirmLabel="删除"
          body={batchRemove.confirmBody(selected.size)}
          onClose={() => setRemoveConfirmOpen(false)}
          onConfirm={async () => {
            try {
              await batchRemove.fn([...selected]);
              setRemoveConfirmOpen(false);
              exitBatch();
            } catch {
              setRemoveConfirmOpen(false);
              notify("删除失败，请重试");
            }
          }} />
      )}
      {detailId && <WordDetailSheet id={detailId} onClose={() => setDetailId(null)} />}
      {editWord && <EditCustomWordSheet w={editWord} onClose={() => setEditWord(null)} />}

      {addSheetOpen && (
        <BottomSheet title="将已选单词添加至" onClose={() => setAddSheetOpen(false)}>
          <p className="pt-1 text-sm text-[var(--dim)]">已选 {selected.size} 词，点一个单词本加入。</p>
          <div className="divide-y divide-[var(--border)] pb-2 pt-1">
            <button type="button" onClick={() => void addSelectedTo("newbook", "生词本")}
              className="flex w-full items-center gap-3 py-3.5 text-left">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)]" style={{ color: ORANGE }}>
                <Bookmark size={18} strokeWidth={1.5} />
              </span>
              <span className="flex-1 text-base">生词本</span>
              <span className="text-sm text-[var(--dim)]">{newbookCount} 词</span>
              <ChevronRight size={17} strokeWidth={1.5} className="text-[var(--dim)]" />
            </button>
            <button type="button" onClick={() => void addSelectedTo("favorite", "收藏")}
              className="flex w-full items-center gap-3 py-3.5 text-left">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)]" style={{ color: ORANGE }}>
                <Star size={18} strokeWidth={1.5} />
              </span>
              <span className="flex-1 text-base">收藏</span>
              <span className="text-sm text-[var(--dim)]">{favoriteCount} 词</span>
              <ChevronRight size={17} strokeWidth={1.5} className="text-[var(--dim)]" />
            </button>
            {state.wordbooks.map((b) => (
              <button key={b.id} type="button" onClick={() => void addSelectedTo(b.id, b.name)}
                className="flex w-full items-center gap-3 py-3.5 text-left">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]">
                  <BookOpen size={18} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1 truncate text-base">{b.name}</span>
                <span className="text-sm text-[var(--dim)]">{b.wordIds.length} 词</span>
                <ChevronRight size={17} strokeWidth={1.5} className="text-[var(--dim)]" />
              </button>
            ))}
          </div>
          <div className="flex gap-2 pb-7 pt-2">
            <input {...FIELDS.createWordbook.name} value={newBookName}
              onChange={(e) => { setNewBookName(e.target.value); setNewBookError(null); }}
              aria-label="新单词本名称" placeholder="新建单词本，如：考试易错词"
              className="h-11 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 text-sm outline-none focus:border-[var(--accent)]" />
            <button type="button" onClick={() => void createAndAdd()}
              className="shrink-0 rounded-full px-5 text-sm font-medium text-white" style={{ background: ORANGE }}>
              新建并添加
            </button>
          </div>
          {newBookError && <p className="-mt-5 pb-6 text-sm" style={{ color: "var(--bad)" }}>{newBookError}</p>}
        </BottomSheet>
      )}
    </div>
  );
}

function BookScreen({ bookId }: { bookId: string }) {
  const { state, cardMap, push, notify, switchBook, bookId: currentBook } = useApp();
  const book = bookMeta(state, bookId);
  const pendingCount = pendingWordsOf(bookWords(bookId)).length;
  const words = useMemo(() => bookWords(bookId), [bookId, state.customBooks]);
  const units = useMemo(() => bookUnits(bookId), [bookId, state.customBooks]);
  const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  return (
    <WordListScreen
      listKey={bookId}
      title={book.name}
      manual={MANUALS.book}
      subtitle={
        <>
          <span className="jp">{book.jp}</span>
          {pendingCount > 0 && (
            <button type="button" className="shrink-0 font-medium" style={{ color: ORANGE }}
              aria-label={`导出 ${pendingCount} 个待生成音频词表`}
              onClick={() => notify(`已导出 ${downloadPendingList(book.name, words)} 个待生成词，发给 Theodore 批量生成`)}>
              {pendingCount} 词音频待生成 · 导出
            </button>
          )}
          <span className="ml-auto shrink-0">
            已学 {learned} / {words.length} 词
            {currentBook === bookId && <span className="ml-2" style={{ color: ORANGE }}>在学中</span>}
          </span>
        </>
      }
      words={words}
      units={units}
      statusTabs={["all", "new", "reviewing", "done", "mastered"]}
      progress={{ learned, total: words.length }}
      emptyText="这本词书还没有单词。"
      menuExtra={(closeMenu) => (
        <>
          {currentBook !== bookId ? (
            <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
              onClick={() => { closeMenu(); switchBook(bookId); }}>
              <BookOpen size={16} strokeWidth={1.5} />设为在学词书
            </button>
          ) : (
            <div className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-[var(--dim)]">
              <BookOpen size={16} strokeWidth={1.5} />在学词书
              <Check size={15} strokeWidth={2} className="ml-auto" style={{ color: ORANGE }} />
            </div>
          )}
          {book.customId !== undefined && (
            <button type="button" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]"
              onClick={() => push({ kind: "manageCustom", bookId: book.customId as number })}>
              <Pencil size={16} strokeWidth={1.5} />管理词书（建单元/改词）
            </button>
          )}
        </>
      )}
    />
  );
}

/** 近日已学 / 全部已学：带时间的列表，按学习日期分组（最新在前，旧数据归「更早」），
 *  状态页签、按日期筛选、批量编辑添加至单词本、底部胶囊工具栏与单词本一致 */
function LearnedListScreen({ which }: { which: "recent" | "all" }) {
  const { cardMap } = useApp();
  const studied = useMemo(
    () => ALL_WORDS.filter((w) => isStudied(cardMap.get(w.id))),
    [cardMap],
  );
  const words = useMemo(
    () => which === "all"
      ? studied
      : studied.filter((w) => {
          const d = cardMap.get(w.id)?.learnedDay;
          return !!d && d >= todayStr(-6);
        }),
    [which, studied, cardMap],
  );
  const dateOf = useCallback(
    (w: VWord): string | null => cardMap.get(w.id)?.learnedDay ?? null,
    [cardMap],
  );
  // 高亮兜底：本列表里最近学到的词（按首次学习日期）
  const fallbackCurrentId = useMemo(() => {
    let best: VWord | undefined;
    let bestDay = "";
    for (const w of words) {
      const d = cardMap.get(w.id)?.learnedDay ?? "";
      if (d >= bestDay) { bestDay = d; best = w; }
    }
    return best?.id ?? null;
  }, [words, cardMap]);
  const title = which === "recent" ? "近日已学" : "全部已学";
  return (
    <WordListScreen
      listKey={which === "recent" ? "learned-recent" : "learned-all"}
      title={title}
      manual={MANUALS.learned}
      subtitle={<span>共 {words.length} 词</span>}
      words={words}
      groupBy="date"
      dateOf={dateOf}
      statusTabs={["all", "reviewing", "done", "mastered"]}
      progress={null}
      emptyText={which === "recent"
        ? "最近 7 天还没有学过新词。先去 Learn 一组吧。"
        : "还没有已学单词。先去 Learn 一组新词吧。"}
      fallbackCurrentId={fallbackCurrentId}
    />
  );
}

function SpellingScreen({ words, title, onProgress }: {
  words: VWord[]; title: string;
} & SessionSync) {
  const { pop } = useApp();
  const invalidate = useInvalidate();
  useDurationTimer();
  const [score, setScore] = useState<{ s: number; t: number } | null>(null);
  if (!words.length) return <div><BackBar title={title} manual={MANUALS.spelling} /><p className="py-20 text-center text-[var(--dim)]">没有可拼的单词。</p></div>;
  if (score) {
    return (
      <div className="word-bg fade-in fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center">
        <div className="text-2xl font-medium">拼写完成</div>
        <div className="mt-3 opacity-60">{score.s} / {score.t} 正确，成绩已记录</div>
        {score.s < score.t && (
          <div className="mt-1.5 text-sm opacity-55">拼错 {score.t - score.s} 词</div>
        )}
        <button type="button" onClick={pop}
          className="mt-9 rounded-full px-10 py-3 text-base font-medium text-white"
          style={{ background: ORANGE }}>
          返回
        </button>
      </div>
    );
  }
  return (
    <ImmersiveSpelling words={words} onClose={pop} onProgress={onProgress} onDone={(s, t) => {
      setScore({ s, t });
      void api.recordQuiz({ mode: "spelling", score: s, total: t, today: todayStr() }).then(invalidate).catch(() => undefined);
    }} />
  );
}


// ---------- 导出 PDF 词表 ----------
type ExportTemplate = "a4" | "zh" | "jp";
const EXPORT_TEMPLATES: { id: ExportTemplate; name: string; desc: string }[] = [
  { id: "a4", name: "A4默写", desc: "单词释义双向测试" },
  { id: "zh", name: "中文词表", desc: "看释义默写单词" },
  { id: "jp", name: "日语词表", desc: "看单词默写释义" },
];
const EXPORT_ROWS_PER_PAGE = 24;

function exportColumns(template: ExportTemplate): { label: string; width: number }[] {
  if (template === "zh") {
    return [
      { label: "释义", width: 0.34 }, { label: "词性", width: 0.16 },
      { label: "单词", width: 0.28 }, { label: "读音", width: 0.22 },
    ];
  }
  return [
    { label: "单词", width: 0.34 }, { label: "读音", width: 0.28 }, { label: "释义", width: 0.38 },
  ];
}

/** 每行单元格文本；默写留空处返回空字符串 */
function exportCells(w: VWord, template: ExportTemplate, rowIndex: number): string[] {
  if (template === "zh") return [w.zh, w.pos, "", ""];
  if (template === "jp") return [w.word, w.reading, ""];
  // A4默写双向：偶数行看日语写释义，奇数行看释义写单词+读音
  return rowIndex % 2 === 0 ? [w.word, w.reading, ""] : ["", "", w.zh];
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * 生成真正的 PDF 词表：每页 A4 用 canvas 排版成图（中日文字体走系统字体），
 * 再手工拼装 PDF（DCTDecode 图片页），不依赖任何 PDF 库或外嵌字体。
 */
async function buildWordlistPdf(
  words: VWord[], bookName: string, template: ExportTemplate,
): Promise<{ blob: Blob; pageCount: number }> {
  await document.fonts.ready.catch(() => undefined);
  const W = 1654; // A4 @200dpi
  const H = 2339;
  const margin = 120;
  const cols = exportColumns(template);
  const tableW = W - margin * 2;
  const headerH = 190;
  const colHeaderH = 64;
  const footerH = 90;
  const rowH = Math.floor((H - headerH - colHeaderH - footerH) / EXPORT_ROWS_PER_PAGE);
  const pageCount = Math.max(1, Math.ceil(words.length / EXPORT_ROWS_PER_PAGE));
  const templateName = EXPORT_TEMPLATES.find((t) => t.id === template)?.name ?? "";
  const dateStr = todayStr();
  const jpFont = (size: number, weight = 400) =>
    `${weight} ${size}px "Noto Sans JP", "Noto Sans SC", sans-serif`;
  const zhFont = (size: number, weight = 400) =>
    `${weight} ${size}px "Noto Sans SC", "Noto Sans JP", sans-serif`;

  const fitText = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string => {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
    return `${t}…`;
  };

  const pageImages: Uint8Array[] = [];
  for (let page = 0; page < pageCount; page++) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas 不可用");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    // 页眉
    ctx.fillStyle = "#1c1e21";
    ctx.font = zhFont(44, 700);
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, bookName, tableW - 420), margin, 92);
    ctx.font = zhFont(30);
    ctx.fillStyle = "#8a8f98";
    const meta = `${templateName} · 共 ${words.length} 词`;
    ctx.fillText(meta, W - margin - ctx.measureText(meta).width, 92);
    ctx.fillStyle = "#f27a1a";
    ctx.fillRect(margin, 140, 72, 6);
    // 表头
    const tableTop = headerH;
    ctx.fillStyle = "#f4f2ee";
    ctx.fillRect(margin, tableTop, tableW, colHeaderH);
    ctx.font = zhFont(29, 500);
    ctx.fillStyle = "#6b7078";
    let x = margin;
    for (const col of cols) {
      ctx.fillText(col.label, x + 22, tableTop + colHeaderH / 2);
      x += col.width * tableW;
    }
    // 行
    const rows = words.slice(page * EXPORT_ROWS_PER_PAGE, (page + 1) * EXPORT_ROWS_PER_PAGE);
    rows.forEach((w, i) => {
      const globalIdx = page * EXPORT_ROWS_PER_PAGE + i;
      const y = tableTop + colHeaderH + i * rowH;
      if (i % 2 === 1) {
        ctx.fillStyle = "#faf9f6";
        ctx.fillRect(margin, y, tableW, rowH);
      }
      const cells = exportCells(w, template, globalIdx);
      let cx = margin;
      cells.forEach((cell, ci) => {
        const colW = (cols[ci]?.width ?? 0.25) * tableW;
        if (cell) {
          const isJp = template !== "zh" ? ci < 2 : false;
          ctx.font = isJp ? jpFont(ci === 0 ? 38 : 32, ci === 0 ? 600 : 400) : zhFont(32);
          ctx.fillStyle = "#1c1e21";
          ctx.fillText(fitText(ctx, cell, colW - 40), cx + 22, y + rowH / 2);
        }
        cx += colW;
      });
      ctx.strokeStyle = "#e6e4de";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(margin, y + rowH);
      ctx.lineTo(margin + tableW, y + rowH);
      ctx.stroke();
    });
    // 表格边框与竖线
    ctx.strokeStyle = "#d9d6cf";
    ctx.lineWidth = 2;
    ctx.strokeRect(margin, tableTop, tableW, colHeaderH + EXPORT_ROWS_PER_PAGE * rowH);
    let vx = margin;
    ctx.strokeStyle = "#e6e4de";
    ctx.lineWidth = 1.5;
    for (const col of cols.slice(0, -1)) {
      vx += col.width * tableW;
      ctx.beginPath();
      ctx.moveTo(vx, tableTop);
      ctx.lineTo(vx, tableTop + colHeaderH + EXPORT_ROWS_PER_PAGE * rowH);
      ctx.stroke();
    }
    // 页脚
    ctx.font = zhFont(27);
    ctx.fillStyle = "#8a8f98";
    ctx.fillText(dateStr, margin, H - 58);
    const pageLabel = `${page + 1} / ${pageCount}`;
    ctx.fillText(pageLabel, W - margin - ctx.measureText(pageLabel).width, H - 58);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) throw new Error("页面生成失败");
    pageImages.push(new Uint8Array(await blob.arrayBuffer()));
  }

  // 拼装 PDF：Catalog / Pages / 每页 (Page + Content + Image)
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes);
    size += bytes.length;
  };
  const obj = (id: number, body: () => void) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
    body();
    push("\nendobj\n");
  };
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const pageObjId = (i: number) => 3 + i * 3;
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(
    `<< /Type /Pages /Kids [${pageImages.map((_, i) => `${pageObjId(i)} 0 R`).join(" ")}] /Count ${pageImages.length} >>`,
  ));
  pageImages.forEach((img, i) => {
    const pageId = pageObjId(i);
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    obj(pageId, () => push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ` +
      `/Resources << /XObject << /Im${i} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    ));
    const content = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
    obj(contentId, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(imageId, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`,
      );
      push(img);
      push("\nendstream");
    });
  });
  const xrefPos = size;
  const total = 3 + pageImages.length * 3;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) {
    push(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
  const out = new Uint8Array(size);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return { blob: new Blob([out.buffer as ArrayBuffer], { type: "application/pdf" }), pageCount };
}

function ExportScreen({ words, title }: { words: VWord[]; title: string }) {
  const { state, notify } = useApp();
  const invalidate = useInvalidate();
  const [template, setTemplate] = useState<ExportTemplate>("a4");
  const [shuffled, setShuffled] = useState(false);
  const [order, setOrder] = useState<VWord[]>(words);
  const [exporting, setExporting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const pageCount = Math.max(1, Math.ceil(order.length / EXPORT_ROWS_PER_PAGE));
  const cols = exportColumns(template);
  const previewRows = order.slice(0, 13);

  const toggleShuffle = (on: boolean) => {
    setShuffled(on);
    setOrder(on ? shuffle(words) : words);
  };
  const doExport = async (list: VWord[], tpl: ExportTemplate, isShuffled: boolean, record: boolean) => {
    if (!list.length) { notify("没有可导出的单词"); return; }
    setExporting(true);
    try {
      const { blob, pageCount: pages } = await buildWordlistPdf(list, title, tpl);
      const tplName = EXPORT_TEMPLATES.find((t) => t.id === tpl)?.name ?? "词表";
      downloadBlob(blob, `${title}-${tplName}.pdf`);
      if (record) {
        await api.recordExport({
          bookName: title, template: tpl, shuffled: isShuffled,
          wordIds: list.map((w) => w.id), pageCount: pages,
        });
        invalidate();
      }
      notify(`已导出 ${list.length} 词 · ${pages} 页 PDF`);
    } catch {
      notify("导出失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fade-in pb-12">
      <BackBar title="导出词表" manual={MANUALS.export} right={
        <button type="button" aria-label="历史 PDF" onClick={() => setHistoryOpen(true)}
          className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm text-[var(--dim)] hover:bg-[var(--surface-alt)]">
          <History size={18} strokeWidth={1.5} />历史
        </button>
      } />
      <div className="pt-2 text-center">
        <h1 className="text-xl font-medium">{title}</h1>
        <p className="mt-1.5 text-sm text-[var(--dim)]">
          共 {order.length} 词 · {pageCount} 页（每页 {EXPORT_ROWS_PER_PAGE} 词）
        </p>
      </div>

      {/* A4 预览 */}
      <div className="mx-auto mt-6 w-full max-w-[340px] rounded-md bg-white p-4 text-[#1c1e21] shadow-[0_10px_36px_rgba(0,0,0,0.13)] ring-1 ring-black/5"
        aria-label="A4 词表预览">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[13px] font-bold">{title}</span>
          <span className="shrink-0 text-[10px] text-[#8a8f98]">
            {EXPORT_TEMPLATES.find((t) => t.id === template)?.name} · 共 {order.length} 词
          </span>
        </div>
        <div className="mt-1.5 h-[3px] w-6 rounded-full" style={{ background: ORANGE }} aria-hidden />
        <table className="mt-3 w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#f4f2ee] text-[10px] text-[#6b7078]">
              {cols.map((c) => (
                <th key={c.label} className="border border-[#e6e4de] px-1.5 py-1 font-medium"
                  style={{ width: `${c.width * 100}%` }}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {previewRows.map((w, i) => (
              <tr key={w.id} className={i % 2 === 1 ? "bg-[#faf9f6]" : undefined}>
                {exportCells(w, template, i).map((cell, ci) => (
                  <td key={ci} className="jp h-[21px] truncate border border-[#e6e4de] px-1.5 text-[11px]">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex justify-between text-[9px] text-[#8a8f98]">
          <span>{todayStr()}</span>
          <span>1 / {pageCount}</span>
        </div>
      </div>

      {/* 模板卡 */}
      <div className="mt-5 flex gap-2.5" role="radiogroup" aria-label="导出模板">
        {EXPORT_TEMPLATES.map((t) => (
          <ModeCard key={t.id} selected={template === t.id} title={t.name} desc={t.desc}
            onClick={() => setTemplate(t.id)} />
        ))}
      </div>

      <div className="mt-2 divide-y divide-[var(--border)]">
        <SettingRow label="乱序导出"
          control={<OrangeSwitch on={shuffled} label="乱序导出" onToggle={() => toggleShuffle(!shuffled)} />} />
      </div>

      <div className="pt-4">
        <OrangeButton disabled={exporting || !order.length}
          onClick={() => void doExport(order, template, shuffled, true)}>
          {exporting ? "正在生成 PDF…" : "导出 PDF 词表"}
        </OrangeButton>
      </div>

      {/* 历史 PDF */}
      {historyOpen && (
        <div className="fade-in fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)] text-[var(--text)]"
          role="dialog" aria-modal="true" aria-label="历史 PDF">
          <div className="mx-auto w-full max-w-xl px-5 pb-16">
            <div className="sticky top-0 z-10 -mx-5 flex items-center bg-[var(--bg)] px-5 py-3">
              <h2 className="text-lg font-medium">历史 PDF</h2>
              <span className="ml-2 text-sm text-[var(--dim)]">{state.exports.length} 份</span>
              <button type="button" aria-label="关闭历史 PDF" onClick={() => setHistoryOpen(false)}
                className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                <X size={20} strokeWidth={1.5} />
              </button>
            </div>
            {state.exports.length === 0 ? (
              <div className="py-20 text-center">
                <FileDown size={44} strokeWidth={1} className="mx-auto text-[var(--dim)]" />
                <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
                  还没有导出记录。
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {state.exports.map((e) => {
                  const tplName = EXPORT_TEMPLATES.find((t) => t.id === e.template)?.name ?? e.template;
                  const date = new Date(e.createdAt);
                  const dateLabel = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
                  return (
                    <div key={e.id} className="flex items-center gap-3 py-4">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-alt)]"
                        style={{ color: ORANGE }}>
                        <FileDown size={20} strokeWidth={1.5} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-base font-medium">{e.bookName} · {tplName}</div>
                        <div className="mt-0.5 text-[13px] text-[var(--dim)]">
                          {e.wordIds.length} 词 · {e.pageCount} 页{e.shuffled ? " · 乱序" : ""} · {dateLabel}
                        </div>
                      </div>
                      <button type="button" disabled={exporting}
                        aria-label={`再次下载 ${e.bookName} ${tplName}`}
                        onClick={() => {
                          const list = e.wordIds
                            .map((id) => wordById.get(id))
                            .filter((w): w is VWord => !!w);
                          void doExport(list, e.template as ExportTemplate, e.shuffled, false);
                        }}
                        className="shrink-0 rounded-full px-4 py-2 text-sm font-medium text-white disabled:opacity-35"
                        style={{ background: ORANGE }}>
                        下载
                      </button>
                      <button type="button" aria-label="删除这条导出记录"
                        onClick={async () => {
                          await api.deleteExport({ id: e.id });
                          invalidate();
                          notify("导出记录已删除");
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                        <Trash2 size={16} strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- 首页 ----------
function streakOf(state: State): number {
  const days = new Set(state.activity.filter((a) => a.count > 0).map((a) => a.day));
  let streak = 0;
  let offset = days.has(todayStr()) ? 0 : -1;
  while (days.has(todayStr(offset))) { streak += 1; offset -= 1; }
  return streak;
}

function HomePage() {
  const { state, prefs, bookId, cardMap, push, goTab, startLearn, startReview, notify } = useApp();
  const invalidate = useInvalidate();
  const [pull, setPull] = useState(0);
  const touchY = useRef<number | null>(null);
  const book = bookMeta(state, bookId);
  const words = bookWords(bookId);
  const scope = prefs.learnScope?.bookId === bookId ? prefs.learnScope.units : null;
  const learnedToday = state.cards.filter((c) => c.learnedDay === todayStr() && isStudied(c)).length;
  const dailyNew = state.settings.dailyNew;
  const unlearned = words.filter((w) =>
    !isStudied(cardMap.get(w.id)) && !cardMap.get(w.id)?.mastered
    && (!scope || scope.includes(w.unit))).length;
  const learnLeft = Math.min(Math.max(0, dailyNew - learnedToday), unlearned);
  const includeNewbook = prefs.includeNewbook !== false;
  const dueWords = new Map<string, VWord>();
  for (const w of words) dueWords.set(w.id, w);
  if (includeNewbook) {
    for (const w of ALL_WORDS) if (cardMap.get(w.id)?.inNewbook) dueWords.set(w.id, w);
  }
  const due = [...dueWords.values()].filter((w) => {
    const c = cardMap.get(w.id);
    return isStudied(c) && !c?.mastered && (c as Card).dueDate <= todayStr();
  }).length;
  const checkedToday = state.activity.some((a) => a.day === todayStr() && a.count > 0);
  const streak = streakOf(state);
  const weekDays = Array.from({ length: 7 }, (_, i) => todayStr(i - 6));
  const activeDays = new Set(state.activity.filter((a) => a.count > 0).map((a) => a.day));
  const dateLabel = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });

  const cardCls = "rounded-3xl bg-white/72 shadow-[0_8px_32px_rgba(70,90,105,0.10)] backdrop-blur-md";
  return (
    <div
      className="relative -mx-5 min-h-[calc(100dvh-64px)] px-5 pb-8"
      onTouchStart={(e) => { touchY.current = window.scrollY <= 0 ? (e.touches[0]?.clientY ?? null) : null; }}
      onTouchMove={(e) => {
        if (touchY.current === null) return;
        const dy = (e.touches[0]?.clientY ?? 0) - touchY.current;
        setPull(dy > 0 ? Math.min(dy, 110) : 0);
      }}
      onTouchEnd={() => {
        if (pull > 72) push({ kind: "search" });
        setPull(0);
        touchY.current = null;
      }}
    >
      <img src={homeBg} alt="" aria-hidden className="pointer-events-none fixed inset-0 h-full w-full object-cover" />
      <div className="relative" style={{ transform: `translateY(${pull * 0.45}px)`, transition: pull ? "none" : "transform .25s" }}>
        <div className="flex items-center justify-between pt-3 text-[#3c454d]">
          <div className="text-sm">{dateLabel}</div>
          <div className="flex items-center gap-2">
          <ManualButton manual={MANUALS.home} />
          <button type="button" aria-label="搜索单词" onClick={() => push({ kind: "search" })}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 backdrop-blur">
            <Search size={19} strokeWidth={1.5} />
          </button>
          </div>
        </div>
        <div className="mt-1 text-center text-xs text-[#7d8891]" aria-hidden>
          {pull > 72 ? "松开搜词" : "下拉搜词"}
        </div>

        <div className={`${cardCls} mt-4 px-5 py-4 text-[#1c1e21]`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-[#5c666e]">
              <CalendarCheck size={17} strokeWidth={1.5} />
              {checkedToday ? "今日已打卡" : "今日未打卡"}
              {streak > 0 && <span>· 连续 {streak} 天</span>}
            </div>
            {!checkedToday && (
              <button type="button" className="rounded-full bg-[#5b7a8c] px-4 py-1.5 text-sm text-white"
                onClick={async () => { await api.checkin({ today: todayStr() }); invalidate(); notify("打卡成功，今天也学一点吧"); }}>
                签到
              </button>
            )}
          </div>
          <div className="mt-3 flex justify-between">
            {weekDays.map((d, i) => (
              <div key={d} className="flex flex-col items-center gap-1.5">
                <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                  activeDays.has(d) ? "bg-[#5b7a8c] text-white" : "bg-black/5 text-[#8a939b]"
                }`}>
                  {activeDays.has(d) ? <Check size={13} strokeWidth={2} /> : Number(d.slice(8))}
                </span>
                <span className="text-[10px] text-[#8a939b]">{["一", "二", "三", "四", "五", "六", "日"][(new Date(`${d}T00:00:00`).getDay() + 6) % 7]}{i === 6 ? "" : ""}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 px-1 text-[#3c454d]">
          <div className="text-sm text-[#5c666e]">在学词书</div>
          <button type="button" onClick={() => push({ kind: "book", bookId })} className="mt-0.5 flex items-center gap-1 text-left">
            <span className="text-lg font-medium text-[#1c1e21]">{book.name}</span>
            <ChevronRight size={17} strokeWidth={1.5} className="text-[#8a939b]" />
          </button>
        </div>

        <button type="button" onClick={() => startLearn()}
          aria-label={unlearned === 0
            ? "Learn，这本词书已学完"
            : learnLeft > 0
              ? `Learn 学习新词，今日新词 ${learnedToday}/${dailyNew}，待学 ${learnLeft} 个`
              : `Learn，今日计划完成 ${learnedToday}/${dailyNew}，自由再学一组`}
          className={`${cardCls} mt-4 block w-full px-6 py-7 text-left text-[#1c1e21] transition active:scale-[0.99]`}>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-4xl font-light tracking-wide">Learn</div>
              <div className="mt-2 text-sm text-[#5c666e]">
                {unlearned === 0
                  ? "这本词书已学完，换一本继续"
                  : learnLeft > 0
                    ? `今日新词 ${learnedToday}/${dailyNew} · 待学 ${learnLeft} 个`
                    : `今日计划完成 ${learnedToday}/${dailyNew} · 自由再学一组`}
              </div>
              <div className="mt-3 h-[4px] w-36 overflow-hidden rounded-full bg-black/8">
                <div className="h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, (learnedToday / dailyNew) * 100)}%`, background: ORANGE }} />
              </div>
            </div>
            <div className="text-5xl font-light text-[#5b7a8c]">
              {unlearned === 0 ? 0 : learnLeft > 0 ? learnLeft : "✓"}
            </div>
          </div>
        </button>

        <button type="button" onClick={() => startReview()} aria-label={`Review 复习，待复习 ${due} 个`}
          className={`${cardCls} mt-4 block w-full px-6 py-7 text-left text-[#1c1e21] transition active:scale-[0.99]`}>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-4xl font-light tracking-wide">Review</div>
              <div className="mt-2 text-sm text-[#5c666e]">
                {due > 0 ? `按遗忘曲线，待复习 ${due} 个` : "今天没有到期的复习"}
              </div>
            </div>
            <div className="text-5xl font-light text-[#5b7a8c]">{due}</div>
          </div>
        </button>

        <div className="mt-8 flex justify-center gap-6 text-sm text-[#5c666e]">
          <button type="button" onClick={() => goTab("course")} className="py-2">课程</button>
          <button type="button" onClick={() => push({ kind: "quizHub" })} className="py-2">测验</button>
          <button type="button" onClick={() => push({ kind: "kana" })} className="py-2">五十音</button>
          <button type="button" onClick={() => push({ kind: "kanji" })} className="py-2">汉字</button>
        </div>
      </div>
    </div>
  );
}

// ---------- 词库：当前计划 / 全部词书 / 自制词书 / 单词本 ----------
interface BookMeta {
  id: string;
  name: string;
  jp: string;
  desc: string;
  customId?: number;
}
function bookMetas(state: State): BookMeta[] {
  return [
    ...BOOKS.map((b) => ({ ...b })),
    ...state.customBooks.map((b) => ({
      id: `custom-${b.id}`,
      name: b.name,
      jp: "自制词书",
      desc: "自己导入的词书，可改名、增删词",
      customId: b.id,
    })),
  ];
}
function bookMeta(state: State, bookId: string): BookMeta {
  return bookMetas(state).find((b) => b.id === bookId)
    ?? { id: "minna1", name: "大家的日语初级1", jp: "みんなの日本語 初級I", desc: "" };
}

/** 原创词书封面：纯色书脊 + 书名排版（不借用任何现成封面） */
const COVER_COLORS = ["#33566b", "#7a4a3a", "#4a5d4f", "#5d4a6b", "#8c5a2b", "#3f5a52", "#6b3a44", "#44546e"];
function BookCover({ meta, size = "md" }: { meta: BookMeta; size?: "sm" | "md" | "lg" }) {
  let hash = 0;
  for (const ch of meta.id + meta.name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const color = COVER_COLORS[hash % COVER_COLORS.length] as string;
  const dims = size === "lg" ? "h-[104px] w-[76px]" : size === "sm" ? "h-14 w-[42px]" : "h-[84px] w-[62px]";
  const titleSize = size === "lg" ? "text-[15px]" : size === "sm" ? "text-[10px]" : "text-[13px]";
  return (
    <div className={`${dims} relative shrink-0 overflow-hidden rounded-[5px] shadow-[0_4px_14px_rgba(60,50,35,0.22)]`}
      style={{ background: `linear-gradient(150deg, ${color}, ${color}dd 55%, ${color}b8)` }} aria-hidden>
      <div className="absolute inset-y-0 left-0 w-[5px] bg-black/25" />
      <div className="absolute inset-y-0 left-[5px] w-px bg-white/25" />
      <div className="flex h-full flex-col justify-between py-2 pl-3 pr-1.5 text-white">
        <div className={`${titleSize} font-medium leading-snug`}>{meta.name}</div>
        <div>
          <div className="h-[2.5px] w-4 rounded-full" style={{ background: ORANGE }} />
          <div className="jp mt-1 truncate text-[8.5px] opacity-75">{meta.jp}</div>
        </div>
      </div>
    </div>
  );
}

function ConfirmSheet({ title, body, confirmLabel, danger, onConfirm, onClose }: {
  title: string; body: string; confirmLabel: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void;
}) {
  return (
    <BottomSheet title={title} onClose={onClose}>
      <p className="pt-2 text-[15px] leading-relaxed text-[var(--dim)]">{body}</p>
      <div className="flex gap-2.5 pb-7 pt-6">
        <button type="button" onClick={onClose}
          className="flex-1 rounded-full border border-[var(--border)] py-3.5 text-base">
          取消
        </button>
        <button type="button" onClick={onConfirm}
          className="flex-1 rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
          style={{ background: danger ? "#b0483a" : ORANGE }}>
          {confirmLabel}
        </button>
      </div>
    </BottomSheet>
  );
}

/** 制定计划：每日新词滚轮选择（5–200，只能 5 的倍数），实时预计学完日期 */
function PlanSheet({ current, remaining, onClose, onConfirm }: {
  current: number; remaining: number;
  onClose: () => void; onConfirm: (n: number) => void;
}) {
  const values = useMemo(() => Array.from({ length: 40 }, (_, i) => (i + 1) * 5), []);
  const [value, setValue] = useState(current);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const ITEM = 48;
  useEffect(() => {
    const el = wheelRef.current;
    if (el) el.scrollTop = Math.max(0, values.indexOf(current)) * ITEM;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scrollToValue = (n: number) => {
    const clamped = Math.min(200, Math.max(5, n));
    setValue(clamped);
    wheelRef.current?.scrollTo({ top: values.indexOf(clamped) * ITEM, behavior: "smooth" });
  };
  const days = remaining > 0 ? Math.ceil(remaining / value) : 0;
  const finish = days ? todayStr(days) : null;
  return (
    <BottomSheet title="制定计划" onClose={onClose}>
      <div className="flex items-stretch gap-4 pb-2 pt-5">
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-12 -translate-y-1/2 rounded-2xl"
            style={{ background: "rgba(242,122,26,0.09)", boxShadow: "inset 0 0 0 1px rgba(242,122,26,0.35)" }} aria-hidden />
          <div ref={wheelRef} role="listbox" aria-label="每日新词数量"
            className="h-[240px] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onScroll={(e) => {
              const i = Math.round(e.currentTarget.scrollTop / ITEM);
              const v = values[Math.min(values.length - 1, Math.max(0, i))];
              if (v && v !== value) setValue(v);
            }}>
            <div style={{ height: ITEM * 2 }} aria-hidden />
            {values.map((n) => (
              <button key={n} type="button" role="option" aria-selected={value === n}
                aria-label={`每日新词 ${n} 个`}
                onClick={() => scrollToValue(n)}
                className="flex w-full snap-center items-center justify-center text-xl tabular-nums transition"
                style={{
                  height: ITEM,
                  color: value === n ? ORANGE : "var(--dim)",
                  fontWeight: value === n ? 700 : 400,
                  transform: value === n ? "scale(1.18)" : "scale(1)",
                }}>
                {n}
              </button>
            ))}
            <div style={{ height: ITEM * 2 }} aria-hidden />
          </div>
        </div>
        <div className="flex w-[118px] shrink-0 flex-col justify-center gap-2.5">
          <button type="button" aria-label="减少每日新词" onClick={() => scrollToValue(value - 5)}
            className="rounded-full border border-[var(--border)] py-2.5 text-lg leading-none">−</button>
          <div className="text-center">
            <div className="text-2xl font-semibold tabular-nums" style={{ color: ORANGE }}>{value}</div>
            <div className="mt-0.5 text-xs text-[var(--dim)]">个 / 天</div>
          </div>
          <button type="button" aria-label="增加每日新词" onClick={() => scrollToValue(value + 5)}
            className="rounded-full border border-[var(--border)] py-2.5 text-lg leading-none">＋</button>
        </div>
      </div>
      <div className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm leading-relaxed">
        {remaining === 0
          ? "当前词书已经学完，换一本词书再定计划吧。"
          : <>还剩 {remaining} 词，按每天 {value} 个，预计 {days} 天学完（{finish}）。</>}
        {value >= 40 && (
          <span className="mt-1 block" style={{ color: ORANGE }}>新学越多，复习量会越大哦</span>
        )}
      </div>
      <div className="pb-7 pt-4">
        <OrangeButton onClick={() => onConfirm(value)}>确认 · 每日新词 {value} 个</OrangeButton>
      </div>
    </BottomSheet>
  );
}

/** 选择学习范围：按课次/单元多选，限定 Learn 只学选中的部分 */
function ScopeSheet({ bookName, units, wordsOfUnit, initial, onClose, onConfirm }: {
  bookName: string;
  units: string[];
  wordsOfUnit: (u: string) => number;
  initial: string[] | null;
  onClose: () => void;
  onConfirm: (units: string[] | null) => void;
}) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(initial ?? units));
  const toggle = (u: string) => setSel((prev) => {
    const next = new Set(prev);
    if (next.has(u)) next.delete(u); else next.add(u);
    return next;
  });
  const totalWords = units.filter((u) => sel.has(u)).reduce((n, u) => n + wordsOfUnit(u), 0);
  return (
    <BottomSheet title="选择学习范围" onClose={onClose}>
      <p className="pt-1 text-sm text-[var(--dim)]">《{bookName}》</p>
      <div className="flex items-center gap-3 pt-4 text-sm">
        <button type="button" className="font-medium" style={{ color: ORANGE }}
          onClick={() => setSel(new Set(units))}>全选</button>
        <button type="button" className="text-[var(--dim)]" onClick={() => setSel(new Set())}>清空</button>
        <span className="ml-auto text-[var(--dim)]">已选 {sel.size} 个 · 共 {totalWords} 词</span>
      </div>
      <div className="max-h-[46dvh] divide-y divide-[var(--border)] overflow-y-auto py-1">
        {units.map((u) => {
          const checked = sel.has(u);
          return (
            <button key={u} type="button" role="checkbox" aria-checked={checked}
              aria-label={`${checked ? "取消选择" : "选择"}${u}`}
              onClick={() => toggle(u)}
              className="flex w-full items-center gap-3 py-3 text-left">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
                style={checked
                  ? { background: ORANGE, color: "#fff" }
                  : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
                <Check size={15} strokeWidth={2.5} />
              </span>
              <span className="flex-1 text-[15px]">{u}</span>
              <span className="text-sm text-[var(--dim)]">{wordsOfUnit(u)} 词</span>
            </button>
          );
        })}
      </div>
      <div className="pb-7 pt-3">
        <OrangeButton disabled={sel.size === 0}
          onClick={() => onConfirm(sel.size === units.length ? null : units.filter((u) => sel.has(u)))}>
          {sel.size === 0 ? "至少选一个课次/单元" : `确定 · 学 ${sel.size} 个范围`}
        </OrangeButton>
      </div>
    </BottomSheet>
  );
}

function pendingWordsOf(words: VWord[]): VWord[] {
  return words.filter((w) => w.pendingAudio);
}

/** 导出待生成音频词表，发给 Theodore 批量生成后合并 */
function downloadPendingList(bookName: string, words: VWord[]) {
  const pending = pendingWordsOf(words);
  const esc = (x: string) => `"${x.replace(/"/g, '""')}"`;
  const lines = [
    "单词,假名读音,中文释义,词性,例句（日）,例句译文（中）,单元",
    ...pending.map((w) => [w.word, w.reading, w.zh, w.pos, w.exJp, w.exZh, w.unit].map(esc).join(",")),
  ];
  downloadBlob(
    new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" }),
    `待生成音频-${bookName}.csv`,
  );
  return pending.length;
}

/** 词库顶部当前计划卡 */
function PlanCard() {
  const { state, prefs, setPrefs, bookId, cardMap, push, startLearn, notify } = useApp();
  const invalidate = useInvalidate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [confirmNewbook, setConfirmNewbook] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const meta = bookMeta(state, bookId);
  const words = bookWords(bookId);
  const units = bookUnits(bookId);
  const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  const remaining = words.length - learned;
  const dailyNew = state.settings.dailyNew;
  const days = remaining > 0 ? Math.ceil(remaining / dailyNew) : 0;
  const newbookCount = ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook).length;
  const includeNewbook = prefs.includeNewbook !== false;
  const scope = prefs.learnScope?.bookId === bookId ? prefs.learnScope.units : null;
  const pending = pendingWordsOf(words);
  const menuItem = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--surface-alt)]";

  return (
    <div className="rounded-3xl bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex gap-4">
        <button type="button" aria-label={`查看《${meta.name}》单词表`}
          onClick={() => push({ kind: "book", bookId })} className="shrink-0 transition active:scale-[0.98]">
          <BookCover meta={meta} size="lg" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-medium">{meta.name}</div>
              <div className="jp mt-0.5 truncate text-sm text-[var(--dim)]">{meta.jp}</div>
            </div>
            <div className="relative shrink-0">
              <button type="button" aria-label="当前计划更多操作" aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                <MoreHorizontal size={20} strokeWidth={1.5} />
              </button>
              {menuOpen && (
                <>
                  <button type="button" aria-label="关闭菜单" className="fixed inset-0 z-20 cursor-default"
                    onClick={() => setMenuOpen(false)} />
                  <div className="fade-in absolute right-0 top-10 z-30 w-52 rounded-2xl bg-[var(--surface)] p-1.5 shadow-xl ring-1 ring-black/5">
                    <button type="button" className={menuItem}
                      onClick={() => { setMenuOpen(false); setScopeOpen(true); }}>
                      <ListChecks size={16} strokeWidth={1.5} />选择学习范围
                    </button>
                    <button type="button" className={menuItem}
                      onClick={() => { setMenuOpen(false); push({ kind: "book", bookId }); }}>
                      <BookOpen size={16} strokeWidth={1.5} />查看词书单词表
                    </button>
                    <button type="button" className={menuItem}
                      onClick={() => { setMenuOpen(false); push({ kind: "export", words, title: meta.name }); }}>
                      <FileDown size={16} strokeWidth={1.5} />导出词表
                    </button>
                    {meta.customId !== undefined && (
                      <button type="button" className={menuItem}
                        onClick={() => { setMenuOpen(false); push({ kind: "manageCustom", bookId: meta.customId as number }); }}>
                        <Pencil size={16} strokeWidth={1.5} />管理词书（建单元/改词）
                      </button>
                    )}
                    <div className="mx-3 my-1 border-t border-[var(--border)]" aria-hidden />
                    <button type="button" className={menuItem}
                      onClick={() => { setMenuOpen(false); setConfirmReset(true); }}>
                      <RotateCcw size={16} strokeWidth={1.5} />重学词书
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          <button type="button" role="checkbox" aria-checked={includeNewbook}
            aria-label={`生词本 ${newbookCount} 个词加入学习和复习队列`}
            onClick={() => {
              if (includeNewbook) setConfirmNewbook(true);
              else { setPrefs({ ...prefs, includeNewbook: true }); notify("生词本的词已加入学习/复习队列"); }
            }}
            className="mt-3 flex items-center gap-2 text-left">
            <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md transition"
              style={includeNewbook
                ? { background: ORANGE, color: "#fff" }
                : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
              <Check size={14} strokeWidth={2.5} />
            </span>
            <span className="text-[15px]">生词本 <span className="tabular-nums text-[var(--dim)]">{newbookCount}</span></span>
          </button>
        </div>
      </div>

      <div className="mt-5">
        <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--border)]"
          role="progressbar" aria-label={`已学习 ${learned} / ${words.length} 词`}
          aria-valuenow={words.length ? Math.round((learned / words.length) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full transition-all"
            style={{ width: `${words.length ? (learned / words.length) * 100 : 0}%`, background: ORANGE }} />
        </div>
        <div className="mt-2 flex items-baseline text-sm text-[var(--dim)]">
          <span>已学习 <b className="text-[var(--text)]">{learned}</b></span>
          <span className="ml-auto">总词数 {words.length}</span>
        </div>
      </div>

      {scope && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-2.5 text-[13px]">
          <span className="min-w-0 flex-1 truncate">
            学习范围：已选 {scope.length} 个{bookId === "minna1" ? "课次" : "单元"}（共 {units.length} 个）
          </span>
          <button type="button" className="shrink-0 font-medium" style={{ color: ORANGE }}
            onClick={() => { setPrefs({ ...prefs, learnScope: null }); notify("已取消学习范围限定"); }}>
            清除
          </button>
        </div>
      )}

      {pending.length > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[13px]"
          style={{ background: "rgba(242,122,26,0.08)" }}>
          <span className="min-w-0 flex-1">
            {pending.length} 个词的中文释义音频待生成（读音先拼读）
          </span>
          <button type="button" className="shrink-0 font-medium" style={{ color: ORANGE }}
            onClick={() => notify(`已导出 ${downloadPendingList(meta.name, words)} 个待生成词，发给 Theodore 批量生成`)}
            aria-label="导出待生成音频词表">
            导出待生成词表
          </button>
        </div>
      )}

      <div className="mt-4 flex items-center gap-3 border-t border-[var(--border)] pt-4">
        <button type="button" onClick={() => startLearn(undefined, { free: true })}
          className="min-w-0 flex-1 text-left" aria-label="每日自由学，不受每日计划限制学一组">
          <span className="block text-[15px] font-medium">每日自由学</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">
            每日新词 {dailyNew} 个{remaining > 0 ? ` · 预计 ${days} 天学完` : " · 已学完"}
          </span>
        </button>
        <button type="button" onClick={() => setPlanOpen(true)}
          className="shrink-0 rounded-full px-5 py-2.5 text-[15px] font-medium text-white transition active:scale-95"
          style={{ background: ORANGE }}>
          制定计划
        </button>
      </div>

      {planOpen && (
        <PlanSheet current={dailyNew} remaining={remaining} onClose={() => setPlanOpen(false)}
          onConfirm={async (n) => {
            try {
              await api.updateSettings({ dailyNew: n });
              invalidate();
              setPlanOpen(false);
              notify(`每日新词设为 ${n} 个，首页 Learn 同步为 ${n}`);
            } catch { notify("保存失败，请重试"); }
          }} />
      )}
      {scopeOpen && (
        <ScopeSheet bookName={meta.name} units={units}
          wordsOfUnit={(u) => words.filter((w) => w.unit === u).length}
          initial={scope} onClose={() => setScopeOpen(false)}
          onConfirm={(sel) => {
            setPrefs({ ...prefs, learnScope: sel ? { bookId, units: sel } : null });
            setScopeOpen(false);
            notify(sel ? `学习范围已限定为 ${sel.length} 个${bookId === "minna1" ? "课次" : "单元"}` : "学习范围：全部");
          }} />
      )}
      {confirmNewbook && (
        <ConfirmSheet title="确定不再学习生词本的单词吗"
          body={`取消勾选后，生词本里的 ${newbookCount} 个词将不再进入 Learn / Review 队列。生词本本身保留，随时可以重新勾选。`}
          confirmLabel="不再学习"
          onClose={() => setConfirmNewbook(false)}
          onConfirm={() => {
            setPrefs({ ...prefs, includeNewbook: false });
            setConfirmNewbook(false);
            notify("已取消，生词本的词不再进学习队列");
          }} />
      )}
      {confirmReset && (
        <ConfirmSheet title={`重学《${meta.name}》？`} danger
          body={`这本词书 ${words.length} 个词的学习进度（等级、到期日、标熟、生词本标记）会被清掉，从头再学。笔记和收藏保留。这个操作不能撤销。`}
          confirmLabel="重学词书"
          onClose={() => setConfirmReset(false)}
          onConfirm={async () => {
            try {
              const res = await api.resetBookProgress({ wordIds: words.map((w) => w.id) });
              invalidate();
              setConfirmReset(false);
              notify(`已重置 ${res.cleared} 个词的进度，从头再学`);
            } catch { notify("重置失败，请重试"); }
          }} />
      )}
    </div>
  );
}

function LibraryPage() {
  const { state, prefs, setPrefs, bookId, cardMap, push, notify, switchBook } = useApp();
  const [createBookOpen, setCreateBookOpen] = useState(false);
  const metas = bookMetas(state);
  // 全部词书板块可隐藏（学习偏好里重新打开）；默认只露两本，点「查看全部词书」
  // 单独跳转到词书列表页，不在当前页展开。正在学习的若不在前两本，挤进第二个位置保证看得见
  const showAllBooks = prefs.showAllBooks !== false;
  const currentMeta = metas.find((m) => m.id === bookId);
  const headMetas = metas.slice(0, 2);
  const collapsedMetas = !currentMeta || headMetas.some((m) => m.id === currentMeta.id)
    ? headMetas
    : [...metas.slice(0, 1), currentMeta];
  const newbook = ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook);
  const favs = ALL_WORDS.filter((w) => cardMap.get(w.id)?.favorite);
  const wrongCount = (id: string) => (cardMap.get(id)?.answerWrong ?? 0) + (cardMap.get(id)?.spellWrong ?? 0);
  const wrong = ALL_WORDS.filter((w) => isInWrongBook(cardMap.get(w.id)))
    .sort((a, b) => wrongCount(b.id) - wrongCount(a.id));
  const renderBookCard = (meta: BookMeta) => {
    const words = bookWords(meta.id);
    const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
    const current = meta.id === bookId;
    const pending = pendingWordsOf(words).length;
    return (
    <div key={meta.id} className="rounded-3xl bg-[var(--surface)] px-5 py-4 shadow-[0_0_0_1px_var(--border)]">
      <div className="flex gap-4">
        <button type="button" onClick={() => push({ kind: "book", bookId: meta.id })}
          aria-label={`查看《${meta.name}》`} className="shrink-0 transition active:scale-[0.98]">
          <BookCover meta={meta} />
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => push({ kind: "book", bookId: meta.id })}
            className="w-full text-left">
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-[17px] font-medium">{meta.name}</span>
              {current && (
                <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium text-white"
                  style={{ background: ORANGE }}>正在学习</span>
              )}
            </span>
            <span className="jp mt-0.5 block truncate text-sm text-[var(--dim)]">{meta.jp}</span>
            <span className="mt-1 block truncate text-sm text-[var(--dim)]">{meta.desc}</span>
            <span className="mt-2.5 flex items-baseline text-sm text-[var(--dim)]">
              <span>共 {words.length} 词 · 已学 {learned}</span>
              {pending > 0 && <span className="ml-2" style={{ color: ORANGE }}>{pending} 词音频待生成</span>}
              <span className="ml-auto">{words.length ? Math.round((learned / words.length) * 100) : 0}%</span>
            </span>
          </button>
          <div className="mt-2 h-[4px] w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
            <div className="h-full rounded-full" style={{
              width: `${words.length ? (learned / words.length) * 100 : 0}%`, background: ORANGE,
            }} />
          </div>
          <div className="mt-3 flex gap-2">
            {!current && (
              <button type="button"
                onClick={() => switchBook(meta.id)}
                className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm text-[var(--dim)]">
                设为在学词书
              </button>
            )}
            {meta.customId !== undefined && (
              <button type="button"
                onClick={() => push({ kind: "manageCustom", bookId: meta.customId as number })}
                className="flex items-center gap-1 rounded-full border border-[var(--border)] px-4 py-1.5 text-sm text-[var(--dim)]">
                <Pencil size={13} strokeWidth={1.5} />管理
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
    );
  };
  return (
    <div className="fade-in pb-10">
      <div className="flex items-center pt-4"><h1 className="flex-1 text-2xl font-medium">词库</h1><ManualButton manual={MANUALS.library} /></div>

      <button type="button" onClick={() => push({ kind: "search" })}
        className="mt-5 flex w-full items-center gap-2.5 rounded-2xl bg-[var(--surface)] px-4 py-3.5 text-left text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]">
        <Search size={17} strokeWidth={1.5} />
        查单词：汉字 / 假名 / 罗马音 / 中文意思
        <ChevronRight size={16} strokeWidth={1.5} className="ml-auto shrink-0" />
      </button>

      <div className="mt-6 flex items-center">
        <h2 className="text-base font-medium">计划</h2>
        <button type="button" onClick={() => push({ kind: "switchBook" })}
          className="ml-auto rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          换本词书
        </button>
      </div>
      <div className="mt-3">
        <PlanCard />
      </div>

      {showAllBooks && (
        <>
          <div className="mt-8 flex items-center">
            <h2 className="text-base font-medium">全部词书</h2>
            <button type="button" aria-label="隐藏全部词书板块"
              onClick={() => {
                setPrefs({ ...prefs, showAllBooks: false });
                notify("已隐藏全部词书板块，在学习偏好里可重新显示");
              }}
              className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] transition hover:bg-[var(--surface-alt)] active:scale-95">
              <EyeOff size={17} strokeWidth={1.5} />
            </button>
            <button type="button" onClick={() => push({ kind: "importBook" })}
              className="ml-auto flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
              style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
              <Plus size={15} strokeWidth={2} />自制词书
            </button>
          </div>
          <div className="mt-3">
            <div className="space-y-3">
              {collapsedMetas.map(renderBookCard)}
            </div>
            {metas.length > collapsedMetas.length && (
              <button type="button" onClick={() => push({ kind: "allBooks" })}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 text-sm font-medium transition active:scale-[0.99]"
                style={{ color: ORANGE }}>
                查看全部词书（共 {metas.length} 本）
                <ChevronRight size={16} strokeWidth={2} />
              </button>
            )}
          </div>
        </>
      )}

      <h2 className="mt-8 text-base font-medium">单词本</h2>
      <div className="divide-y divide-[var(--border)]">
        <RowLink icon={<Bookmark size={19} strokeWidth={1.5} />} label="生词本" sub={`${newbook.length} 词`}
          onClick={() => push({ kind: "list", words: newbook, title: "生词本" })} />
        <RowLink icon={<Star size={19} strokeWidth={1.5} />} label="收藏" sub={`${favs.length} 词`}
          onClick={() => push({ kind: "list", words: favs, title: "收藏" })} />
        <RowLink icon={<X size={19} strokeWidth={1.5} />} label="错词本" sub={`${wrong.length} 词`}
          onClick={() => push({ kind: "list", words: wrong, title: "错词本" })} />
        {state.wordbooks.map((b) => (
          <RowLink key={b.id} icon={<BookOpen size={19} strokeWidth={1.5} />} label={b.name} sub={`${b.wordIds.length} 词`}
            onClick={() => push({
              kind: "list", title: b.name, customBookId: b.id,
              words: b.wordIds.map((id) => wordById.get(id)).filter((w): w is VWord => !!w),
            })} />
        ))}
        <RowLink icon={<Plus size={19} strokeWidth={1.5} />} label="新建单词本"
          onClick={() => setCreateBookOpen(true)} />
      </div>
      {createBookOpen && (
        <CreateWordbookSheet onClose={() => setCreateBookOpen(false)}
          onCreated={(id, name) => {
            setCreateBookOpen(false);
            push({ kind: "list", title: name, customBookId: id, words: [] });
          }} />
      )}
    </div>
  );
}

/** 换本词书 / 全部词书：搜索 + 全部/学过/单词本/自制页签。
 *  switch 点一本切换当前词书并返回；all（词库「查看全部词书」单独跳转进来）
 *  点一本看单词表，「设为在学」切换计划，返回回到词库。 */
function SwitchBookScreen({ variant = "switch" }: { variant?: "switch" | "all" }) {
  const isAll = variant === "all";
  const { state, bookId, cardMap, push, pop, switchBook } = useApp();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"all" | "learned" | "wordbooks" | "custom">("all");
  const [createBookOpen, setCreateBookOpen] = useState(false);
  const metas = bookMetas(state).filter((meta) => {
    if (q.trim() && !meta.name.includes(q.trim()) && !meta.jp.includes(q.trim())) return false;
    if (tab === "custom") return meta.customId !== undefined;
    if (tab === "learned") {
      if (meta.id === bookId) return true;
      return bookWords(meta.id).some((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered);
    }
    return true;
  });
  const newbook = ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook);
  const favs = ALL_WORDS.filter((w) => cardMap.get(w.id)?.favorite);
  const wrong = ALL_WORDS.filter((w) => isInWrongBook(cardMap.get(w.id)));
  const tabs: { id: typeof tab; label: string }[] = [
    { id: "all", label: "全部" }, { id: "learned", label: "学过" },
    { id: "wordbooks", label: "单词本" }, { id: "custom", label: "自制" },
  ];
  const switchTo = (meta: BookMeta) => {
    if (meta.id === bookId) { if (!isAll) pop(); return; }
    // 有配套课程时会先弹窗问是否同步课程，确认后才切换并返回
    switchBook(meta.id, isAll ? undefined : pop);
  };
  return (
    <div className="fade-in">
      <BackBar title={isAll ? "全部词书" : "换本词书"} manual={isAll ? MANUALS.allBooks : MANUALS.switchBook} />
      <div className="flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-1 shadow-[0_0_0_1px_var(--border)]">
        <Search size={17} strokeWidth={1.5} className="text-[var(--dim)]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜索词书" placeholder="搜索词书"
          className="h-10 w-full bg-transparent text-sm outline-none" />
        {q && (
          <button type="button" aria-label="清除搜索" onClick={() => setQ("")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)]">
            <X size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
      <div className="mt-4 flex rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="词书分类">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-full py-2 text-sm transition ${
              tab === t.id ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
            }`}
            style={tab === t.id ? { color: ORANGE } : undefined}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "wordbooks" ? (
        <div className="pb-32">
          <div className="divide-y divide-[var(--border)]">
            <RowLink icon={<Bookmark size={19} strokeWidth={1.5} />} label="生词本" sub={`${newbook.length} 词`}
              onClick={() => push({ kind: "list", words: newbook, title: "生词本" })} />
            <RowLink icon={<Star size={19} strokeWidth={1.5} />} label="收藏" sub={`${favs.length} 词`}
              onClick={() => push({ kind: "list", words: favs, title: "收藏" })} />
            <RowLink icon={<X size={19} strokeWidth={1.5} />} label="错词本" sub={`${wrong.length} 词`}
              onClick={() => push({ kind: "list", words: wrong, title: "错词本" })} />
            {state.wordbooks.map((b) => (
              <RowLink key={b.id} icon={<BookOpen size={19} strokeWidth={1.5} />} label={b.name} sub={`${b.wordIds.length} 词`}
                onClick={() => push({
                  kind: "list", title: b.name, customBookId: b.id,
                  words: b.wordIds.map((id) => wordById.get(id)).filter((w): w is VWord => !!w),
                })} />
            ))}
            <RowLink icon={<Plus size={19} strokeWidth={1.5} />} label="新建单词本"
              onClick={() => setCreateBookOpen(true)} />
          </div>
          {createBookOpen && (
            <CreateWordbookSheet onClose={() => setCreateBookOpen(false)}
              onCreated={(id, name) => {
                setCreateBookOpen(false);
                push({ kind: "list", title: name, customBookId: id, words: [] });
              }} />
          )}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] pb-32 pt-1">
          {metas.map((meta) => {
            const words = bookWords(meta.id);
            const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
            const current = meta.id === bookId;
            return (
              <div key={meta.id} className="flex items-center gap-3.5 py-3.5">
                <button type="button"
                  onClick={() => (isAll ? push({ kind: "book", bookId: meta.id }) : switchTo(meta))}
                  aria-label={isAll
                    ? `查看《${meta.name}》单词表${current ? "（正在学习）" : ""}`
                    : current ? `《${meta.name}》正在学习` : `切换到《${meta.name}》`}
                  className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                  <BookCover meta={meta} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-medium">{meta.name}</span>
                    <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                      {words.length} 词{learned > 0 ? ` · 已学 ${learned}` : ""} · {meta.jp}
                    </span>
                  </span>
                  {current ? (
                    <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-white"
                      style={{ background: ORANGE }}>正在学习</span>
                  ) : !isAll ? (
                    <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
                  ) : null}
                </button>
                {isAll && !current && (
                  <button type="button" onClick={() => switchTo(meta)}
                    aria-label={`设《${meta.name}》为在学词书`}
                    className="shrink-0 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm text-[var(--dim)] transition active:scale-95">
                    设为在学
                  </button>
                )}
                {meta.customId !== undefined && (
                  <button type="button" aria-label={`管理《${meta.name}》`}
                    onClick={() => push({ kind: "manageCustom", bookId: meta.customId as number })}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                    <Pencil size={16} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            );
          })}
          {metas.length === 0 && (
            <p className="py-16 text-center text-sm leading-relaxed text-[var(--dim)]">
              {tab === "custom"
                ? "还没有自制词书。点下面「自制词书」导入 Word / PDF / CSV / TXT / Excel。"
                : tab === "learned"
                  ? "还没有学过的词书，先从全部里选一本开始吧。"
                  : "没有匹配的词书。"}
            </p>
          )}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-5 py-3.5">
          <span className="min-w-0 flex-1 text-sm text-[var(--dim)]">没有找到想要学的词书？</span>
          <button type="button" onClick={() => push({ kind: "importBook" })}
            className="shrink-0 rounded-full px-5 py-2.5 text-[15px] font-medium text-white transition active:scale-95"
            style={{ background: ORANGE }}>
            自制词书
          </button>
        </div>
      </div>
    </div>
  );
}

/** 导入行与内置词库的复用判定：同词同读音且释义/例句未改动才复用四段音频 */
function reuseOf(row: ImportRow): { reuseId: string | null; label: string; tone: "reuse" | "pending" } {
  const match = row.word.trim() ? matchBuiltin(row.word, row.reading) : undefined;
  if (!match) return { reuseId: null, label: "新词 · 释义音频待生成", tone: "pending" };
  const zhSame = !row.zh.trim() || row.zh.trim() === match.zh;
  const exSame = !row.exJp.trim() || row.exJp.trim() === match.exJp;
  if (zhSame && exSame) return { reuseId: match.id, label: "已匹配现有词库 · 复用释义与音频", tone: "reuse" };
  return { reuseId: null, label: "词库已有同词，但释义/例句不同 · 音频待生成", tone: "pending" };
}
function finalizeRow(row: ImportRow): ImportRow & { reuseId: string | null; origin: string } {
  const { reuseId } = reuseOf(row);
  const match = reuseId ? wordById.get(reuseId) : undefined;
  return {
    word: row.word.trim(),
    reading: row.reading.trim() || match?.reading || "",
    zh: row.zh.trim() || match?.zh || "",
    pos: row.pos.trim() || match?.pos || "",
    exJp: row.exJp.trim() || match?.exJp || "",
    exZh: row.exZh.trim() || match?.exZh || "",
    unit: displayUnit(row.unit),
    reuseId,
    // 词源没填过（undefined）才自动补：复用词的词源，或按词形查外来语词源表；
    // 用户填了（含清空）就按填的来
    origin: row.origin === undefined
      ? (match?.origin || loanwordOriginOf(row.word) || "")
      : row.origin.trim(),
  };
}

const fieldCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]";

/** 一本自制词书的全部单元（含空单元）：创建顺序在前，词上出现但名单里没有的补在后面，未分组最后 */
function customUnitNames(state: State, bookId: number): string[] {
  const saved = state.customUnits[String(bookId)] ?? [];
  const book = state.customBooks.find((b) => b.id === bookId);
  const fromWords = [...new Set((book?.words ?? []).map((w) => displayUnit(w.unit)))];
  const names = [...saved];
  for (const u of fromWords) {
    if (u !== UNGROUPED && !names.includes(u)) names.push(u);
  }
  return names;
}

/**
 * 编辑自制词弹层：背词页「…」菜单 / 沉浸刷词 / 词书列表 / 查词详情共用。
 * 改单词、读音、释义、词性、所属单元，保存后立刻生效，学习进度不动。
 */
function EditCustomWordSheet({ w, onClose, onSaved }: {
  w: VWord;
  onClose: () => void;
  onSaved?: (updated: VWord) => void;
}) {
  const { state, notify } = useApp();
  const invalidate = useInvalidate();
  const bookId = w.customBookId ?? 0;
  const row = state.customBooks.find((b) => b.id === bookId)?.words.find((r) => r.id === w.id);
  const [draft, setDraft] = useState<ImportRow>(() => row
    ? { word: row.word, reading: row.reading, zh: row.zh, pos: row.pos, exJp: row.exJp, exZh: row.exZh, unit: displayUnit(row.unit), origin: row.origin || w.origin || "" }
    : { word: w.word, reading: w.reading, zh: w.zh, pos: w.pos, exJp: w.exJp, exZh: w.exZh, unit: w.unit, origin: w.origin || "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unitOptions = [...customUnitNames(state, bookId), UNGROUPED];
  const save = async () => {
    if (!draft.word.trim()) { setError("单词不能为空，先填上单词再保存"); return; }
    setSaving(true);
    setError(null);
    try {
      const fin = finalizeRow(draft);
      await api.saveCustomWord({ bookId, id: w.id, ...fin });
      invalidate();
      const reuse = fin.reuseId ? wordById.get(fin.reuseId) : undefined;
      onSaved?.({
        ...w,
        word: fin.word,
        reading: fin.reading || fin.word,
        romaji: toRomaji(fin.reading),
        zh: fin.zh,
        pos: fin.pos || "名词",
        unit: displayUnit(fin.unit),
        exJp: fin.exJp,
        exZh: fin.exZh,
        extraExamples: reuse ? reuse.extraExamples : [],
        collocation: reuse?.collocation,
        collocationZh: reuse?.collocationZh,
        audioId: reuse?.id,
        pendingAudio: !reuse || !!reuse.pendingAudio,
        accent: reuse?.accent ?? matchBuiltin(fin.word, fin.reading)?.accent,
        jpDef: reuse?.jpDef,
        origin: fin.origin || loanwordOriginOf(fin.word),
      });
      notify("已保存，改动立刻生效");
      onClose();
    } catch {
      setError("保存失败，请检查网络后重试");
    } finally {
      setSaving(false);
    }
  };
  return (
    <BottomSheet title="编辑这个词" onClose={onClose}>
      <div className="pt-4">
        <WordFieldsEditor value={draft} index={0} unitOptions={unitOptions}
          onChange={(r) => { setDraft(r); setError(null); }} />
      </div>
      {error && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--bad)" }}>{error}</p>}
      <div className="flex gap-2.5 pb-7 pt-4">
        <button type="button" onClick={onClose}
          className="flex-1 rounded-full border border-[var(--border)] py-3 text-base text-[var(--dim)]">
          取消
        </button>
        <button type="button" disabled={saving} onClick={() => void save()}
          className="flex-1 rounded-full py-3 text-base font-medium text-white disabled:opacity-35"
          style={{ background: ORANGE }}>
          {saving ? "保存中…" : "保存修改"}
        </button>
      </div>
    </BottomSheet>
  );
}

/** 导入预览的问题行判定：缺日文单词，或有单词但缺假名读音/中文释义。
 *  警告计数、只看问题行筛选、字段红框都以此为准，逐行补好后实时减少。 */
type ProblemKind = "word" | "reading" | "zh";
const PROBLEM_LABEL: Record<ProblemKind, string> = {
  word: "缺日文单词",
  reading: "缺假名读音",
  zh: "缺中文释义",
};
function problemsOf(row: ImportRow): ProblemKind[] {
  if (!row.word.trim()) return ["word"];
  const problems: ProblemKind[] = [];
  if (!row.reading.trim()) problems.push("reading");
  if (!row.zh.trim()) problems.push("zh");
  return problems;
}

/** 带小标签的输入框：标签写清这个框填什么，问题字段另加「待补」标记 */
function LabeledField({ label, tag, bad, children }: {
  label: string; tag?: string; bad?: boolean; children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center gap-1.5 text-xs text-[var(--dim)]">
        {label}
        {tag && <span className="text-[11px]">{tag}</span>}
        {bad && (
          <span className="rounded-full px-1.5 py-px text-[11px] font-medium"
            style={{ background: "rgba(176,72,58,0.12)", color: "var(--bad)" }}>
            待补
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

function WordFieldsEditor({ value, onChange, index, unitOptions }: {
  value: ImportRow; onChange: (r: ImportRow) => void; index: number;
  /** 已有单元名：所属单元框可从里面选，也可直接打新名字 */
  unitOptions?: string[];
}) {
  const set = (key: keyof ImportRow) => (e: { target: { value: string } }) =>
    onChange({ ...value, [key]: e.target.value });
  const reuse = reuseOf(value);
  const problems = problemsOf(value);
  // 例句是选填：没例句时默认折叠成一个「添加例句」按钮，不占地方也不吓人
  const [showEx, setShowEx] = useState(() => !!(value.exJp.trim() || value.exZh.trim()));
  const badStyle = { borderColor: "var(--bad)", boxShadow: "0 0 0 1px var(--bad)" } as const;
  const styleOf = (kind: ProblemKind) => (problems.includes(kind) ? badStyle : undefined);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <LabeledField label="日文单词" tag="必填" bad={problems.includes("word")}>
          <input {...FIELDS.saveCustomWord.word} value={value.word} onChange={set("word")} aria-label={`第 ${index + 1} 个单词`}
            aria-invalid={problems.includes("word")} style={styleOf("word")}
            placeholder="如 友達" className={`${fieldCls} jp font-medium`} />
        </LabeledField>
        <LabeledField label="假名读音" tag="建议填" bad={problems.includes("reading")}>
          <input {...FIELDS.saveCustomWord.reading} value={value.reading} onChange={set("reading")} aria-label={`第 ${index + 1} 个词的假名读音`}
            aria-invalid={problems.includes("reading")} style={styleOf("reading")}
            placeholder="如 ともだち" className={`${fieldCls} jp`} />
        </LabeledField>
      </div>
      <div className="mt-2.5">
        <LabeledField label="中文释义" tag="建议填" bad={problems.includes("zh")}>
          <input {...FIELDS.saveCustomWord.zh} value={value.zh} onChange={set("zh")} aria-label={`第 ${index + 1} 个词的中文释义`}
            aria-invalid={problems.includes("zh")} style={styleOf("zh")}
            placeholder="如 朋友" className={fieldCls} />
        </LabeledField>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <LabeledField label="词性（选填）">
          <input {...FIELDS.saveCustomWord.pos} value={value.pos} onChange={set("pos")} aria-label={`第 ${index + 1} 个词的词性`}
            placeholder="如 名词" className={fieldCls} />
        </LabeledField>
        <LabeledField label="所属单元/课次（选填）">
          <input {...FIELDS.saveCustomWord.unit} value={value.unit} onChange={set("unit")} aria-label={`第 ${index + 1} 个词的单元`}
            placeholder="如 第1课" className={fieldCls}
            list={unitOptions?.length ? `unit-options-${index}` : undefined} />
          {!!unitOptions?.length && (
            <datalist id={`unit-options-${index}`}>
              {unitOptions.map((u) => <option key={u} value={u} />)}
            </datalist>
          )}
        </LabeledField>
      </div>
      {/[ァ-ヶー]/.test(value.word) || (value.origin ?? "").trim() ? (
        <div className="mt-2.5">
          <LabeledField label="词源">
            <input {...FIELDS.saveCustomWord.origin}
              value={value.origin ?? loanwordOriginOf(value.word) ?? ""}
              onChange={set("origin")} aria-label={`第 ${index + 1} 个词的词源`}
              placeholder="如 engine；非英语可写「葡 pão」" className={fieldCls} />
          </LabeledField>
        </div>
      ) : null}
      {showEx ? (
        <>
          <div className="mt-2.5">
            <LabeledField label="例句（选填）">
              <input {...FIELDS.saveCustomWord.exJp} value={value.exJp} onChange={set("exJp")} aria-label={`第 ${index + 1} 个词的日语例句`}
                placeholder="日文例句，如 友達と映画を見ます。" className={`${fieldCls} jp`} />
            </LabeledField>
          </div>
          <div className="mt-2.5">
            <LabeledField label="例句译文（选填）">
              <input {...FIELDS.saveCustomWord.exZh} value={value.exZh} onChange={set("exZh")} aria-label={`第 ${index + 1} 个词的例句译文`}
                placeholder="例句的中文翻译，如 和朋友看电影。" className={fieldCls} />
            </LabeledField>
          </div>
          {!value.exJp.trim() && !value.exZh.trim() && (
            <button type="button" aria-label={`收起第 ${index + 1} 个词的例句框`}
              onClick={() => setShowEx(false)}
              className="mt-1 px-1 text-xs text-[var(--dim)] underline underline-offset-2">
              收起例句
            </button>
          )}
        </>
      ) : (
        <button type="button" aria-label={`给第 ${index + 1} 个词添加例句（选填）`}
          onClick={() => setShowEx(true)}
          className="mt-2.5 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border)] py-2 text-sm text-[var(--dim)]">
          <Plus size={15} strokeWidth={1.8} />添加例句（选填，不填也可以）
        </button>
      )}
      {value.word.trim() && (
        <span className="mt-2.5 inline-block rounded-full px-2.5 py-1 text-xs"
          style={reuse.tone === "reuse"
            ? { background: "rgba(107,143,113,0.14)", color: "var(--good)" }
            : { background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          {reuse.label}
        </span>
      )}
    </div>
  );
}

/** 导入预览的一行卡片。memo 住：打字只重渲染正在编辑的那一行，
 *  其余行不跟着重绘，上千行预览滚动才不残影。边框代替阴影也是为滚动减负。 */
const ImportPreviewRow = memo(function ImportPreviewRow({ row, index, total, showFixed, onChange, onDelete }: {
  row: ImportRow & { key: number };
  index: number;
  total: number;
  showFixed: boolean;
  onChange: (key: number, r: ImportRow) => void;
  onDelete: (key: number) => void;
}) {
  const problems = problemsOf(row);
  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-xs tabular-nums text-[var(--dim)]">第 {index + 1} 行 / 共 {total} 行</span>
        {problems.map((kind) => (
          <span key={kind} className="rounded-full px-2 py-0.5 text-xs font-medium"
            style={{ background: "rgba(176,72,58,0.1)", color: "var(--bad)" }}>
            {PROBLEM_LABEL[kind]}
          </span>
        ))}
        {showFixed && problems.length === 0 && (
          <span className="flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium"
            style={{ background: "rgba(107,143,113,0.14)", color: "var(--good)" }}>
            <Check size={12} strokeWidth={2.5} />已补好
          </span>
        )}
        <button type="button" aria-label={`删除第 ${index + 1} 行`}
          onClick={() => onDelete(row.key)}
          className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
          <Trash2 size={16} strokeWidth={1.5} />
        </button>
      </div>
      <WordFieldsEditor value={row} index={index}
        onChange={(r) => onChange(row.key, r)} />
    </div>
  );
});

/** 解析/导入中断恢复标记（localStorage）：页面被刷新或被系统杀掉后，回来能明确知道上次没完成 */
const IMPORT_PARSE_MARKER = "jp-import-parse-pending";
const IMPORT_SAVE_MARKER = "jp-import-save-pending";
function readMarker(key: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch { return null; }
}
function writeMarker(key: string, value: Record<string, unknown> | null) {
  try {
    if (value) window.localStorage.setItem(key, JSON.stringify(value));
    else window.localStorage.removeItem(key);
  } catch { /* 存储不可用时静默，功能本身不受影响 */ }
}

/** 自制词书导入：选文件 → 逐页解析（进度/取消）→ 预览逐行编辑 → 命名 → 写入校验 → 跳到该词书 */
function ImportBookScreen() {
  const { state, replace, notify } = useApp();
  const qc = useQueryClient();
  const [rows, setRows] = useState<(ImportRow & { key: number })[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [bookName, setBookName] = useState("");
  const [setCurrent, setSetCurrent] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [ackReading, setAckReading] = useState(false);
  // 只看问题行筛选：点警告条时把当时的问题行 key 快照下来，
  // 逐行补好后行还留在眼前（标「已补好」），不会打第一个字就消失丢焦点
  const [filter, setFilter] = useState<{
    kind: ProblemKind | "all"; keys: Set<number>; label: string;
  } | null>(null);
  const [hadProblems, setHadProblems] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [recoveryBookId, setRecoveryBookId] = useState<number | null>(null);
  const keyRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const tokenRef = useRef<string>("");
  const withKeys = (list: ImportRow[]) => list.map((r) => ({ ...r, key: keyRef.current++ }));
  // 缺失诊断：绝大多数行没有日文单词（只有中文释义+词性）时不许一键导入；
  // 有单词但绝大多数没读音时强提醒并要求二次确认。逐行补上后比例下降会自动解除。
  const totalRows = rows?.length ?? 0;
  const missingWord = rows?.filter((r) => !r.word.trim()).length ?? 0;
  const wordRows = totalRows - missingWord;
  const missingReading = rows?.filter((r) => r.word.trim() && !r.reading.trim()).length ?? 0;
  const severeMissing = totalRows >= 10 && missingWord / totalRows >= 0.5;
  const readingMissing = !severeMissing && wordRows >= 10 && missingReading / wordRows >= 0.8;
  // 问题行清单（带原始行号）：警告条据此报位置，补好一行计数立刻少一个
  const problemRows = useMemo(
    () => (rows ?? [])
      .map((row, index) => ({ row, index, problems: problemsOf(row) }))
      .filter((x) => x.problems.length > 0),
    [rows],
  );
  const problemCount = problemRows.length;
  const reuseCount = useMemo(
    () => (rows ?? []).filter((r) => reuseOf(r).reuseId).length,
    [rows],
  );
  const updateRow = useCallback((key: number, r: ImportRow) => {
    setRows((prev) => (prev ? prev.map((x) => (x.key === key ? { ...r, key } : x)) : prev));
  }, []);
  const deleteRow = useCallback((key: number) => {
    setRows((prev) => (prev ? prev.filter((x) => x.key !== key) : prev));
  }, []);
  const scrollToList = () => {
    window.setTimeout(() => {
      listRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }, 60);
  };
  const applyFilter = (kind: ProblemKind | "all") => {
    const entries = kind === "all"
      ? problemRows
      : problemRows.filter((x) => x.problems.includes(kind));
    if (!entries.length) return;
    setFilter({
      kind,
      keys: new Set(entries.map((x) => x.row.key)),
      label: kind === "all" ? "全部问题行" : PROBLEM_LABEL[kind],
    });
    setPage(0);
    scrollToList();
  };
  const clearFilter = () => {
    setFilter(null);
    setPage(0);
  };

  // 上次解析/导入被页面刷新打断时，回来先说清楚结果，绝不装作完成
  useEffect(() => {
    const parseMark = readMarker(IMPORT_PARSE_MARKER);
    if (parseMark && typeof parseMark.fileName === "string") {
      setRecovery(
        `上次解析《${parseMark.fileName}》时页面被刷新或中断了，词书没有导入。`
        + "重新选择这个文件即可继续，解析会逐页显示进度，也可以随时取消。",
      );
      writeMarker(IMPORT_PARSE_MARKER, null);
      return;
    }
    const saveMark = readMarker(IMPORT_SAVE_MARKER);
    if (saveMark && typeof saveMark.name === "string") {
      const found = state.customBooks.find(
        (b) => b.name === saveMark.name && b.words.length === Number(saveMark.count),
      );
      if (found) {
        setRecovery(`上次导入的《${found.name}》其实已经写入成功（${found.words.length} 词），点下面就能打开它。`);
        setRecoveryBookId(found.id);
      } else {
        setRecovery(
          `上次导入《${saveMark.name}》时页面被刷新或中断了，词书里没有这本书，说明没有写入成功。`
          + "请重新选择文件导入一次。",
        );
      }
      writeMarker(IMPORT_SAVE_MARKER, null);
    }
    // 只在进入本页时检查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFile = async (file: File) => {
    lastFileRef.current = file;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setParsing(true);
    setError(null);
    setRecovery(null);
    setRecoveryBookId(null);
    setProgress({ phase: "正在打开文件…", page: 0, totalPages: 0, rowsFound: 0 });
    writeMarker(IMPORT_PARSE_MARKER, { fileName: file.name, startedAt: Date.now() });
    try {
      const result = await parseImportFile(file, {
        signal: ctrl.signal,
        onProgress: (p) => setProgress(p),
      });
      writeMarker(IMPORT_PARSE_MARKER, null);
      if (!result.rows.length) {
        setError("没识别出词条。换个文件试试，或检查格式：每行「单词 假名 释义」，例句另起一行。");
        return;
      }
      tokenRef.current = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `import-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setRows(withKeys(result.rows));
      setWarnings(result.warnings);
      setPage(0);
      setFilter(null);
      setHadProblems(result.rows.some((r) => problemsOf(r).length > 0));
      setAckReading(false);
      setBookName(file.name.replace(/\.[^.]+$/, "").slice(0, 60));
    } catch (e) {
      writeMarker(IMPORT_PARSE_MARKER, null);
      setError(e instanceof Error ? e.message : "这个文件解析失败，请换 Word / CSV / TXT 再试");
    } finally {
      setParsing(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const confirm = async () => {
    if (saving) return;
    if (severeMissing) {
      setError("这份文档绝大多数行没有日文单词，先换完整版文件，或逐行补上日文单词再导入。");
      return;
    }
    if (readingMissing && !ackReading) {
      setError("绝大多数词没识别出假名读音，请先勾选预览顶部的确认，再导入。");
      return;
    }
    const name = bookName.trim().slice(0, 60);
    if (!name) { setError("先给这本词书起个名字"); return; }
    const clean = (rows ?? []).filter((r) => r.word.trim());
    if (!clean.length) { setError("至少保留一个单词再导入"); return; }
    const tooLong = (rows ?? []).findIndex((r) => r.word.trim() && (
      r.word.trim().length > 60 || r.reading.trim().length > 60 || r.zh.trim().length > 200));
    if (tooLong >= 0) {
      setError(`第 ${tooLong + 1} 行内容太长（单词/读音最多 60 字、释义最多 200 字），改短或删掉这一行再导入。`);
      return;
    }
    if (!tokenRef.current) {
      tokenRef.current = `import-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    setSaving(true);
    setError(null);
    writeMarker(IMPORT_SAVE_MARKER, { name, count: clean.length, startedAt: Date.now() });
    try {
      const { id, count } = await api.createCustomBook({
        name,
        clientToken: tokenRef.current,
        words: clean.map((r) => finalizeRow(r)),
      });
      let currentNote = "";
      if (setCurrent) {
        try {
          await api.updateSettings({ bookId: `custom-${id}` });
          currentNote = "，并设为当前计划";
        } catch {
          currentNote = "（设为当前计划没成功，可以在词书页菜单里再设）";
        }
      }
      // 回读校验：词书真的在库里、词数对得上，才提示成功并跳转；
      // 同时把回读到的最新状态塞进缓存，跳过去立刻能看到词，不会先显示 0 词
      const fresh = await api.getState({});
      const written = fresh.customBooks.find((b) => b.id === id);
      if (!written || written.words.length !== count || count !== clean.length) {
        setError(
          `导入校验没通过：应写入 ${clean.length} 词，词书里实际 ${written?.words.length ?? 0} 词。`
          + "预览还保留着，可以直接再点一次确认导入重试（不会重复建书）。",
        );
        return;
      }
      writeMarker(IMPORT_SAVE_MARKER, null);
      qc.setQueryData(["state"], fresh);
      notify(`《${name}》已导入 ${count} 词${currentNote}`);
      replace({ kind: "book", bookId: `custom-${id}` });
    } catch (e) {
      // 写入失败停留在预览页明确报错，绝不刷新回首页装作完成
      setError(
        `${e instanceof Error ? e.message : "导入写入失败"}`
        + " 预览还保留着，检查网络后可以直接再点确认导入重试（不会重复建书）。",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!rows) {
    const pct = progress && progress.totalPages > 0
      ? Math.min(100, Math.round((progress.page / progress.totalPages) * 100))
      : null;
    return (
      <div className="fade-in pb-10">
        <BackBar title="自制词书" manual={MANUALS.import} />
        <div className="mt-4 flex flex-wrap gap-2" aria-label="支持的格式">
          {["Word（.docx）", "PDF（文字版）", "CSV / TXT", "Excel（.xlsx）"].map((t) => (
            <span key={t} className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm shadow-[0_0_0_1px_var(--border)]">
              <FileText size={15} strokeWidth={1.5} style={{ color: ORANGE }} />{t}
            </span>
          ))}
        </div>
        {recovery && (
          <div role="alert" className="mt-4 rounded-2xl px-4 py-3.5 text-sm leading-relaxed"
            style={{ background: "rgba(242,122,26,0.1)", color: "var(--text)" }}>
            <p>{recovery}</p>
            {recoveryBookId !== null && (
              <button type="button" aria-label="打开上次导入的词书"
                onClick={() => replace({ kind: "book", bookId: `custom-${recoveryBookId}` })}
                className="mt-2.5 rounded-full px-4 py-2 text-sm font-medium text-white"
                style={{ background: ORANGE }}>
                打开这本词书
              </button>
            )}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-2xl px-4 py-3.5 text-sm leading-relaxed"
            style={{ background: "rgba(176,72,58,0.08)", color: "var(--bad)" }}>
            <p>{error}</p>
            {lastFileRef.current && !parsing && (
              <button type="button" aria-label="重新解析这个文件"
                onClick={() => { if (lastFileRef.current) void onFile(lastFileRef.current); }}
                className="mt-2.5 rounded-full border border-current px-4 py-2 text-sm font-medium">
                重试解析这个文件
              </button>
            )}
          </div>
        )}
        {parsing && progress ? (
          <div className="mt-6 rounded-3xl bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]"
            role="status" aria-live="polite" aria-label="解析进度">
            <p className="text-[15px] font-medium">{progress.phase}</p>
            <p className="mt-1.5 text-sm tabular-nums text-[var(--dim)]">
              {progress.totalPages > 0
                ? `第 ${Math.min(progress.page + (progress.page >= progress.totalPages ? 0 : 1), progress.totalPages)} / ${progress.totalPages} 页 · 已识别 ${progress.rowsFound} 词`
                : "正在准备…"}
            </p>
            <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]"
              role="progressbar" aria-label="PDF 解析进度"
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
              <div className="h-full rounded-full transition-[width] duration-300"
                style={{ width: pct === null ? "18%" : `${pct}%`, background: ORANGE }} />
            </div>
            <button type="button" aria-label="取消解析"
              onClick={() => abortRef.current?.abort()}
              className="mt-4 w-full rounded-full border border-[var(--border)] py-3 text-[15px] font-medium active:scale-[0.99]">
              取消解析
            </button>
          </div>
        ) : (
          <>
            <label className="mt-6 flex cursor-pointer items-center justify-center gap-2 rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
              style={{ background: ORANGE }}>
              <Upload size={18} strokeWidth={1.8} />
              选择文件导入
              <input type="file" className="hidden" aria-label="选择要导入的词书文件"
                accept=".docx,.docm,.doc,.pdf,.csv,.txt,.tsv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/pdf,text/csv,text/plain"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void onFile(f);
                }} />
            </label>
            <button type="button"
              onClick={() => {
                tokenRef.current = "";
                setRows(withKeys([{ word: "", reading: "", zh: "", pos: "", exJp: "", exZh: "", unit: UNGROUPED }]));
                setBookName("我的词书");
                setWarnings([]);
                setPage(0);
                setFilter(null);
                setHadProblems(false);
                setAckReading(false);
                setError(null);
              }}
              className="mt-3 w-full rounded-full border border-[var(--border)] py-3.5 text-base">
              不导入文件，手动建一本
            </button>
          </>
        )}
      </div>
    );
  }

  // 预览分页：一次只渲染 20 行（行组件已 memo、边框代替阴影），
  // 避免上千行卡片同时挂载时快速滚动重叠/残影。筛选时只在问题行里分页，
  // 行号仍显示原始行号，方便对照原文件。
  const PAGE_SIZE = 20;
  const indexedRows = rows.map((row, index) => ({ row, index }));
  const visibleRows = filter
    ? indexedRows.filter((x) => filter.keys.has(x.row.key))
    : indexedRows;
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = visibleRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const gotoPage = (p: number) => {
    setPage(Math.min(Math.max(0, p), pageCount - 1));
    scrollToList();
  };
  // 解析时的静态提示只留去重/截断这类不用动手处理的；
  // 缺读音/缺释义改由下面实时计算的问题面板报位置，补好即减少
  const infoWarnings = warnings.filter((w) => !w.includes("没识别出"));
  // 单元识别情况：预览里直接说清分出了几个单元，没分出来也告诉用户导入后能划分
  const unitSummary = (() => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      if (!r.word.trim()) continue;
      const u = displayUnit(r.unit);
      counts.set(u, (counts.get(u) ?? 0) + 1);
    }
    const named = [...counts.entries()].filter(([u]) => u !== UNGROUPED);
    return { named, ungrouped: counts.get(UNGROUPED) ?? 0 };
  })();
  const describeEntries = (entries: typeof problemRows) => {
    const head = entries.slice(0, 3).map((e) => {
      const name = e.row.word.trim()
        ? `「${e.row.word.trim()}」`
        : e.row.zh.trim() ? `（${e.row.zh.trim()}）` : "";
      return `第 ${e.index + 1} 行${name}`;
    }).join("、");
    return entries.length > 3 ? `${head} 等 ${entries.length} 行` : head;
  };
  const pager = (where: string) => pageCount > 1 ? (
    <div className="mt-4 flex items-center justify-between gap-3">
      <button type="button" aria-label={`预览上一页（${where}）`} disabled={safePage === 0}
        onClick={() => gotoPage(safePage - 1)}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm disabled:opacity-35">
        上一页
      </button>
      <span className="text-sm tabular-nums text-[var(--dim)]">
        第 {safePage + 1} / {pageCount} 页 · 每页 {PAGE_SIZE} 行
      </span>
      <button type="button" aria-label={`预览下一页（${where}）`} disabled={safePage >= pageCount - 1}
        onClick={() => gotoPage(safePage + 1)}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm disabled:opacity-35">
        下一页
      </button>
    </div>
  ) : null;
  return (
    <div className="pb-36">
      <BackBar title="导入预览" manual={MANUALS.importPreview} />
      {severeMissing && (
        <div role="alert" className="mt-1 rounded-2xl px-4 py-3.5 text-sm leading-relaxed"
          style={{ background: "rgba(176,72,58,0.1)", color: "var(--text)" }}>
          <p className="font-medium" style={{ color: "var(--bad)" }}>
            这份文档看起来只有中文释义和词性，日文单词与读音缺失（{missingWord} / {totalRows} 行没有日文单词）。
          </p>
          <p className="mt-1.5">换完整版文件再导入，或在下面逐行补上日文单词；补到一半以上才能确认导入。</p>
          <button type="button" aria-label={`只看缺日文单词的 ${missingWord} 行`}
            onClick={() => applyFilter("word")}
            className="mt-2.5 rounded-full px-4 py-2 text-sm font-medium text-white"
            style={{ background: ORANGE }}>
            只看缺日文单词的 {missingWord} 行
          </button>
        </div>
      )}
      {readingMissing && (
        <div role="alert" className="mt-1 rounded-2xl px-4 py-3.5 text-sm leading-relaxed"
          style={{ background: "rgba(242,122,26,0.1)", color: "var(--text)" }}>
          <p className="font-medium">
            绝大多数词没识别出假名读音（{missingReading} / {wordRows} 个词），没读音就没法拼读发音。
          </p>
          <p className="mt-1.5">逐行补上读音，或勾选下面确认后导入。</p>
          <button type="button" aria-label={`只看缺假名读音的 ${missingReading} 行`}
            onClick={() => applyFilter("reading")}
            className="mt-2.5 rounded-full px-4 py-2 text-sm font-medium text-white"
            style={{ background: ORANGE }}>
            只看缺假名读音的 {missingReading} 行
          </button>
          <button type="button" role="checkbox" aria-checked={ackReading}
            aria-label="我确认读音缺失也要导入"
            onClick={() => setAckReading(!ackReading)}
            className="mt-2.5 flex items-center gap-2 text-sm font-medium">
            <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md transition"
              style={ackReading
                ? { background: ORANGE, color: "#fff" }
                : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent", background: "var(--surface)" }}>
              <Check size={14} strokeWidth={2.5} />
            </span>
            我确认读音缺失也要导入（之后逐行补）
          </button>
        </div>
      )}
      <label className="mt-4 block text-sm text-[var(--dim)]" htmlFor="import-book-name">词书名</label>
      <input {...FIELDS.createCustomBook.name} id="import-book-name" value={bookName}
        onChange={(e) => setBookName(e.target.value)}
        aria-label="词书名" placeholder="给这本词书起个名字"
        className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]" />
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        共 {rows.length} 行，其中 {wordRows} 行有日文单词（{reuseCount} 个复用现有音频，
        {wordRows - reuseCount} 个新词释义音频待生成）。
        {missingWord > 0 && !severeMissing ? `另有 ${missingWord} 行没有日文单词，确认导入时会跳过。` : ""}
      </p>
      {unitSummary.named.length > 0 ? (
        <p className="mt-2 rounded-2xl px-4 py-3 text-sm leading-relaxed"
          style={{ background: "rgba(107,143,113,0.12)", color: "var(--text)" }}>
          已按课次/单元分好 {unitSummary.named.length} 个单元：
          {unitSummary.named.slice(0, 6).map(([u, n]) => `${u}（${n} 词）`).join("、")}
          {unitSummary.named.length > 6 ? ` 等 ${unitSummary.named.length} 个` : ""}
          {unitSummary.ungrouped > 0 ? `；另有 ${unitSummary.ungrouped} 词未分组` : ""}。
        </p>
      ) : (
        <p className="mt-2 rounded-2xl px-4 py-3 text-sm leading-relaxed"
          style={{ background: "rgba(242,122,26,0.08)", color: "var(--text)" }}>
          没有分出课次/单元，词先放在「未分组」，导入后可在「管理词书」划分。
        </p>
      )}
      {infoWarnings.map((w) => (
        <p key={w} className="mt-2 rounded-2xl px-4 py-3 text-sm leading-relaxed"
          style={{ background: "rgba(242,122,26,0.08)", color: "var(--text)" }}>
          {w}{w.includes("重复") ? "，不用处理。" : ""}
        </p>
      ))}
      {problemCount > 0 ? (
        <div role="group" aria-label="需要补的行"
          className="mt-3 rounded-2xl border px-4 py-3.5"
          style={{ borderColor: "rgba(176,72,58,0.35)", background: "rgba(176,72,58,0.06)" }}>
          <p className="text-sm font-medium">
            有 {problemCount} 行需要补一下
          </p>
          {(Object.keys(PROBLEM_LABEL) as ProblemKind[]).map((kind) => {
            const entries = problemRows.filter((x) => x.problems.includes(kind));
            if (!entries.length) return null;
            const active = filter?.kind === kind;
            return (
              <button key={kind} type="button"
                aria-label={`只看${PROBLEM_LABEL[kind]}的 ${entries.length} 行`}
                aria-pressed={active}
                onClick={() => applyFilter(kind)}
                className="mt-2 flex w-full items-center gap-2 rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 text-left"
                style={{ borderColor: active ? ORANGE : "var(--border)" }}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {PROBLEM_LABEL[kind]}：{entries.length} {kind === "word" ? "行" : "个词"}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
                    {describeEntries(entries)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium" style={{ color: ORANGE }}>
                  {active ? "正在看" : "只看这些"}
                  <ChevronRight size={16} strokeWidth={2} />
                </span>
              </button>
            );
          })}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" aria-label={`看全部行（${rows.length} 行）`}
              aria-pressed={!filter}
              onClick={clearFilter}
              className="rounded-full border px-3.5 py-1.5 text-sm font-medium"
              style={!filter
                ? { background: ORANGE, borderColor: ORANGE, color: "#fff" }
                : { background: "var(--surface)", borderColor: "var(--border)" }}>
              全部行（{rows.length}）
            </button>
            <button type="button" aria-label={`只看问题行（${problemCount} 行）`}
              aria-pressed={filter?.kind === "all"}
              onClick={() => applyFilter("all")}
              className="rounded-full border px-3.5 py-1.5 text-sm font-medium"
              style={filter?.kind === "all"
                ? { background: ORANGE, borderColor: ORANGE, color: "#fff" }
                : { background: "var(--surface)", borderColor: "var(--border)" }}>
              只看问题行（{problemCount}）
            </button>
          </div>
        </div>
      ) : (hadProblems || filter) && (
        <div role="status"
          className="mt-3 flex items-center gap-2 rounded-2xl px-4 py-3.5 text-sm"
          style={{ background: "rgba(107,143,113,0.12)", color: "var(--text)" }}>
          <Check size={17} strokeWidth={2.2} className="shrink-0" style={{ color: "var(--good)" }} />
          <span className="flex-1">需要补的都补好了，可以确认导入了。</span>
          {filter && (
            <button type="button" aria-label="看全部行" onClick={clearFilter}
              className="shrink-0 font-medium" style={{ color: ORANGE }}>
              看全部行
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-2xl px-4 py-3.5 text-sm leading-relaxed"
          style={{ background: "rgba(176,72,58,0.08)", color: "var(--bad)" }}>{error}</p>
      )}
      {filter && (
        <div className="mt-4 flex items-center gap-2 text-sm">
          <span className="min-w-0 flex-1">
            正在只看：{filter.label}（{visibleRows.length} 行）
            {problemCount === 0 ? "，都补好了" : `，还剩 ${problemCount} 行要补`}
          </span>
          <button type="button" aria-label="退出只看问题行，看全部行" onClick={clearFilter}
            className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 font-medium">
            看全部行
          </button>
        </div>
      )}
      {pager("顶部")}
      <div ref={listRef} className="mt-4 scroll-mt-16 space-y-3">
        {pageRows.map(({ row, index }) => (
          <ImportPreviewRow key={row.key} row={row} index={index} total={rows.length}
            showFixed={!!filter} onChange={updateRow} onDelete={deleteRow} />
        ))}
        {visibleRows.length === 0 && (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center">
            <p className="text-sm text-[var(--dim)]">这一组行已经删完了。</p>
            <button type="button" aria-label="看全部行" onClick={clearFilter}
              className="mt-3 rounded-full px-4 py-2 text-sm font-medium text-white"
              style={{ background: ORANGE }}>
              看全部行
            </button>
          </div>
        )}
      </div>
      {pager("底部")}
      <button type="button"
        onClick={() => {
          const next = [...rows, ...withKeys([{ word: "", reading: "", zh: "", pos: "", exJp: "", exZh: "", unit: UNGROUPED }])];
          setFilter(null);
          setRows(next);
          setPage(Math.ceil(next.length / PAGE_SIZE) - 1);
          scrollToList();
        }}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--border)] py-3.5 text-[15px] text-[var(--dim)]">
        <Plus size={17} strokeWidth={1.8} />再加一个词
      </button>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto max-w-xl px-5 py-3.5">
          <button type="button" role="checkbox" aria-checked={setCurrent}
            aria-label="导入后设为当前计划"
            onClick={() => setSetCurrent(!setCurrent)}
            className="mb-3 flex items-center gap-2 text-sm">
            <span className="flex h-[22px] w-[22px] items-center justify-center rounded-md transition"
              style={setCurrent
                ? { background: ORANGE, color: "#fff" }
                : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
              <Check size={14} strokeWidth={2.5} />
            </span>
            导入后设为当前计划
          </button>
          <OrangeButton disabled={saving || severeMissing || (readingMissing && !ackReading)}
            onClick={() => void confirm()}>
            {saving ? "正在写入并校验词数…"
              : severeMissing ? "日文单词缺失，暂不能导入"
              : readingMissing && !ackReading ? "请先勾选顶部确认再导入"
              : `确认导入（${wordRows} 词）`}
          </OrangeButton>
        </div>
      </div>
    </div>
  );
}

/** 管理自制词书：改名、建单元/按序号划分/多选移动、增删改词、导出待生成、删除整本 */
function ManageCustomScreen({ bookId }: { bookId: number }) {
  const { state, bookId: currentBook, pop, notify } = useApp();
  const invalidate = useInvalidate();
  const book = state.customBooks.find((b) => b.id === bookId);
  const [name, setName] = useState(book?.name ?? "");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportRow | null>(null);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState(false);
  const [confirmDeleteWord, setConfirmDeleteWord] = useState<{ id: string; word: string } | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  // 单元管理
  const [newUnitName, setNewUnitName] = useState("");
  const [lessonCount, setLessonCount] = useState("");
  const [unitError, setUnitError] = useState<string | null>(null);
  const [renamingUnit, setRenamingUnit] = useState<{ from: string; value: string } | null>(null);
  const [confirmDeleteUnits, setConfirmDeleteUnits] = useState<{ units: string[]; wordCount: number } | null>(null);
  const [unitSelectMode, setUnitSelectMode] = useState(false);
  const [selectedUnits, setSelectedUnits] = useState<Set<string>>(new Set());
  // 导航页签：单元 / 单词，像词书列表页顶部的状态页签一样点着切换
  const [tab, setTab] = useState<"units" | "words">("units");
  // 按序号范围划分
  const [rangeFrom, setRangeFrom] = useState("1");
  const [rangeTo, setRangeTo] = useState("");
  const [rangeUnit, setRangeUnit] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  // 单词列表：输入单词定位跳转（query 出候选，点选跳到所在页）/
  // 只看匹配词的筛选（filterQuery）/ 按单元看 / 多选移动
  const [query, setQuery] = useState("");
  const [filterQuery, setFilterQuery] = useState("");
  const [located, setLocated] = useState<{ id: string; no: number; word: string; page: number } | null>(null);
  // 只有搜索跳转才滚到高亮行；点其它单词转移高亮时不滚动，免得页面跳动
  const locateScrollRef = useRef(false);
  const skipPageResetRef = useRef(false);
  const [unitFilter, setUnitFilter] = useState<string>("all");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [moveNewUnit, setMoveNewUnit] = useState("");
  // 单词分页：一页 100 个，换筛选/搜索回到第一页
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("");
  const [pageError, setPageError] = useState<string | null>(null);
  const wordsTopRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { setName(book?.name ?? ""); }, [book?.name]);
  useEffect(() => {
    // 按单词跳转时要自己定页码，跳过这次筛选变化引起的回第一页
    if (skipPageResetRef.current) { skipPageResetRef.current = false; return; }
    setPage(1); setPageInput(""); setPageError(null);
  }, [filterQuery, unitFilter]);
  // 跳转定位后滚动到那一行（页已切好、行已渲染再滚）
  useEffect(() => {
    if (!located || tab !== "words" || !locateScrollRef.current) return;
    locateScrollRef.current = false;
    const t = setTimeout(() => {
      document.getElementById(`manage-word-${located.id}`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 80);
    return () => clearTimeout(t);
  }, [located, tab]);

  if (!book) {
    return (
      <div className="fade-in">
        <BackBar title="管理词书" manual={MANUALS.manage} />
        <p className="py-20 text-center text-sm text-[var(--dim)]">这本自制词书不存在或已删除。</p>
      </div>
    );
  }
  const words = bookWords(`custom-${bookId}`);
  const pending = pendingWordsOf(words);
  const unitNames = customUnitNames(state, bookId);
  const unitCounts = new Map<string, number>();
  for (const row of book.words) {
    const u = displayUnit(row.unit);
    unitCounts.set(u, (unitCounts.get(u) ?? 0) + 1);
  }
  const ungroupedCount = unitCounts.get(UNGROUPED) ?? 0;
  const unitOptions = [...unitNames, UNGROUPED];
  const total = book.words.length;

  const startEdit = (row: ImportRow & { id: string | null }) => {
    setEditingId(row.id ?? "new");
    setDraft({
      word: row.word, reading: row.reading, zh: row.zh, pos: row.pos,
      exJp: row.exJp, exZh: row.exZh, unit: displayUnit(row.unit),
      origin: row.origin?.trim() || loanwordOriginOf(row.word) || "",
    });
    setDraftError(null);
  };
  const saveDraft = async () => {
    if (!draft || !draft.word.trim()) { setDraftError("单词不能为空，先填上单词再保存"); return; }
    setDraftError(null);
    try {
      await api.saveCustomWord({
        bookId,
        id: editingId === "new" ? null : editingId,
        ...finalizeRow(draft),
      });
      invalidate();
      setEditingId(null);
      setDraft(null);
      notify("已保存，改动立刻生效");
    } catch { notify("保存失败，请重试"); }
  };
  const editor = (index: number) => draft && (
    <div className="rounded-2xl bg-[var(--surface-alt)]/60 px-3.5 py-3.5">
      <WordFieldsEditor value={draft} index={index} unitOptions={unitOptions}
        onChange={(r) => { setDraft(r); setDraftError(null); }} />
      {draftError && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--bad)" }}>{draftError}</p>}
      <div className="mt-3 flex gap-2.5">
        <button type="button" onClick={() => { setEditingId(null); setDraft(null); }}
          className="flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] py-2.5 text-sm">取消</button>
        <button type="button" onClick={() => void saveDraft()}
          className="flex-1 rounded-full py-2.5 text-sm font-medium text-white" style={{ background: ORANGE }}>
          保存这个词
        </button>
      </div>
    </div>
  );

  const createUnit = async () => {
    const unitName = newUnitName.trim();
    if (!unitName) { setUnitError("先写单元名，比如「第1课」"); return; }
    if (unitName === UNGROUPED) { setUnitError("「未分组」是留给还没分单元的词的，换个名字"); return; }
    if (unitNames.includes(unitName)) { setUnitError(`已经有「${unitName}」了，不用重复建`); return; }
    setUnitError(null);
    try {
      await api.saveCustomUnits({ bookId, units: [...unitNames, unitName] });
      invalidate();
      setNewUnitName("");
      notify(`单元「${unitName}」建好了，下面可以把词分进去`);
    } catch { notify("建单元失败，请重试"); }
  };
  const createLessons = async () => {
    const n = Number(lessonCount);
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      setUnitError("课数填 1–200 的整数，比如这本书有 48 课就填 48");
      return;
    }
    const wanted = Array.from({ length: n }, (_, i) => `第${i + 1}课`);
    const fresh = wanted.filter((u) => !unitNames.includes(u));
    if (!fresh.length) { setUnitError(`第1–${n}课都已经建好了`); return; }
    setUnitError(null);
    try {
      await api.saveCustomUnits({ bookId, units: [...unitNames, ...fresh] });
      invalidate();
      setLessonCount("");
      notify(`建好了 ${fresh.length} 个单元（第1课–第${n}课），下面按序号把词分进去`);
    } catch { notify("建单元失败，请重试"); }
  };
  const renameUnit = async () => {
    if (!renamingUnit) return;
    const to = renamingUnit.value.trim();
    if (!to) { setUnitError("单元名不能为空"); return; }
    if (to === renamingUnit.from) { setRenamingUnit(null); return; }
    setUnitError(null);
    try {
      const { moved } = await api.renameCustomUnit({ bookId, from: renamingUnit.from, to });
      invalidate();
      setRenamingUnit(null);
      if (unitFilter === renamingUnit.from) setUnitFilter(to);
      notify(unitNames.includes(to)
        ? `已合并进「${to}」（${moved} 个词）`
        : `单元已改名为「${to}」（${moved} 个词）`);
    } catch { notify("改名失败，请重试"); }
  };

  // 按序号范围划分：序号就是单词列表里每个词前面的编号（导入顺序）
  const fromNo = Number(rangeFrom);
  const toNo = Number(rangeTo);
  const rangeValid = Number.isInteger(fromNo) && Number.isInteger(toNo)
    && fromNo >= 1 && toNo <= total && fromNo <= toNo;
  const rangeRows = rangeValid ? book.words.slice(fromNo - 1, toNo) : [];
  const rangeTarget = rangeUnit.trim();
  const rangeAlreadyElsewhere = rangeTarget
    ? rangeRows.filter((r) => displayUnit(r.unit) !== rangeTarget).length
    : 0;
  const assignRange = async () => {
    if (!rangeValid) {
      setRangeError(total
        ? `序号填 1–${total} 之间的整数，起始不能大于结束，比如 1 到 46`
        : "这本词书还没有词");
      return;
    }
    if (!rangeTarget) { setRangeError("先选或写要划到的单元，比如「第1课」"); return; }
    setRangeError(null);
    setAssigning(true);
    try {
      const { moved } = await api.assignCustomUnit({
        bookId, wordIds: rangeRows.map((r) => r.id), unit: rangeTarget,
      });
      invalidate();
      notify(`第 ${fromNo}–${toNo} 个词（${moved} 个）已划到「${rangeTarget}」`);
      // 顺着往下划：起始自动接到下一词，单元自动跳到下一课
      setRangeFrom(String(Math.min(total, toNo + 1)));
      setRangeTo("");
      const lessonMatch = rangeTarget.match(/^第(\d+)课$/);
      if (lessonMatch) {
        const nextLesson = `第${Number(lessonMatch[1]) + 1}课`;
        if (unitNames.includes(nextLesson) || toNo < total) setRangeUnit(nextLesson);
      }
    } catch { notify("划分失败，请重试"); } finally { setAssigning(false); }
  };

  const indexed = book.words.map((row, i) => ({ row, no: i + 1 }));
  const q = query.trim();
  const fq = filterQuery.trim();
  const filtered = indexed.filter(({ row }) =>
    (unitFilter === "all" || displayUnit(row.unit) === unitFilter)
    && (!fq || row.word.includes(fq) || row.reading.includes(fq) || row.zh.includes(fq)));
  const PAGE_SIZE = 100;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const fullPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const goPage = (p: number) => {
    setLocated(null);
    setPage(Math.min(Math.max(1, p), totalPages));
    setPageInput("");
    setPageError(null);
    wordsTopRef.current?.scrollIntoView({ block: "start" });
  };

  // 按单词定位：在整本词书里找（不受当前单元/筛选影响），候选带序号和所在页
  const qHira = kataToHira(q);
  const qLower = q.toLowerCase();
  const numberJump = /^\d+$/.test(q) ? Number(q) : null;
  const jumpMatches = !q ? [] : indexed
    .map(({ row, no }) => {
      const readingHira = kataToHira(row.reading);
      let score = 99;
      if (numberJump !== null && no === numberJump) score = -1;
      else if (row.word === q || readingHira === qHira) score = 0;
      else if (row.word.startsWith(q) || readingHira.startsWith(qHira) || row.zh === q) score = 1;
      else if (row.word.includes(q) || readingHira.includes(qHira)) score = 2;
      else if (row.zh.includes(q) || toRomaji(row.reading).toLowerCase().startsWith(qLower)) score = 3;
      else if (toRomaji(row.reading).toLowerCase().includes(qLower)) score = 4;
      return { row, no, score, page: Math.ceil(no / PAGE_SIZE) };
    })
    .filter((m) => m.score < 99)
    .sort((a, b) => a.score - b.score || a.no - b.no);
  const jumpToWord = (m: { row: { id: string; word: string }; no: number; page: number }) => {
    locateScrollRef.current = true;
    if (filterQuery || unitFilter !== "all") skipPageResetRef.current = true;
    setUnitFilter("all");
    setFilterQuery("");
    setQuery("");
    setPage(m.page);
    setPageInput("");
    setPageError(null);
    setLocated({ id: m.row.id, no: m.no, word: m.row.word, page: m.page });
    notify(`已跳到第 ${m.no} 个词「${m.row.word}」（第 ${m.page}/${fullPages} 页）`);
  };
  const applyWordFilter = () => {
    if (!q) return;
    setLocated(null);
    setFilterQuery(q);
    setQuery("");
  };
  const jumpPage = () => {
    const p = Number(pageInput);
    if (!Number.isInteger(p) || p < 1 || p > totalPages) {
      setPageError(`页码填 1–${totalPages} 之间的整数`);
      return;
    }
    goPage(p);
  };
  // 页码条：1 … 当前页附近 … 最后一页
  const pageNumbers: (number | "…")[] = [];
  {
    const wanted = [...new Set([1, 2, currentPage - 1, currentPage, currentPage + 1, totalPages - 1, totalPages])]
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);
    let prev = 0;
    for (const p of wanted) {
      if (prev && p - prev > 1) pageNumbers.push("…");
      pageNumbers.push(p);
      prev = p;
    }
  }
  const paginationBar = (where: string) => filtered.length > 0 && (
    <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label={`单词分页（${where}）`}>
      <button type="button" disabled={currentPage <= 1} onClick={() => goPage(currentPage - 1)}
        aria-label={`上一页（${where}）`}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95 disabled:opacity-35">
        上一页
      </button>
      {pageNumbers.map((p, i) => p === "…" ? (
        <span key={`gap-${i}`} className="px-0.5 text-sm text-[var(--dim)]">…</span>
      ) : (
        <button key={p} type="button" onClick={() => goPage(p)}
          aria-label={`第 ${p} 页（${where}）`} aria-current={p === currentPage ? "page" : undefined}
          className="min-w-9 rounded-full px-2 py-1.5 text-sm tabular-nums transition active:scale-95"
          style={p === currentPage
            ? { background: ORANGE, color: "#fff", fontWeight: 600 }
            : { background: "var(--surface-alt)", color: "var(--dim)" }}>
          {p}
        </button>
      ))}
      <button type="button" disabled={currentPage >= totalPages} onClick={() => goPage(currentPage + 1)}
        aria-label={`下一页（${where}）`}
        className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm transition active:scale-95 disabled:opacity-35">
        下一页
      </button>
      <span className="ml-1 text-sm tabular-nums text-[var(--dim)]">{currentPage}/{totalPages} 页</span>
      <span className="ml-auto flex items-center gap-1.5">
        <input value={pageInput} inputMode="numeric" type="number" min={1} max={totalPages}
          onChange={(e) => { setPageInput(e.target.value); setPageError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") jumpPage(); }}
          aria-label={`输入页码跳转（${where}）`} placeholder="页码"
          className="w-20 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-center text-sm outline-none focus:border-[var(--accent)]" />
        <button type="button" onClick={jumpPage}
          className="rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          跳转
        </button>
      </span>
    </div>
  );
  const emptyUnits = unitNames.filter((u) => (unitCounts.get(u) ?? 0) === 0);
  const selectedUnitList = unitNames.filter((u) => selectedUnits.has(u));
  const toggleUnitSelect = (unit: string) => {
    setSelectedUnits((prev) => {
      const next = new Set(prev);
      if (next.has(unit)) next.delete(unit);
      else next.add(unit);
      return next;
    });
  };
  const askDeleteUnits = (units: string[]) => {
    if (!units.length) return;
    setConfirmDeleteUnits({
      units,
      wordCount: units.reduce((sum, u) => sum + (unitCounts.get(u) ?? 0), 0),
    });
  };
  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  // 点单词行：已有跳转高亮时，点高亮的词取消高亮，点其它词把高亮移过去（不锁定、
  // 不用回顶部）；多选模式下勾选照常切换。没有高亮时不新加高亮。
  const tapManageWord = (row: { id: string; word: string }, no: number) => {
    if (selectMode) toggleSelect(row.id);
    setLocated((prev) => {
      if (!prev) return prev;
      if (prev.id === row.id) return null;
      return { id: row.id, no, word: row.word, page: Math.ceil(no / 100) };
    });
  };
  const moveSelected = async (unit: string) => {
    const target = unit.trim();
    if (!target || !selected.size) return;
    setAssigning(true);
    try {
      const { moved } = await api.assignCustomUnit({
        bookId, wordIds: [...selected], unit: target,
      });
      invalidate();
      notify(`${moved} 个词已移到「${target}」`);
      setSelected(new Set());
      setMoveSheetOpen(false);
      setMoveNewUnit("");
      setSelectMode(false);
    } catch { notify("移动失败，请重试"); } finally { setAssigning(false); }
  };

  const inputCls = "min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none focus:border-[var(--accent)]";
  const smallBtn = "shrink-0 rounded-full px-4 py-2 text-sm font-medium transition active:scale-95 disabled:opacity-35";

  return (
    <div className={`fade-in ${selectMode ? "pb-32" : "pb-12"}`}>
      <BackBar title="管理词书" manual={MANUALS.manage} />
      <label className="block text-sm text-[var(--dim)]" htmlFor="custom-book-name">词书名</label>
      <div className="mt-1.5 flex gap-2">
        <input {...FIELDS.renameCustomBook.name} id="custom-book-name" value={name}
          onChange={(e) => setName(e.target.value)} aria-label="词书名"
          className={`${inputCls} flex-1`} />
        <button type="button" disabled={!name.trim() || name.trim() === book.name}
          onClick={async () => {
            try {
              await api.renameCustomBook({ bookId, name: name.trim() });
              invalidate();
              notify("词书已改名");
            } catch { notify("改名失败，请重试"); }
          }}
          className="shrink-0 rounded-full px-5 text-sm font-medium text-white transition disabled:opacity-35"
          style={{ background: ORANGE }}>
          改名
        </button>
      </div>
      <p className="mt-3 text-sm text-[var(--dim)]">
        共 {total} 词 · {unitNames.length} 个单元
        {ungroupedCount > 0 ? ` · ${ungroupedCount} 词未分组` : ""}
        {pending.length > 0 ? ` · ${pending.length} 词音频待生成` : ""}
      </p>
      {pending.length > 0 && (
        <button type="button"
          onClick={() => notify(`已导出 ${downloadPendingList(book.name, words)} 个待生成词，发给 Theodore 批量生成`)}
          className="mt-3 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          <FileDown size={15} strokeWidth={1.8} />导出待生成词表（{pending.length} 词）
        </button>
      )}

      {/* ---------- 导航页签：单元 / 单词（同词书列表页顶部的状态页签形式） ---------- */}
      <div className="sticky top-14 z-10 -mx-1 mt-6 bg-[var(--bg)] px-1 pb-2 pt-1">
        <div className="flex rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="管理词书页签">
          {([
            { value: "units" as const, label: `单元${unitNames.length ? ` · ${unitNames.length}` : ""}` },
            { value: "words" as const, label: `单词 · ${total}` },
          ]).map((o) => (
            <button key={o.value} type="button" role="tab" aria-selected={tab === o.value}
              onClick={() => setTab(o.value)}
              className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[15px] transition ${
                tab === o.value ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
              }`}
              style={tab === o.value ? { color: ORANGE } : undefined}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "units" && (<>
      {/* ---------- 单元 ---------- */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h2 className="text-base font-medium">单元</h2>
        <button type="button" aria-pressed={unitSelectMode}
          onClick={() => { setUnitSelectMode(!unitSelectMode); setSelectedUnits(new Set()); }}
          className="ml-auto rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={unitSelectMode
            ? { background: ORANGE, color: "#fff" }
            : { background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          {unitSelectMode ? "退出多选" : "批量删除"}
        </button>
        <button type="button" disabled={!emptyUnits.length}
          onClick={() => askDeleteUnits(emptyUnits)}
          className="rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95 disabled:opacity-35"
          style={{ background: "rgba(176,72,58,0.08)", color: "var(--bad)" }}>
          删除全部空单元{emptyUnits.length ? `（${emptyUnits.length}）` : ""}
        </button>
      </div>
      {unitSelectMode && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--surface-alt)]/70 px-3.5 py-2.5">
          <span className="text-sm text-[var(--dim)]">已选 {selectedUnitList.length} 个单元</span>
          <button type="button"
            onClick={() => setSelectedUnits(
              selectedUnitList.length === unitNames.length ? new Set() : new Set(unitNames),
            )}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-sm">
            {selectedUnitList.length === unitNames.length && unitNames.length ? "取消全选" : "全选单元"}
          </button>
          <button type="button" disabled={!selectedUnitList.length}
            onClick={() => askDeleteUnits(selectedUnitList)}
            className="ml-auto rounded-full px-5 py-2 text-sm font-medium text-white transition active:scale-95 disabled:opacity-35"
            style={{ background: "#b0483a" }}>
            删除已选{selectedUnitList.length ? `（${selectedUnitList.length}）` : ""}
          </button>
        </div>
      )}
      <div className="mt-3 divide-y divide-[var(--border)]">
        {unitNames.map((unit) => {
          const count = unitCounts.get(unit) ?? 0;
          const renaming = renamingUnit?.from === unit;
          return (
            <div key={unit} className="flex items-center gap-2 py-2.5">
              {renaming ? (
                <>
                  <input {...FIELDS.renameCustomUnit.to} value={renamingUnit.value} autoFocus
                    onChange={(e) => setRenamingUnit({ from: unit, value: e.target.value })}
                    aria-label={`把单元 ${unit} 改名为`}
                    className={`${inputCls} flex-1 !py-2`} />
                  <button type="button" onClick={() => void renameUnit()}
                    className={smallBtn} style={{ background: ORANGE, color: "#fff" }}>
                    保存
                  </button>
                  <button type="button" onClick={() => setRenamingUnit(null)}
                    className={`${smallBtn} border border-[var(--border)]`}>
                    取消
                  </button>
                </>
              ) : (
                <>
                  {unitSelectMode && (
                    <button type="button" role="checkbox" aria-checked={selectedUnits.has(unit)}
                      aria-label={`勾选单元 ${unit}`}
                      onClick={() => toggleUnitSelect(unit)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
                      style={selectedUnits.has(unit)
                        ? { background: ORANGE, color: "#fff" }
                        : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
                      <Check size={15} strokeWidth={2.5} />
                    </button>
                  )}
                  <button type="button" className="min-w-0 flex-1 text-left"
                    aria-label={unitSelectMode ? `${selectedUnits.has(unit) ? "取消选择" : "选择"}单元 ${unit}` : `只看单元 ${unit} 的单词`}
                    onClick={() => {
                      if (unitSelectMode) { toggleUnitSelect(unit); return; }
                      setUnitFilter(unit);
                      setQuery("");
                      setFilterQuery("");
                      setLocated(null);
                      setTab("words");
                    }}>
                    <span className="text-[15px] font-medium">{unit}</span>
                    <span className="ml-2 text-sm text-[var(--dim)]">
                      {count} 词{count === 0 ? " · 空单元" : ""}
                    </span>
                  </button>
                  {!unitSelectMode && (
                    <>
                      <button type="button" aria-label={`给单元 ${unit} 改名`}
                        onClick={() => { setRenamingUnit({ from: unit, value: unit }); setUnitError(null); }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                        <Pencil size={15} strokeWidth={1.5} />
                      </button>
                      <button type="button" aria-label={`删除单元 ${unit}`}
                        onClick={() => askDeleteUnits([unit])}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                        <Trash2 size={15} strokeWidth={1.5} />
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          );
        })}
        <div className="flex items-center gap-2 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="text-[15px] font-medium">{UNGROUPED}</span>
            <span className="ml-2 text-sm text-[var(--dim)]">{ungroupedCount} 词 · 还没分进单元</span>
          </span>
          <button type="button" className="shrink-0 text-sm font-medium" style={{ color: ORANGE }}
            aria-label="只看未分组的单词"
            onClick={() => { setUnitFilter(UNGROUPED); setQuery(""); setFilterQuery(""); setLocated(null); setTab("words"); }}>
            只看这些
          </button>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <input {...FIELDS.assignCustomUnit.unit} value={newUnitName}
          onChange={(e) => { setNewUnitName(e.target.value); setUnitError(null); }}
          aria-label="新单元名" placeholder="新单元名，如 第1课"
          className={`${inputCls} flex-1`} />
        <button type="button" onClick={() => void createUnit()}
          className="flex shrink-0 items-center gap-1 rounded-full px-4 text-sm font-medium text-white transition active:scale-95"
          style={{ background: ORANGE }}>
          <Plus size={15} strokeWidth={2} />新建单元
        </button>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-[var(--dim)]">
        <span>一次建好第 1–</span>
        <input value={lessonCount} inputMode="numeric" type="number" min={1} max={200}
          onChange={(e) => { setLessonCount(e.target.value); setUnitError(null); }}
          aria-label="一次建多少课" placeholder="48"
          className="w-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-center text-base text-[var(--text)] outline-none focus:border-[var(--accent)]" />
        <span>课</span>
        <button type="button" onClick={() => void createLessons()}
          className={smallBtn} style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          一次建好
        </button>
      </div>
      {unitError && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--bad)" }}>{unitError}</p>}

      {/* ---------- 按序号范围划分 ---------- */}
      <h2 className="mt-8 text-base font-medium">按序号范围划分</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-[var(--dim)]">第</span>
        <input value={rangeFrom} inputMode="numeric" type="number" min={1} max={Math.max(1, total)}
          onChange={(e) => { setRangeFrom(e.target.value); setRangeError(null); }}
          aria-label="起始序号"
          className="w-24 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-center text-base outline-none focus:border-[var(--accent)]" />
        <span className="text-sm text-[var(--dim)]">–</span>
        <input value={rangeTo} inputMode="numeric" type="number" min={1} max={Math.max(1, total)}
          onChange={(e) => { setRangeTo(e.target.value); setRangeError(null); }}
          aria-label="结束序号" placeholder="46"
          className="w-24 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-center text-base outline-none focus:border-[var(--accent)]" />
        <span className="text-sm text-[var(--dim)]">个词，划到</span>
        <input {...FIELDS.assignCustomUnit.unit} value={rangeUnit}
          onChange={(e) => { setRangeUnit(e.target.value); setRangeError(null); }}
          aria-label="划到的单元" placeholder="第1课" list="manage-unit-options"
          className="min-w-28 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]" />
        <datalist id="manage-unit-options">
          {unitOptions.map((u) => <option key={u} value={u} />)}
        </datalist>
      </div>
      {rangeValid && rangeRows.length > 0 && (
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          共 {rangeRows.length} 个词：首词「<span className="jp">{rangeRows[0]?.word}</span>」
          {rangeRows.length > 1 && <> … 末词「<span className="jp">{rangeRows[rangeRows.length - 1]?.word}</span>」</>}
          {rangeTarget && rangeAlreadyElsewhere > 0
            ? `；其中 ${rangeAlreadyElsewhere} 个现在不在「${rangeTarget}」，会一起移过去`
            : ""}
          。
        </p>
      )}
      {rangeError && <p role="alert" className="mt-2 text-sm" style={{ color: "var(--bad)" }}>{rangeError}</p>}
      <button type="button" disabled={assigning} onClick={() => void assignRange()}
        className="mt-3 w-full rounded-full py-3 text-base font-medium text-white transition active:scale-[0.99] disabled:opacity-35"
        style={{ background: ORANGE }}>
        {assigning ? "划分中…" : "划分这一段"}
      </button>
      </>)}

      {tab === "words" && (<>
      {/* ---------- 单词 ---------- */}
      <div ref={wordsTopRef} className="mt-3 flex scroll-mt-32 items-center">
        <h2 className="text-base font-medium">单词</h2>
        <button type="button" aria-pressed={selectMode}
          onClick={() => { setSelectMode(!selectMode); setSelected(new Set()); }}
          className="ml-auto rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={selectMode
            ? { background: ORANGE, color: "#fff" }
            : { background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          {selectMode ? "退出多选" : "多选移动"}
        </button>
        <button type="button"
          onClick={() => startEdit({
            id: null, word: "", reading: "", zh: "", pos: "", exJp: "", exZh: "",
            unit: unitFilter === "all" ? UNGROUPED : unitFilter,
          })}
          className="ml-2 flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95"
          style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
          <Plus size={15} strokeWidth={2} />添加单词
        </button>
      </div>
      <div className="mt-3 flex gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && jumpMatches[0]) jumpToWord(jumpMatches[0]);
            if (e.key === "Escape") setQuery("");
          }}
          aria-label="输入单词、读音或释义，跳到它所在位置"
          placeholder="输入单词 / 读音 / 释义，跳到它所在位置"
          className={`${inputCls} flex-1 !py-2.5 text-[15px]`} />
        <button type="button" disabled={!jumpMatches.length}
          onClick={() => jumpMatches[0] && jumpToWord(jumpMatches[0])}
          className="shrink-0 rounded-full px-4 text-sm font-medium text-white transition active:scale-95 disabled:opacity-35"
          style={{ background: ORANGE }}>
          跳到这个词
        </button>
      </div>
      {q && (jumpMatches.length > 0 ? (
        <div className="mt-2.5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
            <span className="text-sm text-[var(--dim)]">
              找到 <span className="font-medium" style={{ color: ORANGE }}>{jumpMatches.length}</span> 个匹配，点一个跳过去
            </span>
            <button type="button" onClick={applyWordFilter}
              className="ml-auto rounded-full px-3 py-1 text-[13px] font-medium transition active:scale-95"
              style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
              只看这些词（筛选）
            </button>
          </div>
          <div className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto border-t border-[var(--border)]">
            {jumpMatches.slice(0, 30).map((m) => (
              <button key={m.row.id} type="button" onClick={() => jumpToWord(m)}
                aria-label={`跳到第 ${m.no} 个词 ${m.row.word}，在第 ${m.page} 页`}
                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left transition hover:bg-[var(--surface-alt)]/60">
                <span className="w-11 shrink-0 text-xs tabular-nums text-[var(--dim)]">#{m.no}</span>
                <span className="min-w-0 flex-1">
                  <span className="jp text-[15px] font-medium">{m.row.word}<PitchMark w={wordById.get(m.row.id) ?? matchBuiltin(m.row.word, m.row.reading)} /></span>
                  <span className="jp ml-2 text-sm text-[var(--dim)]">{m.row.reading}</span>
                  <span className="block truncate text-sm text-[var(--dim)]">
                    {m.row.zh || "（释义待补充）"} · {displayUnit(m.row.unit)}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-medium tabular-nums" style={{ color: ORANGE }}>
                  第 {m.page} 页
                </span>
                <ChevronRight size={16} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
              </button>
            ))}
            {jumpMatches.length > 30 && (
              <p className="px-3.5 py-2.5 text-sm text-[var(--dim)]">
                还有 {jumpMatches.length - 30} 个没列出来，多输几个字缩小范围，或点「只看这些词」筛选。
              </p>
            )}
          </div>
        </div>
      ) : (
        <p role="alert" className="mt-2.5 rounded-2xl px-3.5 py-3 text-sm leading-relaxed"
          style={{ background: "rgba(176,72,58,0.07)", color: "var(--bad)" }}>
          没找到「{q}」。检查一下写法，或换个找法：日文单词、假名读音、中文释义、序号（1–{total}）都可以搜。
        </p>
      ))}
      {fq && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="rounded-full px-3 py-1.5 text-sm"
            style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
            只看含「{fq}」的词 · {filtered.length} 个
          </span>
          <button type="button" onClick={() => setFilterQuery("")}
            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm">
            清除筛选，看全部
          </button>
        </div>
      )}
      {located && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2.5"
          style={{ background: "rgba(242,122,26,0.1)" }}>
          <span className="text-sm">
            已定位 <span className="font-semibold tabular-nums" style={{ color: ORANGE }}>#{located.no}</span>
            「<span className="jp font-medium">{located.word}<PitchMark w={wordById.get(located.id)} /></span>」· 第 {located.page}/{fullPages} 页
          </span>
        </div>
      )}
      {/* 单元筛选条：单元多时横向滑动 */}
      <div className="-mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1.5"
        role="tablist" aria-label="按单元看单词">
        {[
          { value: "all", label: `全部单元（${total}）` },
          ...unitNames.map((u) => ({ value: u, label: `${u}（${unitCounts.get(u) ?? 0}）` })),
          { value: UNGROUPED, label: `${UNGROUPED}（${ungroupedCount}）` },
        ].map((o) => (
          <button key={o.value} type="button" role="tab" aria-selected={unitFilter === o.value}
            onClick={() => { setUnitFilter(o.value); setLocated(null); }}
            className="shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition active:scale-95"
            style={unitFilter === o.value
              ? { background: ORANGE, color: "#fff", fontWeight: 600 }
              : { background: "var(--surface-alt)", color: "var(--dim)" }}>
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-sm text-[var(--dim)]">
        共 {filtered.length} 词
        {filtered.length > 0
          ? ` · 本页 ${(currentPage - 1) * PAGE_SIZE + 1}–${(currentPage - 1) * PAGE_SIZE + visible.length}`
          : ""}
      </p>
      {paginationBar("列表上方")}
      {pageError && <p role="alert" className="mt-1.5 text-sm" style={{ color: "var(--bad)" }}>{pageError}</p>}
      {editingId === "new" && <div className="mt-3">{editor(0)}</div>}
      <div className="mt-2 divide-y divide-[var(--border)]">
        {visible.map(({ row, no }) => {
          const checked = selected.has(row.id);
          const isLocated = located?.id === row.id;
          return (
            <div key={row.id} id={`manage-word-${row.id}`}
              className={`scroll-mt-36 py-3 ${isLocated ? "locate-highlight -mx-2 rounded-xl px-2" : ""}`}>
              <div className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs tabular-nums text-[var(--dim)]">#{no}</span>
                {selectMode && (
                  <button type="button" role="checkbox" aria-checked={checked}
                    aria-label={`勾选 ${row.word}`}
                    onClick={() => toggleSelect(row.id)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition"
                    style={checked
                      ? { background: ORANGE, color: "#fff" }
                      : { boxShadow: "inset 0 0 0 1.5px var(--border)", color: "transparent" }}>
                    <Check size={15} strokeWidth={2.5} />
                  </button>
                )}
                <button type="button" disabled={!selectMode && !located}
                  aria-label={selectMode
                    ? `${checked ? "取消选择" : "选择"} ${row.word}`
                    : located
                      ? (isLocated ? `取消高亮 ${row.word}` : `把高亮移到 ${row.word}`)
                      : undefined}
                  onClick={() => tapManageWord(row, no)}
                  className="min-w-0 flex-1 text-left disabled:cursor-default">
                  <span className="jp text-[16px] font-medium">{row.word}<PitchMark w={wordById.get(row.id) ?? matchBuiltin(row.word, row.reading)} /></span>
                  <span className="jp ml-2 text-sm text-[var(--dim)]">{row.reading}</span>
                  <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                    {row.zh || "（释义待补充）"} · {displayUnit(row.unit)}
                    {!row.reuseId && <span style={{ color: ORANGE }}> · 音频待生成</span>}
                  </span>
                </button>
                {!selectMode && (
                  <>
                    <button type="button" aria-label={`编辑 ${row.word}`}
                      onClick={() => (editingId === row.id ? (setEditingId(null), setDraft(null)) : startEdit(row))}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                      <Pencil size={16} strokeWidth={1.5} />
                    </button>
                    <button type="button" aria-label={`删除 ${row.word}`}
                      onClick={() => setConfirmDeleteWord({ id: row.id, word: row.word })}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                      <Trash2 size={16} strokeWidth={1.5} />
                    </button>
                  </>
                )}
              </div>
              {editingId === row.id && <div className="mt-3">{editor(no - 1)}</div>}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="py-12 text-center text-sm leading-relaxed text-[var(--dim)]">
            {total === 0
              ? "这本词书还没有词，点「添加单词」加第一个。"
              : "这个筛选下没有单词，换个单元或清空搜索看看。"}
          </p>
        )}
      </div>
      {paginationBar("列表下方")}
      </>)}

      <button type="button" onClick={() => setConfirmDeleteBook(true)}
        className="mt-10 w-full rounded-full border py-3.5 text-base"
        style={{ borderColor: "rgba(176,72,58,0.4)", color: "var(--bad)" }}>
        删除整本词书
      </button>

      {selectMode && tab === "words" && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
          <div className="mx-auto flex max-w-xl flex-wrap items-center gap-2 px-5 py-3">
            <span className="shrink-0 text-sm tabular-nums text-[var(--dim)]">已选 {selected.size} 词</span>
            {(() => {
              const pageAllSelected = visible.length > 0
                && visible.every(({ row }) => selected.has(row.id));
              return (
                <button type="button" disabled={visible.length === 0}
                  aria-label={pageAllSelected ? "取消全选本页，只取消本页的勾选" : "全选本页"}
                  onClick={() => setSelected((prev) => {
                    const next = new Set(prev);
                    for (const { row } of visible) {
                      if (pageAllSelected) next.delete(row.id); else next.add(row.id);
                    }
                    return next;
                  })}
                  className="shrink-0 rounded-full border border-[var(--border)] px-3.5 py-2 text-sm transition active:scale-95 disabled:opacity-35">
                  {pageAllSelected ? "取消全选本页" : "全选本页"}
                </button>
              );
            })()}
            <button type="button"
              onClick={() => setSelected(new Set(filtered.map(({ row }) => row.id)))}
              className="shrink-0 rounded-full border border-[var(--border)] px-3.5 py-2 text-sm">
              全选筛选结果（{filtered.length}）
            </button>
            <button type="button" disabled={!selected.size}
              onClick={() => setMoveSheetOpen(true)}
              className="ml-auto shrink-0 rounded-full px-6 py-2.5 text-sm font-medium text-white transition disabled:opacity-35"
              style={{ background: ORANGE }}>
              移到单元
            </button>
          </div>
        </div>
      )}

      {moveSheetOpen && (
        <BottomSheet title={`把已选 ${selected.size} 个词移到`} onClose={() => setMoveSheetOpen(false)}>
          <div className="divide-y divide-[var(--border)] pb-2 pt-1">
            {unitOptions.map((unit) => (
              <button key={unit} type="button" disabled={assigning}
                aria-label={`移到单元 ${unit}`}
                onClick={() => void moveSelected(unit)}
                className="flex w-full items-center gap-3 py-3.5 text-left disabled:opacity-35">
                <span className="min-w-0 flex-1 truncate text-base">{unit}</span>
                <span className="shrink-0 text-sm text-[var(--dim)]">{unitCounts.get(unit) ?? 0} 词</span>
                <ChevronRight size={17} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
              </button>
            ))}
          </div>
          <div className="flex gap-2 pb-7 pt-2">
            <input {...FIELDS.assignCustomUnit.unit} value={moveNewUnit}
              onChange={(e) => setMoveNewUnit(e.target.value)}
              aria-label="移到新单元，填新单元名" placeholder="或写个新单元名，如 第2课"
              className={`${inputCls} flex-1 !py-2.5 text-[15px]`} />
            <button type="button" disabled={assigning || !moveNewUnit.trim()}
              onClick={() => void moveSelected(moveNewUnit)}
              className="shrink-0 rounded-full px-5 text-sm font-medium text-white transition disabled:opacity-35"
              style={{ background: ORANGE }}>
              移到新单元
            </button>
          </div>
        </BottomSheet>
      )}

      {confirmDeleteUnits && (
        <ConfirmSheet
          title={confirmDeleteUnits.units.length === 1
            ? `删除单元「${confirmDeleteUnits.units[0]}」？`
            : `删除这 ${confirmDeleteUnits.units.length} 个单元？`}
          body={confirmDeleteUnits.wordCount > 0
            ? `单元本身会去掉，里面的 ${confirmDeleteUnits.wordCount} 个词回到「未分组」，不会删词，学习进度也不动。`
            : "这些都是空单元，里面没有词，删掉不影响任何单词和学习进度。"}
          confirmLabel={confirmDeleteUnits.units.length === 1
            ? "删除单元"
            : `删除 ${confirmDeleteUnits.units.length} 个单元`}
          onClose={() => setConfirmDeleteUnits(null)}
          onConfirm={async () => {
            const units = confirmDeleteUnits.units;
            try {
              const { deleted, moved } = await api.deleteCustomUnits({ bookId, units });
              invalidate();
              if (units.includes(unitFilter)) setUnitFilter("all");
              setConfirmDeleteUnits(null);
              setSelectedUnits(new Set());
              setUnitSelectMode(false);
              notify(moved > 0
                ? `已删除 ${deleted} 个单元，${moved} 个词回到未分组`
                : `已删除 ${deleted} 个空单元`);
            } catch { notify("删除失败，请重试"); }
          }} />
      )}
      {confirmDeleteWord && (
        <ConfirmSheet title={`删除「${confirmDeleteWord.word}」？`} danger
          body="这个词会从词书里删掉，它的学习进度也会一起清掉。"
          confirmLabel="删除这个词"
          onClose={() => setConfirmDeleteWord(null)}
          onConfirm={async () => {
            try {
              await api.deleteCustomWord({ bookId, id: confirmDeleteWord.id });
              invalidate();
              setConfirmDeleteWord(null);
              notify("已删除这个词");
            } catch { notify("删除失败，请重试"); }
          }} />
      )}
      {confirmDeleteBook && (
        <ConfirmSheet title={`删除《${book.name}》？`} danger
          body={`整本词书 ${total} 个词和它们的学习进度都会被删掉，不能撤销。`}
          confirmLabel="删除整本"
          onClose={() => setConfirmDeleteBook(false)}
          onConfirm={async () => {
            try {
              await api.deleteCustomBook({ bookId });
              if (currentBook === `custom-${bookId}`) {
                await api.updateSettings({ bookId: "minna1" });
              }
              invalidate();
              notify(`《${book.name}》已删除`);
              pop();
            } catch { notify("删除失败，请重试"); }
          }} />
      )}
    </div>
  );
}


// ---------- 第一批内容共用组件（课程1–5课 / 阅读馆 / 听力馆 / N5测验） ----------
type QuizMode = "mixed" | "vocab" | "grammar" | "kanji" | "spelling" | "course" | "reading" | "listening" | "section" | "mock";

function resolveContentWord(text?: string): VWord | undefined {
  if (!text) return undefined;
  return ALL_WORDS.find((w) => w.word === text);
}
function playContentClip(clipId: string, label: string, onEnd?: () => void, rate = 1) {
  const src = CONTENT_CLIPS[clipId];
  if (!src) { reportAudioError(label); onEnd?.(); return; }
  playOnce([{ src, label, rate }], onEnd);
}
const LISTEN_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];
function SpeedChips({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="播放倍速">
      <span className="text-sm text-[var(--dim)]">倍速</span>
      {LISTEN_SPEEDS.map((v) => (
        <button key={v} type="button" aria-pressed={value === v} aria-label={`倍速 ${v} 倍`}
          onClick={() => onChange(v)}
          className={`rounded-full px-3 py-1.5 text-sm transition active:scale-95 ${
            value === v ? "font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"}`}
          style={value === v ? { background: ORANGE } : undefined}>
          {v}x
        </button>
      ))}
    </div>
  );
}
function ContentAudioButton({ clipId, label, big, rate = 1 }: { clipId: string; label: string; big?: boolean; rate?: number }) {
  const [playing, setPlaying] = useState(false);
  return (
    <button type="button" aria-label={label}
      onClick={() => {
        if (playing) { stopAudio(); setPlaying(false); return; }
        setPlaying(true);
        playContentClip(clipId, label, () => setPlaying(false), rate);
      }}
      className={big
        ? "flex items-center gap-2 rounded-full px-5 py-3 text-base font-medium text-white transition active:scale-95"
        : "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--accent)] transition hover:bg-[var(--surface-alt)] active:scale-95"}
      style={big ? { background: ORANGE } : undefined}>
      {playing ? <Pause size={big ? 19 : 17} strokeWidth={1.5} /> : <Play size={big ? 19 : 17} strokeWidth={1.5} />}
      {big && (playing ? "停止" : "播放听力")}
    </button>
  );
}
function ToggleChip({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={value} onClick={() => onChange(!value)}
      className={`rounded-full px-4 py-2 text-sm transition active:scale-95 ${
        value ? "font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"
      }`}
      style={value ? { background: ORANGE } : undefined}>
      {label}{value ? " 开" : " 关"}
    </button>
  );
}
function ContentLines({ lines, showReading, showZh, clipIds, showJp = true, rate = 1, blind = false, selectedIdx, onSelect }: {
  lines: ContentLine[]; showReading: boolean; showZh: boolean; clipIds?: (string | undefined)[];
  showJp?: boolean; rate?: number;
  /** 盲听：只露句号，点任意句选中练习 */
  blind?: boolean;
  selectedIdx?: number;
  onSelect?: (i: number) => void;
}) {
  return (
    <div className="divide-y divide-[var(--border)] rounded-3xl bg-[var(--surface)] px-4 shadow-[0_0_0_1px_var(--border)]">
      {lines.map((l, i) => {
        const selected = selectedIdx === i;
        const body = (
          <span className="grid w-full items-start gap-2.5" style={{ gridTemplateColumns: "28px minmax(0,1fr) auto" }}>
            <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] ${
              selected ? "font-medium text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
              style={selected ? { background: ORANGE } : undefined}>{i + 1}</span>
            <span className="min-w-0 flex-1">
              {blind ? (
                <span className="block py-0.5 text-base text-[var(--dim)]">第 {i + 1} 句 · 盲听中</span>
              ) : (
                <>
                  {l.who && <span className="mb-0.5 block text-[13px] font-medium" style={{ color: ORANGE }}>{l.who}</span>}
                  {showJp && <span className="jp block text-base leading-relaxed">{l.jp}</span>}
                  {showReading && <span className={`jp block leading-relaxed ${showJp ? "mt-0.5 text-sm text-[var(--dim)]" : "text-base"}`}>{l.reading}</span>}
                  {showZh && <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{l.zh}</span>}
                </>
              )}
            </span>
            {onSelect
              ? <span className={`shrink-0 text-[13px] ${selected ? "font-medium" : "text-[var(--dim)]"}`} style={selected ? { color: ORANGE } : undefined}>{selected ? "练习中" : "点选练习"}</span>
              : clipIds?.[i] && <ContentAudioButton clipId={clipIds[i] as string} label={`朗读第${i + 1}句`} rate={rate} />}
          </span>
        );
        const cls = `block w-full px-1 py-3.5 text-left ${selected ? "rounded-2xl" : ""}`;
        const style = selected ? { background: "rgba(242,122,26,0.08)" } : undefined;
        return onSelect ? (
          <button key={i} type="button" aria-pressed={selected} aria-label={`选择第${i + 1}句练习`}
            onClick={() => onSelect(i)} className={`${cls} transition active:scale-[0.995]`} style={style}>
            {body}
          </button>
        ) : (
          <div key={i} className={cls} style={style}>{body}</div>
        );
      })}
    </div>
  );
}
function VocabChips({ words }: { words: string[] }) {
  const { cardMap, push, notify } = useApp();
  const invalidate = useInvalidate();
  const resolved = words
    .map((t) => resolveContentWord(t))
    .filter((w): w is VWord => !!w);
  if (!resolved.length) return null;
  return (
    <section className="mt-7">
      <h3 className="text-base font-medium">生词 · {resolved.length} 词</h3>
      <p className="mt-1 text-sm text-[var(--dim)]">点词看详情，点 ＋ 加入生词本。</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {resolved.map((w) => {
          const inBook = !!cardMap.get(w.id)?.inNewbook;
          return (
            <span key={w.id} className="flex items-center overflow-hidden rounded-full bg-[var(--surface)] shadow-[0_0_0_1px_var(--border)]">
              <button type="button" onClick={() => push({ kind: "word", id: w.id })}
                aria-label={`查看单词 ${w.word}`}
                className="jp py-2 pl-4 pr-1.5 text-base transition active:scale-95">
                {w.word}<span className="ml-1.5 text-[13px] text-[var(--dim)]">{w.reading} · {w.zh}</span>
              </button>
              <button type="button" disabled={inBook}
                aria-label={inBook ? `${w.word} 已在生词本` : `把 ${w.word} 加入生词本`}
                onClick={async () => {
                  await api.addWordsToNewbook({ wordIds: [w.id], today: todayStr() });
                  invalidate(); notify(`「${w.word}」已加入生词本`);
                }}
                className="flex h-9 w-9 items-center justify-center transition active:scale-95 disabled:opacity-60"
                style={{ color: inBook ? "var(--good)" : ORANGE }}>
                {inBook ? <Check size={17} strokeWidth={1.5} /> : <Plus size={17} strokeWidth={1.5} />}
              </button>
            </span>
          );
        })}
      </div>
    </section>
  );
}
// 洁净播放器卡：播放/倍速/原文·注音·翻译开关/精听跟读入口收在一张卡里，
// 说明文字进说明书不占页面；下方句子列表干净分隔，点任意句选中进入练习，当前句高亮。
// 倍速只在这里出现一排，练习卡内不再重复。
function DialoguePlayer({ lines, lineClipIds, wholeClipId, playLabel, defaultShowText = false }: {
  lines: ContentLine[]; lineClipIds: string[]; wholeClipId?: string;
  playLabel: string; defaultShowText?: boolean;
}) {
  const { prefs, setPrefs } = useApp();
  const speed = prefs.listenSpeed ?? 1;
  const [showJp, setShowJp] = useState(defaultShowText);
  const [showReading, setShowReading] = useState(defaultShowText);
  const [showZh, setShowZh] = useState(defaultShowText);
  const [idx, setIdx] = useState(0);
  const [showPractice, setShowPractice] = useState(false);
  const [playingAll, setPlayingAll] = useState(false);
  const practiceRef = useRef<HTMLDivElement | null>(null);
  const blind = !showJp && !showReading && !showZh;
  const playAll = () => {
    if (playingAll) { stopAudio(); setPlayingAll(false); return; }
    setPlayingAll(true);
    const done = () => setPlayingAll(false);
    if (wholeClipId) playContentClip(wholeClipId, playLabel, done, speed);
    else playOnce(lineClipIds.map((cid, i) => ({
      src: CONTENT_CLIPS[cid], pauseMs: 350, label: `第${i + 1}句`, rate: speed,
    })), done);
  };
  const selectLine = (i: number) => {
    setIdx(i);
    setShowPractice(true);
    setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  return (
    <div>
      <section className="rounded-3xl bg-[var(--surface)] px-4 py-3.5 shadow-[0_0_0_1px_var(--border)]" aria-label="播放器">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          <button type="button" aria-label={playingAll ? "停止播放" : playLabel} onClick={playAll}
            className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
            style={{ background: ORANGE }}>
            {playingAll ? <Pause size={16} strokeWidth={1.5} /> : <Play size={16} strokeWidth={1.5} />}
            {playingAll ? "停止" : playLabel}
          </button>
          <SpeedChips value={speed} onChange={(v) => setPrefs({ ...prefs, listenSpeed: v })} />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <ToggleChip label="原文" value={showJp} onChange={setShowJp} />
          <ToggleChip label="注音" value={showReading} onChange={setShowReading} />
          <ToggleChip label="翻译" value={showZh} onChange={setShowZh} />
          <span className="mx-0.5 hidden h-8 w-px bg-[var(--border)] sm:block" aria-hidden />
          <ToggleChip label="精听 · 跟读" value={showPractice} onChange={setShowPractice} />
        </div>
      </section>
      <div className="mt-4">
        <ContentLines lines={lines} showJp={showJp} showReading={showReading} showZh={showZh}
          blind={blind} selectedIdx={showPractice ? idx : undefined} onSelect={selectLine} />
      </div>
      {showPractice && (
        <div ref={practiceRef} className="scroll-mt-4">
          <IntensivePanel lines={lines} lineClipIds={lineClipIds} idx={idx} onIdxChange={setIdx} speed={speed} />
        </div>
      )}
    </div>
  );
}

// 精听/跟读/录音三段流程卡：句号自选（点句子列表、句号选择器、上一句/下一句），
// 每种模式有明确步骤与当前状态，不再一堆按钮平铺。录音只在本机内存，不上传。
function IntensivePanel({ lines, lineClipIds, idx, onIdxChange, speed }: {
  lines: ContentLine[]; lineClipIds: string[]; idx: number;
  onIdxChange: (i: number) => void; speed: number;
}) {
  const { prefs, setPrefs, notify } = useApp();
  const gap = prefs.shadowGap ?? 3;
  const [mode, setMode] = useState<"intensive" | "shadow" | "record">("intensive");
  const [loop, setLoop] = useState(false);
  const [dictation, setDictation] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [shadowPhase, setShadowPhase] = useState<"idle" | "playing" | "gap" | "paused" | "done">("idle");
  const [gapLeft, setGapLeft] = useState(0);
  const [showText, setShowText] = useState(false);
  const [recState, setRecState] = useState<"idle" | "recording" | "done">("idle");
  const [recUrl, setRecUrl] = useState<string | null>(null);
  const [recError, setRecError] = useState<string | null>(null);
  const shadowToken = useRef(0);
  const gapTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pausedFrom = useRef<"playing" | "gap">("playing");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recAudioRef = useRef<HTMLAudioElement | null>(null);
  const safeIdx = Math.min(idx, lines.length - 1);
  const line = lines[safeIdx] as ContentLine;
  const clipId = lineClipIds[safeIdx] as string;

  const clearGapTimer = () => { if (gapTimer.current) { clearInterval(gapTimer.current); gapTimer.current = null; } };
  const stopShadow = useCallback(() => {
    shadowToken.current++; clearGapTimer(); setShadowPhase("idle"); stopAudio();
  }, []);
  useEffect(() => () => { shadowToken.current++; clearGapTimer(); stopAudio(); }, []);
  useEffect(() => () => { if (recUrl) URL.revokeObjectURL(recUrl); }, [recUrl]);

  const playLine = (i: number, onEnd?: () => void) => {
    const cid = lineClipIds[i];
    if (!cid) { onEnd?.(); return; }
    playContentClip(cid, `第${i + 1}句`, onEnd, speed);
  };
  const goto = (i: number) => {
    stopShadow();
    onIdxChange(Math.max(0, Math.min(lines.length - 1, i)));
    setRevealed(false); setDictation("");
  };
  const playWithLoop = () => { playLine(safeIdx, () => { if (loop) playWithLoop(); }); };

  const startGap = (i: number, token: number, seconds: number) => {
    setShadowPhase("gap");
    setGapLeft(seconds);
    clearGapTimer();
    const startedAt = Date.now();
    gapTimer.current = setInterval(() => {
      if (shadowToken.current !== token) { clearGapTimer(); return; }
      const left = seconds - (Date.now() - startedAt) / 1000;
      if (left <= 0) {
        clearGapTimer(); setGapLeft(0);
        if (i + 1 >= lines.length) { setShadowPhase("done"); notify("跟读完成"); }
        else shadowStep(i + 1, token);
      } else setGapLeft(left);
    }, 100);
  };
  const shadowStep = (i: number, token: number) => {
    if (shadowToken.current !== token) return;
    onIdxChange(i); setRevealed(false); setDictation("");
    setShadowPhase("playing");
    playLine(i, () => { if (shadowToken.current === token) startGap(i, token, gap); });
  };
  const startShadow = () => {
    const token = ++shadowToken.current;
    shadowStep(safeIdx, token);
  };
  const pauseShadow = () => {
    if (shadowPhase === "playing") { pausedFrom.current = "playing"; stopAudio(); shadowToken.current++; setShadowPhase("paused"); }
    else if (shadowPhase === "gap") { pausedFrom.current = "gap"; clearGapTimer(); shadowToken.current++; setShadowPhase("paused"); }
  };
  const resumeShadow = () => {
    const token = ++shadowToken.current;
    if (pausedFrom.current === "gap") startGap(safeIdx, token, Math.max(0.5, gapLeft));
    else shadowStep(safeIdx, token);
  };

  const startRecording = async () => {
    setRecError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setRecError("这台设备暂时用不了录音，可以先只跟读原声。");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        setRecUrl(URL.createObjectURL(blob));
        setRecState("done");
      };
      recorderRef.current = rec;
      rec.start();
      setRecState("recording");
    } catch {
      setRecError("麦克风没打开：可能被拒绝或设备不支持。允许麦克风权限后再试，录音只保存在本机、不会上传。");
      setRecState("idle");
    }
  };
  const compareAlternate = () => {
    playContentClip(clipId, `第${safeIdx + 1}句原声`, () => {
      const el = recAudioRef.current;
      if (el) { el.currentTime = 0; void el.play().catch(() => undefined); }
    }, speed);
  };
  const norm = (s: string) => s.replace(/[\s。、！？!?・「」]/g, "");
  const dictationOk = revealed && dictation.trim() !== "" && norm(dictation) === norm(line.jp);

  const steps: Record<typeof mode, { labels: string[]; current: number }> = {
    intensive: { labels: ["听原声", "听写", "揭晓对照"], current: revealed ? 2 : dictation.trim() ? 1 : 0 },
    shadow: {
      labels: ["听原声", "留白跟读", "自动下一句"],
      current: shadowPhase === "gap" ? 1 : shadowPhase === "done" ? 2 : 0,
    },
    record: { labels: ["录我的跟读", "回放", "与原声交替对比"], current: recState === "done" ? 1 : 0 },
  };
  const step = steps[mode];
  const shadowStatus = shadowPhase === "playing" ? `原声播放中 · 第 ${safeIdx + 1} 句，先听清`
    : shadowPhase === "gap" ? `留白跟读中 · 还剩 ${Math.ceil(gapLeft)} 秒，开口跟读这一句`
    : shadowPhase === "paused" ? "已暂停，点继续接着练"
    : shadowPhase === "done" ? "全部跟读完成，可以重来或换一句"
    : `待开始 · 从第 ${safeIdx + 1} 句开始，原声一句、留白 ${gap} 秒跟读`;

  return (
    <section className="fade-in mt-4 rounded-3xl bg-[var(--surface)] px-4 py-4 shadow-[0_0_0_1px_var(--border)]" aria-label="精听与跟读练习">
      <div className="flex rounded-full bg-[var(--surface-alt)] p-1" role="group" aria-label="练习模式">
        {([["intensive", "精听"], ["shadow", "跟读"], ["record", "录音"]] as const).map(([m, label]) => (
          <button key={m} type="button" aria-pressed={mode === m}
            onClick={() => { stopShadow(); setMode(m); }}
            className={`flex-1 rounded-full py-2 text-sm transition active:scale-95 ${
              mode === m ? "font-medium text-white" : "text-[var(--dim)]"}`}
            style={mode === m ? { background: ORANGE } : undefined}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3.5 flex items-center gap-1.5">
        <button type="button" aria-label="上一句" disabled={safeIdx === 0} onClick={() => goto(safeIdx - 1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] transition active:scale-95 disabled:opacity-40">
          <SkipBack size={16} strokeWidth={1.5} />
        </button>
        <div className="flex flex-1 flex-wrap justify-center gap-1.5" role="group" aria-label="选择第几句">
          {lines.map((_, i) => (
            <button key={i} type="button" aria-pressed={i === safeIdx} aria-label={`选第${i + 1}句练习`}
              onClick={() => goto(i)}
              className={`h-9 w-9 rounded-full text-sm transition active:scale-95 ${
                i === safeIdx ? "font-medium text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
              style={i === safeIdx ? { background: ORANGE } : undefined}>
              {i + 1}
            </button>
          ))}
        </div>
        <button type="button" aria-label="下一句" disabled={safeIdx >= lines.length - 1} onClick={() => goto(safeIdx + 1)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] transition active:scale-95 disabled:opacity-40">
          <SkipForward size={16} strokeWidth={1.5} />
        </button>
      </div>
      <p className="mt-2 text-center text-sm text-[var(--dim)]">第 {safeIdx + 1} / {lines.length} 句{line.who ? ` · ${line.who}` : ""}</p>

      <ol className="mt-3 flex items-center gap-1.5" aria-label="练习步骤">
        {step.labels.map((label, i) => (
          <li key={label} className="flex flex-1 items-center gap-1.5">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] ${
              i === step.current ? "font-medium text-white" : i < step.current ? "text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
              style={i <= step.current ? { background: i === step.current ? ORANGE : "var(--good)" } : undefined}>
              {i < step.current ? <Check size={13} strokeWidth={2} /> : i + 1}
            </span>
            <span className={`truncate text-[13px] ${i === step.current ? "font-medium" : "text-[var(--dim)]"}`}>{label}</span>
            {i < step.labels.length - 1 && <span className="h-px flex-1 bg-[var(--border)]" aria-hidden />}
          </li>
        ))}
      </ol>

      {mode === "intensive" && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-label="播放这一句" onClick={playWithLoop}
              className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
              style={{ background: ORANGE }}>
              <Play size={16} strokeWidth={1.5} />播放这一句
            </button>
            <ToggleChip label="单句循环" value={loop} onChange={setLoop} />
          </div>
          <label className="mt-3.5 block text-sm text-[var(--dim)]" htmlFor="dictation-input">听写这一句（写假名或汉字都可以）</label>
          <div className="mt-1.5 flex gap-2">
            <input id="dictation-input" value={dictation} onChange={(e) => setDictation(e.target.value)}
              placeholder="听到什么写什么…" aria-label="听写输入"
              className="jp min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-base outline-none" />
            <button type="button" onClick={() => setRevealed(true)}
              className="shrink-0 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
              style={{ background: ORANGE }}>
              揭晓对照
            </button>
          </div>
          {revealed && (
            <div className="mt-3 rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
              {line.who && <div className="text-[13px] font-medium" style={{ color: ORANGE }}>{line.who}</div>}
              <div className="jp text-base leading-relaxed">{line.jp}</div>
              <div className="jp mt-0.5 text-sm text-[var(--dim)]">{line.reading}</div>
              <div className="mt-0.5 text-sm text-[var(--dim)]">{line.zh}</div>
              {dictation.trim() !== "" && (
                <div className="mt-1.5 text-sm" style={{ color: dictationOk ? "var(--good)" : "var(--bad)" }}>
                  {dictationOk ? "听写完全正确。" : "和原文有一点不一样，对照看看差在哪。"}
                </div>
              )}
              {safeIdx < lines.length - 1 && (
                <button type="button" onClick={() => goto(safeIdx + 1)}
                  className="mt-3 flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium text-white transition active:scale-95"
                  style={{ background: ORANGE }}>
                  下一句<ArrowRight size={15} strokeWidth={1.5} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {mode === "shadow" && (
        <div className="mt-4">
          <p className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm leading-relaxed" role="status">{shadowStatus}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="跟读留白时长">
            <span className="text-sm text-[var(--dim)]">留白</span>
            {[2, 3, 5, 8].map((v) => (
              <button key={v} type="button" aria-pressed={gap === v} aria-label={`留白 ${v} 秒`}
                onClick={() => setPrefs({ ...prefs, shadowGap: v })}
                className={`rounded-full px-3 py-1.5 text-sm transition active:scale-95 ${
                  gap === v ? "font-medium text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
                style={gap === v ? { background: ORANGE } : undefined}>
                {v}秒
              </button>
            ))}
            <span className="ml-auto"><ToggleChip label="原文" value={showText} onChange={setShowText} /></span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {shadowPhase === "playing" || shadowPhase === "gap" ? (
              <button type="button" onClick={pauseShadow}
                className="flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                <Pause size={15} strokeWidth={1.5} />暂停
              </button>
            ) : shadowPhase === "paused" ? (
              <button type="button" onClick={resumeShadow}
                className="flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                <Play size={15} strokeWidth={1.5} />继续
              </button>
            ) : (
              <button type="button" onClick={startShadow}
                className="flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                <Play size={15} strokeWidth={1.5} />从这一句开始跟读
              </button>
            )}
            {(shadowPhase === "playing" || shadowPhase === "gap" || shadowPhase === "paused") && (
              <button type="button" onClick={startShadow}
                className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm transition active:scale-95">
                <RotateCcw size={15} strokeWidth={1.5} />重来本句
              </button>
            )}
          </div>
          {showText && (
            <div className="mt-3 rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
              {line.who && <div className="text-[13px] font-medium" style={{ color: ORANGE }}>{line.who}</div>}
              <div className="jp text-base leading-relaxed">{line.jp}</div>
              <div className="jp mt-0.5 text-sm text-[var(--dim)]">{line.reading}</div>
              <div className="mt-0.5 text-sm text-[var(--dim)]">{line.zh}</div>
            </div>
          )}
        </div>
      )}

      {mode === "record" && (
        <div className="mt-4">
          <div className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
            {line.who && <div className="text-[13px] font-medium" style={{ color: ORANGE }}>{line.who}</div>}
            <div className="jp text-base leading-relaxed">{line.jp}</div>
            <div className="jp mt-0.5 text-sm text-[var(--dim)]">{line.reading}</div>
            <div className="mt-0.5 text-sm text-[var(--dim)]">{line.zh}</div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" aria-label="播放原声" onClick={() => playLine(safeIdx)}
              className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm transition active:scale-95">
              <Volume2 size={15} strokeWidth={1.5} />播放原声
            </button>
            {recState === "recording" ? (
              <button type="button" onClick={() => recorderRef.current?.stop()}
                className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: "var(--bad)" }}>
                <Square size={14} strokeWidth={1.5} />停止录音
              </button>
            ) : (
              <button type="button" onClick={() => void startRecording()}
                className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                <Mic size={15} strokeWidth={1.5} />{recState === "done" ? "重新录" : "录我的跟读"}
              </button>
            )}
            <span className="text-[13px] text-[var(--dim)]">录音只在本机，不上传</span>
          </div>
          {recState === "recording" && <p className="mt-2.5 text-sm" role="status" style={{ color: "var(--bad)" }}>录音中，照着上面这一句读出来…</p>}
          {recError && <p className="mt-2.5 text-sm leading-relaxed" style={{ color: "var(--bad)" }}>{recError}</p>}
          {recState === "done" && recUrl && (
            <div className="mt-3.5">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <audio ref={recAudioRef} controls src={recUrl} className="w-full" aria-label="我的跟读录音回放" />
              <button type="button" onClick={compareAlternate}
                className="mt-2.5 flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                <Play size={15} strokeWidth={1.5} />交替对比（原声 → 我的录音）
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function QuestionList({ questions: bank, mode, title, drawCount, bankKey }: {
  questions: ContentQuestion[]; mode: QuizMode; title: string;
  /** 题库化：bank 为完整题库，每次随机抽 drawCount 题，尽量避开上次抽到的 */
  drawCount?: number; bankKey?: string;
}) {
  const invalidate = useInvalidate();
  const draw = useCallback((): ContentQuestion[] => {
    if (!drawCount || drawCount >= bank.length) {
      return bank.map((q) => {
        const order = shuffleArr(q.options.map((_, i) => i));
        return { ...q, options: order.map((i) => q.options[i] as string), answer: order.indexOf(q.answer) };
      });
    }
    const withIds = bank.map((q, i) => ({ ...q, id: (q as BankQuestion).id ?? `${bankKey ?? title}-${i}` }));
    return drawFromBank(withIds, drawCount, bankKey ?? title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankKey, drawCount, title]);
  const [questions, setQuestions] = useState<ContentQuestion[]>(() => draw());
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const recorded = useRef(false);
  const redraw = () => {
    const next = draw();
    setQuestions(next);
    setPicked(next.map(() => null));
    recorded.current = false;
  };
  const answered = picked.filter((p) => p !== null).length;
  const score = questions.filter((q, i) => picked[i] === q.answer).length;
  useEffect(() => {
    if (answered === questions.length && questions.length > 0 && !recorded.current) {
      recorded.current = true;
      void api.recordQuiz({ mode, score, total: questions.length, today: todayStr() })
        .then(invalidate).catch(() => undefined);
    }
  }, [answered, questions.length, mode, score, invalidate]);
  return (
    <section className="mt-7" aria-label={title}>
      <div className="flex items-baseline gap-2">
        <h3 className="flex-1 text-base font-medium">{title} · {questions.length} 题</h3>
        <span className="text-sm text-[var(--dim)]">已答 {answered} / {questions.length}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="text-sm text-[var(--dim)]">
          答错的单词会记入错词本。{drawCount && bank.length > drawCount ? `题库 ${bank.length} 题，每次随机抽 ${drawCount} 题。` : ""}
        </p>
        {drawCount && bank.length > drawCount && (
          <button type="button" onClick={redraw} aria-label="换一组题"
            className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)] transition active:scale-95">
            <Shuffle size={14} strokeWidth={1.5} />换一组题
          </button>
        )}
      </div>
      <div className="mt-4 space-y-6">
        {questions.map((q, qi) => {
          const p = picked[qi] ?? null;
          return (
            <div key={qi}>
              <div className="jp text-base leading-relaxed">{qi + 1}. {q.q}</div>
              <div className="mt-2.5 space-y-2">
                {q.options.map((o, i) => (
                  <button key={i} type="button" disabled={p !== null}
                    aria-label={`第${qi + 1}题选项 ${o}`}
                    onClick={() => {
                      setPicked((prev) => prev.map((v, j) => (j === qi ? i : v)));
                      if (i !== q.answer) {
                        const w = resolveContentWord(q.word);
                        if (w) {
                          void api.recordQuizWrong({ wordId: w.id, today: todayStr() })
                            .then(invalidate).catch(() => undefined);
                        }
                      }
                    }}
                    className="jp w-full rounded-2xl border px-4 py-3 text-left text-base transition active:scale-[0.99]"
                    style={{
                      borderColor: p !== null && i === q.answer ? "var(--good)" : p === i ? "var(--bad)" : "var(--border)",
                      background: "var(--surface)",
                    }}>
                    {o}
                  </button>
                ))}
              </div>
              {p !== null && (
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--dim)]">
                  {p === q.answer ? "答对了。" : "答错了，已记入错词本（有对应单词时）。"}{q.explain}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {answered === questions.length && questions.length > 0 && (
        <div className="mt-6 rounded-3xl bg-[var(--surface)] px-5 py-4 text-center shadow-[0_0_0_1px_var(--border)]">
          <span className="text-lg font-medium">答对 {score} / {questions.length}</span>
          <span className="mt-0.5 block text-sm text-[var(--dim)]">成绩已记入测验记录</span>
        </div>
      )}
    </section>
  );
}
function ExternalResources({ items }: { items: ExternalResource[] }) {
  return (
    <section className="mt-9">
      <h2 className="text-base font-medium">外部资源精选</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">以下为外部网站内容，只外链、不搬运，点击在新页面打开。</p>
      <div className="mt-2 divide-y divide-[var(--border)]">
        {items.map((r) => (
          <a key={r.url} href={r.url} target="_blank" rel="noreferrer"
            aria-label={`打开外部资源 ${r.name}（来源：${r.source}）`}
            className="flex items-center gap-3.5 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]">
              <ArrowRight size={18} strokeWidth={1.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base leading-snug">{r.name}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{r.desc}</span>
              <span className="mt-0.5 block text-[13px] text-[var(--dim)]">来源：{r.source}</span>
            </span>
            <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
          </a>
        ))}
      </div>
    </section>
  );
}
function contentLength(lines: ContentLine[]): number {
  return lines.reduce((n, l) => n + l.jp.length, 0);
}
function toQuizItems(items: QuizContentItem[]): QuizItem[] {
  return items.map((it) => ({
    q: it.q,
    sub: it.section ? `原创模拟 · ${it.section}` : "原创模拟题",
    options: it.options,
    answer: it.answer,
    explain: it.explain,
    wordId: resolveContentWord(it.word)?.id,
    passage: it.passage,
    clipId: it.clipId,
  }));
}


// ---------- 课程：按《大家的日语初级1》三本配套教材第1–25课 ----------
// 主教材定主线，辅导用书补单词与讲解，标准习题集对应小练习。
// 本课单词、语法接现有内容；第1–25课会话/听力/阅读/小练习/文化已全部填满
// （contentBatch.ts / contentBatch2.ts / contentBatch4.ts）。
// 对齐教材场景与范围，内容原创，不逐字复制教材原文。
function SkeletonEmpty({ title, body }: { title: string; body: string }) {
  return (
    <div className="py-16 text-center">
      <div className="text-base font-medium">{title}</div>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]">{body}</p>
    </div>
  );
}

function ChipRow({ label, options, value, onChange }: {
  label: string; options: string[]; value: string; onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)}
          className={`rounded-full px-4 py-2 text-sm transition active:scale-95 ${
            value === o ? "font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"
          }`}
          style={value === o ? { background: ORANGE } : undefined}>
          {o}
        </button>
      ))}
    </div>
  );
}

function CoursePage() {
  const { state, bookId, courseBookId, cardMap, push, setCourseBookId, notify } = useApp();
  const course = COURSE_BOOKS[courseBookId] ?? COURSE_BOOKS.minna1;
  const book = bookMeta(state, bookId);
  const linked = bookId === courseBookId;
  const bookHasCourse = !!COURSE_BOOKS[bookId];
  const words = bookWords("minna1");
  const learnedWords = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  const wordsOfLesson = (no: number) => words.filter((w) => w.lesson === no);
  return (
    <div className="fade-in pb-10">
      <div className="flex items-center pt-4"><h1 className="flex-1 text-2xl font-medium">课程</h1><ManualButton manual={MANUALS.course} /></div>

      <div className="mt-5 rounded-3xl bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 text-[17px] font-medium leading-snug">《{course?.name}》配套课程</span>
          <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium"
            style={linked
              ? { background: "rgba(242,122,26,0.12)", color: ORANGE }
              : { background: "var(--surface-alt)", color: "var(--dim)" }}>
            {linked ? "与词书联动中" : "课程已保留"}
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
          {course?.range} · 主教材定主线，辅导用书补单词与讲解，标准习题集对应小练习。
        </p>
        <p className="mt-2 text-sm text-[var(--dim)]">
          语法已完成 {state.lessonsDone.length} / {LESSONS.length} 课 · 本课单词已学 {learnedWords} / {words.length} 词
        </p>
        {!linked && (
          <div className="mt-3.5 border-t border-[var(--border)] pt-3.5">
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              在学词书是《{book.name}》{bookHasCourse ? "，课程还没有同步过去。" : "，这本没有配套课程，课程保留在这一套。"}
              两边进度分别保存。
            </p>
            {bookHasCourse && (
              <button type="button"
                onClick={() => { setCourseBookId(bookId); notify(`课程已同步到《${book.name}》`); }}
                className="mt-3 rounded-full px-5 py-2.5 text-sm font-medium text-white transition active:scale-95"
                style={{ background: ORANGE }}>
                同步课程到《{book.name}》
              </button>
            )}
          </div>
        )}
      </div>

      <h2 className="mt-8 text-base font-medium">第1–25课</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">第1–25课各维度已全部填满（单词·语法·会话·听力·阅读·小练习·汉字·文化·复习清单），每课下方标明各维度状态。</p>
      <div className="mt-1 divide-y divide-[var(--border)]">
        {LESSONS.map((l) => {
          const lw = wordsOfLesson(l.lessonNo);
          const learned = lw.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
          const done = state.lessonsDone.includes(l.id);
          return (
            <button key={l.id} type="button" onClick={() => push({ kind: "courseLesson", lessonNo: l.lessonNo })}
              aria-label={`第${l.lessonNo}课 ${l.zh}`}
              className="flex w-full items-center gap-3.5 py-4 text-left">
              <span className="jp flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg">{l.glyph}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base">第{l.lessonNo}课 · {l.zh}</span>
                <span className="jp mt-0.5 block truncate text-sm text-[var(--dim)]">{l.jp} — {l.goal}</span>
                <span className="mt-0.5 block text-[13px] text-[var(--dim)]">
                  单词 {lw.length} 词 · 已学 {learned} · 语法 {l.points.length} 点
                </span>
                <DimensionChips lessonNo={l.lessonNo} />
              </span>
              {done && <Check size={18} strokeWidth={1.5} className="shrink-0 text-[var(--accent)]" />}
              <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const COURSE_SECTION_META = {
  dialogue: { label: "课文会话", icon: <MessageCircle size={19} strokeWidth={1.5} />,
    filledSub: "原创对话 · 注音/翻译/逐句朗读",
    body: "将按本课会话场景填充：对话与逐句朗读，场景与句型对齐主教材，句子为本站原创编写。" },
  listening: { label: "听力", icon: <Headphones size={19} strokeWidth={1.5} />,
    filledSub: "盲听答题 · 原文/注音/翻译分开开关 · 精听跟读",
    body: "将按本课填充：先听后答的课内听力，答错的单词记入错词本。" },
  reading: { label: "阅读", icon: <BookOpenText size={19} strokeWidth={1.5} />,
    filledSub: "短文 · 注音/翻译开关 · 生词可查",
    body: "将按本课填充：用本课单词和语法写的短文，生词可查并加入生词本。" },
  exercise: { label: "小练习", icon: <ListChecks size={19} strokeWidth={1.5} />,
    filledSub: "题库随机抽题 · 覆盖本课语法与词汇 · 错题进错词本",
    body: "将按标准习题集的本课练习范围填充；现在语法页里已有课后小检查可以先做。" },
  kanji: { label: "本课汉字", icon: <BookOpen size={19} strokeWidth={1.5} />,
    filledSub: "本课生词涉及的汉字 · 读音与词例 · 笔顺入口",
    body: "" },
  culture: { label: "生活文化", icon: <Bird size={19} strokeWidth={1.5} />,
    filledSub: "与本课场景配套的生活文化小知识",
    body: "将按本课场景填充生活文化小知识，本站原创编写。" },
  review: { label: "复习清单", icon: <Check size={19} strokeWidth={1.5} />,
    filledSub: "学完自检 · 勾选记住",
    body: "" },
} as const;

// 每课维度完成状态：第1–25课九个维度已全部填满；
// 汉字由本课生词涉及的汉字整理，全课次可看。
function lessonDimensions(lessonNo: number): { label: string; filled: boolean }[] {
  const filled = ALL_COURSE_CONTENT.some((c) => c.lessonNo === lessonNo);
  const culture = !!LESSON_CULTURE[lessonNo];
  return [
    { label: "单词", filled: true },
    { label: "语法", filled: true },
    { label: "会话", filled },
    { label: "听力", filled },
    { label: "阅读", filled },
    { label: "小练习", filled },
    { label: "汉字", filled: true },
    { label: "文化", filled: culture },
    { label: "复习清单", filled: culture },
  ];
}
function DimensionChips({ lessonNo }: { lessonNo: number }) {
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {lessonDimensions(lessonNo).map((d) => (
        <span key={d.label}
          className="rounded-full px-2 py-0.5 text-[11px] leading-relaxed"
          style={d.filled
            ? { background: "rgba(242,122,26,0.1)", color: ORANGE }
            : { background: "var(--surface-alt)", color: "var(--dim)" }}>
          {d.label}{d.filled ? " ✓" : " · 待填"}
        </span>
      ))}
    </span>
  );
}

// 本课汉字：该课生词涉及的全部汉字，带本课词例与读音；常用字补音读/训读，笔顺入口链 KanjiVG。
function LessonKanjiSection({ lessonNo }: { lessonNo: number }) {
  const { push } = useApp();
  const [showAll, setShowAll] = useState(false);
  const words = bookWords("minna1").filter((w) => w.lesson === lessonNo);
  const byChar = new Map<string, typeof words>();
  for (const w of words) {
    for (const ch of w.word) {
      if (/[一-鿿]/.test(ch)) {
        const arr = byChar.get(ch) ?? [];
        if (!arr.includes(w)) arr.push(w);
        byChar.set(ch, arr);
      }
    }
  }
  const entries = [...byChar.entries()].sort((a, b) => b[1].length - a[1].length);
  const shown = showAll ? entries : entries.slice(0, 12);
  return (
    <div>
      <p className="pt-2 text-sm leading-relaxed text-[var(--dim)]">
        本课生词涉及 {entries.length} 个汉字。先认重点字（在本课词里出现多的排前面），点词例看详情；
        笔顺动画数据来自 <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer" className="underline underline-offset-2">KanjiVG</a>，点开可查每个字的笔顺。
      </p>
      <div className="mt-3 divide-y divide-[var(--border)] rounded-3xl bg-[var(--surface)] px-5 shadow-[0_0_0_1px_var(--border)]">
        {shown.map(([ch, ws]) => {
          const known = KANJI.find((k) => k.char === ch);
          return (
            <div key={ch} className="flex items-start gap-4 py-3.5">
              <span className="jp w-12 shrink-0 text-center text-4xl leading-none">{ch}</span>
              <div className="min-w-0 flex-1">
                {known && <div className="jp text-sm">音 {known.on}　训 {known.kun}　<span className="text-[var(--dim)]">{known.zh}</span></div>}
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {ws.slice(0, 4).map((w) => (
                    <button key={w.id} type="button" onClick={() => push({ kind: "word", id: w.id })}
                      aria-label={`查看单词 ${w.word}`} className="text-left transition active:scale-95">
                      <span className="jp text-base text-[var(--accent)]">{w.word}</span>
                      <span className="jp ml-1 text-sm text-[var(--dim)]">{w.reading} · {w.zh}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {entries.length > 12 && (
        <button type="button" onClick={() => setShowAll(!showAll)}
          className="mt-4 w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-3 text-base transition active:scale-[0.99]">
          {showAll ? "收起" : `展开全部 ${entries.length} 个汉字`}
        </button>
      )}
    </div>
  );
}

function LessonCultureSection({ lessonNo }: { lessonNo: number }) {
  const [showReading, setShowReading] = useState(true);
  const culture = LESSON_CULTURE[lessonNo];
  const cultureJp = LESSON_CULTURE_JP[lessonNo];
  if (!culture) return <SkeletonEmpty title="生活文化" body="这一课的生活文化小知识还没有内容。" />;
  return (
    <div>
      {cultureJp && (
        <>
          <h2 className="jp pt-2 text-xl font-medium">{cultureJp.titleJp}</h2>
          {showReading && <p className="jp mt-0.5 text-sm text-[var(--dim)]">{cultureJp.titleReading}</p>}
        </>
      )}
      <p className="mt-1 text-[15px] text-[var(--dim)]">{culture.title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ToggleChip label="注音" value={showReading} onChange={setShowReading} />
      </div>
      {culture.body.map((para, i) => (
        <div key={i} className="mt-4">
          <BilingualNote jp={cultureJp?.body[i]?.jp} reading={cultureJp?.body[i]?.reading}
            zh={para} showReading={showReading} />
        </div>
      ))}
      <div className="mt-5 rounded-3xl bg-[var(--surface)] px-5 py-4 shadow-[0_0_0_1px_var(--border)]">
        <div className="text-[13px] font-medium" style={{ color: ORANGE }}>本课一句</div>
        <div className="jp mt-1 text-lg">{culture.phrase.jp}</div>
        <div className="jp mt-0.5 text-sm text-[var(--dim)]">{culture.phrase.reading}</div>
        <div className="mt-0.5 text-sm text-[var(--dim)]">{culture.phrase.zh}</div>
      </div>
      <p className="mt-4 text-sm text-[var(--dim)]">与本课场景配套的生活文化小知识，本站原创编写。</p>
    </div>
  );
}

// 本课复习清单：学完自检，勾选记住（存偏好）。
function LessonReviewSection({ lessonNo }: { lessonNo: number }) {
  const { prefs, setPrefs, push } = useApp();
  const lesson = LESSONS.find((l) => l.lessonNo === lessonNo) ?? (LESSONS[0] as (typeof LESSONS)[number]);
  const words = bookWords("minna1").filter((w) => w.lesson === lessonNo);
  const filled = ALL_COURSE_CONTENT.some((c) => c.lessonNo === lessonNo);
  const items: { key: string; label: string; go?: () => void }[] = [
    { key: "words", label: `本课单词 ${words.length} 词能认读、能说出意思`,
      go: () => push({ kind: "lessonWords", lessonNo }) },
    ...lesson.points.map((p, i) => ({
      key: `point${i}`, label: `句型「${p.pattern}」能自己造一句`,
      go: () => push({ kind: "lesson", id: lesson.id }),
    })),
    ...(filled ? [
      { key: "dialogue", label: "课文会话跟读一遍，注音关掉也能读",
        go: () => push({ kind: "courseSection", lessonNo, section: "dialogue" }) },
      { key: "listening", label: "课内听力盲听答对，原文对照过",
        go: () => push({ kind: "courseSection", lessonNo, section: "listening" }) },
      { key: "reading", label: "课内阅读读完，生词加进生词本",
        go: () => push({ kind: "courseSection", lessonNo, section: "reading" }) },
      { key: "exercise", label: "小练习做完，错题进错词本复习",
        go: () => push({ kind: "courseSection", lessonNo, section: "exercise" }) },
    ] : []),
    { key: "kanji", label: "本课汉字重点字能认、知道在本课词里的读音",
      go: () => push({ kind: "courseSection", lessonNo, section: "kanji" }) },
    ...(LESSON_CULTURE[lessonNo] ? [{
      key: "culture", label: "生活文化小知识看完，本课一句会说",
      go: () => push({ kind: "courseSection", lessonNo, section: "culture" }),
    }] : []),
  ];
  const checks = prefs.reviewChecks ?? {};
  const doneCount = items.filter((it) => checks[`l${lessonNo}-${it.key}`]).length;
  const toggle = (key: string) => {
    const k = `l${lessonNo}-${key}`;
    setPrefs({ ...prefs, reviewChecks: { ...checks, [k]: !checks[k] } });
  };
  return (
    <div>
      <p className="pt-2 text-sm leading-relaxed text-[var(--dim)]">
        学完这一课逐项自检，勾选会记住。已完成 {doneCount} / {items.length} 项。
      </p>
      <div className="mt-3 divide-y divide-[var(--border)] rounded-3xl bg-[var(--surface)] px-5 shadow-[0_0_0_1px_var(--border)]">
        {items.map((it) => {
          const on = !!checks[`l${lessonNo}-${it.key}`];
          return (
            <div key={it.key} className="flex items-center gap-3 py-3.5">
              <button type="button" role="checkbox" aria-checked={on} aria-label={`自检：${it.label}`}
                onClick={() => toggle(it.key)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition active:scale-95"
                style={on
                  ? { background: ORANGE, borderColor: ORANGE, color: "#fff" }
                  : { borderColor: "var(--border)", color: "transparent" }}>
                <Check size={15} strokeWidth={2} />
              </button>
              <span className={`min-w-0 flex-1 text-[15px] leading-relaxed ${on ? "text-[var(--dim)] line-through" : ""}`}>
                {it.label}
              </span>
              {it.go && (
                <button type="button" onClick={it.go} aria-label={`去复习：${it.label}`}
                  className="shrink-0 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm text-[var(--dim)] transition active:scale-95">
                  去复习
                </button>
              )}
            </div>
          );
        })}
      </div>
      {doneCount === items.length && (
        <p className="mt-4 text-center text-base font-medium" style={{ color: ORANGE }}>
          这一课全部自检完成，可以进下一课了。
        </p>
      )}
    </div>
  );
}

function CourseLessonScreen({ lessonNo }: { lessonNo: number }) {
  const { state, cardMap, push } = useApp();
  const lesson = LESSONS.find((l) => l.lessonNo === lessonNo) ?? (LESSONS[0] as (typeof LESSONS)[number]);
  const lw = bookWords("minna1").filter((w) => w.lesson === lesson.lessonNo);
  const learned = lw.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  const done = state.lessonsDone.includes(lesson.id);
  const filled = ALL_COURSE_CONTENT.some((c) => c.lessonNo === lesson.lessonNo);
  return (
    <div className="fade-in pb-10">
      <BackBar title={`第${lesson.lessonNo}课 · ${lesson.zh}`} manual={MANUALS.courseLesson} />
      <p className="jp pt-2 text-sm text-[var(--dim)]">{lesson.jp}</p>
      <p className="mt-1 text-[15px] leading-relaxed">{lesson.goal}</p>
      <p className="mt-2 text-sm text-[var(--dim)]">
        {filled
          ? "本课各维度已填满：单词、语法、会话、听力、阅读、小练习、汉字、文化、复习清单都可以学了。内容对齐三本配套教材的范围与场景，为本站原创编写。"
          : "本课单词、语法、汉字已可用。"}
      </p>
      <div className="mt-4 divide-y divide-[var(--border)]">
        <RowLink icon={<BookOpen size={19} strokeWidth={1.5} />} label="本课单词"
          sub={`第${lesson.lessonNo}课 · 已学 ${learned} / ${lw.length} 词`}
          onClick={() => push({ kind: "lessonWords", lessonNo: lesson.lessonNo })} />
        <RowLink icon={<GraduationCap size={19} strokeWidth={1.5} />} label="语法"
          sub={`${lesson.points.length} 个语法点 · 每点 3 句例句${done ? " · 已完成" : ""}`}
          onClick={() => push({ kind: "lesson", id: lesson.id })} />
        {(["dialogue", "listening", "reading", "exercise", "kanji", "culture", "review"] as const).map((key) => {
          const dimFilled = lessonDimensions(lesson.lessonNo).find(
            (d) => d.label === COURSE_SECTION_META[key].label.replace("本课", ""))?.filled
            ?? (key === "kanji" || key === "review" ? true : filled);
          return (
            <RowLink key={key} icon={COURSE_SECTION_META[key].icon} label={COURSE_SECTION_META[key].label}
              sub={dimFilled ? COURSE_SECTION_META[key].filledSub : "分批填充中 · 先学本课单词和语法"}
              onClick={() => push({ kind: "courseSection", lessonNo: lesson.lessonNo, section: key })} />
          );
        })}
      </div>
    </div>
  );
}

function CourseSectionScreen({ lessonNo, section }: {
  lessonNo: number; section: keyof typeof COURSE_SECTION_META;
}) {
  const { push } = useApp();
  const lesson = LESSONS.find((l) => l.lessonNo === lessonNo) ?? (LESSONS[0] as (typeof LESSONS)[number]);
  const meta = COURSE_SECTION_META[section];
  const content = ALL_COURSE_CONTENT.find((c) => c.lessonNo === lesson.lessonNo);
  const [showReading, setShowReading] = useState(true);
  const [showZh, setShowZh] = useState(true);
  if (section === "kanji" || section === "culture" || section === "review") {
    return (
      <div className="fade-in pb-12">
        <BackBar title={`第${lesson.lessonNo}课 · ${meta.label}`} manual={MANUALS.courseLesson} />
        {section === "kanji" && <LessonKanjiSection lessonNo={lesson.lessonNo} />}
        {section === "culture" && <LessonCultureSection lessonNo={lesson.lessonNo} />}
        {section === "review" && <LessonReviewSection lessonNo={lesson.lessonNo} />}
      </div>
    );
  }
  if (!content) {
    return (
      <div className="fade-in pb-10">
        <BackBar title={`第${lesson.lessonNo}课 · ${meta.label}`} manual={MANUALS.courseLesson} />
        <SkeletonEmpty title={`${meta.label}分批填充中`}
          body={`第${lesson.lessonNo}课的${meta.label}还没有内容。${meta.body}`} />
        <div className="mx-auto flex max-w-sm flex-col gap-2.5">
          <button type="button" onClick={() => push({ kind: "lessonWords", lessonNo: lesson.lessonNo })}
            className="w-full rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
            style={{ background: ORANGE }}>
            先学本课单词
          </button>
          <button type="button" onClick={() => push({ kind: "lesson", id: lesson.id })}
            className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-3.5 text-base transition active:scale-[0.99]">
            先学本课语法
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="fade-in pb-12">
      <BackBar title={`第${lesson.lessonNo}课 · ${meta.label}`} manual={MANUALS.courseLesson} />
      {section === "dialogue" && (
        <>
          <h2 className="jp pt-2 text-xl font-medium">{content.dialogue.title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{content.dialogue.scene}</p>
          <div className="mt-4">
            <DialoguePlayer lines={content.dialogue.lines} playLabel="全部播放" defaultShowText
              lineClipIds={content.dialogue.lines.map((_, i) => `c${lesson.lessonNo}-d${i}`)} />
          </div>
        </>
      )}
      {section === "listening" && (
        <>
          <h2 className="jp pt-2 text-xl font-medium">{content.listening.title}</h2>
          <div className="mt-4">
            <DialoguePlayer lines={content.listening.lines} playLabel="播放听力"
              wholeClipId={content.listening.clipId}
              lineClipIds={content.listening.lines.map((_, i) => `${content.listening.clipId}-l${i}`)} />
          </div>
          <QuestionList mode="course" title="理解题" drawCount={content.listening.questions.length}
            bankKey={`course${lesson.lessonNo}-listening`}
            questions={expandListeningBank(content.listening.questions, content.listening.lines, content.reading.vocab, `course${lesson.lessonNo}-listening`)} />
        </>
      )}
      {section === "reading" && (
        <>
          <h2 className="jp pt-2 text-xl font-medium">{content.reading.title}</h2>
          <p className="mt-1.5 text-sm text-[var(--dim)]">
            用本课单词和语法写的短文 · 约 {contentLength(content.reading.lines)} 字 · 生词 {content.reading.vocab.length} 个
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ToggleChip label="注音" value={showReading} onChange={setShowReading} />
            <ToggleChip label="翻译" value={showZh} onChange={setShowZh} />
          </div>
          <div className="mt-4">
            <ContentLines lines={content.reading.lines} showReading={showReading} showZh={showZh} />
          </div>
          <QuestionList mode="course" title="理解题" drawCount={content.reading.questions.length}
            bankKey={`course${lesson.lessonNo}-reading`}
            questions={expandContentBank(content.reading.questions, content.reading.lines, content.reading.vocab, `course${lesson.lessonNo}-reading`)} />
          <ArticleAnalysis noteKey={`course${lesson.lessonNo}`} lines={content.reading.lines} showReading={showReading} />
          <VocabChips words={content.reading.vocab} />
        </>
      )}
      {section === "exercise" && (
        <>
          <p className="pt-2 text-sm leading-relaxed text-[var(--dim)]">
            覆盖本课语法与词汇的小练习（本站原创题，对齐标准习题集的本课范围），题库随机抽题。
          </p>
          <QuestionList mode="course" title="小练习" drawCount={content.exercise.length}
            bankKey={`course${lesson.lessonNo}-exercise`}
            questions={expandContentBank(content.exercise, [...content.dialogue.lines, ...content.reading.lines], content.reading.vocab, `course${lesson.lessonNo}-exercise`)} />
        </>
      )}
    </div>
  );
}

// 文章解析：分板块独立窗口卡片（主旨卡/重点语法卡每点一小卡/难句拆解卡/文化注卡），
// 各自折叠；生词只在文末统一一张表，解析里不重复列词。
function AnalysisCard({ title, sub, defaultOpen = false, children }: {
  title: string; sub?: string; defaultOpen?: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="mt-3 rounded-3xl bg-[var(--surface)] shadow-[0_0_0_1px_var(--border)]" aria-label={title}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 px-5 py-3.5 text-left transition active:scale-[0.995]">
        <span className="flex-1 text-base font-medium">{title}</span>
        {sub && <span className="text-sm text-[var(--dim)]">{sub}</span>}
        <ChevronDown size={17} strokeWidth={1.5} className={`text-[var(--dim)] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="fade-in px-5 pb-4">{children}</div>}
    </section>
  );
}
/** 双语说明：日文在上（注音跟阅读页开关）、中文在下 */
function BilingualNote({ jp, reading, zh, showReading }: {
  jp?: string; reading?: string; zh: string; showReading: boolean;
}) {
  return (
    <div>
      {jp && <p className="jp text-[15px] leading-relaxed">{jp}</p>}
      {jp && showReading && reading && (
        <p className="jp mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{reading}</p>
      )}
      <p className={`${jp ? "mt-1.5 " : ""}text-[15px] leading-relaxed text-[var(--dim)]`}>{zh}</p>
    </div>
  );
}
function ArticleAnalysis({ noteKey, lines, showReading }: {
  noteKey: string; lines: ContentLine[]; showReading: boolean;
}) {
  const { push } = useApp();
  const note = ARTICLE_NOTES[noteKey];
  const noteJp = ARTICLE_NOTES_JP[noteKey];
  const hits = grammarHitsOf(lines);
  const hard = hardSentencesOf(lines);
  return (
    <div className="mt-8" aria-label="文章解析">
      <h3 className="flex items-center gap-2 text-base font-medium">
        <BookOpenText size={18} strokeWidth={1.5} style={{ color: ORANGE }} />文章解析
      </h3>
      {note && (
        <AnalysisCard title="主旨" sub="结构与大意" defaultOpen>
          <BilingualNote jp={noteJp?.gistJp} reading={noteJp?.gistReading}
            zh={note.gist} showReading={showReading} />
        </AnalysisCard>
      )}
      {hits.length > 0 && (
        <AnalysisCard title="重点语法" sub={`${hits.length} 个语法点`}>
          <div className="space-y-2.5">
            {hits.map((h) => {
              const lesson = h.lessonNo > 0 ? LESSONS.find((l) => l.lessonNo === h.lessonNo) : undefined;
              return (
                <div key={h.pattern} className="rounded-2xl bg-[var(--surface-alt)] px-4 py-3">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="jp text-base font-medium">{h.pattern}</span>
                    {lesson ? (
                      <button type="button" onClick={() => push({ kind: "lesson", id: lesson.id })}
                        aria-label={`去语法库看第${h.lessonNo}课`}
                        className="text-sm text-[var(--accent)] underline underline-offset-2">
                        语法库第{h.lessonNo}课
                      </button>
                    ) : h.level ? (
                      <button type="button" onClick={() => push({ kind: "grammar" })}
                        aria-label={`去语法库看 ${h.level} 语法`}
                        className="text-sm text-[var(--accent)] underline underline-offset-2">
                        语法库 {h.level}
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{h.explain}</p>
                  <p className="jp mt-1.5 rounded-xl px-3 py-2 text-[15px] leading-relaxed"
                    style={{ background: "rgba(242,122,26,0.08)" }}>
                    文中原句：{h.sentence}
                  </p>
                </div>
              );
            })}
          </div>
        </AnalysisCard>
      )}
      {hard.length > 0 && (
        <AnalysisCard title="难句拆解" sub={`${hard.length} 句`}>
          <div className="space-y-3.5">
            {hard.map((h) => (
              <div key={h.jp}>
                <div className="jp flex flex-wrap gap-1.5">
                  {h.chunks.map((c, i) => (
                    <span key={i} className="rounded-lg bg-[var(--surface-alt)] px-2 py-1 text-[15px]">{c}</span>
                  ))}
                </div>
                <div className="jp mt-1.5 text-sm text-[var(--dim)]">{h.reading}</div>
                <div className="mt-0.5 text-sm text-[var(--dim)]">{h.zh}</div>
              </div>
            ))}
          </div>
        </AnalysisCard>
      )}
      {note?.culture && (
        <AnalysisCard title="文化小注" sub="背景">
          <BilingualNote jp={noteJp?.cultureJp} reading={noteJp?.cultureReading}
            zh={note.culture} showReading={showReading} />
        </AnalysisCard>
      )}
      <p className="mt-3 text-sm text-[var(--dim)]">重点词汇在下方生词表统一列出，可点词看详情、加入生词本。</p>
    </div>
  );
}

// ---------- 专项：阅读馆 / 听力馆 / 语法库 / 测验 ----------
function SpecialPage() {
  const { push } = useApp();
  const entries = [
    { label: "阅读馆", sub: `共 ${ALL_READING_ITEMS.length} 篇 · 短篇/长篇/新闻/访谈/科普/故事/生活`,
      icon: <BookOpenText size={22} strokeWidth={1.5} />, onClick: () => push({ kind: "hall", hall: "reading" }) },
    { label: "听力馆", sub: `共 ${ALL_LISTENING_ITEMS.length} 组 · 日常会话/新闻/访谈/科普/故事/考试听力`,
      icon: <Headphones size={22} strokeWidth={1.5} />, onClick: () => push({ kind: "hall", hall: "listening" }) },
    { label: "语法库", sub: `教材 25 课 ${LESSONS.reduce((n, l) => n + l.points.length, 0)} 点 · N4/N3/N2 共 ${Object.values(GRAMMAR_EXPAND).reduce((n, us) => n + us.reduce((m, u) => m + u.points.length, 0), 0)} 点`,
      icon: <GraduationCap size={22} strokeWidth={1.5} />, onClick: () => push({ kind: "grammar" }) },
    { label: "测验", sub: "N5–N2 分项题库与模拟试卷 · 原创模拟",
      icon: <Target size={22} strokeWidth={1.5} />, onClick: () => push({ kind: "quizHub" }) },
  ];
  return (
    <div className="fade-in pb-10">
      <div className="flex items-center pt-4"><h1 className="flex-1 text-2xl font-medium">专项</h1><ManualButton manual={MANUALS.special} /></div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">不受教材课次限制，专门集中练一种。</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {entries.map((e) => (
          <button key={e.label} type="button" onClick={e.onClick} aria-label={`进入${e.label}`}
            className="rounded-3xl bg-[var(--surface)] px-5 py-5 text-left shadow-[0_0_0_1px_var(--border)] transition active:scale-[0.99]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--accent)]"
              style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>{e.icon}</span>
            <span className="mt-3.5 block text-[17px] font-medium">{e.label}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">{e.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const HALL_META = {
  reading: {
    title: "阅读馆", manual: () => MANUALS.reading,
    categories: ["全部", "短篇", "长篇", "新闻", "人物访谈", "科普", "故事", "生活"],
    intro: `共 ${ALL_READING_ITEMS.length} 篇原创分级阅读（N5–N2 每级 12 篇）。「新闻」为新闻式练习短文，不是真实新闻。`,
  },
  listening: {
    title: "听力馆", manual: () => MANUALS.listening,
    categories: ["全部", "日常会话", "新闻", "访谈", "科普", "故事", "考试听力"],
    intro: `共 ${ALL_LISTENING_ITEMS.length} 组原创听力（N5–N2 每级 12 组，16 种声线），内置预录音频，先听后答。`,
  },
} as const;
const HALL_LEVELS = ["全部难度", "N5", "N4", "N3", "N2"];

function HallScreen({ hall }: { hall: "reading" | "listening" }) {
  const { push } = useApp();
  const meta = HALL_META[hall];
  const [cat, setCat] = useState("全部");
  const [level, setLevel] = useState("全部难度");
  const items = hall === "reading" ? ALL_READING_ITEMS : ALL_LISTENING_ITEMS;
  const filtered = items.filter((it) =>
    (cat === "全部" || it.category === cat) && (level === "全部难度" || it.level === level));
  return (
    <div className="fade-in pb-12">
      <BackBar title={meta.title} manual={meta.manual()} />
      <p className="pt-2 text-sm leading-relaxed text-[var(--dim)]">{meta.intro}</p>
      <div className="pt-4">
        <ChipRow label={`${meta.title}分类`} options={[...meta.categories]} value={cat} onChange={setCat} />
      </div>
      <div className="pt-3">
        <ChipRow label={`${meta.title}难度`} options={HALL_LEVELS} value={level} onChange={setLevel} />
      </div>
      {filtered.length === 0 ? (
        <SkeletonEmpty title="这个筛选下还没有材料" body="换个分类或难度看看；后续批次会继续填充。" />
      ) : (
        <div className="mt-3 divide-y divide-[var(--border)]">
          {filtered.map((it) => (
            <button key={it.id} type="button" onClick={() => push({ kind: "hallItem", hall, id: it.id })}
              aria-label={`打开${it.title}`}
              className="flex w-full items-center gap-3.5 py-4 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]">
                {hall === "reading" ? <BookOpenText size={19} strokeWidth={1.5} /> : <Headphones size={19} strokeWidth={1.5} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="jp block text-base leading-snug">{it.title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">{it.intro}</span>
                <span className="mt-0.5 block text-[13px] text-[var(--dim)]">
                  {it.category} · {it.level} · 约 {contentLength(it.lines)} 字 · 生词 {it.vocab.length} 个 · {it.questions.length} 题
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
            </button>
          ))}
        </div>
      )}
      <ExternalResources items={hall === "reading" ? READING_EXTERNAL : LISTENING_EXTERNAL} />
    </div>
  );
}

function HallItemScreen({ hall, id }: { hall: "reading" | "listening"; id: string }) {
  const [showReading, setShowReading] = useState(true);
  const [showZh, setShowZh] = useState(false);
  if (hall === "reading") {
    const item = ALL_READING_ITEMS.find((r) => r.id === id) ?? ALL_READING_ITEMS[0];
    if (!item) return null;
    return (
      <div className="fade-in pb-12">
        <BackBar title="阅读馆" manual={MANUALS.reading} />
        <h2 className="jp pt-2 text-xl font-medium leading-snug">{item.title}</h2>
        <p className="mt-1.5 text-sm text-[var(--dim)]">
          {item.category} · {item.level} · 约 {contentLength(item.lines)} 字 · 生词 {item.vocab.length} 个
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{item.intro}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ToggleChip label="注音" value={showReading} onChange={setShowReading} />
          <ToggleChip label="翻译" value={showZh} onChange={setShowZh} />
        </div>
        <div className="mt-4">
          <ContentLines lines={item.lines} showReading={showReading} showZh={showZh} />
        </div>
        <QuestionList mode="reading" title="理解题" drawCount={item.questions.length}
          bankKey={`hall-${item.id}`}
          questions={expandContentBank(item.questions, item.lines, item.vocab, `hall-${item.id}`)} />
        <ArticleAnalysis noteKey={item.id} lines={item.lines} showReading={showReading} />
        <VocabChips words={item.vocab} />
      </div>
    );
  }
  const item = ALL_LISTENING_ITEMS.find((h) => h.id === id) ?? ALL_LISTENING_ITEMS[0];
  if (!item) return null;
  return (
    <div className="fade-in pb-12">
      <BackBar title="听力馆" manual={MANUALS.listening} />
      <h2 className="jp pt-2 text-xl font-medium leading-snug">{item.title}</h2>
      <p className="mt-1.5 text-sm text-[var(--dim)]">
        {item.category} · {item.level} · 约 {contentLength(item.lines)} 字 · 生词 {item.vocab.length} 个
      </p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{item.intro}</p>
      <div className="mt-4">
        <DialoguePlayer lines={item.lines} playLabel="播放听力" wholeClipId={item.clipId}
          lineClipIds={item.lines.map((_, i) => `${item.clipId}-l${i}`)} />
      </div>
      <QuestionList mode="listening" title="理解题" drawCount={item.questions.length}
        bankKey={`hall-${item.id}`}
        questions={expandListeningBank(item.questions, item.lines, item.vocab, `hall-${item.id}`)} />
      <VocabChips words={item.vocab} />
    </div>
  );
}

function QuizHubScreen() {
  const { state, cardMap, push } = useApp();
  const [level, setLevel] = useState("N5");
  const wrong = ALL_WORDS.filter((w) => isInWrongBook(cardMap.get(w.id)));
  const sections = ["文字·词汇", "语法", "阅读", "听力"];
  const bank = SECTION_ITEMS_BY_LEVEL[level];
  const mocks = MOCK_BY_LEVEL[level] ?? [];
  return (
    <div className="fade-in pb-12">
      <BackBar title="测验" manual={MANUALS.quizHub} />
      <div className="pt-4">
        <ChipRow label="测验级别" options={["N5", "N4", "N3", "N2", "N1"]} value={level} onChange={setLevel} />
      </div>

      <h2 className="mt-7 text-base font-medium">{level} 分项练习</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        {bank ? "原创模拟题，答错的单词记入错词本，成绩记入记录。" : `${level} 分项分批填充中，先做 N5–N2 分项或原创模拟题。`}
      </p>
      <div className="divide-y divide-[var(--border)]">
        {sections.map((sec) => (
          <RowLink key={sec} icon={<Target size={19} strokeWidth={1.5} />} label={sec}
            sub={bank ? `原创模拟 · 题库 ${bank[sec]?.length ?? 0} 题，每次随机抽 ${Math.min(10, bank[sec]?.length ?? 0)} 题` : "分批填充中"}
            onClick={() => push({ kind: "quizSection", level, section: sec })} />
        ))}
      </div>

      <h2 className="mt-8 text-base font-medium">试卷</h2>
      <div className="divide-y divide-[var(--border)]">
        {mocks.length ? mocks.map((m, i) => (
          <RowLink key={m.label} icon={<FileText size={19} strokeWidth={1.5} />} label={m.label}
            sub={`${level} 原创模拟 · ${m.items.length} 题（文字·词汇/语法/阅读/听力）`}
            onClick={() => push({ kind: "quizSection", level, section: i === 0 ? "模拟试卷" : "模拟试卷第二套" })} />
        )) : (
          <RowLink icon={<FileText size={19} strokeWidth={1.5} />} label="模拟试卷"
            sub={`${level} · 分批填充中`}
            onClick={() => push({ kind: "quizSection", level, section: "模拟试卷" })} />
        )}
        <RowLink icon={<Newspaper size={19} strokeWidth={1.5} />} label="历年试卷"
          sub="JLPT 官方样题入口待官网恢复（jlpt.jp 维护中）"
          onClick={() => push({ kind: "quizSection", level, section: "历年试卷" })} />
      </div>

      <h2 className="mt-8 text-base font-medium">现在就能做</h2>
      <div className="divide-y divide-[var(--border)]">
        <RowLink icon={<ListChecks size={19} strokeWidth={1.5} />} label="原创模拟题"
          sub="每轮 10 题 · 非历年真题"
          onClick={() => push({ kind: "quiz" })} />
        <RowLink icon={<BookOpen size={19} strokeWidth={1.5} />} label="单元测"
          sub="按在学词书课次/单元出 10 题"
          onClick={() => push({ kind: "unitTest" })} />
      </div>

      <h2 className="mt-8 text-base font-medium">记录</h2>
      <div className="divide-y divide-[var(--border)]">
        <RowLink icon={<Trophy size={19} strokeWidth={1.5} />} label="成绩记录"
          sub={state.quizzes.length
            ? `共 ${state.quizzes.length} 次 · 最近一次 ${state.quizzes[0]?.score}/${state.quizzes[0]?.total}`
            : "还没有测验成绩"}
          onClick={() => push({ kind: "quizHistory" })} />
        <RowLink icon={<X size={19} strokeWidth={1.5} />} label="错题记录"
          sub={`错词本 ${wrong.length} 词 · 按出错时间复习`}
          onClick={() => push({ kind: "list", words: wrong, title: "错词本" })} />
      </div>
    </div>
  );
}

function QuizSectionScreen({ level, section }: { level: string; section: string }) {
  const { push } = useApp();
  const bank = SECTION_ITEMS_BY_LEVEL[level]?.[section];
  if (bank) {
    const drawCount = Math.min(10, bank.length);
    const withIds = bank.map((q, i) => ({ ...q, id: `${level.toLowerCase()}-${section}-${i}` }));
    return (
      <QuizRunner key={`${level}-${section}`}
        items={toQuizItems(drawFromBank(withIds, drawCount, `${level.toLowerCase()}-section-${section}`))}
        title={`${level} ${section} · 原创模拟（题库 ${bank.length} 题抽 ${drawCount} 题）`} mode="section" />
    );
  }
  const mocks = MOCK_BY_LEVEL[level] ?? [];
  const mockIdx = section === "模拟试卷" ? 0 : section === "模拟试卷第二套" ? 1 : -1;
  const mock = mockIdx >= 0 ? mocks[mockIdx] : undefined;
  if (mock) {
    return (
      <QuizRunner key={`${level}-mock${mockIdx}`} items={toQuizItems(mock.items)}
        title={`${level} ${mock.label} · 原创模拟`} mode="mock" />
    );
  }
  const isPast = section === "历年试卷";
  return (
    <div className="fade-in pb-12">
      <BackBar title={`${level} · ${section}`} manual={MANUALS.quizHub} />
      <SkeletonEmpty
        title={isPast ? "历年试卷待官方入口恢复" : `${level} ${section}分批填充中`}
        body={isPast
          ? "JLPT 官方样题入口待官网恢复（jlpt.jp 维护中）。恢复前这里不放链接、不搬真题，也不编造年份与题目；先做本站原创模拟题与 N5–N2 模拟试卷。"
          : `N5–N2 分项与模拟试卷已填好，${level} 将在后续批次填充。做错的单词会按既有规则记入错词本。`}
      />
      <div className="mx-auto max-w-sm">
        <button type="button" onClick={() => push({ kind: "quizSection", level: "N2", section: "模拟试卷" })}
          className="w-full rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
          style={{ background: ORANGE }}>
          先做 N2 模拟试卷
        </button>
      </div>
    </div>
  );
}

function QuizHistoryScreen() {
  const { state } = useApp();
  return (
    <div className="fade-in pb-10">
      <BackBar title="成绩记录" manual={MANUALS.quizHistory} />
      {state.quizzes.length === 0 ? (
        <SkeletonEmpty title="还没有测验成绩" body="做完分项练习、模拟试卷、课程练习或阅读/听力理解题，成绩会记在这里。" />
      ) : (
        <div className="divide-y divide-[var(--border)] pt-1">
          {state.quizzes.map((q) => (
            <div key={q.id} className="flex items-center gap-3.5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]">
                <Trophy size={18} strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base">{{ vocab: "单元测", course: "课程练习", reading: "阅读馆理解题", listening: "听力馆理解题", section: "分项练习", mock: "模拟试卷", grammar: "语法测验", kanji: "汉字测验", spelling: "拼写测试", mixed: "原创模拟题" }[q.mode] ?? "原创模拟题"}</span>
                <span className="mt-0.5 block text-sm text-[var(--dim)]">{q.day}</span>
              </span>
              <span className="shrink-0 text-lg font-medium tabular-nums">
                {q.score}<span className="text-sm font-normal text-[var(--dim)]"> / {q.total}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- 我的内容 ----------
function RowLink({ icon, label, sub, onClick }: { icon: ReactNode; label: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 py-4 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-base">{label}</span>
        {sub && <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">{sub}</span>}
      </span>
      <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
    </button>
  );
}

function ContentPage({ embedded = false }: { embedded?: boolean }) {
  const { state, bookId, cardMap, push, notify } = useApp();
  const invalidate = useInvalidate();
  const [newBookName, setNewBookName] = useState("");
  const [bookError, setBookError] = useState<string | null>(null);
  const studied = ALL_WORDS.filter((w) => isStudied(cardMap.get(w.id)));
  const recent = studied.filter((w) => {
    const d = cardMap.get(w.id)?.learnedDay;
    return d && d >= todayStr(-6);
  });
  const newbook = ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook);
  const favs = ALL_WORDS.filter((w) => cardMap.get(w.id)?.favorite);
  const wrongCount = (id: string) => (cardMap.get(id)?.answerWrong ?? 0) + (cardMap.get(id)?.spellWrong ?? 0);
  const wrong = ALL_WORDS.filter((w) => isInWrongBook(cardMap.get(w.id)))
    .sort((a, b) => wrongCount(b.id) - wrongCount(a.id));
  const preview = bookWords(bookId).filter((w) => !isStudied(cardMap.get(w.id))).slice(0, 30);
  const book = bookMeta(state, bookId);

  return (
    <div className="fade-in pb-10">
      {!embedded && (
        <div className="flex items-center pt-4"><h1 className="flex-1 text-2xl font-medium">我的内容</h1><ManualButton manual={MANUALS.content} /></div>
      )}
      <div className="mt-2 divide-y divide-[var(--border)]">
        <RowLink icon={<Headphones size={19} strokeWidth={1.5} />} label="随身听 · 回顾"
          sub={`已学 ${studied.length} 词`}
          onClick={() => studied.length ? push({ kind: "listen", words: studied, title: "随身听 · 回顾" }) : notify("还没有已学单词，先去 Learn 一组")} />
        <RowLink icon={<Headphones size={19} strokeWidth={1.5} />} label="随身听 · 预习"
          sub={`接下来 ${preview.length} 个新词`}
          onClick={() => preview.length ? push({ kind: "listen", words: preview, title: "随身听 · 预习" }) : notify("在学词书已学完")} />
        <RowLink icon={<PenLine size={19} strokeWidth={1.5} />} label="听写"
          sub={`已学 ${studied.length} 词`}
          onClick={() => studied.length ? push({ kind: "dictation", words: shuffle(studied), title: "听写" }) : notify("还没有已学单词")} />
        <RowLink icon={<ListChecks size={19} strokeWidth={1.5} />} label="单元测"
          sub={`按《${book?.name ?? ""}》课次/单元出题`}
          onClick={() => push({ kind: "unitTest" })} />
        <RowLink icon={<BookOpen size={19} strokeWidth={1.5} />} label="在学词书"
          sub={book?.name}
          onClick={() => push({ kind: "book", bookId })} />
        <RowLink icon={<Clock size={19} strokeWidth={1.5} />} label="近日已学"
          sub={`最近 7 天学了 ${recent.length} 词`}
          onClick={() => push({ kind: "learnedList", which: "recent" })} />
        <RowLink icon={<Layers size={19} strokeWidth={1.5} />} label="全部已学"
          sub={`累计 ${studied.length} 词`}
          onClick={() => push({ kind: "learnedList", which: "all" })} />
      </div>

      <h2 className="mt-8 text-xs tracking-widest text-[var(--dim)]">单词本</h2>
      <div className="divide-y divide-[var(--border)]">
        <RowLink icon={<Bookmark size={19} strokeWidth={1.5} />} label="生词本" sub={`${newbook.length} 词`}
          onClick={() => push({ kind: "list", words: newbook, title: "生词本" })} />
        <RowLink icon={<Star size={19} strokeWidth={1.5} />} label="收藏" sub={`${favs.length} 词`}
          onClick={() => push({ kind: "list", words: favs, title: "收藏" })} />
        <RowLink icon={<X size={19} strokeWidth={1.5} />} label="错词本" sub={`${wrong.length} 词`}
          onClick={() => push({ kind: "list", words: wrong, title: "错词本" })} />
        {state.wordbooks.map((b) => (
          <RowLink key={b.id} icon={<BookOpen size={19} strokeWidth={1.5} />} label={b.name} sub={`${b.wordIds.length} 词`}
            onClick={() => push({
              kind: "list", title: b.name, customBookId: b.id,
              words: b.wordIds.map((id) => wordById.get(id)).filter((w): w is VWord => !!w),
            })} />
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input {...FIELDS.createWordbook.name} value={newBookName} onChange={(e) => { setNewBookName(e.target.value); setBookError(null); }}
          aria-label="新单词本名称" placeholder="新建单词本，如：考试易错词"
          className="h-11 flex-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 text-sm outline-none focus:border-[var(--accent)]" />
        <button type="button" aria-label="创建单词本"
          onClick={async () => {
            if (!newBookName.trim()) { setBookError("先给单词本起个名字"); return; }
            const name = newBookName.trim();
            const { id } = await api.createWordbook({ name });
            setNewBookName(""); invalidate(); notify(`单词本「${name}」已创建`);
            push({ kind: "list", title: name, customBookId: id, words: [] });
          }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
          <Plus size={19} strokeWidth={1.5} />
        </button>
      </div>
      {bookError && <p className="mt-1.5 text-sm" style={{ color: "var(--bad)" }}>{bookError}</p>}

      <h2 className="mt-8 text-xs tracking-widest text-[var(--dim)]">句库与笔记</h2>
      <div className="divide-y divide-[var(--border)]">
        <RowLink icon={<Star size={19} strokeWidth={1.5} />} label="句库" sub={`${state.sentenceFavs.length} 条`}
          onClick={() => push({ kind: "sentences" })} />
        <RowLink icon={<NotebookPen size={19} strokeWidth={1.5} />} label="笔记" sub={`${state.notes.length} 条`}
          onClick={() => push({ kind: "notes" })} />
      </div>
    </div>
  );
}

function SentencesScreen() {
  const { state, push, notify } = useApp();
  const invalidate = useInvalidate();
  return (
    <div className="fade-in">
      <BackBar title={`句库（${state.sentenceFavs.length}）`} manual={MANUALS.sentences} />
      {state.sentenceFavs.length === 0 ? (
        <p className="py-20 text-center text-sm leading-relaxed text-[var(--dim)]">
          还没有收藏的例句。
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] pb-10">
          {state.sentenceFavs.map((f) => {
            const w = wordById.get(f.wordId);
            return (
              <div key={f.id} className="flex items-start gap-1 py-3.5">
                <button type="button" className="min-w-0 flex-1 text-left"
                  onClick={() => w && push({ kind: "word", id: w.id })}>
                  <span className="jp block text-base leading-relaxed">{f.jp}</span>
                  <span className="mt-0.5 block text-sm text-[var(--dim)]">{f.zh}{w ? <> · {w.word}<PitchMark w={w} /></> : ""}</span>
                </button>
                <button type="button" aria-label="朗读例句" onClick={() => playSentence(f.wordId, f.jp)}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-alt)]">
                  <Volume2 size={17} strokeWidth={1.5} />
                </button>
                <button type="button" aria-label="移出句库"
                  onClick={async () => { await api.toggleSentenceFav({ id: f.id, wordId: f.wordId, jp: f.jp, zh: f.zh }); invalidate(); notify("已移出句库"); }}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-alt)]">
                  <Trash2 size={16} strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NotesScreen() {
  const { state, push } = useApp();
  return (
    <div className="fade-in">
      <BackBar title={`笔记（${state.notes.length}）`} manual={MANUALS.notes} />
      {state.notes.length === 0 ? (
        <p className="py-20 text-center text-sm leading-relaxed text-[var(--dim)]">
          还没有笔记。
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] pb-10">
          {state.notes.map((n) => {
            const w = wordById.get(n.wordId);
            if (!w) return null;
            return (
              <button key={n.wordId} type="button" onClick={() => push({ kind: "word", id: w.id })}
                className="w-full py-3.5 text-left">
                <span className="jp text-base font-medium">{w.word}<PitchMark w={w} /></span>
                <span className="jp ml-2 text-sm text-[var(--dim)]">{w.reading} · {w.zh}</span>
                <span className="mt-1 block text-sm leading-relaxed text-[var(--dim)]">{n.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- 我的学习 ----------
function MinePage() {
  const { state, cardMap, push } = useApp();
  const [tab, setTab] = useState<"mine" | "content" | "prefs">("mine");
  const learnedToday = state.cards.filter((c) => c.learnedDay === todayStr() && isStudied(c)).length;
  const reviewedToday = state.cards.filter((c) => {
    if (!isStudied(c) || c.learnedDay === todayStr()) return false;
    const d = new Date(c.updatedAt);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === todayStr();
  }).length;
  const due = ALL_WORDS.filter((w) => {
    const c = cardMap.get(w.id);
    return isStudied(c) && !c?.mastered && (c as Card).dueDate <= todayStr();
  }).length;
  const totalStudied = ALL_WORDS.filter((w) => isStudied(cardMap.get(w.id))).length;
  const durations: Record<string, number> = useMemo(() => {
    try { return JSON.parse(state.durations || "{}") as Record<string, number>; } catch { return {}; }
  }, [state.durations]);
  const todaySec = durations[todayStr()] ?? 0;
  const totalSec = Object.values(durations).reduce((a, b) => a + b, 0);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const activeDays = new Set(state.activity.filter((a) => a.count > 0).map((a) => a.day));
  const cells: (string | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`),
  ];

  const stat = (icon: ReactNode, label: string, value: string, unit: string) => (
    <div className="px-1 py-1">
      <div className="flex items-center gap-1.5 text-[13px] text-[var(--dim)]">
        {icon}{label}
      </div>
      <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums">
        {value}<span className="ml-1 text-[13px] font-normal text-[var(--dim)]">{unit}</span>
      </div>
    </div>
  );

  return (
    <div className="fade-in pb-10">
      {/* 我的学习 / 我的内容 / 学习偏好 三页签（计划在词库，这里看统计、内容与偏好） */}
      <div className="relative flex items-center justify-center pt-4">
        <div className="flex rounded-full bg-[var(--surface-alt)] p-1" role="tablist" aria-label="我的学习、我的内容与学习偏好">
          {([["mine", "我的学习"], ["content", "我的内容"], ["prefs", "学习偏好"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-full px-4 py-2 text-[15px] transition ${
                tab === id ? "bg-[var(--surface)] font-medium shadow-sm" : "text-[var(--dim)]"
              }`}>
              {label}
            </button>
          ))}
        </div>
        <span className="absolute right-0"><ManualButton manual={tab === "prefs" ? MANUALS.prefs : tab === "content" ? MANUALS.content : MANUALS.mine} compact /></span>
      </div>

      {tab === "prefs" ? (
        <div className="pt-2">
          <PrefsBody />
        </div>
      ) : tab === "content" ? (
        <ContentPage embedded />
      ) : (
        <>
          <h2 className="mt-7 text-base font-medium">统计</h2>
          <div className="mt-3 rounded-3xl bg-[var(--surface)] px-5 py-5 shadow-[0_0_0_1px_var(--border)]">
            <div className="text-sm text-[var(--dim)]">概览</div>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6">
              {stat(<Layers size={15} strokeWidth={1.8} style={{ color: "#d9a441" }} />,
                "今日学习&复习", String(learnedToday + reviewedToday), "词")}
              {stat(<BookOpen size={15} strokeWidth={1.8} style={{ color: "#c2604f" }} />,
                "累计学习", String(totalStudied), "词")}
              {stat(<Clock size={15} strokeWidth={1.8} style={{ color: "#d9a441" }} />,
                "今日时长", fmtDuration(todaySec).replace(/ (秒|分钟|小时.*)$/, ""), fmtDuration(todaySec).includes("小时") ? "小时" : fmtDuration(todaySec).includes("分钟") ? "分钟" : "秒")}
              {stat(<History size={15} strokeWidth={1.8} style={{ color: "#c2604f" }} />,
                "累计时长", fmtDuration(totalSec).replace(/ (秒|分钟|小时.*)$/, ""), fmtDuration(totalSec).includes("小时") ? "小时" : fmtDuration(totalSec).includes("分钟") ? "分钟" : "秒")}
            </div>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-[var(--border)] pt-4 text-[13px] text-[var(--dim)]">
              <span>今日待复习 <b className="text-[var(--text)]">{due}</b> 词</span>
              <span>连续打卡 <b className="text-[var(--text)]">{streakOf(state)}</b> 天</span>
              <span>今日新学 <b className="text-[var(--text)]">{learnedToday}</b> 词</span>
            </div>
          </div>

          <h2 className="mt-8 text-base font-medium">签到日历 · {year}年{month + 1}月</h2>
          <div className="mt-3 rounded-3xl bg-[var(--surface)] px-5 py-4 shadow-[0_0_0_1px_var(--border)]">
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-[var(--dim)]">
              {["一", "二", "三", "四", "五", "六", "日"].map((d) => <div key={d} className="py-1">{d}</div>)}
              {cells.map((d, i) => (
                <div key={i} className="flex items-center justify-center py-1">
                  {d && (
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm ${
                      activeDays.has(d) ? "text-white"
                        : d === todayStr() ? "shadow-[0_0_0_1px_var(--accent)] text-[var(--accent)]"
                        : "text-[var(--dim)]"
                    }`} style={activeDays.has(d) ? { background: ORANGE } : undefined}>
                      {Number(d.slice(8))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 divide-y divide-[var(--border)]">
            <RowLink icon={<BookOpen size={19} strokeWidth={1.5} />} label="大家的日语语法课"
              sub={`已完成 ${state.lessonsDone.length} / ${LESSONS.length} 课`}
              onClick={() => push({ kind: "grammar" })} />
            <RowLink icon={<ListChecks size={19} strokeWidth={1.5} />} label="JLPT 测验"
              sub={state.quizzes.length ? `最近一次 ${state.quizzes[0]?.score}/${state.quizzes[0]?.total}` : "每轮 10 题"}
              onClick={() => push({ kind: "quizHub" })} />
          </div>
        </>
      )}
    </div>
  );
}

// ---------- 学习偏好 ----------
function PrefsBody() {
  const { state, prefs, setPrefs, goTab } = useApp();
  const [sceneOpen, setSceneOpen] = useState(false);
  const toggle = (key: "autoplay" | "spelling" | "listenChoose" | "splitMnemonic" | "confusion") =>
    setPrefs({ ...prefs, [key]: !prefs[key] });
  const row = (label: string, sub: string, control: ReactNode) => (
    <div className="flex items-center gap-3 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-base">{label}</div>
        {sub && <div className="mt-0.5 truncate text-sm text-[var(--dim)]">{sub}</div>}
      </div>
      {control}
    </div>
  );
  const switchBtn = (on: boolean, label: string, fn: () => void) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={fn}
      className="relative h-7 w-12 shrink-0 rounded-full transition"
      style={{ background: on ? ORANGE : "var(--border)" }}>
      <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 22 : 2 }} />
    </button>
  );
  const seg = <T extends string | number>(options: { v: T; label: string }[], value: T, fn: (v: T) => void) => (
    <div className="flex shrink-0 gap-1.5">
      {options.map((o) => (
        <button key={String(o.v)} type="button" onClick={() => fn(o.v)}
          className={`rounded-full px-3 py-1.5 text-sm ${value === o.v ? "text-white" : "bg-[var(--surface-alt)] text-[var(--dim)]"}`}
          style={value === o.v ? { background: ORANGE } : undefined}>
          {o.label}
        </button>
      ))}
    </div>
  );
  return (
    <div>
      <div className="divide-y divide-[var(--border)] pb-4">
        {row("自动发音", "", switchBtn(prefs.autoplay, "自动发音", () => toggle("autoplay")))}
        {row("拼写测试", "", switchBtn(prefs.spelling, "拼写测试", () => toggle("spelling")))}
        {row("每日新词", `每天 ${state.settings.dailyNew} 个`,
          <button type="button" onClick={() => goTab("library")}
            className="shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition active:scale-95"
            style={{ background: "rgba(242,122,26,0.1)", color: ORANGE }}>
            去词库改
          </button>)}
        {row("复习节奏", "", seg([{ v: 10, label: "10" }, { v: 20, label: "20" }, { v: 0, label: "全部" }], prefs.reviewGroup, (v) => setPrefs({ ...prefs, reviewGroup: v })))}
        {row("听音选义", "", switchBtn(prefs.listenChoose, "听音选义题型", () => toggle("listenChoose")))}
        {row("选项卡顺序", tabSeqOf(prefs).map((k) => TAB_LABELS[k]).join(" - "),
          <span className="shrink-0 rounded-full bg-[var(--surface-alt)] px-4 py-1.5 text-sm text-[var(--dim)]">背词页调整</span>)}
        {row("沉浸场景", sceneName(prefs.scene),
          <button type="button" onClick={() => setSceneOpen(true)}
            className="shrink-0 rounded-full bg-[var(--surface-alt)] px-4 py-1.5 text-sm text-[var(--dim)]">
            切换场景
          </button>)}
        {row("拆分助记", "", switchBtn(prefs.splitMnemonic, "拆分助记", () => toggle("splitMnemonic")))}
        {row("混淆项辨析", "", switchBtn(prefs.confusion, "混淆项辨析", () => toggle("confusion")))}
        {row("全部词书板块", "词库页显示",
          switchBtn(prefs.showAllBooks !== false, "词库页显示全部词书板块",
            () => setPrefs({ ...prefs, showAllBooks: prefs.showAllBooks === false })) )}
      </div>
      <div className="pb-10" />
      {sceneOpen && <ScenePage previewOnly onClose={() => setSceneOpen(false)} />}
    </div>
  );
}

function PrefsScreen() {
  return (
    <div className="fade-in">
      <BackBar title="学习偏好" manual={MANUALS.prefs} />
      <PrefsBody />
    </div>
  );
}

// ---------- 辅助：语法 / 测验 / 五十音 / 汉字 ----------
function GrammarScreen() {
  const { state, push } = useApp();
  const [level, setLevel] = useState("教材");
  const units = GRAMMAR_EXPAND[level];
  return (
    <div className="fade-in">
      <BackBar title="语法库" manual={MANUALS.grammar} />
      <div className="pt-3">
        <ChipRow label="语法级别" options={["教材", "N4", "N3", "N2"]} value={level} onChange={setLevel} />
      </div>
      {level === "教材" || !units ? (
        <>
          <p className="pt-3 text-sm text-[var(--dim)]">《大家的日语初级1》共 {LESSONS.length} 课 · {LESSONS.reduce((n, l) => n + l.points.length, 0)} 个语法点 · 每点 3 句例句</p>
          <div className="mt-3 divide-y divide-[var(--border)] pb-10">
            {LESSONS.map((l) => {
              const done = state.lessonsDone.includes(l.id);
              return (
                <button key={l.id} type="button" onClick={() => push({ kind: "lesson", id: l.id })}
                  className="flex w-full items-center gap-3.5 py-4 text-left">
                  <span className="jp flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-lg">{l.glyph}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base">第{l.lessonNo}课 · {l.zh}</span>
                    <span className="jp mt-0.5 block truncate text-sm text-[var(--dim)]">{l.jp} — {l.goal}</span>
                  </span>
                  {done && <Check size={18} strokeWidth={1.5} className="shrink-0 text-[var(--accent)]" />}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <p className="pt-3 text-sm leading-relaxed text-[var(--dim)]">
            {level} 语法共 {units.reduce((n, u) => n + u.points.length, 0)} 个语法点 · {units.length} 个单元 · 每点接续、讲解、3 句例句，题库随机抽题（JLPT 无官方语法表，级别为约数标注）。
          </p>
          <div className="mt-3 divide-y divide-[var(--border)] pb-10">
            {units.map((u, ui) => (
              <button key={u.title} type="button" onClick={() => push({ kind: "grammarUnit", level, unitIdx: ui })}
                aria-label={`打开 ${level} 语法单元 ${u.title}`}
                className="flex w-full items-center gap-3.5 py-4 text-left">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-base font-medium">{ui + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base">{level} · {u.title}</span>
                  <span className="jp mt-0.5 block truncate text-sm text-[var(--dim)]">
                    {u.points.length} 个语法点：{u.points.map((p) => p[0]).join("、")}
                  </span>
                </span>
                <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// N4/N3/N2 语法单元页：句型/接续/讲解/3 例句（例句显示设置沿用）+ 题库随机抽题。
function GrammarUnitScreen({ level, unitIdx }: { level: string; unitIdx: number }) {
  const { prefs, setPrefs } = useApp();
  const unit = GRAMMAR_EXPAND[level]?.[unitIdx];
  const exMode = prefs.grammarExamples ?? "one";
  const points = useMemo(() => (unit?.points ?? []).map((t) => ({
    pattern: t[0], title: t[1], explain: t[2],
    examples: [
      { jp: t[3], reading: t[4], zh: t[5] },
      { jp: t[6], reading: t[7], zh: t[8] },
      { jp: t[9], reading: t[10], zh: t[11] },
    ],
  })), [unit]);
  const bank = useMemo(() => {
    const pseudo = {
      id: `grammar-${level}-${unitIdx}`,
      lessonNo: 900 + (level === "N4" ? 40 : level === "N3" ? 30 : 20) + unitIdx,
      jp: "", zh: unit?.title ?? "", glyph: "", goal: "", points,
      check: { q: "", options: [], answer: 0, explain: "" },
    };
    return points.flatMap((p, pi) => grammarPointBank(pseudo, p, pi));
  }, [points, level, unitIdx, unit]);
  if (!unit) return null;
  return (
    <div className="fade-in">
      <BackBar title={`${level} 语法 · ${unit.title}`} manual={MANUALS.grammar} />
      <div className="pb-12 pt-2">
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          {points.length} 个语法点 · 每点 3 句例句 · 题库 {bank.length} 题随机抽 5 题，重学题目不一样。{grammarPendingOf(level) === 0
            ? "例句点喇叭朗读。"
            : `${level} 例句朗读音频还差 ${grammarPendingOf(level)} 句待生成，没生成的先看注音和翻译。`}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="例句显示设置">
          <span className="text-sm text-[var(--dim)]">例句显示</span>
          {([["one", "显示1句"], ["all", "全部显示"], ["none", "全部隐藏"]] as const).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={exMode === m} aria-label={`例句${label}`}
              onClick={() => setPrefs({ ...prefs, grammarExamples: m })}
              className={`rounded-full px-3.5 py-1.5 text-sm transition active:scale-95 ${
                exMode === m ? "font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"}`}
              style={exMode === m ? { background: ORANGE } : undefined}>
              {label}
            </button>
          ))}
        </div>
        {points.map((p) => (
          <section key={p.pattern} className="mt-7">
            <div className="jp text-lg font-medium">{p.pattern}</div>
            <div className="mt-0.5 text-sm text-[var(--dim)]">{p.title}</div>
            <p className="mt-2 text-sm leading-relaxed">{p.explain}</p>
            <GrammarExamples examples={p.examples} mode={exMode} />
          </section>
        ))}
        <QuestionList mode="grammar" title={`单元小测（题库 ${bank.length} 题）`}
          drawCount={5} bankKey={`grammar-${level}-${unitIdx}`} questions={bank} />
      </div>
    </div>
  );
}

// 语法例句显示：默认只显 1 句（可换一句/展开另外 2 句）；设置可改全部显示/全部隐藏并记住。
function GrammarExamples({ examples, mode }: {
  examples: { jp: string; reading: string; zh: string }[];
  mode: "one" | "all" | "none";
}) {
  const [idx, setIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const shown = mode === "all" || expanded
    ? examples
    : mode === "none"
      ? []
      : [examples[Math.min(idx, examples.length - 1)] as (typeof examples)[number]];
  return (
    <div className="mt-3">
      {shown.length > 0 && (
        <div className="divide-y divide-[var(--border)] rounded-2xl bg-[var(--surface)] px-4 shadow-[0_0_0_1px_var(--border)]">
          {shown.map((e) => (
            <div key={e.jp} className="flex items-start gap-1 py-3">
              <div className="min-w-0 flex-1">
                <div className="jp text-base">{e.jp}</div>
                <div className="jp text-sm text-[var(--dim)]">{e.reading}</div>
                <div className="text-sm text-[var(--dim)]">{e.zh}</div>
              </div>
              <button type="button" aria-label="朗读例句" onClick={() => playLessonExample(e.jp)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent)] hover:bg-[var(--surface-alt)]">
                <Volume2 size={17} strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {mode === "one" && !expanded && examples.length > 1 && (
          <>
            <button type="button" aria-label="换一句例句"
              onClick={() => setIdx((idx + 1) % examples.length)}
              className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)] transition active:scale-95">
              <Shuffle size={14} strokeWidth={1.5} />换一句（{Math.min(idx, examples.length - 1) + 1}/{examples.length}）
            </button>
            <button type="button" aria-label="展开另外两句例句" onClick={() => setExpanded(true)}
              className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)] transition active:scale-95">
              展开另外{examples.length - 1}句
            </button>
          </>
        )}
        {expanded && mode !== "all" && (
          <button type="button" aria-label="收起例句" onClick={() => setExpanded(false)}
            className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)] transition active:scale-95">
            收起例句
          </button>
        )}
        {mode === "none" && !expanded && (
          <button type="button" aria-label="展开例句" onClick={() => setExpanded(true)}
            className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm text-[var(--dim)] shadow-[0_0_0_1px_var(--border)] transition active:scale-95">
            例句已隐藏 · 点开看{examples.length}句
          </button>
        )}
      </div>
    </div>
  );
}

function LessonScreen({ id }: { id: string }) {
  const { state, notify, push, prefs, setPrefs } = useApp();
  const invalidate = useInvalidate();
  const lesson = LESSONS.find((l) => l.id === id) ?? (LESSONS[0] as (typeof LESSONS)[number]);
  const done = state.lessonsDone.includes(lesson.id);
  const exMode = prefs.grammarExamples ?? "one";
  const checkBank = useMemo(() => lessonCheckBank(lesson), [lesson]);
  return (
    <div className="fade-in">
      <BackBar title={lesson.zh} manual={MANUALS.lesson} />
      <div className="pb-12 pt-2">
        <p className="text-sm leading-relaxed text-[var(--dim)]">{lesson.goal}</p>
        <button type="button" onClick={() => push({ kind: "lessonWords", lessonNo: lesson.lessonNo })}
          className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3.5 text-left shadow-[0_0_0_1px_var(--border)]">
          <BookOpen size={18} strokeWidth={1.5} className="shrink-0 text-[var(--accent)]" />
          <span className="min-w-0 flex-1">
            <span className="block text-base">本课单词</span>
            <span className="block text-sm text-[var(--dim)]">《大家的日语初级1》第{lesson.lessonNo}课 · {bookWords("minna1").filter((w) => w.lesson === lesson.lessonNo).length} 词</span>
          </span>
          <ChevronRight size={17} strokeWidth={1.5} className="shrink-0 text-[var(--dim)]" />
        </button>
        <div className="mt-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="例句显示设置">
          <span className="text-sm text-[var(--dim)]">例句显示</span>
          {([["one", "显示1句"], ["all", "全部显示"], ["none", "全部隐藏"]] as const).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={exMode === m} aria-label={`例句${label}`}
              onClick={() => setPrefs({ ...prefs, grammarExamples: m })}
              className={`rounded-full px-3.5 py-1.5 text-sm transition active:scale-95 ${
                exMode === m ? "font-medium text-white" : "bg-[var(--surface)] text-[var(--dim)] shadow-[0_0_0_1px_var(--border)]"}`}
              style={exMode === m ? { background: ORANGE } : undefined}>
              {label}
            </button>
          ))}
        </div>
        {lesson.points.map((p) => (
          <section key={p.pattern} className="mt-7">
            <div className="jp text-lg font-medium">{p.pattern}</div>
            <div className="mt-0.5 text-sm text-[var(--dim)]">{p.title}</div>
            <p className="mt-2 text-sm leading-relaxed">{p.explain}</p>
            <GrammarExamples examples={p.examples} mode={exMode} />
          </section>
        ))}
        <QuestionList mode="grammar" title={`课后小检查（题库 ${checkBank.length} 题）`}
          drawCount={3} bankKey={`lesson-check-${lesson.lessonNo}`} questions={checkBank} />
        <button type="button" disabled={done}
          onClick={async () => {
            await api.completeLesson({ lessonId: lesson.id, today: todayStr() });
            invalidate(); notify("这一课完成了");
          }}
          className="mt-8 w-full rounded-full bg-[var(--accent)] py-3.5 text-base text-[var(--on-accent)] disabled:opacity-50">
          {done ? "已完成这一课" : "标记为已完成"}
        </button>
      </div>
    </div>
  );
}

/** 语法课联动的同课单词表（词书《大家的日语初级1》该课全部词） */
function LessonWordsScreen({ lessonNo }: { lessonNo: number }) {
  const { state, cardMap } = useApp();
  const words = useMemo(
    () => bookWords("minna1").filter((w) => w.lesson === lessonNo),
    [lessonNo, state.customBooks],
  );
  const learned = words.filter((w) => isStudied(cardMap.get(w.id)) || cardMap.get(w.id)?.mastered).length;
  return (
    <WordListScreen
      listKey={`lesson-words-${lessonNo}`}
      title={`第${lessonNo}课单词`}
      manual={MANUALS.book}
      subtitle={<span>《大家的日语初级1》第{lessonNo}课 · 已学 {learned} / {words.length} 词</span>}
      words={words}
      units={[`第${lessonNo}课`]}
      statusTabs={["all", "new", "reviewing", "done", "mastered"]}
      progress={{ learned, total: words.length }}
      emptyText="这一课还没有单词。"
    />
  );
}

interface QuizItem {
  q: string; sub?: string; options: string[]; answer: number; explain: string;
  audioWord?: VWord;
  /** 考的单词 id：选错记入错词本并记带日期的出错事件（语法题没有对应单词，不记） */
  wordId?: string;
  /** 阅读题短文（N5 分项/模拟试卷） */
  passage?: { title: string; lines: ContentLine[] };
  /** 听力题内置音频 id（contentAudio） */
  clipId?: string;
}
function QuizRunner({ items, title, mode }: { items: QuizItem[]; title: string; mode: QuizMode }) {
  const invalidate = useInvalidate();
  useDurationTimer();
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const item = items[idx] as QuizItem | undefined;
  useEffect(() => {
    if (item?.audioWord) playReading(item.audioWord);
    else if (item?.clipId) playContentClip(item.clipId, "听力题音频");
  }, [idx]); // eslint-disable-line
  if (!items.length) return <div><BackBar title={title} manual={MANUALS.quiz} /><p className="py-20 text-center text-[var(--dim)]">暂时没有题目。</p></div>;
  if (done || !item) {
    return (
      <div><BackBar title={title} manual={MANUALS.quiz} />
        <div className="py-16 text-center">
          <div className="text-2xl">测验完成</div>
          <div className="mt-3 text-[var(--dim)]">答对 {score} / {items.length}，成绩已记录</div>
        </div>
      </div>
    );
  }
  return (
    <div className="fade-in">
      <BackBar title={title} manual={MANUALS.quiz} right={<span className="pr-2 text-sm text-[var(--dim)]">{idx + 1} / {items.length}</span>} />
      <ProgressLine value={idx} total={items.length} />
      <div className="pt-8">
        {(item.audioWord || item.clipId) && (
          <button type="button" aria-label="再听一遍"
            onClick={() => item.audioWord
              ? playReading(item.audioWord as VWord)
              : playContentClip(item.clipId as string, "听力题音频")}
            className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]">
            <Volume2 size={26} strokeWidth={1.5} />
          </button>
        )}
        {item.passage && (
          <div className="mx-auto mb-6 max-w-md rounded-3xl bg-[var(--surface)] px-5 py-4 shadow-[0_0_0_1px_var(--border)]">
            <div className="jp text-base font-medium">{item.passage.title}</div>
            {item.passage.lines.map((l, i) => (
              <p key={i} className="jp mt-2 text-base leading-relaxed">{l.jp}</p>
            ))}
          </div>
        )}
        <div className="jp text-center text-xl leading-relaxed">{item.q}</div>
        {item.sub && <div className="mt-1 text-center text-sm text-[var(--dim)]">{item.sub}</div>}
        <div className="mx-auto mt-7 max-w-md space-y-2.5">
          {item.options.map((o, i) => (
            <button key={i} type="button" disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                if (i === item.answer) setScore((s) => s + 1);
                else if (item.wordId) {
                  void api.recordQuizWrong({ wordId: item.wordId, today: todayStr() })
                    .then(invalidate).catch(() => undefined);
                }
              }}
              className="w-full rounded-2xl border px-5 py-3.5 text-left text-base"
              style={{
                borderColor: picked !== null && i === item.answer ? "var(--good)" : picked === i ? "var(--bad)" : "var(--border)",
                background: "var(--surface)",
              }}>
              {o}
            </button>
          ))}
        </div>
        {picked !== null && (
          <div className="mx-auto max-w-md">
            <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">{item.explain}</p>
            <button type="button" className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 text-[var(--on-accent)]"
              onClick={() => {
                if (idx + 1 >= items.length) {
                  void api.recordQuiz({ mode, score, total: items.length, today: todayStr() }).then(invalidate).catch(() => undefined);
                  setDone(true);
                } else { setIdx(idx + 1); setPicked(null); }
              }}>
              {idx + 1 >= items.length ? "看结果" : "下一题"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function QuizScreen() {
  const items = useMemo<QuizItem[]>(() => {
    const bank = shuffle(QUIZ_BANK).slice(0, 6).map((q) => ({
      q: q.q, sub: q.sub, options: q.options, answer: q.answer, explain: q.explain,
    }));
    const vocab = shuffle(ALL_WORDS.filter((w) => w.level === "N5")).slice(0, 4).map((w) => {
      const others = shuffle(ALL_WORDS.filter((o) => o.id !== w.id && o.zh !== w.zh)).slice(0, 3);
      const options = shuffle([w, ...others]);
      return {
        q: `「${w.word}」（${w.reading}）的意思是？`,
        options: options.map((o) => o.zh),
        answer: options.findIndex((o) => o.id === w.id),
        explain: `${w.word}（${w.reading}）= ${w.zh}。例：${w.exJp}（${w.exZh}）`,
        wordId: w.id,
      };
    });
    return shuffle([...bank, ...vocab]);
  }, []);
  return <QuizRunner items={items} title="JLPT 测验" mode="mixed" />;
}

function UnitTestScreen() {
  const { state, bookId, notify } = useApp();
  const book = bookMeta(state, bookId);
  const units = bookUnits(bookId);
  const [unit, setUnit] = useState<string | null>(null);
  const items = useMemo<QuizItem[]>(() => {
    if (!unit) return [];
    const pool = bookWords(bookId).filter((w) => w.unit === unit);
    return shuffle(pool).slice(0, 10).map((w, i) => {
      const others = shuffle(ALL_WORDS.filter((o) => o.id !== w.id && o.zh !== w.zh)).slice(0, 3);
      const options = shuffle([w, ...others]);
      if (i % 2 === 0) {
        return {
          q: "听读音，选出正确意思", audioWord: w,
          options: options.map((o) => o.zh),
          answer: options.findIndex((o) => o.id === w.id),
          explain: `${w.word}（${w.reading}）= ${w.zh}`,
          wordId: w.id,
        };
      }
      return {
        q: `「${w.word}」（${w.reading}）的意思是？`,
        options: options.map((o) => o.zh),
        answer: options.findIndex((o) => o.id === w.id),
        explain: `${w.word}（${w.reading}）= ${w.zh}。例：${w.exJp}`,
        wordId: w.id,
      };
    });
  }, [unit, bookId]);

  if (unit) return <QuizRunner key={unit} items={items} title={`单元测 · ${unit}`} mode="vocab" />;
  return (
    <div className="fade-in">
      <BackBar title="单元测" manual={MANUALS.unitTest} />
      <p className="pt-1 text-sm text-[var(--dim)]">《{book?.name}》· 选一个{bookId === "minna1" ? "课次" : "单元"}</p>
      <div className="mt-4 flex flex-wrap gap-2 pb-10">
        {units.map((u) => {
          const n = bookWords(bookId).filter((w) => w.unit === u).length;
          return (
            <button key={u} type="button"
              onClick={() => (n >= 4 ? setUnit(u) : notify("这个单元词太少，换一个"))}
              className="rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm shadow-[0_0_0_1px_var(--border)]">
              {u}<span className="ml-1.5 text-[var(--dim)]">{n} 词</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 假名笔画动画：田字格 + 按笔顺逐笔描绘（数据见 kanaStrokes.ts，源自 KanjiVG）
function KanaStrokeView({ text }: { text: string }) {
  const [replay, setReplay] = useState(0);
  const chars = [...text];
  const groups = chars.map((c) => KANA_STROKES[c]).filter(Boolean);
  const total = groups.reduce((s, g) => s + (g?.p.length ?? 0), 0);
  let offset = 0;
  const laid = groups.map((g, gi) => {
    const start = offset;
    offset += g?.p.length ?? 0;
    return { g, gi, start };
  });
  const isDakuon = "がぎぐげござじずぜぞだぢづでどばびぶべぼガギグゲゴザジズゼゾダヂヅデドバビブベボ".includes(chars[0] ?? "");
  const isHandakuon = "ぱぴぷぺぽパピプペポ".includes(chars[0] ?? "");
  return (
    <div className="flex flex-col items-center">
      <svg key={`${text}-${replay}`} viewBox={`0 0 ${chars.length * 109} 109`} role="img"
        aria-label={`${text} 的笔画顺序，共 ${total} 笔`}
        className={chars.length > 1 ? "w-full max-w-[360px]" : "w-[min(68vw,260px)]"}>
        {chars.map((_, gi) => (
          <g key={`grid-${gi}`} transform={`translate(${gi * 109},0)`}>
            <rect x="1" y="1" width="107" height="107" rx="6" className="fill-[var(--surface)] stroke-[var(--border)]" strokeWidth="1.5" />
            <line x1="54.5" y1="1" x2="54.5" y2="108" className="stroke-[var(--border)]" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="1" y1="54.5" x2="108" y2="54.5" className="stroke-[var(--border)]" strokeWidth="1" strokeDasharray="4 4" />
          </g>
        ))}
        {laid.map(({ g, gi, start }) => {
          if (!g) return null;
          const small = gi > 0;
          const transform = small
            ? `translate(${gi * 109 + 12},38) scale(0.6)`
            : `translate(${gi * 109},0)`;
          return (
            <g key={`char-${gi}`} transform={transform} fill="none" strokeLinecap="round" strokeLinejoin="round">
              {g.p.map((d, i) => (
                <path key={`guide-${i}`} d={d} className="stroke-[var(--text)]" strokeOpacity="0.1"
                  strokeWidth={small ? 5.4 : 3.4} />
              ))}
              {g.p.map((d, i) => (
                <path key={`stroke-${i}`} d={d} pathLength={1} className="kana-draw"
                  strokeWidth={small ? 5.4 : 3.4}
                  style={{ animationDelay: `${(start + i) * 0.68}s` }} />
              ))}
              {g.n.map(([x, y], i) => (
                <text key={`num-${i}`} x={x} y={y} className="kana-num jp"
                  fontSize={small ? 15 : 9} fontWeight="700" stroke="none"
                  style={{ animationDelay: `${(start + i) * 0.68}s` }}>
                  {start + i + 1}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-3 flex items-center gap-3">
        <span className="text-sm text-[var(--dim)]">共 {total} 笔</span>
        <button type="button" onClick={() => setReplay((r) => r + 1)} aria-label="重播笔画动画"
          className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-1.5 text-sm text-[var(--accent)] active:scale-95">
          <Play size={14} strokeWidth={1.8} />重播
        </button>
      </div>
      {(isDakuon || isHandakuon || chars.length > 1) && (
        <p className="mt-2 text-center text-xs text-[var(--dim)]">
          {chars.length > 1
            ? `先写大假名「${chars[0]}」，再写右下角的小假名「${chars[1]}」。`
            : isHandakuon ? "先写清音本体，最后在右上角加半浊点「゜」。"
            : "先写清音本体，最后在右上角加浊点「゛」。" }
        </p>
      )}
      <p className="mt-2 text-[11px] text-[var(--dim)]">
        笔画数据：
        <a href="https://kanjivg.tagaini.net/" target="_blank" rel="noreferrer" className="underline underline-offset-2">KanjiVG</a>
        （CC BY-SA 3.0）
      </p>
    </div>
  );
}

function KanaDetailSheet({ kana, position, total, onClose, onPrev, onNext, onPlay }: {
  kana: Kana; position: number; total: number;
  onClose: () => void; onPrev: () => void; onNext: () => void;
  onPlay: (kind: "kana" | "ex") => void;
}) {
  const [detailTab, setDetailTab] = useState<"reading" | "stroke" | "example">("stroke");
  const [script, setScript] = useState<"hira" | "kata">("hira");
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") onPrev();
      else if (e.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, onPrev, onNext]);
  const tabs = [["reading", "读音"], ["stroke", "笔画"], ["example", "例词"]] as const;
  const particleNote = kana.hira === "は" ? "作助词时读 wa。"
    : kana.hira === "へ" ? "作助词时读 e。"
    : kana.hira === "を" ? "只作宾语助词，读 o。" : null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`假名 ${kana.hira} 详情`}>
      <button type="button" aria-label="关闭假名详情" onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/35" />
      <div className="sheet-up absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-[var(--surface)] pb-safe shadow-2xl">
        <div className="mx-auto w-full max-w-xl px-5 pb-6 pt-2">
          <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--border)]" aria-hidden="true" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <button type="button" aria-label="上一个假名" onClick={onPrev}
                className="flex h-10 items-center gap-0.5 rounded-full px-2 text-sm text-[var(--dim)] active:scale-95">
                <ChevronLeft size={18} strokeWidth={1.6} />上一个
              </button>
              <span className="text-xs text-[var(--dim)]">{position} / {total}</span>
              <button type="button" aria-label="下一个假名" onClick={onNext}
                className="flex h-10 items-center gap-0.5 rounded-full px-2 text-sm text-[var(--dim)] active:scale-95">
                下一个<ChevronRight size={18} strokeWidth={1.6} />
              </button>
            </div>
            <button type="button" aria-label="关闭" onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)] active:scale-95">
              <X size={20} strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex items-end justify-center gap-3 pt-1 text-center">
            <span className="jp text-6xl font-bold leading-none">{kana.hira}</span>
            <span className="jp text-3xl leading-none text-[var(--dim)]">{kana.kata}</span>
            <button type="button" aria-label="朗读这个假名" onClick={() => onPlay("kana")}
              className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--accent)] active:scale-95">
              <Volume2 size={19} strokeWidth={1.5} />
            </button>
          </div>
          <div className="mt-2 text-center text-sm text-[var(--dim)]">{kana.romaji}</div>
          <div className="mt-4 flex justify-center gap-9 border-b border-[var(--border)]" role="tablist" aria-label="假名详情页签">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={detailTab === key}
                onClick={() => setDetailTab(key)}
                className={`-mb-px border-b-2 pb-2.5 text-[15px] ${
                  detailTab === key
                    ? "border-[var(--text)] font-semibold text-[var(--text)]"
                    : "border-transparent text-[var(--dim)]"
                }`}>
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-[320px] pt-5">
            {detailTab === "stroke" && (
              <div>
                <div className="mb-4 flex justify-center gap-2" role="group" aria-label="笔画假名类型">
                  {([["hira", "平假名"], ["kata", "片假名"]] as const).map(([key, label]) => (
                    <button key={key} type="button" aria-pressed={script === key} onClick={() => setScript(key)}
                      className={`rounded-full px-4 py-1.5 text-sm transition active:scale-95 ${
                        script === key
                          ? "bg-[var(--text)] text-[var(--bg)]"
                          : "bg-[var(--surface-alt)] text-[var(--dim)]"
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>
                <KanaStrokeView text={script === "hira" ? kana.hira : kana.kata} />
              </div>
            )}
            {detailTab === "reading" && (
              <div className="mx-auto max-w-sm">
                {([["平假名", kana.hira], ["片假名", kana.kata]] as const).map(([label, ch]) => (
                  <div key={label} className="flex items-center justify-between border-b border-[var(--border)] py-3.5">
                    <span className="text-sm text-[var(--dim)]">{label}</span>
                    <span className="flex items-center gap-3">
                      <span className="jp text-3xl font-bold">{ch}</span>
                      <button type="button" aria-label={`朗读${label} ${ch}`} onClick={() => onPlay("kana")}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] text-[var(--accent)] active:scale-95">
                        <Volume2 size={17} strokeWidth={1.5} />
                      </button>
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-b border-[var(--border)] py-3.5">
                  <span className="text-sm text-[var(--dim)]">罗马音</span>
                  <span className="text-xl font-medium">{kana.romaji}</span>
                </div>
                {particleNote && <p className="pt-3 text-center text-sm text-[var(--dim)]">{particleNote}</p>}
              </div>
            )}
            {detailTab === "example" && (
              <div className="pt-6 text-center">
                <div className="jp text-3xl font-medium">{kana.ex}</div>
                <div className="mt-2 text-base text-[var(--dim)]">{kana.exZh}</div>
                <button type="button" aria-label="朗读例词"
                  onClick={() => onPlay("ex")}
                  className="mx-auto mt-5 flex items-center gap-2 rounded-full border border-[var(--border)] px-5 py-2.5 text-sm text-[var(--accent)] active:scale-95">
                  <Volume2 size={17} strokeWidth={1.5} />朗读例词
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KanaScreen() {
  const [tab, setTab] = useState<"seion" | "dakuon" | "youon">("seion");
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const [showKata, setShowKata] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const audioErrorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showAudioError = useCallback(() => {
    setAudioError(true);
    if (audioErrorTimer.current) clearTimeout(audioErrorTimer.current);
    audioErrorTimer.current = setTimeout(() => setAudioError(false), 4000);
  }, []);
  useEffect(() => () => {
    if (audioErrorTimer.current) clearTimeout(audioErrorTimer.current);
  }, []);
  const rows: (Kana | null)[] =
    tab === "seion" ? KANA : tab === "dakuon" ? KANA_DAKUON : KANA_YOUON;
  const list = rows.filter((k): k is Kana => k !== null);
  const sel = selIdx !== null ? list[selIdx] : undefined;
  const tabs = [
    ["seion", "清音"],
    ["dakuon", "浊音"],
    ["youon", "拗音"],
  ] as const;
  const openKana = (k: Kana) => {
    setSelIdx(list.findIndex((x) => x.hira === k.hira));
    playKana(k, "kana", showAudioError);
  };
  const stepKana = useCallback((dir: 1 | -1) => {
    if (selIdx === null || !list.length) return;
    const next = (selIdx + dir + list.length) % list.length;
    const k = list[next];
    setSelIdx(next);
    if (k) playKana(k, "kana", showAudioError);
  }, [selIdx, list, showAudioError]);
  const closeSheet = useCallback(() => setSelIdx(null), []);
  const prevKana = useCallback(() => stepKana(-1), [stepKana]);
  const nextKana = useCallback(() => stepKana(1), [stepKana]);
  return (
    <div className="fade-in">
      <BackBar title="五十音速查" manual={MANUALS.kana} />
      {audioError && (
        <div role="status" className="fade-in fixed inset-x-0 top-4 z-[60] flex justify-center px-4">
          <p className="rounded-full bg-[var(--text)] px-4 py-2 text-center text-sm text-[var(--bg)] shadow-lg">
            发音没播出来，请检查设备音量后再点一次。
          </p>
        </div>
      )}
      <div className="mt-4 flex gap-7 border-b border-[var(--border)]" role="tablist" aria-label="五十音分类">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => { setTab(key); setSelIdx(null); }}
            className={`-mb-px border-b-2 pb-2.5 text-[15px] ${
              tab === key
                ? "border-[var(--text)] font-semibold text-[var(--text)]"
                : "border-transparent text-[var(--dim)]"
            }`}>
            {label}
          </button>
        ))}
      </div>
      <div className={`relative z-0 mt-4 grid gap-2 ${tab === "youon" ? "grid-cols-3" : "grid-cols-5"}`}>
        {rows.map((k, i) => k ? (
          <button key={`${k.hira}-${i}`} type="button"
            aria-label={`假名 ${k.hira} ${k.kata} ${k.romaji}`}
            onClick={() => openKana(k)}
            className={`rounded-2xl px-1 py-3 text-center transition active:scale-95 ${
              sel?.hira === k.hira
                ? "bg-[var(--surface-alt)] shadow-[0_0_0_1.5px_var(--text)]"
                : "bg-[var(--surface)] shadow-[0_0_0_1px_var(--border)]"
            }`}>
            <span className="jp block text-[26px] font-bold leading-tight">{k.hira}</span>
            {showKata && (
              <span className="jp block text-[13px] leading-tight text-[var(--dim)]">{k.kata}</span>
            )}
            <span className="mt-0.5 block text-xs text-[var(--dim)]">{k.romaji}</span>
          </button>
        ) : <div key={`empty-${i}`} aria-hidden="true" />)}
      </div>
      <div className="flex justify-center pb-10 pt-6">
        <button type="button" role="switch" aria-checked={showKata} aria-label="显示片假名"
          onClick={() => setShowKata(!showKata)}
          className="flex items-center gap-2.5 rounded-full bg-[var(--surface)] py-2 pl-4 pr-2 text-sm shadow-[0_0_0_1px_var(--border)]">
          片假名
          <span className={`relative h-6 w-11 rounded-full transition-colors ${showKata ? "bg-[var(--text)]" : "bg-[var(--surface-alt)]"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-[var(--bg)] shadow transition-all ${showKata ? "left-[22px]" : "left-0.5"}`} />
          </span>
        </button>
      </div>
      {sel && selIdx !== null && (
        <KanaDetailSheet kana={sel} position={selIdx + 1} total={list.length}
          onClose={closeSheet} onPrev={prevKana} onNext={nextKana}
          onPlay={(kind) => playKana(sel, kind, showAudioError)} />
      )}
    </div>
  );
}

function KanjiScreen() {
  const { push } = useApp();
  return (
    <div className="fade-in">
      <BackBar title="N5 常用汉字" manual={MANUALS.kanji} />
      <div className="mt-3 divide-y divide-[var(--border)] pb-10">
        {KANJI.map((k) => {
          const target = ALL_WORDS.find((w) => w.word === k.ex);
          return (
            <div key={k.char} className="flex items-center gap-4 py-3.5">
              <span className="jp w-12 shrink-0 text-center text-4xl">{k.char}</span>
              <div className="min-w-0 flex-1">
                <div className="jp text-sm">音 {k.on}　训 {k.kun}</div>
                <div className="mt-0.5 text-sm text-[var(--dim)]">{k.zh}</div>
              </div>
              {target ? (
                <button type="button" onClick={() => push({ kind: "word", id: target.id })} className="shrink-0 text-right">
                  <span className="jp block text-base text-[var(--accent)]">{k.ex}</span>
                  <span className="jp block text-xs text-[var(--dim)]">{k.exReading} · {k.exZh}</span>
                </button>
              ) : (
                <div className="shrink-0 text-right">
                  <span className="jp block text-base">{k.ex}</span>
                  <span className="jp block text-xs text-[var(--dim)]">{k.exReading} · {k.exZh}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- App 根 ----------
export function App() {
  const qc = useQueryClient();
  const stateQ = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<Tab>("home");
  const [stack, setStack] = useState<Screen[]>([{ kind: "tab" }]);

  // 换页后回到顶部（渲染完成后再滚，避免旧页高度把新页顶在半截、首行被粘性顶栏截断；
  // 词书列表自己会在挂载后滚到高亮的当前词，不受影响）
  useEffect(() => {
    const raf = requestAnimationFrame(() => window.scrollTo(0, 0));
    return () => cancelAnimationFrame(raf);
  }, [stack, tab]);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  // 换词书联动弹窗：新词书有配套课程且与当前课程不同时先问是否同步课程
  const [pendingSwitch, setPendingSwitch] = useState<{
    bookId: string; bookName: string; courseName: string; alreadyLinked: boolean; onDone?: () => void;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastWordId, setLastWordId] = useState<string | null>(null);
  const lastWordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWordPending = useRef<string | null>(null);
  const prefsLoaded = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const state = stateQ.data;
  useEffect(() => {
    if (state && !prefsLoaded.current) {
      prefsLoaded.current = true;
      try {
        const parsed = JSON.parse(state.prefs || "{}") as Partial<Prefs>;
        setPrefsState({ ...DEFAULT_PREFS, ...parsed });
      } catch { /* 用默认偏好 */ }
    }
  }, [state]);

  useEffect(() => {
    if (state && state.lastWordId && !lastWordPending.current) setLastWordId(state.lastWordId);
  }, [state]);

  const notify = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2400);
  }, []);

  useEffect(() => {
    setAudioErrorHandler(notify);
    return () => setAudioErrorHandler(null);
  }, [notify]);

  // 最近学到/复习到/听到的词：本地立即高亮，防抖写服务端持久化
  const markLastWord = useCallback((wordId: string) => {
    setLastWordId((prev) => (prev === wordId ? prev : wordId));
    lastWordPending.current = wordId;
    if (lastWordTimer.current) clearTimeout(lastWordTimer.current);
    lastWordTimer.current = setTimeout(() => {
      const id = lastWordPending.current;
      if (id) void api.setLastWord({ wordId: id }).catch(() => undefined);
    }, 600);
  }, []);

  const setPrefs = useCallback((p: Prefs) => {
    setPrefsState(p);
    void api.setSetting({ key: "prefs", value: JSON.stringify(p) })
      .then(() => qc.invalidateQueries({ queryKey: ["state"] }))
      .catch(() => notify("偏好保存失败，请重试"));
  }, [qc, notify]);

  const push = useCallback((s: Screen) => {
    stopAudio();
    // 随身听/听写等点入口直接开播：在这次点击手势内先解锁音频元素
    if (s.kind === "listen" || s.kind === "dictation" || s.kind === "study"
      || s.kind === "browse" || s.kind === "spelling" || s.kind === "quick") primeAudio();
    setStack((st) => [...st, s]);
    window.scrollTo(0, 0);
  }, []);
  const pop = useCallback(() => {
    stopAudio();
    setStack((st) => (st.length > 1 ? st.slice(0, -1) : st));
    window.scrollTo(0, 0);
  }, []);
  const replace = useCallback((s: Screen) => {
    stopAudio();
    setStack((st) => [...st.slice(0, -1), s]);
    window.scrollTo(0, 0);
  }, []);
  const goTab = useCallback((t: Tab) => {
    stopAudio();
    setTab(t);
    setStack([{ kind: "tab" }]);
    window.scrollTo(0, 0);
  }, []);

  // 自制词书的词注册进全站词库（查词/已学/生词本/刷词等共用同一份数据）
  const customSig = state ? JSON.stringify(state.customBooks) : "";
  const registeredSig = useRef("");
  if (state && registeredSig.current !== customSig) {
    registeredSig.current = customSig;
    registerCustomWords(state.customBooks);
  }
  // 旧词书迁移：日常/动漫词书已下线，回到大家的日语初级1；自制词书保留
  const rawBook = state?.settings.bookId ?? "minna1";
  const bookId = state && bookMetas(state).some((b) => b.id === rawBook) ? rawBook : "minna1";
  const cardMap = useMemo(
    () => new Map((state?.cards ?? []).map((c) => [c.wordId, c])),
    [state?.cards],
  );
  // 当前课程对应的词书（默认与在学词书联动；存 prefs.courseBookId，两边进度分别保存）
  const courseBookId = prefs.courseBookId && COURSE_BOOKS[prefs.courseBookId]
    ? prefs.courseBookId : "minna1";

  const setCourseBookId = useCallback((id: string) => {
    if (!COURSE_BOOKS[id]) return;
    setPrefs({ ...prefs, courseBookId: id });
  }, [prefs, setPrefs]);

  const doSwitchBook = useCallback(async (
    targetId: string, syncCourse: boolean, onDone?: () => void,
  ) => {
    if (!state) return;
    const name = bookMeta(state, targetId).name;
    try {
      await api.updateSettings({ bookId: targetId });
      if (syncCourse) setPrefs({ ...prefs, courseBookId: targetId });
      void qc.invalidateQueries({ queryKey: ["state"] });
      const course = COURSE_BOOKS[targetId];
      notify(syncCourse
        ? `已切换到《${name}》，课程已同步`
        : course && courseBookId === targetId
          ? `已切换到《${name}》，课程联动中`
          : `已切换到《${name}》；${course ? "课程保留原样" : "这本没有配套课程，课程保留"}《${COURSE_BOOKS[courseBookId]?.name ?? ""}》`);
      onDone?.();
    } catch { notify("切换失败，请重试"); }
  }, [state, prefs, setPrefs, courseBookId, qc, notify]);

  const switchBook = useCallback((targetId: string, onDone?: () => void) => {
    if (!state || targetId === bookId) return;
    const course = COURSE_BOOKS[targetId];
    if (course) {
      // 默认联动，但先问：同步课程，还是只换词书保留原课程
      setPendingSwitch({
        bookId: targetId, bookName: bookMeta(state, targetId).name,
        courseName: course.name, alreadyLinked: courseBookId === targetId, onDone,
      });
      return;
    }
    void doSwitchBook(targetId, false, onDone);
  }, [state, bookId, courseBookId, doSwitchBook]);

  const startLearn = useCallback((exclude?: Set<string>, opts?: { free?: boolean }) => {
    if (!state) return;
    const dailyNew = state.settings.dailyNew;
    const learnedToday = state.cards.filter((c) => c.learnedDay === todayStr() && isStudied(c)).length;
    const scope = prefs.learnScope?.bookId === bookId ? prefs.learnScope.units : null;
    const inPool = (w: VWord) =>
      !isStudied(cardMap.get(w.id)) && !cardMap.get(w.id)?.mastered && !(exclude?.has(w.id));
    const bookPool = bookWords(bookId).filter((w) => inPool(w) && (!scope || scope.includes(w.unit)));
    // 生词本勾选时，未学过的生词也加入 Learn 队列（排在词书新词之后）
    const newbookPool = prefs.includeNewbook !== false
      ? ALL_WORDS.filter((w) => cardMap.get(w.id)?.inNewbook && inPool(w)
          && !bookPool.some((b) => b.id === w.id))
      : [];
    const pool = [...bookPool, ...newbookPool];
    if (!pool.length) {
      notify(scope
        ? "学习范围里的新词已经学完，去词库调整范围或换一本吧"
        : "这本词书的新词已经学完，去词库换一本吧");
      return;
    }
    // 每组词数 = 每日新词量：今日已学计入进度，学满后自由再学一组也是 N 个
    const free = !!opts?.free || learnedToday >= dailyNew;
    const size = free ? dailyNew : Math.max(1, dailyNew - learnedToday);
    push({
      kind: "study", mode: "learn",
      words: pool.slice(0, size),
      title: free ? "Learn · 自由学" : "Learn · 学习新词",
      progressBase: free ? 0 : learnedToday,
      progressTotal: dailyNew,
      free,
    });
  }, [state, bookId, cardMap, prefs.learnScope, prefs.includeNewbook, push, notify]);

  const startReview = useCallback(() => {
    if (!state) return;
    const dueMap = new Map<string, VWord>();
    for (const w of bookWords(bookId)) dueMap.set(w.id, w);
    // 生词本勾选时，生词本里到期的词也加入 Review 队列
    if (prefs.includeNewbook !== false) {
      for (const w of ALL_WORDS) if (cardMap.get(w.id)?.inNewbook) dueMap.set(w.id, w);
    }
    const due = [...dueMap.values()]
      .filter((w) => {
        const c = cardMap.get(w.id);
        return isStudied(c) && !c?.mastered && (c as Card).dueDate <= todayStr();
      })
      .sort((a, b) => (cardMap.get(a.id)?.dueDate ?? "").localeCompare(cardMap.get(b.id)?.dueDate ?? ""));
    if (!due.length) { notify("今天没有到期的复习，先学一组新词吧"); return; }
    push({
      kind: "study", mode: "review",
      words: prefs.reviewGroup > 0 ? due.slice(0, prefs.reviewGroup) : due,
      title: "Review · 复习",
    });
  }, [state, bookId, cardMap, prefs.reviewGroup, prefs.includeNewbook, push, notify]);

  if (stateQ.isPending) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-[var(--dim)]">正在打开词书…</div>;
  }
  if (stateQ.isError || !state) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-[var(--dim)]">学习进度没能加载出来。</p>
        <button type="button" onClick={() => void stateQ.refetch()}
          className="rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm text-[var(--on-accent)]">重新加载</button>
      </div>
    );
  }

  const ctx: AppCtx = {
    state, prefs, setPrefs, bookId, courseBookId, switchBook, setCourseBookId,
    cardMap, push, pop, replace, goTab, startLearn, startReview, notify,
    lastWordId, markLastWord,
  };
  const screen = stack[stack.length - 1] as Screen;
  const onTab = screen.kind === "tab";

  const renderScreen = () => {
    switch (screen.kind) {
      case "tab":
        return tab === "home" ? <HomePage /> : tab === "library" ? <LibraryPage />
          : tab === "course" ? <CoursePage /> : tab === "special" ? <SpecialPage /> : <MinePage />;
      case "search": return <SearchScreen />;
      case "word": return <WordScreen id={screen.id} />;
      case "book": return <BookScreen bookId={screen.bookId} />;
      case "switchBook": return <SwitchBookScreen />;
      case "allBooks": return <SwitchBookScreen variant="all" />;
      case "importBook": return <ImportBookScreen />;
      case "manageCustom": return <ManageCustomScreen bookId={screen.bookId} />;
      case "learnedList": return <LearnedListScreen which={screen.which} />;
      case "study": return <StudySession mode={screen.mode} words={screen.words} title={screen.title}
        progressBase={screen.progressBase} progressTotal={screen.progressTotal} free={screen.free} />;
      case "browse": return <BrowseSession words={screen.words} title={screen.title} startId={screen.startId} onProgress={screen.onProgress} />;
      case "quick": return <QuickSession words={screen.words} title={screen.title} />;
      case "listen": return <ListenSession words={screen.words} title={screen.title} startId={screen.startId} onProgress={screen.onProgress} />;
      case "dictation": return <DictationSession words={screen.words} title={screen.title} startId={screen.startId} onProgress={screen.onProgress} />;
      case "spelling": return <SpellingScreen words={screen.words} title={screen.title} onProgress={screen.onProgress} />;
      case "export": return <ExportScreen words={screen.words} title={screen.title} />;
      case "list": return <ListScreen words={screen.words} title={screen.title} customBookId={screen.customBookId} />;
      case "sentences": return <SentencesScreen />;
      case "notes": return <NotesScreen />;
      case "prefs": return <PrefsScreen />;
      case "grammar": return <GrammarScreen />;
      case "grammarUnit": return <GrammarUnitScreen level={screen.level} unitIdx={screen.unitIdx} />;
      case "courseLesson": return <CourseLessonScreen lessonNo={screen.lessonNo} />;
      case "courseSection": return <CourseSectionScreen lessonNo={screen.lessonNo} section={screen.section} />;
      case "hall": return <HallScreen hall={screen.hall} />;
      case "hallItem": return <HallItemScreen hall={screen.hall} id={screen.id} />;
      case "quizHub": return <QuizHubScreen />;
      case "quizHistory": return <QuizHistoryScreen />;
      case "quizSection": return <QuizSectionScreen level={screen.level} section={screen.section} />;
      case "lesson": return <LessonScreen id={screen.id} />;
      case "lessonWords": return <LessonWordsScreen lessonNo={screen.lessonNo} />;
      case "quiz": return <QuizScreen />;
      case "unitTest": return <UnitTestScreen />;
      case "kana": return <KanaScreen />;
      case "kanji": return <KanjiScreen />;
    }
  };

  const tabs: { id: Tab; label: string; Icon: typeof Home }[] = [
    { id: "home", label: "首页", Icon: Home },
    { id: "library", label: "词库", Icon: BookOpen },
    { id: "course", label: "课程", Icon: GraduationCap },
    { id: "special", label: "专项", Icon: Target },
    { id: "mine", label: "我的", Icon: User },
  ];

  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
        <main className={`mx-auto w-full max-w-xl px-5 ${onTab ? "pb-24" : ""}`}>
          {renderScreen()}
        </main>
        {notice && (
          <div role="status" className="fade-in fixed inset-x-0 bottom-24 z-40 flex justify-center px-6">
            <span className="rounded-full bg-[var(--text)] px-4 py-2 text-sm text-[var(--bg)] shadow-lg">{notice}</span>
          </div>
        )}
        {pendingSwitch && (
          <BottomSheet title="同步课程吗？" onClose={() => setPendingSwitch(null)}>
            <p className="pt-2 text-[15px] leading-relaxed text-[var(--dim)]">
              《{pendingSwitch.bookName}》有配套课程{pendingSwitch.courseName === pendingSwitch.bookName ? "。" : `（${pendingSwitch.courseName}）。`}
              {pendingSwitch.alreadyLinked
                ? "课程目前就是这一套，要保持与词书同步吗？"
                : "词书和课程默认联动，要把课程也同步过去吗？"}
              两边进度分别保存，换回去都还在。
            </p>
            <div className="flex flex-col gap-2.5 pb-7 pt-6">
              <button type="button"
                onClick={() => {
                  const p = pendingSwitch;
                  setPendingSwitch(null);
                  void doSwitchBook(p.bookId, true, p.onDone);
                }}
                className="w-full rounded-full py-3.5 text-base font-medium text-white transition active:scale-[0.99]"
                style={{ background: ORANGE }}>
                {pendingSwitch.alreadyLinked ? "保持同步并切换" : "同步课程并切换"}
              </button>
              <button type="button"
                onClick={() => {
                  const p = pendingSwitch;
                  setPendingSwitch(null);
                  void doSwitchBook(p.bookId, false, p.onDone);
                }}
                className="w-full rounded-full border border-[var(--border)] py-3.5 text-base transition active:scale-[0.99]">
                只换词书，保留原课程
              </button>
              <button type="button" onClick={() => setPendingSwitch(null)}
                className="w-full rounded-full py-2.5 text-[15px] text-[var(--dim)]">
                取消，不换了
              </button>
            </div>
          </BottomSheet>
        )}
        {onTab && (
          <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/92 pb-safe backdrop-blur">
            <div className="mx-auto flex max-w-xl px-2">
              {tabs.map(({ id, label, Icon }) => (
                <button key={id} type="button" onClick={() => goTab(id)} aria-current={tab === id ? "page" : undefined}
                  className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition ${
                    tab === id ? "text-[var(--accent)]" : "text-[var(--dim)]"
                  }`}>
                  <Icon size={21} strokeWidth={tab === id ? 2 : 1.5} />
                  {label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </div>
    </Ctx.Provider>
  );
}
