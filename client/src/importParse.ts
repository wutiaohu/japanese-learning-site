// 自制词书导入解析：Word(.docx 段落+表格) / PDF（文字版）/ CSV / TXT / Excel(.xlsx)
// 全部在浏览器本地解析，不上传文件、不依赖第三方库。解析结果只是预览，用户逐行确认/修改后才入库。
// 扫描图片版 PDF 没有文字层、旧版 .doc 是二进制格式，都明确报错引导另存，不假装成功。

export interface ImportRow {
  word: string;
  reading: string;
  zh: string;
  pos: string;
  exJp: string;
  exZh: string;
  unit: string;
  // 外来语词源（选填，如 engine / 葡 pão）；undefined 表示没填过，
  // 入库时按词形查词源表自动补，填了（含清空）就按填的来
  origin?: string;
}

export interface ParseResult {
  rows: ImportRow[];
  warnings: string[];
}

const emptyRow = (unit: string): ImportRow => ({
  word: "", reading: "", zh: "", pos: "", exJp: "", exZh: "", unit,
});

const KANA_RE = /[぀-ゟ゠-ヿ]/;
const KANA_ONLY_RE = /^[぀-ゟ゠-ヿー・\s]+$/;
const HAN_RE = /[一-鿿]/;
const POS_WORDS = [
  "名词", "动词", "形容词", "副词", "助词", "连词", "叹词", "代词", "数词",
  "量词", "寒暄语", "一类动词", "二类动词", "三类动词", "い形容词", "な形容词",
  "形容词·い", "形容词·な", "自他动词", "他动词", "自动词", "接续词", "连体词",
];
const isPos = (s: string) => POS_WORDS.some((p) => s === p || s.startsWith(`${p}·`) || s.startsWith(`${p}/`));
const isSentence = (s: string) =>
  /[。！？!?]/.test(s)
  || (s.length >= 12 && !/\s/.test(s) && KANA_RE.test(s) && HAN_RE.test(s));

// 词性标记：〔名〕〔代〕〔动1〕［名］[动1] 等（《标准日本语》式词表）。
// 只认已知词性词，避免把释义里的普通括号注（如［新干线的名称］）误拆。
const POS_MARKER_RE =
  /[〔［\[]\s*(名词|动词|形容词|副词|助词|连词|叹词|代词|数词|量词|寒暄语|连体词|接续词|接头词|接尾词|疑问词|专有名词|名|代|副|叹|专|疑|连体|连|助|动[123]|動[123]|形[12]|接续|接头|接尾|量|数|寒暄)\s*[〕］\]]/g;
const POS_MARKER_ONLY_RE =
  /^[〔［\[]\s*(名词|动词|形容词|副词|助词|连词|叹词|代词|数词|量词|寒暄语|连体词|接续词|接头词|接尾词|疑问词|专有名词|名|代|副|叹|专|疑|连体|连|助|动[123]|動[123]|形[12]|接续|接头|接尾|量|数|寒暄)\s*[〕］\]]$/;
const POS_LABEL: Record<string, string> = {
  名: "名词", 代: "代词", 副: "副词", 叹: "叹词", 专: "专有名词", 疑: "疑问词",
  连体: "连体词", 连: "连词", 助: "助词", 动1: "一类动词", 动2: "二类动词",
  动3: "三类动词", 動1: "一类动词", 動2: "二类动词", 動3: "三类动词",
  形1: "い形容词", 形2: "な形容词", 接续: "接续词", 接头: "接头词",
  接尾: "接尾词", 量: "量词", 数: "数词", 寒暄: "寒暄语",
};
const posLabel = (raw: string) => POS_LABEL[raw] ?? raw;
const SEPARATOR_RE = /^[-—–_＝=~～・.·]{3,}$/;
const SEPARATOR_SPLIT_RE = /-{3,}|—{3,}|_{3,}|＝{3,}/;

const toHalfWidth = (s: string) =>
  s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const POS_MARKER_TEST_RE =
  /[〔［\[]\s*(?:名词|动词|形容词|副词|助词|连词|叹词|代词|数词|量词|寒暄语|连体词|接续词|接头词|接尾词|疑问词|专有名词|名|代|副|叹|专|疑|连体|连|助|动[123]|動[123]|形[12]|接续|接头|接尾|量|数|寒暄)\s*[〕］\]]/;

/**
 * 单元/课次标题行，如「第3课」「第 3 单元」「Unit 3」「【第3課】」，
 * 也认带课名的标题「第1课 李さんは中国人です」「上册·第1课 单词表」「第１２課」。
 * 标题后跟的内容只当课名丢弃；带词性标记或太长的行是词条行，不当标题吃掉。
 */
function unitOfLine(rawLine: string): string | null {
  const line = toHalfWidth(rawLine).replace(/　/g, " ").trim();
  if (!line || line.length > 60 || POS_MARKER_TEST_RE.test(line)) return null;
  const m = line.match(
    /^[【\[(（\s]*(?:(上册|下册|初级上|初级下)\s*[·・\-—]?\s*)?(第\s*(?:\d+|[一二三四五六七八九十百]+)\s*(?:[课課](?!目|題|题)|单元|章)|unit\s*\d+|lesson\s*\d+)(?:\s*(?:单词表|词汇表|生词表|单词|词汇|生词))?(?:\s*[:：、.．\-—·・]\s*|\s+)?(.*)$/i,
  );
  if (!m) return null;
  const rest = (m[3] ?? "").trim().replace(/[】\])）\s]+$/, "");
  // 课名一般不长；太长、带分隔符、或以「的/是」开头说明这是句子（如「第5课的单词很难」），不是标题
  if (rest.length > 24 || /[\t|;；]/.test(rest) || /^[的是]/.test(rest)) return null;
  const core = (m[2] as string).replace(/\s+/g, "").replace(/課/g, "课")
    .replace(/^unit/i, "Unit").replace(/^lesson/i, "Lesson");
  return m[1] ? `${m[1]}·${core}` : core;
}

const LABEL_KEYS: { key: keyof ImportRow; labels: string[] }[] = [
  { key: "word", labels: ["单词", "词汇", "词条", "日语"] },
  { key: "reading", labels: ["假名", "读音", "发音", "ふりがな"] },
  { key: "zh", labels: ["释义", "中文", "意思", "汉语"] },
  { key: "pos", labels: ["词性", "品词", "品詞"] },
  { key: "exJp", labels: ["例句", "例文", "例"] },
  { key: "exZh", labels: ["例句译文", "例句翻译", "译文", "翻译"] },
  { key: "unit", labels: ["课次", "单元", "章节"] },
];

/** 从一串分好的字段里归类成一行词（单词/读音/释义/词性/例句） */
function rowFromCells(cells: string[], unit: string): ImportRow | null {
  const row = emptyRow(unit);
  const zhParts: string[] = [];
  // 单元格内换行（如例句+译文写在一格、单词+读音两行）先拆开逐段归类；
  // 词性标记〔名〕［动1］也拆成独立字段，标记之后的内容是中文释义、绝不填进单词字段
  const expanded = cells.flatMap((c) => c.split(/\r?\n/)).flatMap((c) => {
    const parts: string[] = [];
    let last = 0;
    for (const m of c.matchAll(POS_MARKER_RE)) {
      if (m.index > last) parts.push(c.slice(last, m.index));
      parts.push(m[0]);
      last = m.index + m[0].length;
    }
    if (last < c.length) parts.push(c.slice(last));
    return parts.length ? parts : [c];
  });
  let sawPosMarker = false;
  for (const raw of expanded) {
    const cell = raw.trim();
    if (!cell) continue;
    const marker = cell.match(POS_MARKER_ONLY_RE);
    if (marker) {
      sawPosMarker = true;
      if (!row.pos) row.pos = posLabel(marker[1] as string);
      continue;
    }
    // 「单词：友達 读音：ともだち 释义：朋友」这类带标签写法（Word 里常见）
    const labeled = cell.match(/^([^\s:：]{1,6})[:：]\s*(.+)$/);
    if (labeled) {
      const hit = LABEL_KEYS.find((l) => l.labels.includes(labeled[1] as string));
      if (hit && !row[hit.key]) { row[hit.key] = (labeled[2] as string).trim(); continue; }
    }
    // 表格首列的序号不是单词
    if (!row.word && expanded.length > 1 && /^\d{1,4}$/.test(cell)) continue;
    // 单词（读音）/ 单词【读音】/ 单词[读音]
    const bracket = cell.match(/^(.+?)[（(【\[]\s*([぀-ゟ゠-ヿー・]+)\s*[）)】\]](.*)$/);
    if (bracket && !row.word && !sawPosMarker) {
      row.word = (bracket[1] as string).trim();
      row.reading = bracket[2] as string;
      const rest = (bracket[3] as string).trim().replace(/^[:：、,，]\s*/, "");
      if (rest) zhParts.push(rest);
      continue;
    }
    if (isPos(cell) && !row.pos) { row.pos = cell; continue; }
    if (!row.word && !sawPosMarker && !isSentence(cell)) {
      // 首个字段默认是单词（哪怕是纯假名，如 ありがとう）；
      // 但词性标记之后的内容是中文释义，没有日文单词就如实留空，不拿释义冒充单词
      row.word = cell;
      continue;
    }
    if (row.word && !row.reading && KANA_ONLY_RE.test(cell) && cell !== row.word) {
      row.reading = cell.replace(/\s+/g, "");
      continue;
    }
    if (isSentence(cell) && KANA_RE.test(cell) && !row.exJp) { row.exJp = cell; continue; }
    if (isSentence(cell) && !KANA_RE.test(cell) && row.exJp && !row.exZh) { row.exZh = cell; continue; }
    if (!row.word && !sawPosMarker) { row.word = cell; continue; }
    zhParts.push(cell);
  }
  // 只有词性+中文释义、缺日文单词的行也保留（单词留空），预览页会给出诊断提示
  if (!row.word && !row.zh && !zhParts.length) return null;
  if (!row.zh) row.zh = zhParts.join("；");
  // 单词本身是纯假名且没填读音时，读音就是它自己
  if (!row.reading && KANA_ONLY_RE.test(row.word)) row.reading = row.word.replace(/\s+/g, "");
  return row;
}

