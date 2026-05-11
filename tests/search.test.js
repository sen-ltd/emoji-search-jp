import { test } from "node:test";
import assert from "node:assert/strict";

import {
  normalize,
  tokenize,
  scoreToken,
  scoreEmoji,
  search,
  groupByCategory,
} from "../search.js";

// Tiny synthetic dataset for predictable testing.
const SAMPLE = [
  {
    char: "😂",
    name_en: "face with tears of joy",
    name_ja: "嬉し泣きの顔",
    tags: ["わらう", "大爆笑", "笑い", "うれしい", "lol"],
    category: "face",
  },
  {
    char: "🥺",
    name_en: "pleading face",
    name_ja: "うるうる目の顔",
    tags: ["ぴえん", "かわいい", "うるうる", "おねがい"],
    category: "face",
  },
  {
    char: "🐱",
    name_en: "cat face",
    name_ja: "猫の顔",
    tags: ["ねこ", "猫", "にゃん", "ペット"],
    category: "animal",
  },
  {
    char: "❤️",
    name_en: "red heart",
    name_ja: "赤いハート",
    tags: ["ハート", "ラブ", "love", "好き"],
    category: "symbol",
  },
];

test("normalize folds full-width, NFKC, casing", () => {
  assert.equal(normalize("ABCabc"), "abcabc"); // full-width → half-width + lowercase
  assert.equal(normalize("  わらう  "), "わらう"); // trim
});

test("tokenize splits on whitespace and drops empty tokens", () => {
  assert.deepEqual(tokenize("わらう 顔"), ["わらう", "顔"]);
  assert.deepEqual(tokenize("  spaces   between  "), ["spaces", "between"]);
  assert.deepEqual(tokenize(""), []);
  assert.deepEqual(tokenize("   "), []);
});

test("scoreToken returns 10 for an exact tag match", () => {
  assert.equal(scoreToken(SAMPLE[0], "わらう"), 10);
});

test("scoreToken returns 7 for a tag prefix match", () => {
  // "わら" is a prefix of "わらう".
  assert.equal(scoreToken(SAMPLE[0], "わら"), 7);
});

test("scoreToken returns 4 for a tag substring match (non-prefix)", () => {
  // "らう" appears in "わらう" but isn't a prefix.
  assert.equal(scoreToken(SAMPLE[0], "らう"), 4);
});

test("scoreToken returns 3 when only name_ja matches", () => {
  // "顔" appears in name_ja of 🐱 ("猫の顔"). No tag contains "顔".
  assert.equal(scoreToken(SAMPLE[2], "顔"), 3);
});

test("scoreToken returns 1 when only name_en matches", () => {
  assert.equal(scoreToken(SAMPLE[3], "red"), 1);
});

test("scoreToken returns 0 when nothing matches", () => {
  assert.equal(scoreToken(SAMPLE[0], "車"), 0);
  assert.equal(scoreToken(SAMPLE[0], ""), 0);
});

test("scoreEmoji sums multi-token scores when every token matches", () => {
  // Two tokens that both match different tags of 😂.
  const s = scoreEmoji(SAMPLE[0], ["わらう", "lol"]);
  assert.equal(s, 10 + 10); // both exact tag matches
});

test("scoreEmoji returns -1 if any token fails to match", () => {
  const s = scoreEmoji(SAMPLE[0], ["わらう", "車"]);
  assert.equal(s, -1);
});

test("scoreEmoji returns 0 on an empty query", () => {
  assert.equal(scoreEmoji(SAMPLE[0], []), 0);
});

test("search ranks exact matches above prefix matches", () => {
  // "わらう" — 😂 has exact tag, no other emoji should match.
  const results = search(SAMPLE, "わらう");
  assert.equal(results[0].emoji.char, "😂");
  assert.equal(results[0].score, 10);
});

test("search drops emojis that don't satisfy ALL tokens (AND)", () => {
  // "わらう 顔" — 😂 matches "わらう" but does 'face' / '顔' appear?
  // 😂's name_ja "嬉し泣きの顔" includes "顔" → match.
  // 🐱's name_ja "猫の顔" includes "顔" but no tag/name with "わらう" → dropped.
  const results = search(SAMPLE, "わらう 顔");
  const chars = results.map((r) => r.emoji.char);
  assert.ok(chars.includes("😂"));
  assert.ok(!chars.includes("🐱"));
});

test("search is case- and width-insensitive (NFKC)", () => {
  // Full-width LOL → "lol" via NFKC.
  const results = search(SAMPLE, "ＬＯＬ");
  assert.equal(results[0].emoji.char, "😂");
});

test("search returns input order with score 0 for empty query", () => {
  const results = search(SAMPLE, "");
  assert.equal(results.length, SAMPLE.length);
  assert.equal(results[0].emoji.char, "😂");
  assert.equal(results[0].score, 0);
});

test("search respects the limit argument", () => {
  const results = search(SAMPLE, "", 2);
  assert.equal(results.length, 2);
});

test("search is stable: equal-scoring matches keep input order", () => {
  // "顔" only matches name_ja for 😂 (嬉し泣きの顔), 🥺 (うるうる目の顔), 🐱 (猫の顔).
  // All three score 3 from NAME_JA_SUBSTRING; output should preserve sample order.
  const results = search(SAMPLE, "顔");
  const chars = results.map((r) => r.emoji.char);
  assert.deepEqual(chars, ["😂", "🥺", "🐱"]);
});

test("groupByCategory preserves input order within each group", () => {
  const grouped = groupByCategory(SAMPLE);
  assert.deepEqual(grouped.get("face").map((e) => e.char), ["😂", "🥺"]);
  assert.deepEqual(grouped.get("animal").map((e) => e.char), ["🐱"]);
  assert.deepEqual(grouped.get("symbol").map((e) => e.char), ["❤️"]);
});
