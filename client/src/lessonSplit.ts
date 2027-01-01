// 《新版标准日本语》初级上下册 48 课自动划分的边界推导。
//
// 用户导入的那份 PDF 全文只有四列词表（假名/日本汉字/词性/中文），
// 没有任何「第X课」课次标题，无法从文件本身分课。因此这里不凭记忆猜，
// 而是拿公开的逐课词表作可验证来源：每课的第一个词（及第二个词）在
// 用户词书的词序里按顺序逐个对位，全部对上才给出划分预览，
// 逐课列出起止序号与起止词，用户确认后才应用；对不上的课明确标出。
// 来源（2026-12-29 核对，详见 DATA-PLAN.md）：
// - 初级上册逐课词表 https://faveira.com/doc/ZVqiyJGWiH4
// - 初级下册 25-48 课词表 https://blog.nullflag.com/?p=4496
// 与用户 PDF 解析出的 2097 词序对位结果：48 课首词全部按序对上，
// 每课词数与逐课词表基本一致（个别课差 1-2 个是后缀行合并/拆分所致）；
// 唯一明显异常是第31课：逐课词表约 38 词，用户这份表里只有 19 词
// （后半部分不在这份 PDF 里），边界本身对得上，预览里单独标出提醒。

export interface LessonAnchor {
  lesson: number;
  /** 每课第一个词（对位锚点） */
  first: string;
  /** 第一个词的读音提示（同形词靠它区分，如 明日 みょうにち） */
  firstReading?: string;
  /** 每课第二个词（复核锚点，对不上就标需确认） */
  second: string;
  /** 按这份 2097 词表对位出的该课词数（只作异常提示，不作划分依据） */
  expectedCount: number;
  note?: string;
}

export const BIAORI_LESSONS: LessonAnchor[] = [
  { lesson: 1, first: "中国人", firstReading: "ちゅうごくじん", second: "日本人", expectedCount: 42 },
  { lesson: 2, first: "本", firstReading: "ほん", second: "かばん", expectedCount: 54 },
  { lesson: 3, first: "デパート", second: "食堂", expectedCount: 43 },
  { lesson: 4, first: "部屋", firstReading: "へや", second: "庭", expectedCount: 49 },
  { lesson: 5, first: "今", firstReading: "いま", second: "先週", expectedCount: 53 },
  { lesson: 6, first: "来月", firstReading: "らいげつ", second: "先月", expectedCount: 45 },
  { lesson: 7, first: "コーヒー", second: "コーラ", expectedCount: 52 },
  // 这份表里写作「ブレゼント」（原书为プレゼント），两种写法都认
  { lesson: 8, first: "ブレゼント", second: "チケット", expectedCount: 54 },
  { lesson: 9, first: "料理", firstReading: "りょうり", second: "四川料理", expectedCount: 71 },
  { lesson: 10, first: "紅葉", firstReading: "もみじ", second: "故郷", expectedCount: 52 },
  { lesson: 11, first: "歌", firstReading: "うた", second: "カラオケ", expectedCount: 53 },
  { lesson: 12, first: "季節", firstReading: "きせつ", second: "冬", expectedCount: 33 },
  { lesson: 13, first: "荷物", firstReading: "にもつ", second: "はがき", expectedCount: 45 },
  { lesson: 14, first: "船便", firstReading: "ふなびん", second: "書類", expectedCount: 51 },
  { lesson: 15, first: "ボート", second: "ベンチ", expectedCount: 42 },
  { lesson: 16, first: "操作", firstReading: "そうさ", second: "機械", expectedCount: 71 },
  { lesson: 17, first: "洋服", firstReading: "ようふく", second: "セーター", expectedCount: 29 },
  { lesson: 18, first: "音", firstReading: "おと", second: "声", expectedCount: 37 },
  { lesson: 19, first: "品物", firstReading: "しなもの", second: "お皿", expectedCount: 38 },
  { lesson: 20, first: "趣味", firstReading: "しゅみ", second: "特技", expectedCount: 39 },
  { lesson: 21, first: "言葉", firstReading: "ことば", second: "メールアドレス", expectedCount: 27 },
  { lesson: 22, first: "スキー場", second: "送別会", expectedCount: 29 },
  { lesson: 23, first: "週末", firstReading: "しゅうまつ", second: "スケート", expectedCount: 22 },
  { lesson: 24, first: "ハイキング", second: "お別れ", expectedCount: 29 },
  { lesson: 25, first: "数学", firstReading: "すうがく", second: "専門", expectedCount: 33 },
  { lesson: 26, first: "大雨", firstReading: "おおあめ", second: "桜", expectedCount: 47 },
  { lesson: 27, first: "経済", firstReading: "けいざい", second: "国際関係学", expectedCount: 53 },
  { lesson: 28, first: "マフラー", second: "ネックレス", expectedCount: 34 },
  { lesson: 29, first: "質問", firstReading: "しつもん", second: "場合", expectedCount: 49 },
  { lesson: 30, first: "宅配便", firstReading: "たくはいびん", second: "報告書", expectedCount: 35 },
  {
    lesson: 31, first: "ボタン", second: "ブローチ", expectedCount: 19,
    note: "这一课在这份表里只有 19 词，原书这一课约 38 词，后半部分不在你导入的这份 PDF 里。起止边界本身对得上（首词ボタン、下一课首词列車），只是词不全。",
  },
  { lesson: 32, first: "列車", firstReading: "れっしゃ", second: "高速", expectedCount: 41 },
  { lesson: 33, first: "スーツケース", second: "トランク", expectedCount: 46 },
  { lesson: 34, first: "カレンダー", second: "ポスター", expectedCount: 51 },
  { lesson: 35, first: "マラソン大会", second: "ホームパーティー", expectedCount: 44 },
  { lesson: 36, first: "最初", firstReading: "さいしょ", second: "出身", expectedCount: 55 },
  { lesson: 37, first: "用事", firstReading: "ようじ", second: "大会", expectedCount: 38 },
  { lesson: 38, first: "商品", firstReading: "しょうひん", second: "ごみ箱", expectedCount: 36 },
  { lesson: 39, first: "村", firstReading: "むら", second: "稲", expectedCount: 46 },
  { lesson: 40, first: "モノレール", second: "オイル", expectedCount: 29 },
  { lesson: 41, first: "小鳥", firstReading: "ことり", second: "万博", expectedCount: 68 },
  { lesson: 42, first: "責任者", firstReading: "せきにんしゃ", second: "同僚", expectedCount: 36 },
  { lesson: 43, first: "お手伝い", firstReading: "おてつだい", second: "乗り換え", expectedCount: 64 },
  { lesson: 44, first: "社員旅行", firstReading: "しゃいんりょこう", second: "新入社員", expectedCount: 64 },
  { lesson: 45, first: "少子化", firstReading: "しょうしか", second: "人口", expectedCount: 45 },
  { lesson: 46, first: "毛皮", firstReading: "けがわ", second: "本物", expectedCount: 48 },
  { lesson: 47, first: "下見", firstReading: "したみ", second: "スタッフ", expectedCount: 17 },
  { lesson: 48, first: "明日", firstReading: "みょうにち", second: "明日", expectedCount: 39 },
];