/** 把一行文本切成字段：制表符/竖线/分号/多空格/破折号/冒号分隔，或空格分词归类 */
function splitLine(line: string): string[] {
  const byDelim = line.split(/\t|\||;|；|\s{2,}| {2,}/).map((x) => x.trim()).filter(Boolean);
  if (byDelim.length >= 2) return byDelim;
  const byDash = line.split(/\s+[-—–:：]\s+/).map((x) => x.trim()).filter(Boolean);
  if (byDash.length >= 2) return byDash;
  // 「友達（ともだち）：朋友」冒号分隔（左侧带假名才拆，避免误拆中文说明句）
  const colon = line.match(/^(.{1,24}?)[:：]\s*(.+)$/);
  if (colon && KANA_RE.test(colon[1] as string)) {
    return [colon[1] as string, ...(colon[2] as string).split(/\s+/)].map((x) => x.trim()).filter(Boolean);
  }
  // 单空格分词：单词 读音 释义（释义可能带空格，归类时合并）
  return line.split(/\s+/).map((x) => x.trim()).filter(Boolean);
}

/**
 * 带词性标记的一行/一段文本拆成词行，支持一段里连排多条
 * （如「［名］小鸟，鸟儿［名］世博会［动1］训，责备」）。
 * 标记前的内容是日文单词/读音（完整词表），标记后是中文释义；
 * 标记前为空说明这份文档只有中文栏，单词如实留空。
 * 释义后跟的分隔线（如「阿Q正传------------真糟糕」）之后是惯用语，另起一行只有释义。
 */
function rowsFromMarkedText(text: string, unit: string): ImportRow[] | null {
  const matches = [...text.matchAll(POS_MARKER_RE)];
  if (!matches.length) return null;
  const rows: ImportRow[] = [];
  const prefix = text.slice(0, matches[0]?.index ?? 0).trim();
  const prefixRow = prefix && !SEPARATOR_RE.test(prefix)
    ? rowFromCells(splitLine(prefix), unit)
    : null;
  matches.forEach((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const seg = text.slice(start, matches[i + 1]?.index ?? text.length).trim();
    const [zhPart = "", ...tailParts] = seg.split(SEPARATOR_SPLIT_RE);
    const row = emptyRow(unit);
    row.pos = posLabel(m[1] as string);
    row.zh = zhPart.trim().replace(/^[:：、,，]\s*/, "");
    // 「〔名〕中国人 ちゅうごくじん」式：释义后跟的纯假名是读音
    const trailingKana = row.zh.match(/^(.+?)\s+([぀-ゟ゠-ヿー・]+)$/);
    if (trailingKana && HAN_RE.test(trailingKana[1] as string) && !KANA_RE.test(trailingKana[1] as string)) {
      row.zh = (trailingKana[1] as string).trim();
      row.reading = trailingKana[2] as string;
    }
    if (i === 0 && prefixRow) {
      row.word = prefixRow.word;
      if (!row.reading) row.reading = prefixRow.reading;
      if (prefixRow.zh && prefixRow.zh !== row.zh) {
        row.zh = row.zh ? `${prefixRow.zh}；${row.zh}` : prefixRow.zh;
      }
      if (prefixRow.exJp) row.exJp = prefixRow.exJp;
      if (prefixRow.exZh) row.exZh = prefixRow.exZh;
    }
    if (row.word || row.zh) rows.push(row);
    const tail = tailParts.join(" ").trim();
    if (tail) rows.push({ ...emptyRow(unit), zh: tail });
  });
  return rows;
}

const HEADER_KEYS: { key: keyof ImportRow; words: string[] }[] = [
  { key: "word", words: ["单词", "词汇", "日语", "単語", "word", "词条"] },
  { key: "reading", words: ["假名", "读音", "发音", "読み", "reading", "kana", "ふりがな"] },
  { key: "zh", words: ["释义", "中文", "意思", "翻译", "meaning", "汉语"] },
  { key: "pos", words: ["词性", "品词", "品詞"] },
  { key: "exJp", words: ["例句", "日语例句", "例文"] },
  { key: "exZh", words: ["例句译文", "译文", "例句翻译"] },
  { key: "unit", words: ["课次", "单元", "章节", "unit", "lesson", "课"] },
];

/** 跨区块共享的解析状态（Word 里段落与表格交替时，课次标题与例句挂载要延续） */
export interface ParseState { unit: string; rows: ImportRow[]; phraseSection?: boolean }
export const newParseState = (): ParseState => ({ unit: "未分组", rows: [] });

/** 表格（CSV/Excel/Word 表格）转词行：识别表头列映射，否则逐行归类 */
export function rowsFromGrid(grid: string[][], state: ParseState = newParseState()): ImportRow[] {
  const rows = state.rows;
  let unit = state.unit;
  let colMap: (keyof ImportRow | null)[] | null = null;
  let start = 0;
  const mapHeader = (cells: string[]) => cells.map((cell) => {
    const c = cell.trim().toLowerCase();
    let best: { key: keyof ImportRow; score: number } | null = null;
    for (const h of HEADER_KEYS) {
      for (const w of h.words) {
        const score = c === w ? 100 + w.length : c.includes(w) ? w.length : 0;
        if (score && (!best || score > best.score)) best = { key: h.key, score };
      }
    }
    return best ? best.key : null;
  });
  // 表头可能不在第一行（Word 表格常有合并的标题行/课次行在表头上面），前 3 行里找
  for (let hi = 0; hi < Math.min(3, grid.length); hi++) {
    const mapped = mapHeader(grid[hi] ?? []);
    if (mapped.filter(Boolean).length >= 2 && mapped.includes("word")) {
      colMap = mapped;
      for (let pi = 0; pi < hi; pi++) {
        const pre = (grid[pi] ?? []).filter((c) => c.trim());
        const u = pre.length === 1 ? unitOfLine((pre[0] as string).trim()) : null;
        if (u) unit = u;
      }
      start = hi + 1;
      break;
    }
  }
  for (let i = start; i < grid.length; i++) {
    const cells = (grid[i] ?? []).map((c) => String(c ?? "").trim());
    if (!cells.some(Boolean)) continue;
    const joined = cells.filter(Boolean).join(" ");
    // 课次标题行：一格写标题，或合并单元格在每列重复同一标题
    const nonEmpty = cells.filter(Boolean);
    const u = nonEmpty.length === 1
      ? unitOfLine(joined)
      : nonEmpty.length > 1 && nonEmpty.every((c) => c === nonEmpty[0])
        ? unitOfLine(nonEmpty[0] as string)
        : null;
    if (u) { unit = u; state.phraseSection = false; continue; }
    if (SEPARATOR_RE.test(joined)) { state.phraseSection = true; continue; } // 分隔线行跳过
    if (colMap) {
      const row = emptyRow(unit);
      cells.forEach((cell, ci) => {
        const key = colMap?.[ci];
        if (key && cell) row[key] = cell;
      });
      if (!row.unit) row.unit = unit;
      // 单元格内换行：单词格第二行常是读音，例句格第二行常是译文，释义多行合并
      const wordParts = row.word.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      if (wordParts.length > 1) {
        row.word = wordParts[0] as string;
        const second = wordParts[1] as string;
        if (!row.reading && KANA_ONLY_RE.test(second)) row.reading = second.replace(/\s+/g, "");
        else if (!row.zh) row.zh = wordParts.slice(1).join("；");
      }
      row.reading = (row.reading.split(/\r?\n/)[0] ?? "").trim();
      row.zh = row.zh.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).join("；");
      const exParts = row.exJp.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      if (exParts.length > 1) {
        row.exJp = exParts[0] as string;
        if (!row.exZh) row.exZh = exParts.slice(1).join(" ");
      }
      row.exZh = row.exZh.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).join(" ");
      if (row.word || row.zh) {
        // 单词格写成「友達（ともだち）」时把读音拆出来
        const bracket = row.word.match(/^(.+?)[（(【\[]\s*([぀-ゟ゠-ヿー・]+)\s*[）)】\]](.*)$/);
        if (bracket) {
          row.word = (bracket[1] as string).trim();
          if (!row.reading) row.reading = bracket[2] as string;
          const rest = (bracket[3] as string).trim().replace(/^[:：、,，]\s*/, "");
          if (rest && !row.zh) row.zh = rest;
        }
        // 单词格其实是「〔名〕中国人」（只有中文栏）时拆成词性+释义，单词留空
        const markedWord = rowsFromMarkedText(row.word, unit);
        if (markedWord?.length === 1 && !(markedWord[0] as ImportRow).word) {
          const only = markedWord[0] as ImportRow;
          if (!row.pos) row.pos = only.pos;
          if (!row.zh) row.zh = only.zh;
          row.word = "";
        }
        if (row.word && !row.reading && KANA_ONLY_RE.test(row.word)) row.reading = row.word.replace(/\s+/g, "");
        if (row.word || row.zh) rows.push(row);
      }
      continue;
    }
    // 一格里连排多条「［名］…［名］…」时逐条拆开
    const marked = rowsFromMarkedText(joined, unit);
    if (marked && marked.length > 1) { rows.push(...marked); continue; }
    const row = rowFromCells(cells, unit);
    if (row) rows.push(row);
    else if (rows.length && isSentence(joined)) {
      const last = rows[rows.length - 1] as ImportRow;
      if (KANA_RE.test(joined) && !last.exJp) last.exJp = joined;
      else if (!last.exZh) last.exZh = joined;
    }
  }
  state.unit = unit;
  return rows;
}

