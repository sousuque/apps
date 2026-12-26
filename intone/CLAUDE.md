# Intone メモ

- 仕様は `SPEC.md`。〔仮〕の付いた値は、実際のマイクと楽器で試してから直す。できたものと残りは §20。
- **ファイルを直したら、コミットの前に `node intone/tools/version.mjs`**。`sw.js` の版が変わらないと、1 度開いた人には古いまま届く。ファイルを足したら `sw.js` の `FILES` にも足す（`tests/version.test.mjs` が確かめる）。
- ビルドなし。`engine.js`（計算だけ）を、画面・`capture.js`（AudioWorklet）・`pitch.js`（Worker）・テストが共通で読む。`engine.js` に DOM や音の機能を入れない。
- 基準音とメトロノームの音は `sound.js`（AudioWorklet）で作る。拍子の表と計算の部分は、画面とテストからも読む。拍の音を変えたら `tests/sound.test.mjs` で、楽器の音と取り違えないことを確かめる。
- くせ診断とロングトーンの計算は `practice.js`、保存は `store.js`、記録の画面の計算は `records.js`。記録の形は `SPEC.md` の §10.1。形を変えたら、`records.js` の `check`（読み込むときの確かめ）と `VERSION` も見直す。安定度は残さず、表示のたびに計算する。
- 測れない間（隠れた・止めた・基準音・ほかの画面）は `restAll()` で休む。
- 音の機能（AudioContext）は 1 つを測定・基準音・メトロノームで共用する。`audio()` で開き、使わなくなったら `rest()` が閉じる。
- `capture.js` に重い計算を置かない。128 個（約 2.7ms）ごとに終えないと音が途切れる。
- 検出の値（`KEEP`・`SURE`・決めない条件）を変えたら、計算のテストをすべて動かす。教科書どおりの .9 に戻すと、偶数倍音の強い音を 1 オクターブ高く読む。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`index.html` の `<style id="app-css">` はガイドの標準 CSS の写しなので変えず、足すものは次の `<style>` に書く。
- 保存名は `intone.`（localStorage）、`intone`（IndexedDB）、`intone-`（Cache Storage）。Cache Storage もほかのアプリと共通なので、自分の名前のものだけを消す。

## 公開先

- https://apps.sousuque.com/intone/ （リポジトリ `sousuque/apps` の `intone/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