export interface LessonRange {
  lesson: number;
  unit: string;
  /** 1-based 起止序号（含） */
  start: number;
  end: number;
  count: number;
  firstWord: string;
  lastWord: string;
  /** 首词锚点是否对上 */
  anchorFound: boolean;
  /** 需用户留意的原因（空数组 = 没问题） */
  warnings: string[];
}

export interface LessonSplit {
  lessons: LessonRange[];
  /** 首词锚点对上的课数（48 课全对上才建议划分） */
  matched: number;
  total: number;
}

interface SplitWord { word: string; reading: string }

const norm = (s: string) => s.replace(/[\s　]/g, "").replace(/[～~]/g, "");

function wordMatches(row: SplitWord, anchor: string, reading?: string): boolean {
  const w = norm(row.word);
  const a = norm(anchor);
  // プレゼント / ブレゼント 两种写法互认
  const variants = a === "ブレゼント" ? [a, "プレゼント"] : [a];
  const hit = variants.some((v) => w === v || w.startsWith(v) || w.endsWith(v));
  if (!hit) return false;
  if (reading && !norm(row.reading).includes(norm(reading))) return false;
  return true;
}

/**
 * 把逐课词表的每课首词按顺序在词序里对位，推导每课起止序号。
 * 对位只往后找（课次顺序不变）；某课首词找不到时，该课标为需确认，
 * 起始序号暂按上一课之后顺延，绝不悄悄乱分——预览里会醒目标出，
 * 用户可以改起始序号，或取消划分。
 */
export function computeLessonSplit(words: SplitWord[]): LessonSplit {
  const starts: number[] = [];
  const found: boolean[] = [];
  const secondOk: boolean[] = [];
  let from = 0;
  for (const anchor of BIAORI_LESSONS) {
    let pick = -1;
    for (let i = from; i < words.length; i++) {
      const row = words[i] as SplitWord;
      if (wordMatches(row, anchor.first, anchor.firstReading)) { pick = i; break; }
    }
    if (pick >= 0) {
      starts.push(pick);
      found.push(true);
      const next = words[pick + 1];
      secondOk.push(!!next && wordMatches(next, anchor.second));
      from = pick + 1;
    } else {
      // 没对上：起始暂放在上一课之后一位，预览里标红让用户确认/改
      const fallback = starts.length ? (starts[starts.length - 1] as number) + 1 : 0;
      starts.push(Math.min(fallback, Math.max(0, words.length - 1)));
      found.push(false);
      secondOk.push(false);
      from = (starts[starts.length - 1] as number) + 1;
    }
  }
  const lessons = BIAORI_LESSONS.map((anchor, i) => {
    const start = starts[i] as number;
    const endExclusive = i + 1 < starts.length ? (starts[i + 1] as number) : words.length;
    const count = Math.max(0, endExclusive - start);
    const warnings: string[] = [];
    if (!found[i]) {
      warnings.push(`没在这本词书里找到这一课的首词「${anchor.first}」，起始序号是暂定的，请核对后再确认，或取消划分。`);
    } else if (!secondOk[i]) {
      warnings.push(`首词「${anchor.first}」对上了，但紧接着的词和逐课词表不一致，请核对这一课的起始位置。`);
    }
    if (anchor.note) warnings.push(anchor.note);
    else if (found[i] && Math.abs(count - anchor.expectedCount) > 3) {
      warnings.push(`这一课分出 ${count} 词，和逐课词表核对的约 ${anchor.expectedCount} 词差得较多，请核对起止词。`);
    }
    return {
      lesson: anchor.lesson,
      unit: `第${anchor.lesson}课`,
      start: start + 1,
      end: endExclusive,
      count,
      firstWord: words[start]?.word ?? "",
      lastWord: words[endExclusive - 1]?.word ?? "",
      anchorFound: !!found[i],
      warnings,
    };
  });
  return {
    lessons,
    matched: found.filter(Boolean).length,
    total: words.length,
  };
}
