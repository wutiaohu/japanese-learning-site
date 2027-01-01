# 导出说明（EXPORT-NOTES）· 公开干净版

这是「日语学习」网站（Muse Space `ri-yu-xue-xi-wang-zhan`）的公开干净版
导出，用作 GitHub 公开仓库的推送源。导出只做复制与快照，**没有改动网站
本身的任何功能、页面、数据、图标或存档 v47**，也没有动旧导出目录
`workspace/github-backup/japanese-learning-site/`（v37 私人备份）。

## 来源版本

- 导出日期：2027-01-01
- Muse 存档版本：**v47**（课程第 1–25 课全部填满、知识范围补到 N2）
- 本导出取的是导出当刻的 live 源码与内置学习内容，与存档 v47 一致。
- 用户要求：不替换旧 v37 备份，单独上传，私人与公开各一份；本目录为公开那份。

## 个人数据排除情况（逐项核查）

与私人完整版同源码、同内置学习内容，以下个人数据**全部排除**：

- 自制词书（custom_books / custom_words）：0 行，不含用户导入的任何词书；
- 学习进度（card_state / lesson_state / activity / quiz_attempts /
  wrong_events）：0 行；
- 设置（settings，含学习偏好、当前词书、搜索历史）：0 行；
- 单词本/收藏/笔记/句库/纠错/导出历史（wordbooks / wordbook_words /
  notes / sentence_favs / corrections / export_history）：0 行；
- 数据快照只保留表结构（`data/db-schema.sql`）与 11 条迁移记录，
  导入后等于一个全新空库；
- 开发记录 `DATA-PLAN.md`（含个人文件与使用细节）不随公开版导出，
  音频声线与再生方法已完整写进 `scripts/regenerate-audio.py` 与本文件。

源码中出现的教材名（如导入解析器注释里的词表格式说明）是功能说明，
不含任何个人数据行。

## 内容要点（v47）

- 词书（累计制）：《大家的日语初级1》989 词（第 1–25 课逐课补全）；
  JLPT N5 核心词 972、N4 1420、N3 2240、N2 3258（非官方词表）、N1 47；
  内置词库共 3305 词，带读音/中文释义/例句/音调/词源与预录音频。
- 语法：教材第 1–25 课 106 个语法点（每点 3 句例句、题库抽题）；
  语法库另有 N4 24 点、N3 30 点、N2 36 点。
- 课程：第 1–25 课全部填满，每课九个部分（单词、语法、会话、听力、
  阅读、小练习、本课汉字、生活文化双语、复习清单）。
- 专项：阅读馆 48 篇（N5 18 / N4 6 / N3 12 / N2 12，含文章解析）、
  听力馆 48 组（同分布，多声线、精听/影子跟读/录音自听）、
  测验含 N5–N2 分项练习与模拟卷（原创模拟题，非 JLPT 真题）。
- 学习功能：语境猜词、遗忘曲线复习、生词本/错词本/收藏、随身听、
  听写、拼写、查单词、五十音、自制词书导入（PDF/CSV/TXT/Excel/Word）。
- 会话、短文、听力原文、题目与讲解均为本站原创编写，课次与知识点范围
  按教材对齐，不逐字复制教材原文。

## 目录结构

```
├── EXPORT-NOTES.md          # 本文件
├── README.md                # 项目说明与构建方式
├── space.json               # Muse Space 元数据（名称/入口/平台版本）
├── package.json / bun.lock / bunfig.toml / tsconfig.base.json
├── AGENTS.md                # Muse 构建约定（原样保留）
├── client/
│   ├── index.html / build.mjs / tsconfig.json
│   └── src/                 # 前端源码与内置学习内容数据
│       ├── App.tsx          # 全部页面与交互
│       ├── vocab*.ts / minna*.ts / data.ts     # 内置词库（3305 词）
│       ├── lessons.ts / grammarExpand.ts       # 语法（教材 106 点 + N4–N2 90 点）
│       ├── contentBatch*.ts                    # 课程 25 课/阅读馆 48/听力馆 48/测验
│       ├── lessonExtras.ts / readingAnalysis.ts / readingNotesJp.ts / questionBank.ts
│       ├── wordAudio.ts / expandAudio.ts / contentAudio.ts / kanaAudio.ts  # 音频映射
│       └── assets/          # 仅 1 个生成记录 json；音频/图片本体不入库（见下）
├── server/src/              # 服务端：actions.ts（全部接口）+ schema.ts（表结构）
├── drizzle/                 # 数据库迁移 SQL（0001–0011）+ meta/_journal.json
├── data/
│   ├── db-snapshot.json     # 数据快照（每张表的列与行）
│   ├── db-snapshot.sql      # 同一份数据的 INSERT 语句版，可直接导入恢复
│   ├── db-schema.sql        # 当前数据库实际表结构（sqlite_master 原样）
│   └── binary-assets-manifest.csv  # 全部二进制资产清单（路径/大小/SHA-256/类别/对应文本）
└── scripts/
    └── regenerate-audio.py  # 按清单重新生成全部 mp3 音频
```

