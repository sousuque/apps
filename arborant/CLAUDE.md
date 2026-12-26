# Arborant メモ

- 仕様書は `13-arborant.md`。ビルドなし。`index.html` + `css/` + `js/`（ES モジュール）を直接直す。
- `css/app.css` はガイドの標準 CSS の写しなので変えない。足すものは `css/arborant.css` に書く。`.sel`・`.drop` などガイドにある名前を、図（SVG）の中で使わない（CSS の幅が効いてしまう）。
- CSP の通信先は自分のサイトだけ。ゆるめない。保存名は `arborant.`（localStorage）と `arborant`（IndexedDB）。
- `js/ui.js`・`js/util.js`・`vendor/` は Folia から写したもの。

## しくみ

- `tree.js` 文字列 ⇄ 木、`label.js` 名前の書式、`font.js` 書体と文字組み、`layout.js` 配置、`render.js` SVG・PDF、`latex.js`、`model.js` 作品のデータ、`app.js` 画面。`app.js` のほかは DOM を使わない（Node のテストでも動かすため）。
- 正しいデータは `fig.tree`。図での編集は木を変えて `setTree`、文字列の編集は `setText` を通す。`setText` は `carry` で前の木の番号とグロスを引き継ぐ。矢印と選択は番号で指すので、これがないと外れる。
- 文字列に誤りがある間は、`fig.src` に書きかけ、`fig.tree` に直前の正しい木を持つ。この間、図の編集は止める（書きかけを消さないため）。
- 変更はすべて `commit(変更, まとめる鍵)`。`S.doc` は書き換えず、写しを作って入れ替える（履歴と共有するため）。

## 配置

- 1 段を「文字の帯」と「枝の帯」に分け、部分木は帯ごとの左右の端で詰める。文字と枝が重ならないのは、この分け方のため。描くものを足すときは、必ずどれかの帯に場所を取る。
- 最下段にそろえる葉は、途中の帯に線の通り道を取る。矢印の付く節は、下の帯すべてに通り道を取る。
- 画面・SVG・PNG・PDF は、同じ `layout` の結果から作る。片方だけの処理を足さない。

## 書き出しで気を付けること

- 文字のままの SVG に、`baseline-shift`・`dominant-baseline`・1 字ずつの `x` の並びを使わない。読めないアプリでは、文字が左端に飛ぶ。
- forest の `tier` を使わない。深い図で、XeLaTeX が「Dimension too large」で止まる。代わりに `pass`（空の節）をはさむ。

## テスト

- `node --test arborant/tests/*.test.mjs`：読み書き・配置・データ。`tests/fonts.mjs` の `clashes` は、できた絵だけを見て重なりを調べる。
- `node arborant/tests/run.mjs [text|edit|arrow|files|mobile]`：ヘッドレスの Chrome で操作する。組ごとに並べて動かせる。
- `latex.js` を直したら、`node arborant/tests/export.mjs (フォルダ)` と `node arborant/tests/fuzz-latex.mjs (フォルダ)` で `.tex` を作り、LuaLaTeX と XeLaTeX の両方で組版する。
