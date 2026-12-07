import test from "node:test";
import assert from "node:assert/strict";
import "../src/detect.js";

const { classify, shouldDisplay } = globalThis.XlateDetect;

test("日语", () => {
  assert.equal(classify("本日は休業です"), "ja");
  assert.equal(classify("今日の build が落ちた"), "ja");
});

test("英语", () => {
  assert.equal(classify("Hello from the other side"), "en");
  assert.equal(classify("Hi there"), "en");
});

test("中文", () => {
  assert.equal(classify("这是一条中文推文，不需要翻译。"), "skip");
  assert.equal(classify("谢谢你的帮助"), "skip");
});

test("纯表情", () => {
  assert.equal(classify("😂😂🔥"), "skip");
});

test("纯链接", () => {
  assert.equal(classify("https://x.com/home"), "skip");
  assert.equal(classify("@someone"), "skip");
});

test("中英夹杂", () => {
  assert.equal(classify("这个项目用 React 写的，很不错"), "skip");
  assert.equal(classify("今天的 meeting 取消了"), "skip");
});

test("纯汉字日语交给接口，并由检测语言决定是否显示", () => {
  assert.equal(classify("本日休業"), "han");
  assert.equal(shouldDisplay("han", "ja"), true);
  assert.equal(shouldDisplay("han", "zh-Hans"), false);
  assert.equal(shouldDisplay("ja", "ja"), true);
  assert.equal(shouldDisplay("en", "en"), true);
  assert.equal(shouldDisplay("en", "ko"), false);
  assert.equal(shouldDisplay("ja", "zh-Hans"), false);
});
