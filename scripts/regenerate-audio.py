#!/usr/bin/env python3
"""按 data/binary-assets-manifest.csv 重新生成全部 mp3 音频（v47 清单）。

本站音频当初就是用 Muse 内置 TTS（/opt/hatch/bin/tts）逐条合成的，
所以二进制 mp3 不进 Git 仓库，靠清单里的「路径 + 类别 + 对应文本」即可重建：

  日语单词/语法例句声线 avocado_v2:qvd_00540
  中文释义/译文声线     avocado_v2:vd_c8_zh_cn_0ab7a131d001（低音女声）
  内容音频（课程会话/听力/听力馆/测验听力）多声线，清单文本形如
  「[v1] 句子 / [v4] 句子」，方括号内是声线代号，见下方 VOICES；
  整段音频逐句合成、去首尾静音后按句间 0.4 秒停顿拼接。

用法（在 Muse 环境里、仓库根目录执行）：
  python3 scripts/regenerate-audio.py            # 只补缺失的文件
  python3 scripts/regenerate-audio.py --force    # 全部重录
  python3 scripts/regenerate-audio.py --limit 5  # 先试 5 条

生成后用 ffmpeg 去首尾静音并压缩（与原站一致）：
  读音/释义 40kbps 单声道，例句/译文 32kbps，五十音 64kbps，内容音频 48kbps。
没有 ffmpeg 时跳过压缩，保留 TTS 原始 mp3（内容整段则退化为只拼第一句，
请装 ffmpeg 后重跑 --force）。

注意：
- 单词读音段清单文本形如「単語（たんご）」，朗读时只读括号里的假名。
- 中文释义朗读前把「/」「（…）」等符号换成停顿，与原站清洗规则一致。
- 五十音 は/へ/を 当初用片假名合成以读图表音 ha/he/wo，本脚本同样处理。
- 旧版 scene-*/phrase-* 共 18 条现代码已不引用、文本不在源码中，无法重生成，
  脚本会跳过并报告；不影响站点功能。插画与图标为图片生成模型产出，同样跳过。
- TTS 有速率限制（原站生成时曾遇 429），脚本逐条串行、失败重试 3 次，
  中断后重跑会自动跳过已生成的文件。
"""
import csv
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "data/binary-assets-manifest.csv"
TTS = "/opt/hatch/bin/tts"
VOICE_JA = "avocado_v2:qvd_00540"
VOICE_ZH = "avocado_v2:vd_c8_zh_cn_0ab7a131d001"
# 内容音频声线代号 → TTS 声线（f/f2/m 为课程前 10 课与听力馆前 24 组，
# v1–v16 为补到 N2 批次的 16 种日语声线，分配见源码 contentBatch*.ts 的 voice 字段）
VOICES = {
    "f": "avocado_v2:qvd_00540",
    "f2": "avocado_v2:vd4206_ja_jp_097915d9",
    "m": "avocado_v2:vd2_r82_rep5k_2191_v068_28k_g5k",
    "v1": "avocado_v2:vd3_vd2_r8_rep1k_a134_v068_28k_g5k",
    "v2": "avocado_v2:vdc_6534_ja_jp_4a86a6a2",
    "v3": "avocado_v2:vd5597_ja_jp_feafc247",
    "v4": "avocado_v2:vd4206_ja_jp_097915d9",
    "v5": "avocado_v2:vd3_vd2_r82_rep5k_2026_v068_28k_g5k",
    "v6": "avocado_v2:vd3850_ja_jp_8ecf5fe9",
    "v7": "avocado_v2:vd4342_ja_jp_1d6b1540",
    "v8": "avocado_v2:vd3654_ja_jp_372c16e1",
    "v9": "avocado_v2:vd7409_ja_jp_80feffae",
    "v10": "avocado_v2:vd2_r8_rep5k_3330_v068_28k_g5k",
    "v11": "avocado_v2:vd5755_ja_jp_9691eb03",
    "v12": "avocado_v2:vdc_12430_ja_jp_ecf34062",
    "v13": "avocado_v2:vd2_r82_rep5k_2191_v068_28k_g5k",
    "v14": "avocado_v2:vd8380_ja_jp_ffdfef44",
    "v15": "avocado_v2:vd4439_ja_jp_2545cc3e",
    "v16": "avocado_v2:vd7427_ja_jp_f8f1baac",
}
KANA_CHART_READING = {"は": "ハ", "へ": "ヘ", "を": "ヲ"}
CONTENT_KINDS = ("课程会话逐句", "课程听力整段", "课程听力逐句",
                 "听力馆整段", "听力馆逐句", "测验听力整段")


def clean_zh(text):
    cleaned = re.sub(r"[（(][^）)]*[）)]", "，", text)
    return cleaned.replace("/", "，").replace("、", "，")