/** 纯文本逐行解析（TXT、PDF 抽出的文字、Word 段落共用） */
export function parseTextLines(text: string, state: ParseState = newParseState()): ImportRow[] {
  const rows = state.rows;
  let unit = state.unit;
  for (const rawLine of text.split(/\r?\n/)) {
    // 去掉行首编号/项目符号（Word 词表常用「1.」「1、」「①」「・」）
    const line = rawLine.replace(/　/g, " ").trim()
      .replace(/^(?:\d{1,4}\s*[.、)）]|\(\d{1,4}\)|（\d{1,4}）|[①-⑳])\s*/, "")
      .replace(/^[-・•·]\s+/, "");
    if (!line) continue;
    if (/^\d{1,4}$/.test(line)) continue; // 页码
    const u = unitOfLine(line);
    if (u) { unit = u; state.phraseSection = false; continue; }
    // 分隔线行跳过；其后是惯用语/寒暄语区（只有中文时如实记为释义行，不冒充单词）
    if (SEPARATOR_RE.test(line)) { state.phraseSection = true; continue; }
    // 文档标题行（如「标准日本语初级上册单词汇总」）跳过，不当成单词
    if (!KANA_RE.test(line) && line.length <= 40
      && /(?:单词汇总|词汇汇总|生词汇总|单词表|词汇表|生词表|词表|单词一览|词汇一览|生词一览)$/.test(line)) continue;
    if (/^(单词|词汇|假名|读音|释义|中文|词性|例句)[\s\t|;；,，]+/.test(line) && line.includes("释义")) continue;
    // 带词性标记的行/段：〔名〕中国人、友達 ともだち 〔名〕朋友、一段连排多条都走这里
    const marked = rowsFromMarkedText(line, unit);
    if (marked) { rows.push(...marked); continue; }
    // 分隔线嵌在行内且整行无假名：「你好------------谢谢」拆成惯用语行
    if (!KANA_RE.test(line) && SEPARATOR_SPLIT_RE.test(line)) {
      const parts = line.split(SEPARATOR_SPLIT_RE).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1) {
        state.phraseSection = true;
        for (const part of parts) {
          if (HAN_RE.test(part)) rows.push({ ...emptyRow(unit), zh: part });
        }
        continue;
      }
    }
    // 分隔线后的惯用语：无假名、无空格分隔的中文短语记为只有释义的行
    if (state.phraseSection && !KANA_RE.test(line) && !/\s/.test(line) && HAN_RE.test(line)) {
      rows.push({ ...emptyRow(unit), zh: line });
      continue;
    }
    // 一行一个字段的带标签写法（Word 里常见）：
    // 单词：友達 / 读音：ともだち / 释义：朋友 / 例句：… / 译文：…
    const labeledLine = line.match(/^([^\s:：]{1,6})[:：]\s*(.+)$/);
    const labelHit = labeledLine
      ? LABEL_KEYS.find((l) => l.labels.includes(labeledLine[1] as string))
      : undefined;
    if (labeledLine && labelHit
      && !/\s(?:单词|词汇|读音|假名|释义|中文|词性|例句|译文)[:：]/.test(labeledLine[2] as string)) {
      const value = (labeledLine[2] as string).trim();
      if (labelHit.key === "word") {
        const row = rowFromCells([value], unit);
        if (row) rows.push(row);
        continue;
      }
      const last = rows[rows.length - 1];
      if (last && !last[labelHit.key]) { last[labelHit.key] = value; continue; }
      if (last) continue;
    }
    // 例句行挂到上一个词
    if (isSentence(line) && rows.length) {
      const last = rows[rows.length - 1] as ImportRow;
      if (KANA_RE.test(line) && !last.exJp) { last.exJp = line; continue; }
      if (!KANA_RE.test(line) && !last.exZh) { last.exZh = line; continue; }
    }
    const row = rowFromCells(splitLine(line), unit);
    if (row && (row.word ? KANA_RE.test(row.word) || HAN_RE.test(row.word) : !!row.zh)) rows.push(row);
  }
  state.unit = unit;
  return rows;
}

/** CSV 解析（支持引号与逗号/分号/制表符自动探测） */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const delim = ["\t", ";", ",", "|"]
    .map((d) => ({ d, n: firstLine.split(d).length }))
    .sort((a, b) => b.n - a.n)[0]?.d ?? ",";
  const grid: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) grid.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) grid.push(row);
  return grid;
}

function decodeText(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    try { return new TextDecoder("gbk").decode(buf); }
    catch { return new TextDecoder("utf-8").decode(buf); }
  }
}

// ---------- zip + XML（Excel .xlsx / Word .docx 共用，本地解析） ----------
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflateZlib(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream()
    .pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzipEntries(buf: ArrayBuffer, errMsg: string): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  // 找 End of Central Directory
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error(errMsg);
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(off, true) !== 0x02014b50) break;
    const method = view.getUint16(off + 10, true);
    const compSize = view.getUint32(off + 20, true);
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    const localOff = view.getUint32(off + 42, true);
    const name = new TextDecoder().decode(bytes.slice(off + 46, off + 46 + nameLen));
    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const comp = bytes.slice(dataStart, dataStart + compSize);
    try {
      out.set(name, method === 8 ? await inflateRaw(comp) : comp);
    } catch { /* 单个条目解不开就跳过 */ }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const xmlUnescape = (s: string) => s
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, "&");

async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const entries = await unzipEntries(buf, "这个 Excel 文件读不出来，请另存为 .xlsx 或 CSV 再导入");
  const shared: string[] = [];
  const sharedXml = entries.get("xl/sharedStrings.xml");
  if (sharedXml) {
    const xml = new TextDecoder().decode(sharedXml);
    for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const parts = [...(si[1] as string).matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
        .map((m) => xmlUnescape(m[1] as string));
      shared.push(parts.join(""));
    }
  }
  const sheetName = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheetName) throw new Error("这个 Excel 里没找到工作表，请确认文件没损坏");
  const xml = new TextDecoder().decode(entries.get(sheetName) as Uint8Array);
  const grid: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const c of (rowMatch[1] as string).matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>|<c\s+([^>]*)\/>/g)) {
      const attrs = (c[1] ?? c[3] ?? "") as string;
      const inner = (c[2] ?? "") as string;
      const ref = attrs.match(/r="([A-Z]+)\d+"/)?.[1] ?? "";
      let col = 0;
      for (const ch of ref) col = col * 26 + (ch.charCodeAt(0) - 64);
      col = Math.max(0, col - 1);
      const type = attrs.match(/t="([^"]+)"/)?.[1] ?? "";
      let value = "";
      if (type === "s") {
        const idx = Number(inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? -1);
        value = shared[idx] ?? "";
      } else if (type === "inlineStr") {
        value = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
          .map((m) => xmlUnescape(m[1] as string)).join("");
      } else {
        value = xmlUnescape(inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "");
      }
      while (cells.length <= col) cells.push("");
      cells[col] = value;
    }
    if (cells.some((x) => x.trim())) grid.push(cells);
  }
  return grid;
}

// ---------- Word .docx（zip + word/document.xml，段落与表格按文档顺序解析） ----------
interface XmlNode { tag: string; children: (XmlNode | string)[] }
const localName = (tag: string) => (tag.includes(":") ? tag.slice(tag.indexOf(":") + 1) : tag);
const childEls = (node: XmlNode, name?: string): XmlNode[] =>
  node.children.filter((c): c is XmlNode =>
    typeof c !== "string" && (!name || localName(c.tag) === name));

/** 极简 XML 树解析（只为读 document.xml 的段落/表格结构，不引第三方库） */
function parseXml(xml: string): XmlNode {
  const root: XmlNode = { tag: "#root", children: [] };
  const stack: XmlNode[] = [root];
  const top = () => stack[stack.length - 1] as XmlNode;
  const pushText = (raw: string, cdata = false) => {
    if (raw) top().children.push(cdata ? raw : xmlUnescape(raw));
  };
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    if (lt < 0) { pushText(xml.slice(i)); break; }
    if (lt > i) pushText(xml.slice(i, lt));
    if (xml.startsWith("<!--", lt)) {
      const end = xml.indexOf("-->", lt);
      i = end < 0 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", lt)) {
      const end = xml.indexOf("]]>", lt);
      pushText(xml.slice(lt + 9, end < 0 ? xml.length : end), true);
      i = end < 0 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<?", lt) || xml.startsWith("<!", lt)) {
      const end = xml.indexOf(">", lt);
      i = end < 0 ? xml.length : end + 1;
      continue;
    }
    // 找标签结束（跳过属性值里的 >）
    let gt = lt + 1;
    let quote = "";
    while (gt < xml.length) {
      const ch = xml[gt] as string;
      if (quote) { if (ch === quote) quote = ""; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
      gt++;
    }
    if (gt >= xml.length) break;
    const inside = xml.slice(lt + 1, gt);
    i = gt + 1;
    if (inside.startsWith("/")) { if (stack.length > 1) stack.pop(); continue; }
    const selfClose = inside.endsWith("/");
    const tag = inside.replace(/\/$/, "").trim().split(/\s+/)[0] ?? "";
    if (!tag) continue;
    const node: XmlNode = { tag, children: [] };
    top().children.push(node);
    if (!selfClose) stack.push(node);
  }
  return root;
}

function findDescendant(node: XmlNode, name: string): XmlNode | null {
  for (const child of childEls(node)) {
    if (localName(child.tag) === name) return child;
    const hit = findDescendant(child, name);
    if (hit) return hit;
  }
  return null;
}

/** 段落/单元格文字：注音假名（ruby）拼成「单词（读音）」，制表符/换行保留给分行归类 */
function docxText(node: XmlNode): string {
  const name = localName(node.tag);
  if (name === "del" || name === "Fallback" || name === "instrText" || name === "delText") return "";
  if (name === "t") return node.children.filter((c) => typeof c === "string").join("");
  if (name === "tab") return "\t";
  if (name === "br" || name === "cr") return "\n";
  if (name === "noBreakHyphen") return "-";
  if (name === "ruby") {
    const base = childEls(node, "rubyBase")[0];
    const rt = childEls(node, "rt")[0];
    const baseText = base ? docxText(base) : "";
    const rtText = rt ? docxText(rt).trim() : "";
    return rtText ? `${baseText}（${rtText}）` : baseText;
  }
  return childEls(node).map(docxText).join("");
}

