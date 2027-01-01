# 日语学习（公开干净版 · v47）

词汇优先的日语学习网站（不背单词风格）：《大家的日语初级1》第 1–25 课
989 词词书与配套 25 课课程（每课九个部分：单词、语法、会话、听力、
阅读、小练习、本课汉字、生活文化、复习清单）、JLPT N5–N2 累计词书
（N2 书 3258 词，非官方词表）、语法库补到 N2（教材 106 点 + N4 24 点、
N3 30 点、N2 36 点）、阅读馆/听力馆各 48 篇/组（含文章解析、精听、
影子跟读、录音自听）、测验分项与模拟卷（原创模拟题，非 JLPT 真题）、
语境猜词学习、遗忘曲线复习、生词本/错词本/收藏、随身听、听写、拼写、
查单词、五十音与自制词书导入（PDF/CSV/TXT/Excel/Word）。
全部单词与听力带内置预录音频（多声线），不依赖设备语音合成。

这是 Muse TypeScript Space `ri-yu-xue-xi-wang-zhan` 的**公开干净版**
导出，对应存档版本 **v47**（2027-01-01）。与私人完整版同源码、同内置
学习内容，但**彻底不含个人数据**：没有自制词书、学习进度、设置、
错词、笔记与导出历史，数据快照为空（仅表结构与迁移记录），
从零开始学即可。导出范围、二进制资产清单与恢复方法见
[EXPORT-NOTES.md](EXPORT-NOTES.md)。

## 结构

- `client/src/` — React 前端与内置学习内容（词库 3305 词、语法、课程、
  阅读/听力/测验数据、音频映射）
- `server/src/` — 服务端 actions 与数据库 schema（Drizzle / SQLite）
- `drizzle/` — 数据库迁移
- `data/` — 空数据快照（JSON + SQL）与二进制资产清单
- `scripts/regenerate-audio.py` — 按清单重新生成全部 mp3 音频

## 构建

本站运行在 Muse 的 Space 运行时上（`@hatch/space-sdk`），在 Muse 里
打开即可使用与继续改版。本地构建命令（需 Muse 环境提供 SDK 依赖）：

```sh
bun install
bun run build        # build:server + build:client
bun run typecheck
```

音频 mp3 与插画不入库：先按 EXPORT-NOTES.md 用
`python3 scripts/regenerate-audio.py` 补齐音频再构建。

## 用途与恢复

- 用途：公开分享/开源备份。任何人拿到这份都能重建一个从零开始的同款
  学习站，内置内容齐全，个人进度各自独立产生。
- 恢复：把本目录源码交回 Muse 重建 Space，按 `scripts/regenerate-audio.py`
  补齐音频，建库后导入 `data/db-snapshot.sql`（只有迁移记录，等于空库）；
  细节见 EXPORT-NOTES.md。
