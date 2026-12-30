# Wavision メモ

- 仕様は `SPEC.md`。元の簡易仕様書は `wavision-spec.md`。
- `index.html` 1 つだけ。ビルドはない。中は 4 つに分かれている。
  - `<style id="app-css">`: スタイルガイドの標準 CSS の写し。変更しない。足すものは次の `<style>` に書く
  - `<script id="engine">`: 音の分析と図形づくり（`WV`）。DOM を使わない。画面・Worker・Node のテストで同じものを動かす
  - `<script id="render">`: 裏で描く Worker の中身（点滅の検査と動画の書き出し）。文のまま Worker に渡すので、中から外の変数を使わない
  - `<script id="main">`: 画面・保存・書き出しの設定
- 保存名は `wavision.`（localStorage）と `wavision`（IndexedDB）。

## 守ること

- 型ごとの関数（`draw.*`）は「図形の一覧」だけを返す。確認表示・動画・PNG・SVG・見本の絵は、すべて同じ一覧から描く。描き方を 2 つ作らない。
- どのこまも、前のこまを描かずに単独で作れるようにする。時間で変わるものは、こまの番号から計算で求める。乱数は `rnd`（作品の番号・生まれたこま・粒の番号から決まる）だけを使う。
- 音より先に動かさない。分析の窓は「こまの終わりで終わる」。窓を中央に置くと、60 こまのとき 1〜2 こま早く動く。
- 音で変えるのは、形と大きさだけ。背景や色の明るさを音で変えない（点滅を避けるため）。
- 見た目の項目を足したら、`newLook`（初めの値）・`RULE`（範囲）・`OWN` か `COMMON`（画面）をそろえる。ファイルから来た値は、必ず `fixLook`・`fixWork` を通す。
- ほかのアプリとの受け渡し（SPEC 10 章）は `../applink.js` を使う。決まりはリポジトリ直下の `CLAUDE.md`。音源の相手の印は `audio.link`、直して戻ってきた音源は `link.key` で見分ける。Melodix の曲の拍（`music`）は、音源と一緒に `S.songs` と `assets` に持ち、`S.w` には入れない。
- AAC は先頭の約 20 ミリ秒の音が消えるので、時刻 0 の前に無音を 2048 標本足して書く（`LEAD`）。外すと、1 音目が欠ける。
- Mediabunny は、`integrity` で確かめてから Worker に渡す（`LIB`）。版を上げるときは、ハッシュも変える。

## テスト

- `node wavision/tests/run.mjs [名前の一部…]`。ヘッドレスの Chrome を 1 つ動かす。`V=1` で通ったものも出す。
- 時間がかかるので、`engine`・`save`・`ui`・`flash`・`ずれ mp4`・`ずれ webm`・`一致` のように分けて動かす。
- 書き出しか分析を変えたら `ずれ` と `一致`、保存を変えたら `save`、受け渡しを変えたら `link` を必ず動かす。`link` は Melodix・Audios・moviedit も開く。
- 5 分の書き出しは `LONG=30 node wavision/tests/run.mjs long`（60 こまは `LONG=60`）。遅い PC では 10 分以上かかる。

## ガイド（`guide.html`）

- 機能・メニュー・画面の文を変えたら、`guide.html` の説明も合わせ、`node wavision/tools/guide-shots.mjs` で画像を撮り直す。決まりは `SPEC.md` の §2.3。

## 公開先

- https://apps.sousuque.com/wavision/ （リポジトリ `sousuque/apps` の `wavision/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
