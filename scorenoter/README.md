# ScoreNoter

ブラウザだけで動く楽譜作成アプリ。五線譜を入力し、音で確かめ、PDF・PNG・SVG・MIDI・MusicXML に書き出せます。

公開ページ: https://apps.sousuque.com/scorenoter/

## 使い方

公開ページか、手元の `index.html` をブラウザで開くだけで動きます。楽譜はブラウザの中（IndexedDB）に自動で保存され、端末の外には送りません。

1. 「新しい楽譜」で楽器・調・拍子を選ぶ（「見本を開く」で試せます）
2. 青い休符がカーソルです。`1`〜`7` で音価（全〜64 分）を選び、`A`〜`G` で音を置くと次へ進みます。カーソルの列の五線をクリックしても置けます
3. `Space` で再生、`Ctrl+Shift+S` で書き出し。キーの一覧は `?`

入力のしかたとキーは Flat.io 式（初期値）と Sibelius 式から選べます（ヘルプ > キーの割り当て）。

はじめて使う人は、[はじめての楽譜作り](https://apps.sousuque.com/scorenoter/guide.html)（起動画面か、ヘルプ > はじめてのガイド）を見てください。

## できること

- 五線譜・大譜表、和音、4 声部、付点、2〜9 連符（入れ子も）、段をまたぐ連桁、タイ、スラー、臨時記号
- 調号・拍子・テンポ（曲中で変更可。テンポは小節の途中でも、小数でも）、反復とかっこ、D.C.／D.S.、強弱、奏法、コードネーム、歌詞 3 番まで
- 前打音、トレモロ、グリッサンド、8va・8vb・15ma、ペダル、rit.・accel.、運指
- ローマ数字の和音記号、数字付き低音
- 約 40 種の楽器、移調楽器、総譜とパート譜（続く休みは長休符にまとめる）、ドラム譜
- ギター・ベース・ウクレレの TAB 譜（五線と一緒か、TAB だけ）、変則チューニングとカポ、チョーキング・ハンマリング・スライドなどの奏法
- 位置の手直し（`Alt` を押しながら引く）、休みの段を隠す
- 本物の楽器を録音した音源での再生（追従するカーソル、くり返し、メトロノーム、ミュート・ソロ・音量・左右、速さ、移調して再生）
- Flat.io と同じ入力（メロディ・和音・挿入の 3 つの編集モード、画面の鍵盤）
- MIDI キーボードの演奏を、そのまま譜面にするリアルタイム入力
- 読み込み: `.scnt`・MusicXML（`.mxl` も）・MIDI
- [Melodix](https://apps.sousuque.com/melodix/) との行き来: 楽譜を Melodix の音色で鳴らして音声に書き出す。Melodix で打ち込んだ曲を、途中のテンポと拍子も含めて楽譜にする
- [ScanScore](https://apps.sousuque.com/scanscore/) で読み取った紙の楽譜を受け取る。読み取りの間違いは、元の画像を見ながら直して戻せる
- 楽譜動画と歌詞動画: 今の音の位置に線が動く譜面と、歌う時刻に出る歌詞を、[Moxion](https://apps.sousuque.com/moxion/)（レイヤーのまま）か [moviedit](https://apps.sousuque.com/moviedit/)（動画）に送る
- 書き出し: PDF・PNG・SVG・WAV・MP3（ステレオ）・MIDI・MusicXML

範囲と決めごとは [SPEC.md](SPEC.md) にあります。

## 直すとき

`index.html` は `src/` から作ります。直接書き換えず、`src/` を直してから次を実行します（npm のパッケージは不要です）。

```
node tools/build.mjs
node --test tests/*.test.mjs
```

画面のテストは `node tests/run.mjs [名前の一部]` で動かします（ヘッドレスの Chrome を 1 つ使います）。

`sounds/` は、楽器の音源です。作り直すときだけ `tools/make-sounds.mjs` を使います（素材の入手先は、そのファイルの頭）。

`guide.html` と `guide-img/` は、使い方のガイドです。こちらは生成物ではないので、直接直します。操作やキー、画面を変えたときは、ガイドも合わせて直してください。

## ライセンス表示

楽譜の記号は Bravura（Copyright © 2015, Steinberg Media Technologies GmbH）の輪郭を使っています。SIL Open Font License 1.1（[licenses/Bravura-OFL.txt](licenses/Bravura-OFL.txt)）。

楽器の音は、Salamander Grand Piano V3（Alexander Holm、CC BY 3.0）と MuseScore_General（S. Christian Collins、Frank Wen、Michael Cowgill ほか、MIT License）から作りました（[sounds/LICENSE.md](sounds/LICENSE.md)）。