function docxCellText(tc: XmlNode): string {
  const parts: string[] = [];
  for (const child of childEls(tc)) {
    const name = localName(child.tag);
    if (name === "p") parts.push(docxText(child));
    else if (name === "tbl") {
      for (const row of docxTableGrid(child)) parts.push(row.filter(Boolean).join(" "));
    } else if (name === "sdt") {
      const content = childEls(child, "sdtContent")[0];
      if (content) parts.push(docxCellText(content));
    }
  }
  return parts.map((p) => p.trim()).filter(Boolean).join("\n");
}

function docxTableGrid(tbl: XmlNode): string[][] {
  const grid: string[][] = [];
  for (const tr of childEls(tbl, "tr")) {
    const trPr = childEls(tr, "trPr")[0];
    const isHeader = !!trPr && childEls(trPr, "tblHeader").length > 0;
    if (isHeader && grid.length) continue; // 跨页重复表头不重复导入
    const cells = childEls(tr, "tc").map(docxCellText);
    if (cells.some((c) => c.trim())) grid.push(cells);
  }
  return grid;
}

async function parseDocx(buf: ArrayBuffer): Promise<ImportRow[]> {
  const entries = await unzipEntries(
    buf,
    "这个 Word 文件读不出来，可能是旧版 .doc 改了后缀或文件已损坏，请在 Word 里打开后另存为 .docx 再导入",
  );
  const docName = [...entries.keys()].find((k) => k === "word/document.xml")
    ?? [...entries.keys()].filter((k) => /^word\/document\d*\.xml$/.test(k)).sort()[0];
  if (!docName) {
    throw new Error("这个文件里没找到 Word 正文，请确认是 .docx 文件，或在 Word 里另存为 .docx 再导入");
  }
  const xml = new TextDecoder().decode(entries.get(docName) as Uint8Array);
  const root = parseXml(xml);
  const body = findDescendant(root, "body") ?? root;
  const state = newParseState();
  let paraLines: string[] = [];
  const flush = () => {
    if (paraLines.length) { parseTextLines(paraLines.join("\n"), state); paraLines = []; }
  };
  const walk = (node: XmlNode) => {
    for (const child of childEls(node)) {
      const name = localName(child.tag);
      if (name === "p") {
        const text = docxText(child);
        if (text.trim()) paraLines.push(text);
      } else if (name === "tbl") {
        flush();
        rowsFromGrid(docxTableGrid(child), state);
      } else if (name === "sdt") {
        const content = childEls(child, "sdtContent")[0];
        if (content) walk(content);
      }
      // sectPr / 书签等非正文节点忽略；页眉页脚不在 document.xml 里，不会混进来
    }
  };
  walk(body);
  flush();
  return state.rows;
}

// ---------- PDF（文字版：逐页流式解析 + 按坐标分列） ----------
// 旧版把整本 PDF 转成一个大字符串、把每个流（包括十几 MB 的嵌入字体流）全部解压
// 再一次性正则抽字，平板上主线程被堵死、内存爆掉，页面被系统刷新回首页。
// 新版只做四件事：① 按字节扫描对象索引，靠 /Length 跳过字体/图片等大流，绝不解压；
// ② 只把正文流与 ToUnicode 映射流拷出来后就释放整本文件缓冲；
// ③ 逐页解压正文、按文字坐标聚行分列，每页让出主线程并汇报真实进度，可取消、有超时；
// ④ 水印（低透明度/大字号/旋转）、页眉页脚、表头行在聚行时过滤。

export interface ImportProgress {
  phase: string;
  /** 已完成的页数 */
  page: number;
  totalPages: number;
  rowsFound: number;
}

export interface ParseOptions {
  onProgress?: (p: ImportProgress) => void;
  signal?: AbortSignal;
}

export class ImportCancelledError extends Error {
  constructor() {
    super("已取消解析，没有导入任何词书。可以重新选择文件再试。");
    this.name = "ImportCancelledError";
  }
}

const PDF_PAGE_TIMEOUT_MS = 20_000;
const PDF_TOTAL_TIMEOUT_MS = 6 * 60_000;

function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new ImportCancelledError();
}

/** 让出主线程，让进度条能画出来、取消按钮能点 */
async function yieldToMain(signal?: AbortSignal): Promise<void> {
  checkAbort(signal);
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sched?.yield) await sched.yield();
  else await new Promise((r) => setTimeout(r, 0));
  checkAbort(signal);
}

/** 给异步解压套超时 + 取消，超时明确报错而不是无限转圈 */
async function withTimeout<T>(
  task: Promise<T>, ms: number, timeoutMsg: string, signal?: AbortSignal,
): Promise<T> {
  checkAbort(signal);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMsg)), ms);
        if (signal) {
          onAbort = () => reject(new ImportCancelledError());
          signal.addEventListener("abort", onAbort, { once: true });
        }
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort) signal.removeEventListener("abort", onAbort);
  }
}

const latin1 = (bytes: Uint8Array) => new TextDecoder("iso-8859-1").decode(bytes);

function findBytes(hay: Uint8Array, needle: number[], from: number): number {
  const first = needle[0] as number;
  let i = hay.indexOf(first, from);
  while (i >= 0) {
    let ok = true;
    for (let j = 1; j < needle.length; j++) {
      if (hay[i + j] !== needle[j]) { ok = false; break; }
    }
    if (ok) return i;
    i = hay.indexOf(first, i + 1);
  }
  return -1;
}
const OBJ_KW = [0x6f, 0x62, 0x6a]; // "obj"
const STREAM_KW = [0x73, 0x74, 0x72, 0x65, 0x61, 0x6d]; // "stream"
const ENDOBJ_KW = [0x65, 0x6e, 0x64, 0x6f, 0x62, 0x6a]; // "endobj"
const ENDSTREAM_KW = [0x65, 0x6e, 0x64, 0x73, 0x74, 0x72, 0x65, 0x61, 0x6d];

interface PdfObject {
  /** 对象字典（或对象流里压缩的字典正文），latin1 文本 */
  dict: string;
  /** 流数据在文件缓冲中的范围（只记范围，不拷贝、不解压） */
  stream?: { start: number; end: number; flate: boolean };
  /** 已拷出、脱离整本缓冲的流字节（只对正文/映射流填充） */
  bytes?: Uint8Array;
}

/**
 * 按字节扫描对象索引：靠 /Length 直接跳过流数据，
 * 十几 MB 的嵌入字体流只被「跳过」，不会被解压或转成字符串。
 */
async function indexPdfObjects(
  bytes: Uint8Array, opts: ParseOptions, report: (phase: string) => void,
): Promise<Map<number, PdfObject>> {
  const objects = new Map<number, PdfObject>();
  let cursor = 0;
  let lastYieldAt = 0;
  while (cursor < bytes.length) {
    const at = findBytes(bytes, OBJ_KW, cursor);
    if (at < 0) break;
    // 校验 "N G obj" 头：obj 前是「代号 空格 序号」，obj 后是空白
    let p = at - 1;
    while (p >= 0 && (bytes[p] === 0x20 || bytes[p] === 0x09)) p--;
    const genEnd = p;
    while (p >= 0 && (bytes[p] as number) >= 0x30 && (bytes[p] as number) <= 0x39) p--;
    if (p === genEnd) { cursor = at + 3; continue; }
    while (p >= 0 && (bytes[p] === 0x20 || bytes[p] === 0x09)) p--;
    const numEnd = p;
    while (p >= 0 && (bytes[p] as number) >= 0x30 && (bytes[p] as number) <= 0x39) p--;
    if (p === numEnd) { cursor = at + 3; continue; }
    const after = bytes[at + 3];
    if (after !== 0x0a && after !== 0x0d && after !== 0x20 && after !== 0x09) {
      cursor = at + 3;
      continue;
    }
    const num = Number(latin1(bytes.subarray(p + 1, numEnd + 1)));
    const bodyStart = at + 3;
    // 在对象头之后找 stream / endobj（字典一般远小于 256KB）
    const searchLimit = Math.min(bytes.length, bodyStart + 262_144);
    const streamAt = findBytes(bytes.subarray(0, searchLimit), STREAM_KW, bodyStart);
    const endobjAt = findBytes(bytes.subarray(0, searchLimit), ENDOBJ_KW, bodyStart);
    const isStream = streamAt >= 0 && (endobjAt < 0 || streamAt < endobjAt)
      && bytes[streamAt - 1] !== 0x64; // 不是 "endstream" 里的 stream
    if (isStream) {
      const dict = latin1(bytes.subarray(bodyStart, streamAt));
      let dataStart = streamAt + 6;
      if (bytes[dataStart] === 0x0d && bytes[dataStart + 1] === 0x0a) dataStart += 2;
      else if (bytes[dataStart] === 0x0a || bytes[dataStart] === 0x0d) dataStart += 1;
      const lenMatch = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      let dataEnd: number;
      if (lenMatch) {
        dataEnd = Math.min(bytes.length, dataStart + Number(lenMatch[1]));
      } else {
        const es = findBytes(bytes, ENDSTREAM_KW, dataStart);
        dataEnd = es < 0 ? bytes.length : es;
        while (dataEnd > dataStart && (bytes[dataEnd - 1] === 0x0a || bytes[dataEnd - 1] === 0x0d)) dataEnd--;
      }
      if (!objects.has(num)) {
        objects.set(num, {
          dict,
          stream: { start: dataStart, end: dataEnd, flate: /\/FlateDecode/.test(dict) },
        });
      }
      cursor = dataEnd; // 直接跳过流数据（字体流再大也只是跳过）
    } else {
      const end = endobjAt >= 0 ? endobjAt : searchLimit;
      if (!objects.has(num)) {
        objects.set(num, { dict: latin1(bytes.subarray(bodyStart, end)) });
      }
      cursor = end + 6;
    }
    if (cursor - lastYieldAt > 4_194_304) {
      lastYieldAt = cursor;
      report("正在打开 PDF…");
      await yieldToMain(opts.signal);
    }
  }
  return objects;
}

