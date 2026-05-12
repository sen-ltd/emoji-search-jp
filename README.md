# emoji-search-jp

日本語キーワードで絵文字を検索するブラウザツール。「わらう」「ぴえん」「ばんざい」「猫」「寿司」のような **口語的な日本語** で 107 個の絵文字を引ける。

![emoji-search-jp の画面: 検索ボックスに「わらう」と入力した状態で、7 個の笑顔系絵文字 (😀😃😄😁😆🤣😂) がカード状に並んでいる。各カードに絵文字名 (にっこり顔 / 目を見開いた笑顔 …) とタグプレビュー (わらう · 笑う · 笑顔) が表示されている](./assets/screenshot.png)

## ローカル起動

```sh
npm run serve        # python3 -m http.server 8089
# open http://localhost:8089
```

検索ボックスに日本語を入れる → ヒットした絵文字が表示される → クリックでクリップボードにコピー。`/` キーで検索フィールドにフォーカス。

## 何をしているか

1. **`data.json` の 107 個の絵文字エントリ** をブラウザに `fetch` で取得
2. 各エントリは `char` / `name_ja` / `name_en` / `tags` / `category` を持つ
3. 入力テキストを **NFKC 正規化 + 空白分割** でトークン化
4. 各絵文字に対して、トークンごとに **タグ完全一致 (10 点) / タグ前方一致 (7 点) / タグ部分一致 (4 点) / name_ja 部分一致 (3 点) / name_en 部分一致 (1 点)** でスコアリング
5. **全トークンが 1 点以上を取れた絵文字だけ** を残す (AND 一致)
6. スコア降順で並べる (同点は入力順を保持して stable sort)

## CLDR との関係

Unicode CLDR は emoji ごとに日本語 annotations を公式提供している (`common/annotations/ja.xml`)。だが内容は:

- 😂 → `["うれしなき", "かお", "かおえもじ"]`
- 🥺 → `["かお", "かおえもじ", "けんめい"]`
- 🙏 → `["お辞儀", "かたを下げる", "かんしゃ"]`

形式的すぎる + 平仮名化されている (`うれしなき` / `けんめい`)。**実際にユーザーが検索するキーワード** ("ぴえん" / "ありがとう" / "おねがい") とは噛み合わない。

このリポは **107 個の絵文字に口語含む手書きタグを 5〜9 個ずつ付けた**もので、CLDR を補完する位置付け。スキーマは互換 (`{char, name_ja, name_en, tags[], category}`) なので、必要なら CLDR を JSON 化してマージできる。

## 純粋ロジックの分離

`search.js` は DOM 非依存:

- `normalize(s)` — NFKC + 小文字 + trim
- `tokenize(query)` — 空白分割 + 空文字除去
- `scoreToken(emoji, token)` — 1 emoji × 1 token のスコア (0..10)
- `scoreEmoji(emoji, tokens)` — 全トークン合算、不一致なら -1
- `search(emojis, query, limit)` — フィルタ + ソート、入力空時は input order を返す
- `groupByCategory(emojis)` — カテゴリ別 Map

`script.js` は DOM とクリップボード処理だけ、`search.js` から関数を呼ぶ。

## テスト

```sh
npm test
```

18 ケース、テストフレームワーク不要 (`node --test`)。`normalize` の NFKC 動作、`scoreToken` の 5 段階スコア境界、`scoreEmoji` の AND 動作、`search` のソート安定性 + limit 動作、`groupByCategory` の順序保持を覆っている。

## 拡張

- **データを増やす** — `data.json` のスキーマで新しいエントリを足すだけ
- **CLDR とマージ** — CLDR XML をパース → 同じスキーマに JSON 化 → 既存 `tags` に追加
- **ファジー検索** — `scoreToken` に Levenshtein 距離マッチを追加 (タイポ許容)
- **お気に入り** — `localStorage` に最近使った絵文字を保存して上部に表示

## ライセンス

MIT — see [LICENSE](./LICENSE).

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/emoji-search-jp/
- 📝 記事: https://qiita.com/sen-ltd/items/953da7ba3a2434658c87
- 📝 dev.to: https://dev.to/sendotltd/searching-emojis-with-casual-japanese-keywords-why-unicode-cldrs-ja-annotations-arent-enough-53mk
<!-- /sen-publish:links -->
