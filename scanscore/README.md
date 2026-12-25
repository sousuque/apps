# ScanScore

スキャンした楽譜の PDF や画像を読み取り、楽譜データ（MusicXML・MXL・MIDI）にするブラウザアプリ。

公開ページ: https://apps.sousuque.com/scanscore/

`index.html` 1 つだけで動きます。読み取りはすべて端末の中で行い、楽譜はどこにも送りません。

## 使い方

1. PDF か画像を起動画面に落とす（「見本で試す」でも動きを見られます）
2. 「原本」「重ねる」「読み取り」を切り替えて見比べる（`Tab`）。「要確認」の付いた小節から直す
3. `Space` で再生して、耳で確かめる
4. 「書き出す」で MusicXML（.musicxml）・MXL（.mxl）・MIDI（.mid・.midi）にする
5. 「ファイル」の「ScoreNoter に送る…」「Melodix に送る…」で、ファイルにせずに続きを作る

直した内容は端末の中（IndexedDB）に自動で保存します。「作品をファイルに保存」で `.scanscore` にも残せます。キーの一覧は `?`。

## ほかのアプリで使う

- [ScoreNoter](https://apps.sousuque.com/scorenoter/): 声部・連符・スラー・くり返し・奏法まで、楽譜の形のまま渡します。歌詞や強弱を付ける、移調する、印刷するときに
- [Melodix](https://apps.sousuque.com/melodix/): パートごとのトラックにして渡します。くり返しは、展開するか 1 回だけかを選べます。音色を変えて鳴らす、伴奏を足すときに

送った先で読み取りの間違いに気付いたら、そのアプリの「ファイル」の「元の楽譜を ScanScore で直す」で元の画像を見ながら直し、「（アプリ）に戻す」を押します。変わったところだけが反映され、送った先で足した歌詞やトラックは残ります。

受け渡しは同じブラウザの中だけで行い、外には送りません。

## 読み取るもの

- 五線・段・大譜表、小節線、くり返し記号、ト音・ヘ音・ハ音記号（途中の変更も）、調号、拍子
- 符頭・棒・旗・けた・付点、休符、和音、声部、3・5・6・7 連符、前打音、臨時記号、タイ、スラー、8va・8vb
- スタッカート・テヌート・アクセント・マルカート・フェルマータ・トリル
- 傾き、ゆるい曲がり、紙の色むら、横向き・逆さまの画像は自動で直す

読み取らないもの: 手書きの楽譜、タブ譜、打楽器の 1 線譜、歌詞・コードネーム・題名などの文字、強弱、1・2 番かっこ（小節の設定で付けられます）、ペダル。

## しくみ

1. 五線を見つけ、1 段ずつまっすぐな帯に直す（`src/10-image.js`）
2. 小さなニューラルネット（約 13 万個の重み）で、記号の位置と、棒・けた・小節線・弧を見つける（`src/20-net.js`。計算は WebAssembly）
3. 記号を音符にまとめる（`src/30-read.js`）
4. 小節の長さと縦の並びに合うように、拍と声部を決める（`src/40-rhythm.js`）

ネットは、自動で作った楽譜の画像だけで学習しています（`tools/train/`）。

## 直すとき

`index.html` は `src/` から作ります。直接書き換えず、`src/` を直してから次を実行します（npm のパッケージは不要です）。

```
node tools/build.mjs
node tests/engine.test.mjs
node tests/run.mjs [名前の一部]
```

`tests/run.mjs` は、ヘッドレスの Chrome を 1 つ使って画面を確かめます。

## ライセンス表示

- 楽譜の記号: Bravura（Copyright © 2015, Steinberg Media Technologies GmbH）の輪郭。SIL Open Font License 1.1（[licenses/Bravura-OFL.txt](licenses/Bravura-OFL.txt)）
- PDF の読み込み: PDF.js（Mozilla Foundation）。Apache License 2.0（[licenses/pdfjs-LICENSE.txt](licenses/pdfjs-LICENSE.txt)）。JBIG2・JPEG 2000 の復号は PDFium と OpenJPEG（[licenses/](licenses/)）
