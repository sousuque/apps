# Folia メモ

- 仕様は `SPEC.md`（元は `06-folia.md`）。仕様を変えたら `SPEC.md` も直す。
- ビルド工程なし。`index.html` と `js/`・`css/`・`vendor/` をそのまま配る。手元では、リポジトリの直下を http で配って開く（`node folia/tools/serve.mjs`）。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`css/app.css` はガイドの標準 CSS の写しなので変更せず、足すものは `css/folia.css` に書く。
- `index.html` の CSP をゆるめない。写真を外に送らないための要。

## 守ること

- **位置の計算は 1 か所**: `js/geom.js`（枠と写真）・`js/type.js`（字）・`js/draw.js`（並び）。画面と PDF は同じ並び（`layoutPage` の `ops`）を読む。どちらかだけで位置を直さない。
- `geom`・`type`・`draw`・`auto`・`check`・`pdf`・`zip`・`meta`・`model` は、画面・Worker・テストの共通。DOM に触れない。
- 写真の元のファイルは変えない。`books` には設定だけを入れ、写真は `blobs`（キーは SHA-256）に置いて、本どうしで共有する。
- 書き出しは写真を 1 枚ずつ復号する。`export.worker.js` で 2 枚以上を同時に開かない（テストが確かめる）。
- 書体は、埋め込みの許可（`fsType`）を確かめたものだけを使う。`vendor/fontkit/fontkit.mjs` は `easyeditpdf` のものに `export` の 1 行を足した写し。
- `fonts` の `next` が付いた書体は、送り直された前のもの。一覧には出さないが、使っている本があるので消さない。
- 保存名は `folia.`（localStorage）と `folia`（IndexedDB）。

## 確かめ方

- `node folia/tests/run.mjs [名前の一部]`（手元の Chrome を使う。追加のパッケージはいらない）。重い順に 2 つずつ並べて動かす。
- `node folia/tests/look.mjs [出力フォルダ]` で、主な画面の絵を撮る。

## 公開先

- https://apps.sousuque.com/folia/ （リポジトリ `sousuque/apps` の `folia/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。

## ガイド（`guide.html`）

- はじめての人向けの画像付きの手引き。ヘルプのメニューと起動画面から、別のタブで開く。
- 機能・メニュー・画面の文・初めの値を変えたら、本文も合わせ、`node folia/tools/guide-shots.mjs` で画像を撮り直す。書いてある手順を実際に操作しながら撮るので、手順が通るかの確認にもなる。
- 直したら `node .guide/check.mjs folia` でリンクと画像を確かめる。
