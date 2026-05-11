import { search, groupByCategory } from "./search.js";

const CATEGORY_LABELS = {
  face: "顔・表情",
  gesture: "ジェスチャー",
  symbol: "記号・ハート",
  animal: "動物",
  food: "食べ物・飲み物",
  nature: "自然・天気",
  travel: "乗り物・場所",
  activity: "アクティビティ",
  object: "もの",
};

const els = {
  search: document.getElementById("search"),
  results: document.getElementById("results"),
  resultCount: document.getElementById("result-count"),
  copied: document.getElementById("copied"),
};

const state = {
  emojis: [],
  query: "",
  copiedTimer: null,
};

async function loadData() {
  try {
    const res = await fetch("data.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.emojis = data.emojis;
    render();
  } catch (err) {
    els.results.innerHTML = `<div class="no-results">データの読み込みに失敗: ${escapeHtml(err.message ?? String(err))}</div>`;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);
}

function buildCard(emoji) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "emoji-card";
  card.title = `${emoji.name_ja} — クリックでコピー`;
  card.dataset.char = emoji.char;
  // Show up to 3 tags below the emoji so the search hit visibility is good.
  const previewTags = (emoji.tags || []).slice(0, 3).join(" · ");
  card.innerHTML = `
    <span class="emoji-glyph">${escapeHtml(emoji.char)}</span>
    <span class="emoji-name">${escapeHtml(emoji.name_ja)}</span>
    <span class="emoji-tags">${escapeHtml(previewTags)}</span>
  `;
  card.addEventListener("click", () => copyEmoji(emoji, card));
  return card;
}

function showCopied(text) {
  els.copied.textContent = `${text} をコピーしました`;
  clearTimeout(state.copiedTimer);
  state.copiedTimer = setTimeout(() => {
    els.copied.textContent = "";
  }, 1800);
}

async function copyEmoji(emoji, card) {
  try {
    await navigator.clipboard.writeText(emoji.char);
    showCopied(emoji.char);
  } catch {
    // Fallback for old browsers / non-secure contexts.
    const ta = document.createElement("textarea");
    ta.value = emoji.char;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } finally { ta.remove(); }
    showCopied(emoji.char);
  }
  card.classList.add("copied-flash");
  setTimeout(() => card.classList.remove("copied-flash"), 360);
}

function render() {
  if (!state.emojis.length) return;
  const q = state.query.trim();

  els.results.innerHTML = "";

  if (q === "") {
    // Browse view: group by category.
    const grouped = groupByCategory(state.emojis);
    let total = 0;
    for (const [cat, list] of grouped) {
      const header = document.createElement("div");
      header.className = "category-header";
      header.textContent = CATEGORY_LABELS[cat] || cat;
      els.results.appendChild(header);
      for (const emoji of list) {
        els.results.appendChild(buildCard(emoji));
        total++;
      }
    }
    els.resultCount.textContent = `${total} 件すべて表示中`;
    return;
  }

  // Search view: flat ranked list.
  const matches = search(state.emojis, q, 200);
  if (matches.length === 0) {
    const div = document.createElement("div");
    div.className = "no-results";
    div.innerHTML = `<strong>${escapeHtml(q)}</strong> に一致する絵文字はありません。
      <br /><span style="font-size: 12px;">「わらう」「ピース」「ハート」「猫」「寿司」 など試してみてください。</span>`;
    els.results.appendChild(div);
    els.resultCount.textContent = "0 件";
    return;
  }
  for (const { emoji } of matches) {
    els.results.appendChild(buildCard(emoji));
  }
  els.resultCount.textContent = `${matches.length} 件ヒット`;
}

function bind() {
  els.search.addEventListener("input", (e) => {
    state.query = e.target.value;
    render();
  });

  // "/" focuses search (gmail / github style shortcut).
  window.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== els.search) {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      e.preventDefault();
      els.search.focus();
    }
  });
}

bind();
loadData();