## 二进制资产（不入库，靠清单 + 重生成）

音频与图片本体**没有**放进本导出（避免仓库塞大二进制），但逐个登记在
`data/binary-assets-manifest.csv`（路径、字节数、SHA-256、类别、对应朗读文本；
内容音频文本形如「[v1] 句子 / [v4] 句子」，方括号内为声线代号）：

| 类别 | 数量 | 总大小 |
| --- | ---: | ---: |
| 单词音频：内置 1185 词的读音/中文释义/例句/译文/额外例句（`audio/v2/`） | 7057 | 54,031,455 B |
| 扩充词音频：N4/N3/N2 扩充 2120 词的中文释义/例句/译文（`audio/v3/`） | 6360 | 68,161,008 B |
| 语法例句音频：教材 25 课语法例句朗读（另有 18 句与单词例句共用文件，计入单词音频） | 331 | 3,623,301 B |
| N4-N2语法例句音频：N4–N2 语法 90 点例句朗读（另有 2 句复用教材例句音频） | 268 | 3,201,204 B |
| 课程会话逐句：第 1–25 课课文会话逐句（多声线） | 200 | 3,912,360 B |
| 课程听力整段：第 1–25 课课内听力整段 | 25 | 2,628,867 B |
| 课程听力逐句：课内听力逐句精听 | 131 | 2,464,953 B |
| 听力馆整段：听力馆 48 组整段（N5–N2） | 48 | 6,297,912 B |
| 听力馆逐句：听力馆逐句精听 | 250 | 13,451,496 B |
| 测验听力整段：测验分项与模拟卷听力 | 59 | 2,991,951 B |
| 五十音发音：104 假名发音 | 104 | 583,128 B |
| 五十音例词：104 假名例词 | 104 | 767,064 B |
| 旧版会话场景：旧版场景对话（现代码已不引用） | 6 | 1,532,760 B |
| 旧版动漫常用句：旧版常用句（现代码已不引用） | 12 | 439,728 B |
| 插画图片：hero.webp / home-bg.webp | 2 | 1,215,212 B |
| 站点图标：icon.webp（纯樱花） | 1 | 31,838 B |
| **合计** | **14958** | **165,334,237 B（约 157.7 MiB）** |

其中 mp3 共 14955 条、164,087,187 B（约 156.5 MiB）。

音频当初由 Muse 内置 TTS 逐条合成（日语单词/语法声线
`avocado_v2:qvd_00540`、中文声线 `avocado_v2:vd_c8_zh_cn_0ab7a131d001`、
内容音频 16 种日语声线 + 前 10 课 f/f2/m 三声线，声线 ID 全表在
`scripts/regenerate-audio.py` 的 VOICES 里），因此可按清单文本用该脚本
完整重新生成（可重生成 14937 条），生成后文件放回清单所列路径即可，
代码无需改动。

如实说明两处无法靠清单恢复的：

1. **旧版 scene/phrase 音频 18 条**：现代码已不引用，对应文本不在当前源码中，
   清单里只登记了路径/大小/哈希。丢了不影响站点任何功能。
2. **插画 2 张 + 图标 1 张**：由图片生成模型产出，无法逐像素重生成；
   `client/src/assets/` 下保留了主视觉的生成记录 json。如需原图，
   需从 Muse 站点本体另行取回（或重新生成同风格插画替换同名文件）。

## 数据快照内容（空）

| 表 | 行数 | 说明 |
| --- | ---: | --- |
| __drizzle_migrations | 11 | 迁移记录（结构性的，非个人数据） |
| 其余全部表 | 0 | 自制词书/进度/设置/错词/笔记/导出历史等一律为空 |

## 恢复方法

在 Muse 里恢复（原样重建本站）：

1. 把本目录的源码放回一个 TypeScript Space（`client/`、`server/`、`drizzle/`、
   配置文件位置不变）；
2. 运行 `python3 scripts/regenerate-audio.py` 补齐 mp3（或从旧站拷回
   `client/src/assets/audio/`），插画与图标放回原路径；
3. 建库：依次执行 `drizzle/*.sql`（或直接执行 `data/db-schema.sql`），
   再导入 `data/db-snapshot.sql`；
4. 构建发布（见 README.md）。


## 导出规模

- 文件数：65 个，全部为 UTF-8 文本
- 总大小：约 5.95 MiB（限额 16 MiB 以内）
- 未包含：`node_modules/`、构建产物（`client/dist`、`server/dist`、`.space-build*`）、
  审计截图（`audits/`）、数据库本体 `app.db`（已转成 JSON/SQL 文本快照）、
  音频与图片二进制（见上清单 + 再生脚本）
