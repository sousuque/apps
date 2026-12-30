# Glyphia メモ

- 決まりは `SPEC.md`（詳細仕様書）にある。変えたら、仕様書も直す。
- `index.html` は生成物。`src/` を直して `node tools/build.mjs`。スクリプトは名前の番号順につながる。60 より前（計算）は DOM を使わない（Node のテストと、のちの Worker で動かすため）。計算と画面は別の `<script>` だが、一番外の名前は共有するので、同じ名前を使わない。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`src/app-guide.css` はガイドの標準 CSS の写しなので変更せず、足すものは `src/app.css` に書く。
- `src/index.html` の CSP をゆるめない。文字を外に送らないための要。`../keep.js` も、そのために `tools/build.mjs` で組み込む。`keep.js` を直したら、ここも作り直す。
- 保存名は `glyphia.`（localStorage）と `glyphia`（IndexedDB）。

## データの形

- 字は `doc.glyphs['3042']`（文字コードの 16 進）= `{ c: 輪郭, src, m, flag, ok }`。**中身を書き換えず、新しいものに置きかえる**。外枠・命令・状態を、形ごとに WeakMap で覚えているため。
- 輪郭 `c` は、書いた枠の座標のまま持つ。左右の余白は `m` にだけ入れ、`metrics()` が書き出しと画面の両方のずらし（`dx`）と字幅（`adv`）を決める。英数字の `m` は `{ l, r }`、ほかは `{ w, x }`。
- `src.ops` は書いた線と消した線。`src.base` は、線を書き足す前からあった輪郭。形はいつも `inkShape(ops, base)` で作り直せる。
- `src.im` は取り込んだときの元の画像。`traceCrop(await cropOf(im), 文字コード, im)` で形を作り直せる。画像は IndexedDB の `imgs` に、中身のハッシュの名前で置く。使っている画像を数えるのは `imgsOf`（取り消しの履歴と `keep.js` の `refs` も見る）。画像を増やすときは、ここに足さないと消える。
- 変更はすべて `commit(名前, 変更)` を通す。例外は `sheets`（印刷した用紙の記録）で、取り消しても消えないように直接書く。取り消し・保存・描き直しをまとめて行う。

## 用紙と取り込み

- 用紙の寸法は `20-sheet.js` だけにある。PDF・画面の見本・写真の読み取りは、すべてここから作る。**印刷済みの用紙が読めなくなるので、寸法・組の字の並び・識別コードは変えない**。変えるときは `CODE.ver` を上げ、古い版も読めるようにする。
- 写真 → `scanSheet`（四隅・向き・番号・曲がり）→ `cutCells`（影を消して 1 字ずつ）→ `traceCrop`（輪郭）。裏のスレッドで動かすので、`50-jobs.js` に渡すものは写しの取れるものだけにする（関数は渡せない）。
- 読み取りを変えたら `node --test tests/scan?.test.mjs`（合成した写真 200 枚。1〜3 分）と `node tests/run.mjs d-import` を動かす。

## 気を付けること

- 試し書きと書き出しは、同じ `fontInput` → `makeOTF` を使う。字幅が必ず合うのはこのため。片方だけの処理を足さない。
- カーニングは、文字種の切り替わる所ではブラウザで効かない（`kernWorks`。Chrome での実測に合わせてある）。
- `12-geom.js` の当てはめと合成は、atelia の `fitCubic`・`fitPolyline`・`boolPieces`・`boolLoops` を写したもの。
- 画面のテストの土台は `../scanscore/tests/lib.mjs` を使う。