/** 解开对象流（ObjStm）：页面/字体字典常被压缩在里面，只有字典、没有流 */
async function expandObjectStreams(
  bytes: Uint8Array, objects: Map<number, PdfObject>, opts: ParseOptions,
): Promise<void> {
  for (const obj of [...objects.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(obj.dict) || !obj.stream) continue;
    const first = Number(obj.dict.match(/\/First\s+(\d+)/)?.[1] ?? 0);
    if (!first) continue;
    const raw = bytes.subarray(obj.stream.start, obj.stream.end);
    let decoded: Uint8Array;
    try {
      decoded = obj.stream.flate
        ? await withTimeout(inflateZlib(raw), PDF_PAGE_TIMEOUT_MS,
          "PDF 内部结构解压超时，已停止解析。可以重试一次，或把文件导出成 CSV/TXT 再导入。", opts.signal)
        : raw;
    } catch (e) {
      if (e instanceof ImportCancelledError) throw e;
      continue;
    }
    const text = latin1(decoded);
    const header = text.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < header.length; i += 2) {
      const num = header[i] as number;
      const off = header[i + 1] as number;
      const nextOff = i + 3 < header.length ? (header[i + 3] as number) : text.length - first;
      if (!objects.has(num)) {
        // 复制成独立字符串，避免整段解压文本被切片引用着不释放
        const body = text.slice(first + off, first + nextOff);
        objects.set(num, { dict: latin1(new TextEncoder().encode(body)) });
      }
    }
    await yieldToMain(opts.signal);
  }
}

