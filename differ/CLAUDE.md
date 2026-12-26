# Differ メモ

- 仕様は `10-differ.md`。リポジトリ全体の決まりは、直下の `CLAUDE.md` を見る。
- ビルドなし、外部ライブラリなし。`js/core.js` は計算だけ（画面・Worker・Node のテストで同じものを使う）、`js/worker.js` は計算を画面の外で動かす入口、`js/store.js` は保存、`js/app.js` は画面。`css/app.css` はスタイルガイドの写しなので変えない。

## 直したあとに必ずすること

1. `node differ/tools/stamp.mjs` … `sw.js` に新しい版を書き込む。**忘れると、一度開いたことのある端末には新しい版が届かない。** ファイルを足したら `FILES` にも足す。
2. `node --test differ/tests/*.test.mjs` と `node differ/tests/ui.mjs`

## 守ること

- `compare` の返す列は、`a` をつなぐと左、`b` をつなぐと右の文章に必ず戻る。「すべて右を採ると右と一致する」は、これで保証している。無視する空白なども、捨てずに `quiet` として列に入れる。
- 文章を画面に入れるときは、文字のまま（`textContent`・`append`）。`innerHTML` は使わない。HTML の書き出しは `esc()` を通す。
- 違いの記号（＋ − ⇄ ✓ ↵ など）は CSS の `::before` に置く。文字として置くと、選択範囲の文字数とコピーに混ざる。
- 文章と作品名には `.tx`（端末の書体）を付ける。Google Fonts の書体を使うと、使った字の組が書体を配る所に伝わる。
- CSP の `connect-src 'none'` をゆるめない。
- 状態 `D` は書き換えずに `commit()` で入れ替える（履歴と中身を共有しているため）。
- 選んだものは、文章の中の位置で覚える。文章を直したら `carry` でずらし、直した所の分は外す。
