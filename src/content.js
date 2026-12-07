if (!globalThis.__xlateBooted) {
globalThis.__xlateBooted = true;
document.documentElement.setAttribute("data-xlate-alive", "entered");
const detect = globalThis.XlateDetect;
if (!detect || typeof detect.classify !== "function" || typeof detect.shouldDisplay !== "function") {
  console.warn("[X 日英翻译] detect.js 未加载，已中止");
} else {
const { classify, shouldDisplay } = detect;

function debugLog() {}

const TEXT_SELECTOR = [
  '[data-testid="tweetText"]',
  '[data-testid="UserDescription"]',
  'article div[dir="auto"].whitespace-pre-wrap',
  'article div[dir="ltr"].whitespace-pre-wrap',
  'article div[dir="auto"][lang]',
].join(", ");
const REQUEST_TIMEOUT_MS = 15000;

let enabled = true;

const viewport = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) {
      if (entry.target.dataset.xlateState === "retry") entry.target.dataset.xlateState = "";
      continue;
    }
    translateElement(entry.target);
  }
}, { root: null, rootMargin: "200px 0px", threshold: 0 });

let scanTimer = null;

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function currentTheme() {
  const color = getComputedStyle(document.body).backgroundColor;
  const match = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!match) return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const red = Number(match[1]);
  const green = Number(match[2]);
  const blue = Number(match[3]);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance < 0.45 ? "dark" : "light";
}

function refreshThemes() {
  const theme = currentTheme();
  for (const block of document.querySelectorAll(".xlate-block")) {
    if (block.dataset.theme !== theme) block.dataset.theme = theme;
  }
}

function blockOf(element) {
  const next = element.nextElementSibling;
  if (next && next.classList.contains("xlate-block")) return next;
  return null;
}

function stopEvent(event) {
  event.stopPropagation();
}

function bindBlock(block) {
  block.addEventListener("pointerdown", stopEvent, true);
  block.addEventListener("mousedown", stopEvent, true);
  block.addEventListener("mouseup", stopEvent, true);
  block.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
  }, true);
}

function ensureBlock(element) {
  const existing = blockOf(element);
  if (existing) return existing;
  const block = document.createElement("div");
  block.className = "xlate-block";
  block.dataset.theme = currentTheme();
  bindBlock(block);
  element.insertAdjacentElement("afterend", block);
  return block;
}

function removeBlock(element) {
  blockOf(element)?.remove();
}

function removeAll() {
  for (const block of document.querySelectorAll(".xlate-block")) block.remove();
  for (const element of document.querySelectorAll("[data-xlate-state]")) {
    delete element.dataset.xlateState;
    delete element.dataset.xlateHash;
    delete element.dataset.xlateSeq;
  }
}

function nearViewport(element) {
  const rect = element.getBoundingClientRect();
  return rect.bottom >= -200 && rect.top <= window.innerHeight + 200 && rect.width > 0;
}

async function requestTranslation(text) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      debugLog("D", "content.js:requestTranslation", "background timeout", { len: text.length });
      finish({ ok: false });
    }, REQUEST_TIMEOUT_MS);
    try {
      chrome.runtime.sendMessage({ type: "translate", text }, (result) => {
        if (chrome.runtime.lastError) {
          debugLog("D", "content.js:requestTranslation", "background message failed", { message: chrome.runtime.lastError.message || "" });
          finish({ ok: false });
          return;
        }
        finish(result || { ok: false });
      });
    } catch (error) {
      debugLog("D", "content.js:requestTranslation", "background message threw", { message: String(error).slice(0, 180) });
      finish({ ok: false });
    }
  });
}

