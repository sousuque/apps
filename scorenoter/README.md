# ScoreNoter

ブラウザだけで動く楽譜作成アプリ。五線譜を入力し、音で確かめ、PDF・PNG・SVG・MIDI・MusicXML に書き出せます。

公開ページ: https://apps.sousuque.com/scorenoter/

## 使い方

公開ページか、手元の `index.html` をブラウザで開くだけで動きます。楽譜はブラウザの中（IndexedDB）に自動で保存され、端末の外には送りません。

1. 「新しい楽譜」で楽器・調・拍子を選ぶ（「見本を開く」で試せます）
2. `N` で入力を始め、`1`〜`6` で音価（全〜32 分）、`A`〜`G` で音を置く。譜面のクリックでも置けます
3. `Space` で再生、`Ctrl+Shift+S` で書き出し。キーの一覧は `?`

キーの割り当ては Flat.io 式（初期値）と Sibelius 式から選べます（ヘルプ > キーの割り当て）。

はじめて使う人は、[はじめての楽譜作り](https://apps.sousuque.com/scorenoter/guide.html)（起動画面か、ヘルプ > はじめてのガイド）を見てください。

## できること

- 五線譜・大譜表、和音、2 声部、付点、2〜7 連符、タイ、スラー、臨時記号
- 調号・拍子・テンポ（曲中で変更可）、反復とかっこ、D.C.／D.S.、強弱、奏法、コードネーム、歌詞 3 番まで
- 前打音、8va・8vb・15ma、ペダル、rit.・accel.、運指
- 約 40 種の楽器、移調楽器、総譜とパート譜（続く休みは長休符にまとめる）、ドラム譜、ギターとベースの TAB 譜
- 再生（追従するカーソル、くり返し、メトロノーム、ミュート・ソロ・音量、速さ）
- 読み込み: `.scorenoter`・MusicXML（`.mxl` も）・MIDI
- [Melodix](https://apps.sousuque.com/melodix/) との行き来: 楽譜を Melodix の音色で鳴らして音声に書き出す。Melodix で打ち込んだ曲を、途中のテンポと拍子も含めて楽譜にする
- 楽譜動画と歌詞動画: 今の音の位置に線が動く譜面と、歌う時刻に出る歌詞を、[Moxion](https://apps.sousuque.com/moxion/)（レイヤーのまま）か [moviedit](https://apps.sousuque.com/moviedit/)（動画）に送る
- 書き出し: PDF・PNG・SVG・WAV・MP3・MIDI・MusicXML

演奏をそのまま楽譜にするリアルタイム入力は、まだありません。範囲と決めごとは [SPEC.md](SPEC.md) にあります。

## 直すとき

`index.html` は `src/` から作ります。直接書き換えず、`src/` を直してから次を実行します（npm のパッケージは不要です）。

```
node tools/build.mjs
node --test tests/*.test.mjs
```

`guide.html` と `guide-img/` は、使い方のガイドです。こちらは生成物ではないので、直接直します。操作やキー、画面を変えたときは、ガイドも合わせて直してください。

## ライセンス表示

楽譜の記号は Bravura（Copyright © 2015, Steinberg Media Technologies GmbH）の輪郭を使っています。SIL Open Font License 1.1（[licenses/Bravura-OFL.txt](licenses/Bravura-OFL.txt)）。
