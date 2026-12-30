# Patterna メモ

- `index.html` 1 つを直接直す（ビルドなし、外部ライブラリなし）。中は、ガイドの CSS（`<style id="app-css">`。写しなので変えない）→ Patterna だけの CSS → 画面 → `<script id="engine">`（模様の計算 `Pat`）→ 画面の動き、の順。
- `<script id="engine">` は画面と Node のテストで同じものを使う。DOM に触れない。
- 仕様は `11-patterna.md`。CSP の `connect-src 'none'` をゆるめない。

## 模様の計算

- 画面・PNG・PDF・CSS は、すべて `Pat.svg`（中身は `Pat.inner`）から作る。別の描き方を足すと、見た目がずれる。例外は、動かしている間だけの下描き `sketch`。図形の種類や塗り方を足したら、`mark`・`outline`・`half`・`sketch`・`cleanShape` をそろえる。
- 1 単位の大きさ `W`・`H` と、画像にするときの画素の数は、いつも整数にする。
- 重なりの順は、行と列の相対の位置だけで決める（`items` の並べ替え）。1 単位の中の順番で決めると、青海波のように重なる模様で、端の行だけ前後が逆になる。
- `half` は図形の広がり。小さく見積もると、端の写しが抜けて継ぎ目が出る。
- 乱数は `rnd(番号, 何番目, 何のため)`。式や使う数を変えると、保存してある作品の模様が変わる（`engine.test.mjs` が見張る）。
- 画像にするときは `unitImage` で余白を付けて描き、切り取る。端で切って描くと、曲線の縁のなめらかさが端だけ変わる。

## 画面

- `cur` の中身は書き換えず、新しく作って入れ替える（履歴と共有しているため）。変えたら `commit(作品, 名前)`。動かしている間は `busyDrag = true` と `live(作品)`、終わったら `settle(名前)`。
- 1 単位の表示は、画面の画素の整数倍にそろえる（`grid`）。
- SVG の素材は `cleanSvg` を通したものだけを入れる。許可した要素と属性だけで文字列を組み立てる作りなので、消す方式に変えない。作品を開くときも `Pat.clean(作品, safeBody)` で通す。
- 保存名は `patterna.`（localStorage）と `patterna`（IndexedDB。`works` 作品、`heads` 一覧の見出し）。`../keep.js` で、編集するタブを 1 つにし、版の履歴を残す。

## 公開先

- https://apps.sousuque.com/patterna/ （リポジトリ `sousuque/apps` の `patterna/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。

## ガイド（`guide.html`）

- はじめての人向けの画像付きの手引き。ヘルプのメニューと起動画面から、別のタブで開く。
- 機能・メニュー・画面の文・初めの値を変えたら、本文も合わせ、`node patterna/tools/guide-shots.mjs` で画像を撮り直す。書いてある手順を実際に操作しながら撮るので、手順が通るかの確認にもなる。
- 直したら `node .guide/check.mjs patterna` でリンクと画像を確かめる。
