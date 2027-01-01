// 五十音内置发音：每个假名 + 例词各一条预录 mp3（日语 TTS，同单词音频声线），
// 不依赖设备 speechSynthesis 日语语音包。见 DATA-PLAN.md。
import k0 from "./assets/audio/kana-3042.mp3";
import e0 from "./assets/audio/kanaex-3042.mp3";
import k1 from "./assets/audio/kana-3044.mp3";
import e1 from "./assets/audio/kanaex-3044.mp3";
import k2 from "./assets/audio/kana-3046.mp3";
import e2 from "./assets/audio/kanaex-3046.mp3";
import k3 from "./assets/audio/kana-3048.mp3";
import e3 from "./assets/audio/kanaex-3048.mp3";
import k4 from "./assets/audio/kana-304a.mp3";
import e4 from "./assets/audio/kanaex-304a.mp3";
import k5 from "./assets/audio/kana-304b.mp3";
import e5 from "./assets/audio/kanaex-304b.mp3";
import k6 from "./assets/audio/kana-304d.mp3";
import e6 from "./assets/audio/kanaex-304d.mp3";
import k7 from "./assets/audio/kana-304f.mp3";
import e7 from "./assets/audio/kanaex-304f.mp3";
import k8 from "./assets/audio/kana-3051.mp3";
import e8 from "./assets/audio/kanaex-3051.mp3";
import k9 from "./assets/audio/kana-3053.mp3";
import e9 from "./assets/audio/kanaex-3053.mp3";
import k10 from "./assets/audio/kana-3055.mp3";
import e10 from "./assets/audio/kanaex-3055.mp3";
import k11 from "./assets/audio/kana-3057.mp3";
import e11 from "./assets/audio/kanaex-3057.mp3";
import k12 from "./assets/audio/kana-3059.mp3";
import e12 from "./assets/audio/kanaex-3059.mp3";
import k13 from "./assets/audio/kana-305b.mp3";
import e13 from "./assets/audio/kanaex-305b.mp3";
import k14 from "./assets/audio/kana-305d.mp3";
import e14 from "./assets/audio/kanaex-305d.mp3";
import k15 from "./assets/audio/kana-305f.mp3";
import e15 from "./assets/audio/kanaex-305f.mp3";
import k16 from "./assets/audio/kana-3061.mp3";
import e16 from "./assets/audio/kanaex-3061.mp3";
import k17 from "./assets/audio/kana-3064.mp3";
import e17 from "./assets/audio/kanaex-3064.mp3";
import k18 from "./assets/audio/kana-3066.mp3";
import e18 from "./assets/audio/kanaex-3066.mp3";
import k19 from "./assets/audio/kana-3068.mp3";
import e19 from "./assets/audio/kanaex-3068.mp3";
import k20 from "./assets/audio/kana-306a.mp3";
import e20 from "./assets/audio/kanaex-306a.mp3";
import k21 from "./assets/audio/kana-306b.mp3";
import e21 from "./assets/audio/kanaex-306b.mp3";
import k22 from "./assets/audio/kana-306c.mp3";
import e22 from "./assets/audio/kanaex-306c.mp3";
import k23 from "./assets/audio/kana-306d.mp3";
import e23 from "./assets/audio/kanaex-306d.mp3";
import k24 from "./assets/audio/kana-306e.mp3";
import e24 from "./assets/audio/kanaex-306e.mp3";
import k25 from "./assets/audio/kana-306f.mp3";
import e25 from "./assets/audio/kanaex-306f.mp3";
import k26 from "./assets/audio/kana-3072.mp3";
import e26 from "./assets/audio/kanaex-3072.mp3";
import k27 from "./assets/audio/kana-3075.mp3";
import e27 from "./assets/audio/kanaex-3075.mp3";
import k28 from "./assets/audio/kana-3078.mp3";
import e28 from "./assets/audio/kanaex-3078.mp3";
import k29 from "./assets/audio/kana-307b.mp3";
import e29 from "./assets/audio/kanaex-307b.mp3";
import k30 from "./assets/audio/kana-307e.mp3";
import e30 from "./assets/audio/kanaex-307e.mp3";
import k31 from "./assets/audio/kana-307f.mp3";
import e31 from "./assets/audio/kanaex-307f.mp3";
import k32 from "./assets/audio/kana-3080.mp3";
import e32 from "./assets/audio/kanaex-3080.mp3";
import k33 from "./assets/audio/kana-3081.mp3";
import e33 from "./assets/audio/kanaex-3081.mp3";
import k34 from "./assets/audio/kana-3082.mp3";
import e34 from "./assets/audio/kanaex-3082.mp3";
import k35 from "./assets/audio/kana-3084.mp3";
import e35 from "./assets/audio/kanaex-3084.mp3";
import k36 from "./assets/audio/kana-3086.mp3";
import e36 from "./assets/audio/kanaex-3086.mp3";
import k37 from "./assets/audio/kana-3088.mp3";
import e37 from "./assets/audio/kanaex-3088.mp3";
import k38 from "./assets/audio/kana-3089.mp3";
import e38 from "./assets/audio/kanaex-3089.mp3";
import k39 from "./assets/audio/kana-308a.mp3";
import e39 from "./assets/audio/kanaex-308a.mp3";
import k40 from "./assets/audio/kana-308b.mp3";
import e40 from "./assets/audio/kanaex-308b.mp3";
import k41 from "./assets/audio/kana-308c.mp3";
import e41 from "./assets/audio/kanaex-308c.mp3";
import k42 from "./assets/audio/kana-308d.mp3";
import e42 from "./assets/audio/kanaex-308d.mp3";
import k43 from "./assets/audio/kana-308f.mp3";
import e43 from "./assets/audio/kanaex-308f.mp3";
import k44 from "./assets/audio/kana-3092.mp3";
import e44 from "./assets/audio/kanaex-3092.mp3";
import k45 from "./assets/audio/kana-3093.mp3";
import e45 from "./assets/audio/kanaex-3093.mp3";
import k46 from "./assets/audio/kana-304c.mp3";
import e46 from "./assets/audio/kanaex-304c.mp3";
import k47 from "./assets/audio/kana-304e.mp3";
import e47 from "./assets/audio/kanaex-304e.mp3";
import k48 from "./assets/audio/kana-3050.mp3";
import e48 from "./assets/audio/kanaex-3050.mp3";
import k49 from "./assets/audio/kana-3052.mp3";
import e49 from "./assets/audio/kanaex-3052.mp3";
import k50 from "./assets/audio/kana-3054.mp3";
import e50 from "./assets/audio/kanaex-3054.mp3";
import k51 from "./assets/audio/kana-3056.mp3";
import e51 from "./assets/audio/kanaex-3056.mp3";
import k52 from "./assets/audio/kana-3058.mp3";
import e52 from "./assets/audio/kanaex-3058.mp3";
import k53 from "./assets/audio/kana-305a.mp3";
import e53 from "./assets/audio/kanaex-305a.mp3";
import k54 from "./assets/audio/kana-305c.mp3";
import e54 from "./assets/audio/kanaex-305c.mp3";
import k55 from "./assets/audio/kana-305e.mp3";
import e55 from "./assets/audio/kanaex-305e.mp3";
import k56 from "./assets/audio/kana-3060.mp3";
import e56 from "./assets/audio/kanaex-3060.mp3";
import k57 from "./assets/audio/kana-3062.mp3";
import e57 from "./assets/audio/kanaex-3062.mp3";
import k58 from "./assets/audio/kana-3065.mp3";
import e58 from "./assets/audio/kanaex-3065.mp3";
import k59 from "./assets/audio/kana-3067.mp3";
import e59 from "./assets/audio/kanaex-3067.mp3";
import k60 from "./assets/audio/kana-3069.mp3";
import e60 from "./assets/audio/kanaex-3069.mp3";
import k61 from "./assets/audio/kana-3070.mp3";
import e61 from "./assets/audio/kanaex-3070.mp3";
import k62 from "./assets/audio/kana-3073.mp3";
import e62 from "./assets/audio/kanaex-3073.mp3";
import k63 from "./assets/audio/kana-3076.mp3";
import e63 from "./assets/audio/kanaex-3076.mp3";
import k64 from "./assets/audio/kana-3079.mp3";
import e64 from "./assets/audio/kanaex-3079.mp3";
import k65 from "./assets/audio/kana-307c.mp3";
import e65 from "./assets/audio/kanaex-307c.mp3";
import k66 from "./assets/audio/kana-3071.mp3";
import e66 from "./assets/audio/kanaex-3071.mp3";
import k67 from "./assets/audio/kana-3074.mp3";
import e67 from "./assets/audio/kanaex-3074.mp3";
import k68 from "./assets/audio/kana-3077.mp3";
import e68 from "./assets/audio/kanaex-3077.mp3";
import k69 from "./assets/audio/kana-307a.mp3";
import e69 from "./assets/audio/kanaex-307a.mp3";
import k70 from "./assets/audio/kana-307d.mp3";
import e70 from "./assets/audio/kanaex-307d.mp3";
import k71 from "./assets/audio/kana-304d3083.mp3";
import e71 from "./assets/audio/kanaex-304d3083.mp3";
import k72 from "./assets/audio/kana-304d3085.mp3";
import e72 from "./assets/audio/kanaex-304d3085.mp3";
import k73 from "./assets/audio/kana-304d3087.mp3";
import e73 from "./assets/audio/kanaex-304d3087.mp3";
import k74 from "./assets/audio/kana-30573083.mp3";
import e74 from "./assets/audio/kanaex-30573083.mp3";
import k75 from "./assets/audio/kana-30573085.mp3";
import e75 from "./assets/audio/kanaex-30573085.mp3";
import k76 from "./assets/audio/kana-30573087.mp3";
import e76 from "./assets/audio/kanaex-30573087.mp3";
import k77 from "./assets/audio/kana-30613083.mp3";
import e77 from "./assets/audio/kanaex-30613083.mp3";
import k78 from "./assets/audio/kana-30613085.mp3";
import e78 from "./assets/audio/kanaex-30613085.mp3";
import k79 from "./assets/audio/kana-30613087.mp3";
import e79 from "./assets/audio/kanaex-30613087.mp3";
import k80 from "./assets/audio/kana-306b3083.mp3";
import e80 from "./assets/audio/kanaex-306b3083.mp3";
import k81 from "./assets/audio/kana-306b3085.mp3";
import e81 from "./assets/audio/kanaex-306b3085.mp3";
import k82 from "./assets/audio/kana-306b3087.mp3";
import e82 from "./assets/audio/kanaex-306b3087.mp3";
import k83 from "./assets/audio/kana-30723083.mp3";
import e83 from "./assets/audio/kanaex-30723083.mp3";
import k84 from "./assets/audio/kana-30723085.mp3";
import e84 from "./assets/audio/kanaex-30723085.mp3";
import k85 from "./assets/audio/kana-30723087.mp3";
import e85 from "./assets/audio/kanaex-30723087.mp3";
import k86 from "./assets/audio/kana-307f3083.mp3";
import e86 from "./assets/audio/kanaex-307f3083.mp3";
import k87 from "./assets/audio/kana-307f3085.mp3";
import e87 from "./assets/audio/kanaex-307f3085.mp3";
import k88 from "./assets/audio/kana-307f3087.mp3";
import e88 from "./assets/audio/kanaex-307f3087.mp3";
import k89 from "./assets/audio/kana-308a3083.mp3";
import e89 from "./assets/audio/kanaex-308a3083.mp3";
import k90 from "./assets/audio/kana-308a3085.mp3";
import e90 from "./assets/audio/kanaex-308a3085.mp3";
import k91 from "./assets/audio/kana-308a3087.mp3";
import e91 from "./assets/audio/kanaex-308a3087.mp3";
import k92 from "./assets/audio/kana-304e3083.mp3";
import e92 from "./assets/audio/kanaex-304e3083.mp3";
import k93 from "./assets/audio/kana-304e3085.mp3";
import e93 from "./assets/audio/kanaex-304e3085.mp3";
import k94 from "./assets/audio/kana-304e3087.mp3";
import e94 from "./assets/audio/kanaex-304e3087.mp3";
import k95 from "./assets/audio/kana-30583083.mp3";
import e95 from "./assets/audio/kanaex-30583083.mp3";
import k96 from "./assets/audio/kana-30583085.mp3";
import e96 from "./assets/audio/kanaex-30583085.mp3";
import k97 from "./assets/audio/kana-30583087.mp3";
import e97 from "./assets/audio/kanaex-30583087.mp3";
import k98 from "./assets/audio/kana-30733083.mp3";
import e98 from "./assets/audio/kanaex-30733083.mp3";
import k99 from "./assets/audio/kana-30733085.mp3";
import e99 from "./assets/audio/kanaex-30733085.mp3";
import k100 from "./assets/audio/kana-30733087.mp3";
import e100 from "./assets/audio/kanaex-30733087.mp3";
import k101 from "./assets/audio/kana-30743083.mp3";
import e101 from "./assets/audio/kanaex-30743083.mp3";
import k102 from "./assets/audio/kana-30743085.mp3";
import e102 from "./assets/audio/kanaex-30743085.mp3";
import k103 from "./assets/audio/kana-30743087.mp3";
import e103 from "./assets/audio/kanaex-30743087.mp3";

