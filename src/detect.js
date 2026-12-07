// 这/们/说/对/过/还/为/从几乎只出现在简体中文里。
// 的/了/是/在/我/不/有在日语汉字里也会单独出现，要凑够两个才当成中文。
(function () {
  if (globalThis.XlateDetect) return;

  const STRONG_ZH = /[这们说对过还为从]/g;
  const WEAK_ZH = /[的了是在我不有]/g;
  const KANA = /[\u3040-\u309f\u30a0-\u30ff]/;

  function classify(text) {
    const raw = String(text || "").replace(/\s+/g, " ").trim();
    if (!raw) return "skip";

    const withoutNoise = raw
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/@[\w]+/g, " ");

    if (KANA.test(withoutNoise)) return "ja";

    const measured = withoutNoise
      .replace(/#[\p{L}\p{N}_]+/gu, " ")
      .replace(/\p{Extended_Pictographic}/gu, " ");

    const latinLetters = (measured.match(/[A-Za-z]/g) || []).length;
    const latinWords = (measured.match(/[A-Za-z]{2,}/g) || []).length;
    const cjk = (measured.match(/[\u4e00-\u9fff]/g) || []).length;
    const strong = (measured.match(STRONG_ZH) || []).length;
    const weak = (measured.match(WEAK_ZH) || []).length;
    const englishEnough = latinLetters >= 12 || latinWords >= 2;
    // 一个「的」挡不住「本日休業」，但「谢谢你的帮助」这种长句要当作中文跳过。
    const chinese = strong >= 1 || weak >= 2 || (weak >= 1 && cjk >= 5);

    if (chinese && (cjk >= latinLetters || !englishEnough)) return "skip";
    if (englishEnough && latinLetters >= cjk) return "en";
    if (cjk > 0 && !chinese) return "han";
    return "skip";
  }

  function shouldDisplay(hint, detected) {
    if (hint !== "ja" && hint !== "en" && hint !== "han") return false;
    const lang = String(detected || "").toLowerCase().split("-")[0];
    if (!lang) return hint === "ja" || hint === "en";
    if (lang === "zh") return false;
    if (hint === "han") return lang === "ja";
    return lang === "ja" || lang === "en";
  }

  globalThis.XlateDetect = { classify, shouldDisplay };
})();
