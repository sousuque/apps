# EasyEdit PDF メモ

- 仕様は `SPEC.md`。機能や動きを変えたら、いっしょに直す。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`css/app.css` はガイドの標準 CSS の写しなので変更せず、足すものは `css/editor.css` に書く。
- ビルドなしの ES Modules。ライブラリは `vendor/` に同梱し、CDN を使わない（書類を開く画面で第三者のコードを動かさないため）。
- `index.html` の CSP をゆるめない。外部への通信を止めている要。
- ページに置くものの描画は `js/prims.js` の 1 か所で作り、画面（SVG）と書き出し（PDF）の両方が読む。片方だけ直さない。
- 座標は「回転前のページの左上が原点、pt、下向きが正」。変換は `js/geom.js`。
- Scandia（写真から PDF）は `js/scandia/` に分け、`js/app.js` から使うときだけ `import()` する。画素の計算は `core.js` だけに書き、Web Worker で動かす。
- PrintFit PDF との受け渡しは `js/link.js`。決まりはリポジトリ直下の `CLAUDE.md` の「アプリどうしの受け渡し」。片方を変えたら、もう片方と `npm test -- PDF` も確かめる（PrintFit PDF が CDN を読むので、ネットワークが要る）。
- 変更したら `npm test`。`npm test -- 注釈` のように名前の一部で絞れる。

## 公開先

- https://apps.sousuque.com/easyeditpdf/ （リポジトリ `sousuque/apps` の `easyeditpdf/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