/** 以平假名为键：kana 为假名读音，ex 为例词读音 */
export const KANA_AUDIO: Record<string, { kana: string; ex: string }> = {
  "あ": { kana: k0, ex: e0 },
  "い": { kana: k1, ex: e1 },
  "う": { kana: k2, ex: e2 },
  "え": { kana: k3, ex: e3 },
  "お": { kana: k4, ex: e4 },
  "か": { kana: k5, ex: e5 },
  "き": { kana: k6, ex: e6 },
  "く": { kana: k7, ex: e7 },
  "け": { kana: k8, ex: e8 },
  "こ": { kana: k9, ex: e9 },
  "さ": { kana: k10, ex: e10 },
  "し": { kana: k11, ex: e11 },
  "す": { kana: k12, ex: e12 },
  "せ": { kana: k13, ex: e13 },
  "そ": { kana: k14, ex: e14 },
  "た": { kana: k15, ex: e15 },
  "ち": { kana: k16, ex: e16 },
  "つ": { kana: k17, ex: e17 },
  "て": { kana: k18, ex: e18 },
  "と": { kana: k19, ex: e19 },
  "な": { kana: k20, ex: e20 },
  "に": { kana: k21, ex: e21 },
  "ぬ": { kana: k22, ex: e22 },
  "ね": { kana: k23, ex: e23 },
  "の": { kana: k24, ex: e24 },
  "は": { kana: k25, ex: e25 },
  "ひ": { kana: k26, ex: e26 },
  "ふ": { kana: k27, ex: e27 },
  "へ": { kana: k28, ex: e28 },
  "ほ": { kana: k29, ex: e29 },
  "ま": { kana: k30, ex: e30 },
  "み": { kana: k31, ex: e31 },
  "む": { kana: k32, ex: e32 },
  "め": { kana: k33, ex: e33 },
  "も": { kana: k34, ex: e34 },
  "や": { kana: k35, ex: e35 },
  "ゆ": { kana: k36, ex: e36 },
  "よ": { kana: k37, ex: e37 },
  "ら": { kana: k38, ex: e38 },
  "り": { kana: k39, ex: e39 },
  "る": { kana: k40, ex: e40 },
  "れ": { kana: k41, ex: e41 },
  "ろ": { kana: k42, ex: e42 },
  "わ": { kana: k43, ex: e43 },
  "を": { kana: k44, ex: e44 },
  "ん": { kana: k45, ex: e45 },
  "が": { kana: k46, ex: e46 },
  "ぎ": { kana: k47, ex: e47 },
  "ぐ": { kana: k48, ex: e48 },
  "げ": { kana: k49, ex: e49 },
  "ご": { kana: k50, ex: e50 },
  "ざ": { kana: k51, ex: e51 },
  "じ": { kana: k52, ex: e52 },
  "ず": { kana: k53, ex: e53 },
  "ぜ": { kana: k54, ex: e54 },
  "ぞ": { kana: k55, ex: e55 },
  "だ": { kana: k56, ex: e56 },
  "ぢ": { kana: k57, ex: e57 },
  "づ": { kana: k58, ex: e58 },
  "で": { kana: k59, ex: e59 },
  "ど": { kana: k60, ex: e60 },
  "ば": { kana: k61, ex: e61 },
  "び": { kana: k62, ex: e62 },
  "ぶ": { kana: k63, ex: e63 },
  "べ": { kana: k64, ex: e64 },
  "ぼ": { kana: k65, ex: e65 },
  "ぱ": { kana: k66, ex: e66 },
  "ぴ": { kana: k67, ex: e67 },
  "ぷ": { kana: k68, ex: e68 },
  "ぺ": { kana: k69, ex: e69 },
  "ぽ": { kana: k70, ex: e70 },
  "きゃ": { kana: k71, ex: e71 },
  "きゅ": { kana: k72, ex: e72 },
  "きょ": { kana: k73, ex: e73 },
  "しゃ": { kana: k74, ex: e74 },
  "しゅ": { kana: k75, ex: e75 },
  "しょ": { kana: k76, ex: e76 },
  "ちゃ": { kana: k77, ex: e77 },
  "ちゅ": { kana: k78, ex: e78 },
  "ちょ": { kana: k79, ex: e79 },
  "にゃ": { kana: k80, ex: e80 },
  "にゅ": { kana: k81, ex: e81 },
  "にょ": { kana: k82, ex: e82 },
  "ひゃ": { kana: k83, ex: e83 },
  "ひゅ": { kana: k84, ex: e84 },
  "ひょ": { kana: k85, ex: e85 },
  "みゃ": { kana: k86, ex: e86 },
  "みゅ": { kana: k87, ex: e87 },
  "みょ": { kana: k88, ex: e88 },
  "りゃ": { kana: k89, ex: e89 },
  "りゅ": { kana: k90, ex: e90 },
  "りょ": { kana: k91, ex: e91 },
  "ぎゃ": { kana: k92, ex: e92 },
  "ぎゅ": { kana: k93, ex: e93 },
  "ぎょ": { kana: k94, ex: e94 },
  "じゃ": { kana: k95, ex: e95 },
  "じゅ": { kana: k96, ex: e96 },
  "じょ": { kana: k97, ex: e97 },
  "びゃ": { kana: k98, ex: e98 },
  "びゅ": { kana: k99, ex: e99 },
  "びょ": { kana: k100, ex: e100 },
  "ぴゃ": { kana: k101, ex: e101 },
  "ぴゅ": { kana: k102, ex: e102 },
  "ぴょ": { kana: k103, ex: e103 },
};
