# Phonara メモ

- 仕様は `16-prompt-phonara.md`。リポジトリ全体の決まりは、直下の `CLAUDE.md` を見る。
- ビルドなし、外部ライブラリなし。`css/app.css` はスタイルガイドの写しなので変えない。

## 直したあとに必ずすること

1. `node phonara/tools/stamp.mjs` … `sw.js` に新しい版を書き込む。**忘れると、一度開いたことのある端末には新しい版が届かない。**
2. `node --test phonara/tests/*.test.mjs` と、直した所の画面のテスト（`ui.mjs` 入力、`look.mjs` 分析、`write.mjs` 書き起こし・録音・保存、`more.mjs` オフライン・スマホ・タブ）

## しくみ

- DOM を使わないもの（Node のテストでも動かす）：`ipa.js` 記号の表と検索、`text.js` 結合文字・X-SAMPA・ピンイン、`dsp.js` 音の計算、`model.js` 層・確かめ・書き出しの形。
- `figure.js` は図。画面と PNG は `CanvasPen`、SVG は `SvgPen` で、同じ手順で描く。片方だけの処理を足さない。
- `state.js` の `D` は書き換えずに `commit()` で入れ替える（履歴と中身を共有しているため）。録音の音は `D` に入れず、IndexedDB の `audio` に置く。
- 音を足すときは `addRecs`。音を先に置いてから一覧に載せる。逆にすると、画面が音を読みに行って見つからない。
- 消した録音の音は、取り消しで戻せるようにすぐには消さず、次に開いたときに片付ける。
- 録音中の音は 1 秒ごとに `live` に書き、途中で閉じたら次に開いたとき `rescue` が録音にする。
- 分析は録音 1 つにつき Worker 2 つ（線と声紋）。設定を変えたら、動いている線の計算は止めてやり直す。

## 守ること

- CSP の `connect-src 'none'` をゆるめない。録音を外へ送らないことを、これで保証している。`style="…"` も CSP で効かないので、`h()` の `css` を使う。
- 文字を画面に入れるときは文字のまま。`innerHTML` は、記号の絵と、`esc()` を通した `SvgPen` の図だけに使う。
- 記号と利用者の文字には `.ipa` か `.tx` を付ける。Google Fonts の書体を使うと、使った字の組が書体を配る所に伝わる。
- 結合文字は `order()` で Unicode の決まった順にそろえる。ç だけは 1 つの文字のまま持つ（IPA の決まり）。
- F0 の候補の重み `VOICED`、短い切れ端の決まり、`floor * t / fs` の対数を変えたら、`dsp`・`noise` のテストを両方動かす。低い雑音は、短い間だけ声に似る。
- 保存名は `phonara.`（localStorage）、`phonara`（IndexedDB・BroadcastChannel）、`phonara:work`（Web Locks）、`phonara-`（Cache Storage）。
