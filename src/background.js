const MAX_CACHE = 400;
const MAX_BATCH = 8;
const MAX_ACTIVE = 2;
const BATCH_WAIT_MS = 80;
const MAX_TEXT = 4000;

const memory = new Map();
let order = [];
let queue = [];
let flushTimer = null;
let active = 0;
let saveChain = Promise.resolve();

function storageGet(key) {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (data) => resolve(data || {}));
  });
}

function storageSet(data) {
  return new Promise((resolve) => {
    chrome.storage.local.set(data, () => resolve());
  });
}

const ready = storageGet("xlateCache").then(({ xlateCache }) => {
  const list = Array.isArray(xlateCache) ? xlateCache : [];
  for (const item of list) {
    if (!item || typeof item.text !== "string" || typeof item.translation !== "string") continue;
    memory.set(item.text, { translation: item.translation, detected: item.detected || "" });
    order.push(item.text);
  }
}).catch(() => {});

function remember(text, value) {
  if (memory.has(text)) order = order.filter((key) => key !== text);
  order.push(text);
  memory.set(text, value);
  while (order.length > MAX_CACHE) {
    memory.delete(order.shift());
  }
  const snapshot = order.map((key) => ({ text: key, ...memory.get(key) }));
  saveChain = saveChain.then(() => storageSet({ xlateCache: snapshot })).catch(() => {});
}

function cached(text) {
  const hit = memory.get(text);
  if (!hit) return null;
  order = order.filter((key) => key !== text);
  order.push(text);
  return hit;
}

function usable(original, translation) {
  const translated = String(translation || "").trim();
  if (!translated) return false;
  if (/^[?\uFF1F\s]+$/.test(translated) && !/^[?\uFF1F\s]+$/.test(original)) return false;
  return true;
}

function parseEdgeItem(original, item) {
  const translation = item?.translations?.[0]?.text || "";
  const detected = item?.detectedLanguage?.language || "";
  if (!usable(original, translation)) throw new Error("edge empty");
  return { translation: translation.trim(), detected };
}

async function translateEdge(texts) {
  const response = await fetch(
    "https://edge.microsoft.com/translate/translatetext?from=&to=zh-Hans&isEnterpriseClient=false",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(texts),
    },
  );
  if (!response.ok) throw new Error(`edge ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data) || data.length !== texts.length) throw new Error("edge shape");
  return data.map((item, index) => {
    try {
      return parseEdgeItem(texts[index], item);
    } catch {
      return null;
    }
  });
}

async function translateGoogle(text) {
  const body = new URLSearchParams();
  body.set("q", text);
  const response = await fetch(
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t",
    { method: "POST", body },
  );
  if (!response.ok) throw new Error(`google ${response.status}`);
  const data = await response.json();
  const translation = Array.isArray(data?.[0]) ? data[0].map((part) => part?.[0] || "").join("") : "";
  const detected = typeof data?.[2] === "string" ? data[2] : "";
  if (!usable(text, translation)) throw new Error("google empty");
  return { translation: translation.trim(), detected };
}

function settle(item, result) {
  for (const resolve of item.resolvers) resolve(result);
}

async function runBatch(batch) {
  let edgeResults = new Array(batch.length).fill(null);
  try {
    edgeResults = await translateEdge(batch.map((item) => item.text));
  } catch (error) {
    edgeResults = new Array(batch.length).fill(null);
  }

  for (let index = 0; index < batch.length; index += 1) {
    const item = batch[index];
    let result = edgeResults[index];
    if (!result) {
      try {
        result = await translateGoogle(item.text);
      } catch (error) {
        settle(item, { ok: false });
        continue;
      }
    }
    remember(item.text, result);
    settle(item, { ok: true, ...result });
  }
}

function arm() {
  if (flushTimer || active >= MAX_ACTIVE) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, BATCH_WAIT_MS);
}

function flush() {
  while (active < MAX_ACTIVE && queue.length > 0) {
    const batch = queue.splice(0, MAX_BATCH);
    active += 1;
    runBatch(batch).finally(() => {
      active -= 1;
      if (queue.length > 0) arm();
    });
  }
}

function enqueue(text) {
  const hit = cached(text);
  if (hit) return Promise.resolve({ ok: true, ...hit });
  return new Promise((resolve) => {
    const existing = queue.find((item) => item.text === text);
    if (existing) {
      existing.resolvers.push(resolve);
      return;
    }
    queue.push({ text, resolvers: [resolve] });
    arm();
  });
}

async function translate(text) {
  const trimmed = String(text || "").trim().slice(0, MAX_TEXT);
  if (!trimmed) return { ok: false };
  await ready;
  return enqueue(trimmed);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "translate" || typeof message.text !== "string") return;
  translate(message.text).then((result) => {
    sendResponse(result);
  }).catch((error) => {
    sendResponse({ ok: false });
  });
  return true;
});