async function translateElement(element) {
  if (!enabled || !element.isConnected) return;
  const text = (element.innerText || "").trim();
  const hint = classify(text);
  const hash = hashText(text);

  if (element.dataset.xlateHash === hash && element.dataset.xlateState === "loading") return;
  if (element.dataset.xlateHash === hash && element.dataset.xlateState === "skip") return;
  if (element.dataset.xlateHash === hash && element.dataset.xlateState === "done" && blockOf(element)) return;

  if (hint === "skip") {
    element.dataset.xlateHash = hash;
    element.dataset.xlateState = "skip";
    removeBlock(element);
    debugLog("C", "content.js:translateElement", "skipped by local classify", { hint, len: text.length, preview: text.slice(0, 40) });
    return;
  }

  const seq = String(Date.now()) + Math.random().toString(36).slice(2);
  element.dataset.xlateHash = hash;
  element.dataset.xlateState = "loading";
  element.dataset.xlateSeq = seq;
  const block = ensureBlock(element);
  block.dataset.loading = "1";
  block.dataset.theme = currentTheme();
  block.textContent = "翻译中";

  let result;
  try {
    result = await requestTranslation(text);
  } catch {
    result = { ok: false };
  }

  if (!element.isConnected || element.dataset.xlateSeq !== seq) return;
  if (!result || result.ok !== true) {
    element.dataset.xlateState = "retry";
    element.dataset.xlateRetryAt = String(Date.now());
    removeBlock(element);
    debugLog("D", "content.js:translateElement", "translation request failed", { hint, len: text.length });
    return;
  }
  if (!shouldDisplay(hint, result.detected)) {
    element.dataset.xlateState = "skip";
    removeBlock(element);
    debugLog("D", "content.js:translateElement", "hidden by detected language", { hint, detected: result.detected || "" });
    return;
  }
  debugLog("D", "content.js:translateElement", "translation shown", { hint, detected: result.detected || "", len: (result.translation || "").length });

  const live = ensureBlock(element);
  live.dataset.loading = "0";
  live.dataset.theme = currentTheme();
  live.textContent = result.translation;
  element.dataset.xlateState = "done";
}

function watch(element) {
  if (element.dataset.xlateWatching === "1") return;
  element.dataset.xlateWatching = "1";
  viewport.observe(element);
}

let scanLogs = 0;
let lastScanKey = "";

function collectTextNodes() {
  const list = Array.from(document.querySelectorAll(TEXT_SELECTOR));
  return list.filter((element, _, all) => {
    if (element.closest(".xlate-block")) return false;
    const text = (element.innerText || "").trim();
    if (!text) return false;
    return !all.some((other) => other !== element && other.contains(element));
  });
}

function scan() {
  if (!document.body) return;
  refreshThemes();
  if (!enabled) return;
  const nodes = collectTextNodes();
  const scanKey = String(nodes.length);
  if (scanLogs < 6 && scanKey !== lastScanKey) {
    lastScanKey = scanKey;
    scanLogs += 1;
    const sample = [];
    const testids = [];
    for (const element of nodes) {
      if (sample.length >= 3) break;
      const preview = (element.innerText || "").trim().slice(0, 40);
      sample.push({ testid: element.getAttribute("data-testid"), hint: classify(preview), near: nearViewport(element), len: preview.length });
    }
    for (const element of document.querySelectorAll("[data-testid]")) {
      const name = element.getAttribute("data-testid");
      if (name && testids.indexOf(name) === -1) testids.push(name);
      if (testids.length >= 15) break;
    }
    debugLog("B", "content.js:scan", "scan result", { count: nodes.length, articles: document.querySelectorAll("article").length, href: location.href, sample, testids });
  }
  for (const element of nodes) {
    watch(element);
    const text = (element.innerText || "").trim();
    const hash = hashText(text);
    if (element.dataset.xlateHash && element.dataset.xlateHash !== hash) {
      element.dataset.xlateState = "";
    }
    const state = element.dataset.xlateState;
    const retryAt = Number(element.dataset.xlateRetryAt || 0);
    const canRetry = state === "retry" && Date.now() - retryAt >= 3000;
    const needs = state !== "done" && state !== "skip" && state !== "loading" && (state !== "retry" || canRetry);
    const missing = element.dataset.xlateState === "done" && !blockOf(element);
    if ((needs || missing) && nearViewport(element)) translateElement(element);
  }
}

function scheduleScan() {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanTimer = null;
    scan();
  }, 200);
}

function startObservers() {
  if (!document.body) return;
  const mutations = new MutationObserver(scheduleScan);
  mutations.observe(document.body, { childList: true, subtree: true, characterData: true });
  const theme = new MutationObserver(() => refreshThemes());
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refreshThemes);
}

function init() {
  debugLog("A", "content.js:init", "init called", { href: location.href });
  console.info("[X 日英翻译] 已启动", location.href);
  chrome.storage.sync.get({ enabled: true }, (stored) => {
    const storageError = chrome.runtime.lastError && chrome.runtime.lastError.message;
    debugLog("A", "content.js:init", "storage ready", { enabled: !stored || stored.enabled !== false, storageError: storageError || "" });
    enabled = !stored || stored.enabled !== false;
    if (!enabled) removeAll();
    startObservers();
    scan();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes.enabled) return;
    enabled = changes.enabled.newValue !== false;
    if (!enabled) removeAll();
    else scan();
  });
}

init();
}
}
