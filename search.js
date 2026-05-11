// Pure search logic for emoji-search-jp.
//
// The dataset is small (~80 emojis × 5-9 tags) so we just linear-scan on
// every keystroke. No index, no Trie — at this size the search is faster
// than the keyboard repeat rate even on a phone, and the code stays one
// readable file.
//
// Scoring (per token in the query):
//
//   tag-exact:           10  ("わらう" === "わらう")
//   tag-prefix:           7  ("わら" matches "わらう")
//   tag-substring:        4  ("らう" matches "わらう")
//   name_ja-substring:    3  ("猫" in "笑う猫の顔")
//   name_en-substring:    1  (last-resort fallback for English keywords)
//
// Per-emoji score = sum across tokens (AND match: every token must score
// at least 1 against the emoji, or the emoji is dropped from the results).

const SCORE = {
  TAG_EXACT: 10,
  TAG_PREFIX: 7,
  TAG_SUBSTRING: 4,
  NAME_JA_SUBSTRING: 3,
  NAME_EN_SUBSTRING: 1,
};

// Normalize a single token: lowercase + NFKC + trim.
// NFKC folds half/full-width variants ("ハハ" / "ハハ") and casing so the
// caller doesn't have to think about how the user typed.
export function normalize(s) {
  return String(s).normalize("NFKC").toLowerCase().trim();
}

// Tokenize the search query on whitespace. Empty tokens are dropped.
// Multi-token queries are AND-matched.
export function tokenize(query) {
  return normalize(query)
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

// Score a single emoji entry against a single token.
// Returns 0 if nothing matched. The caller decides whether 0 means
// "drop this emoji" (it does, in our search).
export function scoreToken(emoji, token) {
  if (!token) return 0;

  let best = 0;
  const tags = emoji.tags || [];
  for (const tag of tags) {
    const t = normalize(tag);
    if (t === token) {
      return SCORE.TAG_EXACT; // can't beat exact
    }
    if (t.startsWith(token)) {
      best = Math.max(best, SCORE.TAG_PREFIX);
    } else if (t.includes(token)) {
      best = Math.max(best, SCORE.TAG_SUBSTRING);
    }
  }
  if (best > 0) return best;

  if (emoji.name_ja) {
    const nj = normalize(emoji.name_ja);
    if (nj.includes(token)) return SCORE.NAME_JA_SUBSTRING;
  }
  if (emoji.name_en) {
    const ne = normalize(emoji.name_en);
    if (ne.includes(token)) return SCORE.NAME_EN_SUBSTRING;
  }
  return 0;
}

// Score an emoji against the whole tokenized query.
// AND semantics: every token must contribute at least 1 point.
// Returns -1 when any token fails to match (use this to drop, not 0,
// because some empty queries should keep everything).
export function scoreEmoji(emoji, tokens) {
  if (tokens.length === 0) return 0; // empty query → no ranking, all equal
  let sum = 0;
  for (const tok of tokens) {
    const s = scoreToken(emoji, tok);
    if (s === 0) return -1;
    sum += s;
  }
  return sum;
}

// Run the search. Returns a sorted-by-score list of {emoji, score}.
// When the query is empty, returns the input order with all scores 0
// (so the UI can show a default browse view).
//
// Stable sort: emojis with the same score retain their input order.
export function search(emojis, query, limit = 200) {
  const tokens = tokenize(query);
  if (tokens.length === 0) {
    return emojis.slice(0, limit).map((emoji, i) => ({ emoji, score: 0, idx: i }));
  }

  const matches = [];
  for (let i = 0; i < emojis.length; i++) {
    const score = scoreEmoji(emojis[i], tokens);
    if (score > 0) {
      matches.push({ emoji: emojis[i], score, idx: i });
    }
  }
  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });
  return matches.slice(0, limit);
}

// Group emoji entries by category in their input order. Used for the
// "browse" view when the query is empty. Returns Map<category, emoji[]>.
export function groupByCategory(emojis) {
  const out = new Map();
  for (const e of emojis) {
    const c = e.category || "other";
    if (!out.has(c)) out.set(c, []);
    out.get(c).push(e);
  }
  return out;
}
