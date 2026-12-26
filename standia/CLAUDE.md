# Standia メモ

- 仕様は `SPEC.md`（元は `12-standia.md`）。動きを変えたら、いっしょに直す。
- ビルドなしの ES Modules。**ファイルを直したら、コミットの前に `node standia/tools/stamp.mjs`**（`sw.js` の版とファイルの一覧を作り直す。`tests/calc.test.mjs` が確かめる）。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`css/app.css` は標準 CSS の写しなので変えず、足すものは `css/standia.css` に書く。
- `index.html` の CSP をゆるめない。楽譜を外に送らないための要。

## 守ること

- **譜めくりは `js/turn.js` の `Turner` だけを通す**。押す・なぞる・キー・ホイール・移動の印のどれも `turner.request()` を呼ぶ。ペダルを足すときも同じ。ほかの所で `S.at` を進めない。
- **位置は、切り取る前のページに対する割合**で持つ。太さと大きさは、ページの幅に対する割合。画面の置き場所は `js/layout.js` の `place()`、逆の変換は `toPage()` の 1 か所。
- 書き込みの形は `js/ink.js` の `shapes()` と `js/symbols.js` で作り、画面と PDF（`js/pdfout.js`）の両方が読む。片方だけ直さない。
- 元の楽譜（`files`）は書き換えない。キーは中身の SHA-256 で、曲どうしで共有する。
- `model`・`layout`・`turn`・`symbols` は計算だけ。画面にも保存にも触れない（テストから直接読む）。
- 本番モード中に開くものを増やさない。`S.live` のときに操作の欄・書き込み・拡大を許さない。
- 指で押した直後に窓を開く所では、同じ指の `click` が窓に届かないようにする（`view.js` の `touchend`、`ui.js` の `ask`）。
- 控えの形を変えたら、`model.js` の `clean…` と `VERSION` も見直す。前の版の控えを読めるようにしておく。
- 保存名は `standia.`（localStorage）、`standia`（IndexedDB・BroadcastChannel）、`standia-`（Cache Storage）。

## 確かめ方

- `node --test standia/tests/calc.test.mjs` と `node standia/tests/run.mjs [名前の一部]`。メモリーの少ない PC では `J=1`。
- 絵は一時フォルダーの `standia-test/out` に残る。

## 公開先

- https://apps.sousuque.com/standia/ （リポジトリ `sousuque/apps` の `standia/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