def plan(row):
    """返回 (segments, bitrate_kbps)；segments 为 [(language, voice, speak_text)]，
    无法重生成返回 None。"""
    path, kind, text = row["path"], row["kind"], row["text"]
    if not path.endswith(".mp3") or text.startswith("（文本不在"):
        return None
    if kind.startswith(CONTENT_KINDS):
        segments = []
        for part in text.split(" / "):
            m = re.match(r"\[(\w+)\] (.*)$", part, re.S)
            if not m:
                return None
            segments.append(("ja", VOICES.get(m.group(1), VOICE_JA), m.group(2)))
        return segments, 48
    if kind.startswith(("单词音频", "扩充词音频")):
        if kind.endswith("读音(日)"):
            m = re.search(r"（(.+)）$", text)
            return [("ja", VOICE_JA, m.group(1) if m else text)], 40
        if kind.endswith("中文释义"):
            return [("zh", VOICE_ZH, clean_zh(text))], 40
        if kind.endswith("例句译文"):
            return [("zh", VOICE_ZH, clean_zh(text))], 32
        return [("ja", VOICE_JA, text)], 32  # 例句 / 额外例句
    if kind.startswith(("语法例句音频", "N4-N2语法例句音频")):
        return [("ja", VOICE_JA, text)], 32
    if kind.startswith("五十音发音"):
        hira = text.split("（")[0]
        return [("ja", VOICE_JA, KANA_CHART_READING.get(hira, hira))], 64
    if kind.startswith("五十音例词"):
        return [("ja", VOICE_JA, re.sub(r"（[^）]*）", "", text))], 64
    return None


def tts_once(language, voice, text, raw: Path) -> bool:
    for attempt in range(3):
        r = subprocess.run(
            [TTS, "speak", "--language", language, "--voice", voice,
             "--output", str(raw), "--text-stdin"],
            input=text, text=True, capture_output=True)
        if r.returncode == 0 and raw.exists() and raw.stat().st_size > 0:
            return True
        print(f"  TTS 失败（第 {attempt + 1} 次）: {r.stderr.strip()[:200]}")
        time.sleep(10 * (attempt + 1))
    return False


def synth(segments, out: Path, bitrate: int) -> bool:
    out.parent.mkdir(parents=True, exist_ok=True)
    parts = []
    for i, (language, voice, text) in enumerate(segments):
        raw = out.with_suffix(f".part{i}.mp3")
        if not tts_once(language, voice, text, raw):
            for p in parts:
                p.unlink(missing_ok=True)
            return False
        parts.append(raw)
    if not shutil.which("ffmpeg"):
        parts[0].rename(out)
        for p in parts[1:]:
            p.unlink(missing_ok=True)
        return True
    # 逐段去首尾静音，段间插 0.4 秒静音，拼接后统一码率
    inputs, filters = [], []
    for i, p in enumerate(parts):
        inputs += ["-i", str(p)]
        filters.append(
            f"[{i}:a]silenceremove=start_periods=1:start_threshold=-45dB,"
            f"areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
            f"aresample=24000[a{i}]")
    if len(parts) > 1:
        chain = "[a0]"
        for i in range(1, len(parts)):
            filters.append(f"anullsrc=r=24000:cl=mono,atrim=0:0.4[s{i}]")
            filters.append(f"{chain}[s{i}][a{i}]concat=n=3:v=0:a=1[c{i}]")
            chain = f"[c{i}]"
        final = chain
    else:
        final = "[a0]"
    r = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *inputs,
         "-filter_complex", ";".join(filters), "-map", final,
         "-ac", "1", "-b:a", f"{bitrate}k", str(out)],
        capture_output=True)
    for p in parts:
        p.unlink(missing_ok=True)
    return r.returncode == 0 and out.exists()


def main():
    force = "--force" in sys.argv
    limit = None
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    rows = list(csv.DictReader(MANIFEST.open(encoding="utf-8")))
    done = skipped = failed = unrecoverable = 0
    for row in rows:
        p = plan(row)
        if p is None:
            if row["path"].endswith(".mp3"):
                unrecoverable += 1
            continue
        out = ROOT / row["path"]
        if out.exists() and not force:
            skipped += 1
            continue
        if limit is not None and done + failed >= limit:
            break
        print(f"[{done + failed + 1}] {row['path']} ← {row['text'][:60]}")
        if synth(p[0], out, p[1]):
            done += 1
        else:
            failed += 1
            print(f"  !! 生成失败: {row['path']}")
    print(f"完成：新生成 {done}，跳过已有 {skipped}，失败 {failed}，"
          f"无法重生成（旧版遗留）{unrecoverable}")


if __name__ == "__main__":
    main()
