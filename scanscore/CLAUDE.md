# ScanScore メモ

- `index.html` は生成物。`src/` を直して `node tools/build.mjs`。スクリプトは名前の番号順につながる。60 より前（計算）は画面と裏のスレッド（Worker）の両方で動くので、DOM を使わない。
- PDF.js は `../easyeditpdf/vendor/pdfjs` から取り、圧縮して `index.html` に入れる。あちらの版を上げたら、作り直してテストする。
- `src/21-weights.js`（学習した重みと Wasm）は `tools/train/export.py`、`src/60-glyphs.js` は `tools/glyphs.mjs` が作る。直接直さない。
- 見た目は Sousuqué アプリ用スタイルガイドに従う。`src/app-guide.css` はガイドの標準 CSS の写しなので変更せず、足すものは `src/app.css` に書く。
- `src/index.html` の CSP をゆるめない。楽譜を外に送らないための要。
- 保存名は `scanscore.`（localStorage）と `scanscore`（IndexedDB）。

## データの形

- `doc.sys[]`（段）: `pg`（ページ）、`s`（1 間の画素数）、`rows[]`（行ごとの五線の形 `f`・音部記号・調号。その段にない行は `null`）
- `doc.ms[]`（小節）: `sys`、`x0`・`x1`、`ts`・`key`（変わるときだけ）、`clefs`、`bl`（`S` = くり返しの始まり）・`br`（`E`・`dbl`・`final`）、`ev[]`
- `ev`（音符・休符）: `row`、`x`（ページの画素）、`d`（音価）、`dots`、`h[]`（符頭。`p` は下の線を 0 とした半間ごとの高さ、`a` は臨時記号、`t` は次の音へのタイ）、`sd`（棒の向き）、`bm`（けたの組）
- `on`（拍の位置）・`v`（声部）・`tu`（連符）は `solveOne` が決める。長さを直したら必ず解き直す。利用者が決めた長さは `fix`、声部は `vd`、連符は `tuFix`。`fix` のある小節では、長さを勝手に直さない。
- 高さ（`step`・`midi`）は `resolve(doc)` が、音部記号・調号・臨時記号・タイから毎回求める。

## 学習

- 流れ: `gen.mjs`（ランダムな MEI）→ Verovio で SVG → `strips.mjs`（帯の画像と正解）→ `train.py`（PyTorch、CPU で 1〜2 時間）→ `export.py`。
- Verovio（npm の `verovio`）はリポジトリに入れない。`node mkdata.mjs (verovio の dist) (名前) (種) (帯の数) [1=記号を多めに]` でデータを作り、`python train.py 分 出力.pt 初めの重み.pt 学習率 データ名,…` で学習する。どちらも `work/` のあるフォルダーで動かす。続きから学習するときは `tools/train/base.pt`（今の重みの元）を使い、書き出したら `base.pt` も入れ替える。
- 読み取りを変えたら `node tools/train/eval.mjs (verovio の dist) 8000 4` で精度を比べる（2026-12-26 の時点で、音の高さ 98.7%・拍 97.0%）。でたらめな曲なので、実際の楽譜より難しい。
- 記号の種類（`CLS`）の並びは `strips.mjs` と `src/20-net.js` で同じにする。ネットの形を変えたら `net.py`・`export.py`・`runNet` の 3 つを合わせる。

## 公開先

- https://apps.sousuque.com/scanscore/ （リポジトリ `sousuque/apps` の `scanscore/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
