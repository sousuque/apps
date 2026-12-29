# Vertexia メモ

- 仕様は `18-vertexia.md`。段階ごとに作り、完了の条件を確かめてから次へ進む。
- ビルドなしの ES Modules。**直したら、コミットの前に `node vertexia/tools/stamp.mjs`**（`sw.js` の版と一覧を作り直す）。
- `css/app.css` はガイドの標準 CSS の写しなので変えない。足すものは `css/vertexia.css` に書く。軸の 3 色（`--ax-x` など）だけは足してある。
- CSP をゆるめない。`<script>` を HTML に直接書けないので、`vendor/bvh` は three.js を相対パスで読むように書き換えてある。版を上げたら同じ書き換えをする。
- 保存名は `vertexia.`（localStorage）、`vertexia`（IndexedDB・BroadcastChannel）、`vertexia-`（Cache Storage）。

## しくみ

- `js/core/` は計算だけ。DOM に触れない（Node のテストと Worker でも動かすため）。`doc.js` 作品と変更、`shapes.js` 図形、`geo.js` 形、`tri.js` 三角形に分ける、`io.js` 読み書き、`text.js` 文字、`solid.js` 立体の組み合わせ（段階3）、`mesh.js` 頂点の編集用のデータ（段階2）。
- `js/view.js` 表示と、画面から物を探す処理。`js/tools.js` 画面の上の操作。`js/app.js` つなぎ。`js/worker.js` 読み込みと文字の計算。
- 中はメートル・倍精度・Z が上。単位と上向きの違いは `io.js` だけで直す。
- 作品（`S.doc`）と形は書き換えず、写しを作って入れ替える（履歴と共有しているため）。変更はすべて `commit` か `act` を通す。操作の途中は `preview` で見せ、`S.committed` が確定した作品。
- 時間で変えられる値は `{ v, k }`。読むときは必ず `ev`、変えるときは `setProp` を使う（段階5で動きを足すため）。
- 取っ手・キー・数値のどの操作も `tools.js` の `shift` で計算する。別の計算を足さない。
- 読み込んだ形と文字は、中身のハッシュを名前にして `G`（メモリー）と IndexedDB の `geos` に置く。図形は値から作り直す。

## 気を付けること

- 三角形に分けるのは `geo.js` の `trisOf` だけ。画面・書き出し・計算のどれも同じものを使う。面を扇形に分けると、くぼんだ面や穴がふさがる。体積だけのテストでは見つからないので、面積の合計と裏返りも見る。
- 型付き配列の `map` は、座標の組（配列）を返せない。`Array.from` で直してから使う。
- 回転は X → Y → Z の順（three.js の `ZYX`）の角度で持つ。
- 縦横の比が違う親の中で物を回すと、斜めにゆがむ。`reparent` と `bake` は `Refuse` で断る。使う人に理由を伝えて止めるときは `Refuse` を投げる。
- Manifold に渡すときは、`reserveIDs` で形ごとに番号を付ける。付けないと、違う形の面が混ざる。

## テスト

- `node --test vertexia/tests/calc.test.mjs` と `node vertexia/tests/run.mjs [名前の一部]`。絵は一時フォルダーの `vertexia-test/out` に残るので、見た目を変えたら必ず見る。

## 公開先

- https://apps.sousuque.com/vertexia/ （リポジトリ `sousuque/apps` の `vertexia/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