const refOf = (dict: string, key: string): number | null => {
  const m = dict.match(new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`));
  return m ? Number(m[1]) : null;
};
const refsIn = (text: string): number[] =>
  [...text.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]));

/** 取出 /Key 后面的平衡 << >> 字典文本 */
function dictAfter(text: string, key: string): string | null {
  const keyAt = text.indexOf(`/${key}`);
  if (keyAt < 0) return null;
  const start = text.indexOf("<<", keyAt);
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    const two = text.slice(i, i + 2);
    if (two === "<<") { depth++; i++; }
    else if (two === ">>") {
      depth--;
      if (depth === 0) return text.slice(start, i + 2);
      i++;
    } else if (text[i] === "(") {
      // 跳过字符串里的括号
      let nest = 1;
      i++;
      while (i < text.length && nest > 0) {
        if (text[i] === "\\") i++;
        else if (text[i] === "(") nest++;
        else if (text[i] === ")") nest--;
        i++;
      }
      i--;
    }
  }
  return null;
}

/** 解析 /Font 或 /ExtGState 这类「名字 -> 引用/内联字典」资源表 */
function resourceEntries(dict: string): { name: string; ref: number | null; inline: string }[] {
  const out: { name: string; ref: number | null; inline: string }[] = [];
  const re = /\/([^\s/<>()[\]{}%]+)\s+(?:(\d+)\s+\d+\s+R|(<<))/g;
  for (const m of dict.matchAll(re)) {
    if (m[3]) {
      // 内联字典：从 << 处取平衡段
      const start = (m.index ?? 0) + m[0].length - 2;
      let depth = 0;
      let end = dict.length;
      for (let i = start; i < dict.length - 1; i++) {
        const two = dict.slice(i, i + 2);
        if (two === "<<") { depth++; i++; }
        else if (two === ">>") { depth--; if (depth === 0) { end = i + 2; break; } i++; }
      }
      out.push({ name: m[1] as string, ref: null, inline: dict.slice(start, end) });
    } else {
      out.push({ name: m[1] as string, ref: Number(m[2]), inline: "" });
    }
  }
  return out;
}

interface PdfPage {
  contents: number[];
  fonts: Map<string, number>; // 资源名 -> 字体对象号
  alphas: Map<string, number>; // ExtGState 名 -> 不透明度
  height: number;
}

function collectPages(objects: Map<number, PdfObject>): PdfPage[] {
  const pages: PdfPage[] = [];
  const seen = new Set<number>();
  const mediaHeight = (dict: string): number | null => {
    const m = dict.match(/\/MediaBox\s*\[\s*[\d.]+\s+[\d.]+\s+[\d.]+\s+([\d.]+)\s*\]/);
    return m ? Number(m[1]) : null;
  };
  const visit = (num: number, inheritedRes: string | null, inheritedH: number | null, depth: number) => {
    if (depth > 12 || seen.has(num)) return;
    seen.add(num);
    const obj = objects.get(num);
    if (!obj) return;
    const dict = obj.dict;
    let res = dictAfter(dict, "Resources");
    if (!res) {
      const resRef = refOf(dict, "Resources");
      if (resRef !== null) res = objects.get(resRef)?.dict ?? null;
    }
    const resources = res ?? inheritedRes;
    const height = mediaHeight(dict) ?? inheritedH;
    if (/\/Type\s*\/Page(?![a-zA-Z])/.test(dict)) {
      const contentsText = dict.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/)?.[1] ?? "";
      const fonts = new Map<string, number>();
      const alphas = new Map<string, number>();
      if (resources) {
        const fontDict = dictAfter(resources, "Font");
        if (fontDict) {
          for (const e of resourceEntries(fontDict)) {
            if (e.ref !== null) fonts.set(e.name, e.ref);
          }
        }
        const gsDict = dictAfter(resources, "ExtGState");
        if (gsDict) {
          for (const e of resourceEntries(gsDict)) {
            const body = e.inline || (e.ref !== null ? objects.get(e.ref)?.dict ?? "" : "");
            const ca = body.match(/\/ca\s+([\d.]+)/);
            if (ca) alphas.set(e.name, Number(ca[1]));
          }
        }
      }
      pages.push({
        contents: refsIn(contentsText),
        fonts, alphas,
        height: height && height > 100 ? height : 842,
      });
      return;
    }
    const kidsText = dict.match(/\/Kids\s*\[([^\]]*)\]/)?.[1];
    if (kidsText) {
      for (const kid of refsIn(kidsText)) visit(kid, resources, height, depth + 1);
    }
  };
  let rootPages: number | null = null;
  for (const obj of objects.values()) {
    if (/\/Type\s*\/Catalog/.test(obj.dict)) { rootPages = refOf(obj.dict, "Pages"); break; }
  }
  if (rootPages !== null) visit(rootPages, null, null, 0);
  if (!pages.length) {
    // 目录树读不到时兜底：按对象号顺序收集所有页面对象
    for (const num of [...objects.keys()].sort((a, b) => a - b)) {
      const obj = objects.get(num) as PdfObject;
      if (/\/Type\s*\/Page(?![a-zA-Z])/.test(obj.dict)) visit(num, null, null, 0);
    }
  }
  return pages;
}

/** 分块解析 ToUnicode CMap（大字体可达三万条映射），中途让出主线程 */
async function parseCMapChunked(
  text: string, opts: ParseOptions,
): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  const hexToStr = (hex: string) => {
    let out = "";
    for (let i = 0; i + 4 <= hex.length; i += 4) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    }
    return out;
  };
  const lines = text.split(/\r?\n/);
  let mode: "char" | "range" | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (line.includes("beginbfchar")) mode = "char";
    else if (line.includes("beginbfrange")) mode = "range";
    else if (line.includes("endbfchar") || line.includes("endbfrange")) mode = null;
    else if (mode === "char") {
      const m = line.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/);
      if (m) {
        const dst = hexToStr(m[2] as string);
        if (dst) map.set(parseInt(m[1] as string, 16), dst);
      }
    } else if (mode === "range") {
      const arr = line.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*\[([^\]]*)\]/);
      if (arr) {
        const lo = parseInt(arr[1] as string, 16);
        [...(arr[3] as string).matchAll(/<([0-9a-fA-F]+)>/g)].forEach((d, j) => {
          const dst = hexToStr(d[1] as string);
          if (dst) map.set(lo + j, dst);
        });
      } else {
        const m = line.match(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/);
        if (m) {
          const lo = parseInt(m[1] as string, 16);
          const hi = parseInt(m[2] as string, 16);
          const dst = parseInt(m[3] as string, 16);
          if (hi - lo >= 0 && hi - lo < 8192) {
            for (let c = lo; c <= hi; c++) map.set(c, String.fromCharCode(dst + (c - lo)));
          }
        }
      }
    }
    if (i > 0 && i % 4000 === 0) await yieldToMain(opts.signal);
  }
  return map;
}

function decodeWithCMap(bytes: number[], cmap: Map<number, string> | null): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = "";
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode(((bytes[i] as number) << 8) | (bytes[i + 1] as number));
    }
    return out;
  }
  if (cmap && cmap.size) {
    // 先试双字节 CID
    let out = "";
    let hits = 0;
    let total = 0;
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = ((bytes[i] as number) << 8) | (bytes[i + 1] as number);
      total++;
      const mapped = cmap.get(code);
      if (mapped !== undefined) { out += mapped; hits++; }
      else if (code >= 32 && code < 127) out += String.fromCharCode(code);
    }
    if (hits >= Math.max(1, total / 2)) return out;
    // 再试单字节
    out = "";
    hits = 0;
    for (const b of bytes) {
      const mapped = cmap.get(b);
      if (mapped !== undefined) { out += mapped; hits++; }
      else if (b >= 32 && b < 127) out += String.fromCharCode(b);
    }
    if (hits >= Math.max(1, bytes.length / 2)) return out;
  }
  const u8 = new Uint8Array(bytes);
  if (bytes.some((b) => b >= 0x80)) {
    for (const enc of ["utf-8", "shift-jis", "gbk"]) {
      try {
        const s = new TextDecoder(enc, { fatal: enc === "utf-8" }).decode(u8);
        if (KANA_RE.test(s) || HAN_RE.test(s)) return s;
      } catch { /* 试下一种编码 */ }
    }
  }
  return bytes.map((b) => String.fromCharCode(b)).join("");
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
/** 先应用 inner 再应用 outer */
function compose(outer: Matrix, inner: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = outer;
  const [a2, b2, c2, d2, e2, f2] = inner;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

interface TextRun {
  x: number;
  /** 距页面顶部的距离（pt），越小越靠上 */
  yTop: number;
  size: number;
  text: string;
  alpha: number;
  rotated: boolean;
}

/**
 * 解析一页正文流，抽出带坐标的文字块。
 * 只认文字相关操作符；图形/图片操作符的运算数直接丢弃。
 */
function extractRuns(
  content: string,
  page: PdfPage,
  fontCMaps: Map<number, Map<number, string> | null>,
): TextRun[] {
  const runs: TextRun[] = [];
  let ctm: Matrix = [...IDENTITY];
  let alpha = 1;
  const gstack: { ctm: Matrix; alpha: number }[] = [];
  let fontName = "";
  let fontSize = 12;
  let textMatrix: Matrix = [...IDENTITY];
  let lineMatrix: Matrix = [...IDENTITY];
  let leading = 0;
  let renderMode = 0;
  type Operand =
    | { t: "num"; v: number }
    | { t: "name"; v: string }
    | { t: "str"; v: number[] }
    | { t: "arr"; v: Operand[] };
  let operands: Operand[] = [];
  const nums = () => operands.filter((o): o is { t: "num"; v: number } => o.t === "num").map((o) => o.v);

  const showText = (parts: { bytes: number[]; gap: number }[]) => {
    const fontObj = page.fonts.get(fontName);
    const cmap = fontObj !== undefined ? fontCMaps.get(fontObj) ?? null : null;
    let text = "";
    for (const part of parts) {
      if (part.gap < -220 && text && !text.endsWith(" ")) text += " ";
      text += decodeWithCMap(part.bytes, cmap);
    }
    text = text.replace(/\s+/g, " ").trim();
    if (!text || renderMode === 3) return;
    const total = compose(ctm, textMatrix);
    const [a, b, c, d, e, f] = total;
    const scale = Math.hypot(a, b) || 1;
    runs.push({
      x: e,
      yTop: page.height - f,
      size: fontSize * scale,
      text,
      alpha,
      rotated: Math.abs(b) / scale > 0.08 || Math.abs(c) / (Math.hypot(c, d) || 1) > 0.08,
    });
    // 估算前进宽度，让同行后续无定位的文字不重叠在同一 x
    textMatrix = compose(textMatrix, [1, 0, 0, 1, fontSize * 0.55 * text.length, 0]);
  };

  let i = 0;
  const n = content.length;
  const readLiteral = (start: number): { bytes: number[]; end: number } => {
    const bytes: number[] = [];
    let nest = 1;
    let j = start + 1;
    while (j < n && nest > 0) {
      const ch = content[j] as string;
      if (ch === "\\" && j + 1 < n) {
        const next = content[j + 1] as string;
        if ("nrtbf".includes(next)) { bytes.push(10); j += 2; continue; }
        if ("()\\".includes(next)) { bytes.push(next.charCodeAt(0)); j += 2; continue; }
        if (/[0-7]/.test(next)) {
          let oct = next;
          while (oct.length < 3 && /[0-7]/.test(content[j + 1 + oct.length] ?? "")) {
            oct += content[j + 1 + oct.length];
          }
          bytes.push(parseInt(oct, 8) & 0xff);
          j += 1 + oct.length;
          continue;
        }
        if (next === "\n" || next === "\r") { j += 2; continue; }
        bytes.push(next.charCodeAt(0) & 0xff);
        j += 2;
        continue;
      }
      if (ch === "(") nest++;
      else if (ch === ")") { nest--; if (nest === 0) { j++; break; } }
      bytes.push(ch.charCodeAt(0) & 0xff);
      j++;
    }
    return { bytes, end: j };
  };

  while (i < n) {
    const ch = content[i] as string;
    if (ch === "%") {
      while (i < n && content[i] !== "\n") i++;
      continue;
    }
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "(") {
      const { bytes, end } = readLiteral(i);
      operands.push({ t: "str", v: bytes });
      i = end;
      continue;
    }
    if (ch === "<" && content[i + 1] !== "<") {
      const close = content.indexOf(">", i);
      if (close < 0) break;
      const hex = content.slice(i + 1, close).replace(/\s+/g, "");
      const bytes: number[] = [];
      const padded = hex.length % 2 ? `${hex}0` : hex;
      for (let k = 0; k + 1 < padded.length; k += 2) bytes.push(parseInt(padded.slice(k, k + 2), 16));
      operands.push({ t: "str", v: bytes });
      i = close + 1;
      continue;
    }
    if (ch === "<" && content[i + 1] === "<") {
      // 内联字典：跳到平衡的 >>
      let depth = 0;
      while (i < n - 1) {
        const two = content.slice(i, i + 2);
        if (two === "<<") { depth++; i += 2; }
        else if (two === ">>") { depth--; i += 2; if (depth === 0) break; }
        else i++;
      }
      operands.push({ t: "name", v: "" });
      continue;
    }
    if (ch === "[") {
      const arr: Operand[] = [];
      i++;
      while (i < n && content[i] !== "]") {
        const c2 = content[i] as string;
        if (/\s/.test(c2)) { i++; continue; }
        if (c2 === "(") {
          const { bytes, end } = readLiteral(i);
          arr.push({ t: "str", v: bytes });
          i = end;
          continue;
        }
        if (c2 === "<" && content[i + 1] !== "<") {
          const close = content.indexOf(">", i);
          if (close < 0) { i = n; break; }
          const hex = content.slice(i + 1, close).replace(/\s+/g, "");
          const bytes: number[] = [];
          const padded = hex.length % 2 ? `${hex}0` : hex;
          for (let k = 0; k + 1 < padded.length; k += 2) bytes.push(parseInt(padded.slice(k, k + 2), 16));
          arr.push({ t: "str", v: bytes });
          i = close + 1;
          continue;
        }
        const m = content.slice(i).match(/^[^\s[\]()<>{}/%]+/);
        if (!m) { i++; continue; }
        const tok = m[0];
        i += tok.length;
        const v = Number(tok);
        if (Number.isFinite(v)) arr.push({ t: "num", v });
      }
      i++; // 跳过 ]
      operands.push({ t: "arr", v: arr });
      continue;
    }
    if (ch === "/") {
      const m = content.slice(i).match(/^\/([^\s[\]()<>{}/%]*)/);
      const name = (m?.[1] ?? "").replace(/#([0-9a-fA-F]{2})/g,
        (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      operands.push({ t: "name", v: name });
      i += (m?.[0].length ?? 1);
      continue;
    }
    const m = content.slice(i).match(/^[^\s[\]()<>{}/%]+/);
    if (!m) { i++; continue; }
    const tok = m[0];
    i += tok.length;
    const asNum = Number(tok);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(tok) && Number.isFinite(asNum)) {
      operands.push({ t: "num", v: asNum });
      continue;
    }
    // 操作符
    const ns = nums();
    switch (tok) {
      case "q": gstack.push({ ctm: [...ctm], alpha }); break;
      case "Q": {
        const saved = gstack.pop();
        if (saved) { ctm = saved.ctm; alpha = saved.alpha; }
        break;
      }
      case "cm":
        if (ns.length >= 6) ctm = compose(ctm, ns.slice(-6) as Matrix);
        break;
      case "gs": {
        const nameOp = operands.find((o) => o.t === "name") as { t: "name"; v: string } | undefined;
        if (nameOp) alpha = page.alphas.get(nameOp.v) ?? 1;
        break;
      }
      case "BT":
        textMatrix = [...IDENTITY];
        lineMatrix = [...IDENTITY];
        break;
      case "Tm":
        if (ns.length >= 6) {
          textMatrix = ns.slice(-6) as Matrix;
          lineMatrix = [...textMatrix];
        }
        break;
      case "Td":
      case "TD":
        if (ns.length >= 2) {
          const [tx, ty] = ns.slice(-2) as [number, number];
          lineMatrix = compose(lineMatrix, [1, 0, 0, 1, tx, ty]);
          textMatrix = [...lineMatrix];
          if (tok === "TD") leading = -ty;
        }
        break;
      case "TL": if (ns.length) leading = ns[ns.length - 1] as number; break;
      case "T*":
        lineMatrix = compose(lineMatrix, [1, 0, 0, 1, 0, -leading]);
        textMatrix = [...lineMatrix];
        break;
      case "Tf": {
        const nameOp = operands.find((o) => o.t === "name") as { t: "name"; v: string } | undefined;
        if (nameOp) fontName = nameOp.v;
        if (ns.length) fontSize = ns[ns.length - 1] as number;
        break;
      }
      case "Tr": if (ns.length) renderMode = ns[ns.length - 1] as number; break;
      case "Tj":
      case "'":
      case '"': {
        if (tok !== "Tj") {
          lineMatrix = compose(lineMatrix, [1, 0, 0, 1, 0, -leading]);
          textMatrix = [...lineMatrix];
        }
        const strOp = [...operands].reverse().find((o) => o.t === "str") as
          { t: "str"; v: number[] } | undefined;
        if (strOp) showText([{ bytes: strOp.v, gap: 0 }]);
        break;
      }
      case "TJ": {
        const arrOp = operands.find((o) => o.t === "arr") as
          { t: "arr"; v: Operand[] } | undefined;
        if (arrOp) {
          const parts: { bytes: number[]; gap: number }[] = [];
          let gap = 0;
          for (const item of arrOp.v) {
            if (item.t === "num") gap = item.v;
            else if (item.t === "str") { parts.push({ bytes: item.v, gap }); gap = 0; }
          }
          showText(parts);
        }
        break;
      }
      default: break;
    }
    operands = [];
  }
  return runs;
}

type ColRole = "reading" | "word" | "pos" | "zh";
const HEADER_ROLE: Record<string, ColRole> = {
  假名: "reading", 读音: "reading", 发音: "reading", ふりがな: "reading",
  日本汉字: "word", 汉字: "word", 单词: "word", 词汇: "word", 日语: "word", 単語: "word",
  词性: "pos", 品词: "pos", 品詞: "pos",
  中文: "zh", 释义: "zh", 意思: "zh", 汉语: "zh", 翻译: "zh",
};
const BARE_POS: Record<string, string> = {
  名: "名词", 代: "代词", 副: "副词", 叹: "叹词", 专: "专有名词", 疑: "疑问词",
  连: "连词", 助: "助词", 量: "量词", 数: "数词", 动1: "一类动词", 动2: "二类动词",
  动3: "三类动词", 動1: "一类动词", 動2: "二类动词", 動3: "三类动词",
  形1: "い形容词", 形2: "な形容词", 接续: "接续词", 接头: "接头词", 接尾: "接尾词",
};
function cleanPos(raw: string): string {
  const inner = raw.trim().replace(/^[〔［\[]\s*/, "").replace(/\s*[〕］\]]$/, "").trim();
  return BARE_POS[inner] ?? posLabel(inner);
}
function cleanReading(raw: string): string {
  // 「さがします（探します）」式读音栏：括号里是汉字写法，读音只留假名部分
  const noBracket = raw.replace(/[（(][^）)]*[）)]/g, "").trim();
  const base = KANA_RE.test(noBracket) ? noBracket : raw.trim();
  return base.replace(/\s+/g, "");
}

interface TableLayout {
  /** 列边界（x 中点），按角色顺序 */
  bounds: { role: ColRole; from: number; to: number }[];
}

/**
 * PDF 主入口：逐页流式解析。
 * 每页处理完立即释放该页正文，只保留识别出的词行；进度逐页汇报，可取消。
 */
async function parsePdf(file: File, opts: ParseOptions): Promise<ImportRow[]> {
  const startedAt = Date.now();
  const report = (phase: string, page: number, totalPages: number, rowsFound: number) =>
    opts.onProgress?.({ phase, page, totalPages, rowsFound });
  report("正在打开 PDF…", 0, 0, 0);
  let bytes: Uint8Array | null = new Uint8Array(
    await withTimeout(file.arrayBuffer(), PDF_PAGE_TIMEOUT_MS,
      "读取这个 PDF 超时了，已停止。可以重试一次，或确认文件没损坏再导入。", opts.signal),
  );
  if (latin1(bytes.subarray(0, 4)) !== "%PDF") throw new Error("这个文件不是 PDF，请确认后重试");
  const objects = await indexPdfObjects(bytes, opts,
    (phase) => report(phase, 0, 0, 0));
  await expandObjectStreams(bytes, objects, opts);
  const pages = collectPages(objects);
  if (!pages.length) {
    throw new Error("这个 PDF 的页面结构读不出来，可能是加密或已损坏。请换文字版 PDF，或导出成 Word / CSV / TXT 再导入。");
  }
  const totalPages = pages.length;
  report(`共 ${totalPages} 页，正在准备…`, 0, totalPages, 0);

  // 只把正文流与字体映射流拷出，随后释放整本文件缓冲（字体/图片流从不触碰）
  const needed = new Set<number>();
  for (const page of pages) {
    for (const ref of page.contents) needed.add(ref);
    for (const fontObj of page.fonts.values()) {
      const dict = objects.get(fontObj)?.dict ?? "";
      const tu = refOf(dict, "ToUnicode");
      if (tu !== null) needed.add(tu);
    }
  }
  for (const ref of needed) {
    const obj = objects.get(ref);
    if (obj?.stream && obj.stream.end - obj.stream.start <= 8_388_608) {
      obj.bytes = bytes.slice(obj.stream.start, obj.stream.end);
    }
  }
  bytes = null; // 整本缓冲到此释放，后面只用拷出的小流
  // 对象索引里只留字典与小流，字典本身都很小
  for (const obj of objects.values()) {
    if (obj.stream && !obj.bytes) obj.stream = undefined;
  }

  // 字体映射按需加载并缓存；内容相同的映射流只解析一次
  const cmapByStream = new Map<string, Map<number, string>>();
  const fontCMaps = new Map<number, Map<number, string> | null>();
  const loadFont = async (fontObj: number): Promise<void> => {
    if (fontCMaps.has(fontObj)) return;
    const dict = objects.get(fontObj)?.dict ?? "";
    const tu = refOf(dict, "ToUnicode");
    if (tu === null) { fontCMaps.set(fontObj, null); return; }
    const streamObj = objects.get(tu);
    if (!streamObj?.bytes) { fontCMaps.set(fontObj, null); return; }
    const raw = streamObj.bytes;
    let hash = raw.length;
    for (let i = 0; i < raw.length; i++) hash = (hash * 31 + (raw[i] as number)) | 0;
    const key = `${raw.length}:${hash}`;
    const cached = cmapByStream.get(key);
    if (cached) { fontCMaps.set(fontObj, cached); return; }
    let decoded: Uint8Array;
    try {
      decoded = streamObj.stream?.flate
        ? await withTimeout(inflateZlib(raw), PDF_PAGE_TIMEOUT_MS,
          "PDF 字体映射解压超时，已停止解析。可以重试一次，或导出成 CSV/TXT 再导入。", opts.signal)
        : raw;
    } catch (e) {
      if (e instanceof ImportCancelledError) throw e;
      fontCMaps.set(fontObj, null);
      return;
    }
    const cmap = await parseCMapChunked(latin1(decoded), opts);
    cmapByStream.set(key, cmap);
    fontCMaps.set(fontObj, cmap);
    streamObj.bytes = undefined; // 映射流用完即释放
  };

  const state = newParseState();
  let layout: TableLayout | null = null;
  let pendingReading = "";
  let pendingWord = "";
  let totalJpZh = 0;

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    checkAbort(opts.signal);
    if (Date.now() - startedAt > PDF_TOTAL_TIMEOUT_MS) {
      throw new Error(
        `解析已超过 ${Math.round(PDF_TOTAL_TIMEOUT_MS / 60000)} 分钟还没完成，已在第 ${pageIdx + 1} / ${totalPages} 页停止，没有导入。`
        + "可以重试一次；还不行的话把 PDF 按册拆小，或导出 CSV/TXT 再导入。",
      );
    }
    const pageStartedAt = Date.now();
    const page = pages[pageIdx] as PdfPage;
    report(`正在解析第 ${pageIdx + 1} / ${totalPages} 页…`, pageIdx, totalPages, state.rows.length);
    for (const fontObj of page.fonts.values()) await loadFont(fontObj);

    // 一页的多个正文流在逻辑上是拼接的（图形状态跨流延续），拼好再抽字
    let contentText = "";
    for (const ref of page.contents) {
      const obj = objects.get(ref);
      if (!obj?.bytes) continue;
      let decoded: Uint8Array;
      try {
        decoded = obj.stream?.flate
          ? await withTimeout(inflateZlib(obj.bytes), PDF_PAGE_TIMEOUT_MS,
            `第 ${pageIdx + 1} 页解压超时（超过 ${PDF_PAGE_TIMEOUT_MS / 1000} 秒），已停止，没有导入。可以重试一次；还卡在同一页的话，把 PDF 拆小或导出 CSV/TXT 再导入。`,
            opts.signal)
          : obj.bytes;
      } catch (e) {
        if (e instanceof ImportCancelledError) throw e;
        if (e instanceof Error && e.message.includes("超时")) throw e;
        continue; // 单个正文流损坏跳过，其余页照常
      }
      contentText += `${latin1(decoded)}\n`;
      obj.bytes = undefined; // 本页正文流用完即释放
    }
    let runs = extractRuns(contentText, page, fontCMaps);
    contentText = "";

    // 过滤水印与不可见文字：低透明度、旋转、大字号散字
    const bodySizes = runs
      .filter((r) => r.alpha >= 0.2 && !r.rotated)
      .map((r) => r.size)
      .sort((a, b) => a - b);
    const medianSize = bodySizes.length
      ? (bodySizes[Math.floor(bodySizes.length / 2)] as number)
      : 12;
    runs = runs.filter((r) =>
      r.alpha >= 0.2 && !r.rotated && r.size <= Math.max(medianSize * 2.4, medianSize + 18));
    totalJpZh += runs.reduce(
      (sum, r) => sum + (r.text.match(/[぀-ゟ゠-ヿ一-鿿]/g) ?? []).length, 0);

    // 按 y 聚行、行内按 x 排序
    runs.sort((a, b) => a.yTop - b.yTop || a.x - b.x);
    const lines: TextRun[][] = [];
    for (const run of runs) {
      const last = lines[lines.length - 1];
      const lastY = last?.[0]?.yTop ?? -Infinity;
      if (last && Math.abs(run.yTop - lastY) <= Math.max(3, medianSize * 0.45)) last.push(run);
      else lines.push([run]);
    }
    for (const line of lines) line.sort((a, b) => a.x - b.x);

    for (const line of lines) {
      const joined = line.map((r) => r.text).join(" ").trim();
      if (!joined) continue;
      // 表头行：认出列角色并定列边界（跨页沿用同一版式）
      const headerHits = line
        .map((r) => ({ run: r, role: HEADER_ROLE[r.text.trim()] }))
        .filter((h): h is { run: TextRun; role: ColRole } => !!h.role);
      if (headerHits.length >= 3 && headerHits.length >= line.length - 1) {
        const sorted = [...headerHits].sort((a, b) => a.run.x - b.run.x);
        layout = {
          bounds: sorted.map((h, idx) => ({
            role: h.role,
            from: idx === 0 ? -Infinity : ((sorted[idx - 1] as typeof h).run.x + h.run.x) / 2,
            to: idx === sorted.length - 1
              ? Infinity
              : (h.run.x + (sorted[idx + 1] as typeof h).run.x) / 2,
          })),
        };
        // 课次标题和表头挤在同一行时（如「第3课 假名 汉字 词性 中文」），顺手认出课次
        const extra = line.filter((r) => !HEADER_ROLE[r.text.trim()]);
        for (const run of extra) {
          const u = unitOfLine(run.text) ?? unitOfLine(extra.map((r) => r.text).join(" "));
          if (u) { state.unit = u; pendingReading = ""; pendingWord = ""; break; }
        }
        continue;
      }
      // 先按列算好这一行填了几列：填满多列的是词条行，不能误认成课次标题
      let cells: Record<ColRole, string> | null = null;
      let filled: ColRole[] = [];
      if (layout) {
        cells = { reading: "", word: "", pos: "", zh: "" };
        for (const run of line) {
          const bound = layout.bounds.find((b) => run.x >= b.from && run.x < b.to)
            ?? layout.bounds[layout.bounds.length - 1];
          if (!bound) continue;
          cells[bound.role] = cells[bound.role]
            ? `${cells[bound.role]} ${run.text}`
            : run.text;
        }
        filled = (Object.keys(cells) as ColRole[]).filter((k) => (cells as Record<ColRole, string>)[k].trim());
      }
      // 课次标题行：切换分组。标题常在页眉位置或带课名，要在页眉过滤之前认；
      // 但整行以「第X课」开头且没填满表格列才算标题，避免吃掉词条行。
      const unit = filled.length <= 2 ? unitOfLine(joined) : null;
      if (unit && joined.length <= 48 && line.length <= 5) {
        state.unit = unit;
        pendingReading = "";
        pendingWord = "";
        continue;
      }
      // 页眉页脚：页面上下边缘的非表格行（书名、公众号、页码等）直接过滤
      const yTop = line[0]?.yTop ?? 0;
      const inMargin = yTop < page.height * 0.07 || yTop > page.height * 0.93;
      const looksTable = !!layout && line.length >= 3;
      if (inMargin && !looksTable) continue;
      if (/^\d{1,4}\s*\/\s*\d{1,4}$/.test(joined) || /^\d{1,4}$/.test(joined)) continue;
      if (/公众号|学习资料|配套音视频|扫码|二维码/.test(joined)) continue;

      if (layout && cells) {
        // 只有读音/单词一列的行是折行片段，拼到下一行（如读音栏折成两行）
        if (filled.length === 1 && filled[0] === "reading") {
          pendingReading += cells.reading.trim();
          continue;
        }
        if (filled.length === 1 && filled[0] === "word") {
          pendingWord += cells.word.trim();
          continue;
        }
        // 只有中文一列的行是释义折行（含跨页），挂到上一个词
        if (filled.length === 1 && filled[0] === "zh") {
          const last = state.rows[state.rows.length - 1];
          if (last) { last.zh = last.zh ? `${last.zh}${cells.zh.trim()}` : cells.zh.trim(); continue; }
        }
        if (filled.length === 1 && filled[0] === "pos") continue;
        const row = emptyRow(state.unit);
        row.reading = cleanReading(pendingReading + cells.reading);
        row.word = (pendingWord + cells.word).replace(/\s+/g, " ").trim();
        row.pos = cells.pos ? cleanPos(cells.pos) : "";
        row.zh = cells.zh.trim();
        pendingReading = "";
        pendingWord = "";
        if (!row.word && row.reading) row.word = row.reading;
        if (!row.reading && KANA_ONLY_RE.test(row.word)) row.reading = row.word.replace(/\s+/g, "");
        if (row.word || row.zh) state.rows.push(row);
        continue;
      }
      // 没有表格版式时退回逐行文本归类（课次/例句状态跨页延续）
      parseTextLines(line.map((r) => r.text).join("\t"), state);
    }

    if (Date.now() - pageStartedAt > PDF_PAGE_TIMEOUT_MS) {
      throw new Error(
        `第 ${pageIdx + 1} 页解析超时（超过 ${PDF_PAGE_TIMEOUT_MS / 1000} 秒），已停止，没有导入。`
        + "可以重试一次；还卡在同一页的话，把 PDF 拆小或导出 CSV/TXT 再导入。",
      );
    }
    report(
      pageIdx + 1 >= totalPages
        ? `解析完成，共 ${totalPages} 页`
        : `正在解析第 ${pageIdx + 2} / ${totalPages} 页…`,
      pageIdx + 1, totalPages, state.rows.length,
    );
    await yieldToMain(opts.signal); // 每页让出主线程：进度能画、取消能点、页面不被系统杀掉
  }

  if (totalJpZh < 20) {
    throw new Error(
      "这个 PDF 里没抽到文字，很可能是扫描图片版，暂时解析不了。"
      + "请换文字版 PDF，或把词表导出成 Word / CSV / TXT / Excel 再导入。",
    );
  }
  if (!state.rows.length) {
    throw new Error("PDF 里有文字，但没识别出词条格式。可以先导出成 CSV/TXT（每行：单词 假名 释义）再导入。");
  }
  return state.rows;
}

export async function extractPdfText(buf: ArrayBuffer): Promise<string> {
  const file = new File([buf], "import.pdf", { type: "application/pdf" });
  const rows = await parsePdf(file, {});
  return rows.map((r) => [r.reading, r.word, r.pos, r.zh].filter(Boolean).join("\t")).join("\n");
}

// ---------- 入口 ----------
export async function parseImportFile(
  file: File, opts: ParseOptions = {},
): Promise<ParseResult> {
  const name = file.name.toLowerCase();
  checkAbort(opts.signal);
  // PDF 走逐页流式解析（不整本载入内存）；其余格式文件通常小得多，整本读入即可
  if (name.endsWith(".pdf")) {
    const rows = await parsePdf(file, opts);
    return finishParse(rows);
  }
  opts.onProgress?.({ phase: "正在读取文件…", page: 0, totalPages: 0, rowsFound: 0 });
  const buf = await file.arrayBuffer();
  checkAbort(opts.signal);
  let rows: ImportRow[] = [];
  if (name.endsWith(".doc")) {
    throw new Error("旧版 Word（.doc）暂时读不了，请在 Word 里打开后另存为 .docx 再导入");
  } else if (name.endsWith(".docx") || name.endsWith(".docm")) {
    const bytes = new Uint8Array(buf);
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
      throw new Error("这个文件其实是旧版 Word（.doc）格式，请在 Word 里打开后另存为 .docx 再导入");
    }
    rows = await parseDocx(buf);
    if (!rows.length) {
      throw new Error("Word 里没识别出词条。可以检查格式：每行「单词 假名 释义」、例句另起一行，或用表格把单词/假名/释义分列。");
    }
  } else if (name.endsWith(".xlsx")) {
    rows = rowsFromGrid(await parseXlsx(buf));
  } else if (name.endsWith(".xls")) {
    throw new Error("旧版 .xls 暂时读不了，请在 Excel 里另存为 .xlsx 或 CSV 再导入");
  } else if (name.endsWith(".csv") || name.endsWith(".tsv")) {
    rows = rowsFromGrid(parseCsv(decodeText(buf)));
  } else if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) {
    const text = decodeText(buf);
    rows = text.includes("\t") || (text.split(/\r?\n/)[0] ?? "").includes(",")
      ? rowsFromGrid(parseCsv(text))
      : parseTextLines(text);
    if (!rows.length) rows = parseTextLines(text);
  } else {
    throw new Error("暂时只支持 Word(.docx)、PDF（文字版）、CSV、TXT 和 Excel(.xlsx) 文件");
  }
  return finishParse(rows);
}

/** 去重 + 缺失诊断 + 词数上限（各格式共用） */
function finishParse(rows: ImportRow[]): ParseResult {
  const warnings: string[] = [];
  // 去重（同词同读音保留第一条）并提示；单词或读音为空的行不参与判重，
  // 免得一堆只有中文释义的行被误报成几百条「重复」
  const seen = new Set<string>();
  const deduped: ImportRow[] = [];
  let dup = 0;
  for (const r of rows) {
    const key = r.word.trim() && r.reading.trim() ? `${r.word.trim()}|${r.reading.trim()}` : null;
    if (key) {
      if (seen.has(key)) { dup++; continue; }
      seen.add(key);
    }
    deduped.push(r);
  }
  if (dup) warnings.push(`有 ${dup} 条重复词（同词同读音）已自动去掉`);
  const noWord = deduped.filter((r) => !r.word.trim()).length;
  const noReading = deduped.filter((r) => r.word.trim() && !r.reading.trim()).length;
  const noZh = deduped.filter((r) => r.word.trim() && !r.zh.trim()).length;
  if (noWord) warnings.push(`${noWord} 行没识别出日文单词（只有词性/中文释义），单词字段如实留空，可在下面逐行补上`);
  if (noReading) warnings.push(`${noReading} 个词没识别出假名读音，可在下面逐行补上（没读音就没法拼读发音）`);
  if (noZh) warnings.push(`${noZh} 个词没识别出中文释义，可在下面逐行补上`);
  const unitNames = [...new Set(deduped.map((r) => r.unit.trim()).filter((u) => u && u !== "未分组"))];
  if (!unitNames.length && deduped.length > 50) {
    warnings.push("这份文件里没有分出课次/单元，先整本导入也没关系：导入后在「管理词书」里可以建单元、按序号范围整段划分，不用重新导入");
  }
  // 上限 6000：一整本初级上下册词表约两千多词，不能在 2000 处被截断丢词
  if (deduped.length > 6000) {
    warnings.push(`词太多了，先导入前 6000 个，其余可拆成第二本词书`);
    return { rows: deduped.slice(0, 6000), warnings };
  }
  return { rows: deduped, warnings };
}
