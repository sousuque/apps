# Standia

公開ページ: https://apps.sousuque.com/standia/

PDF の楽譜を表示し、演奏しながらめくれる電子譜面台。楽譜も書き込みも端末の中だけに保存し、どこにも送りません。1 度開けば、通信のない所でも使えます。

- **本棚**：PDF と画像を読み込み、曲名・作曲者・パート・札を付ける。演奏会ごとの曲順を作る
- **譜面**：1ページ・見開き・上下に分ける表示、余白の自動切り取り、拡大、半分だけ先にめくる表示、白・生成り・白黒反転
- **書き込み**：ペン、マーカー、消しゴム、文字、記号、移動の印（D.C.・D.S.・Coda など）。層に分けて見せたり隠したりする
- **本番モード**：全画面で、書き込みや設定が開かない。終わるときは長押し
- **書き出し**：書き込みを入れた PDF、ほかの端末へ渡すファイル（`.standia`）、全体の控え

仕様は [SPEC.md](SPEC.md)、開発の決まりは [CLAUDE.md](CLAUDE.md)。

## 手元で動かす・テスト

npm のパッケージは不要です。画面のテストは手元の Chrome を使います。

```
node standia/tools/serve.mjs                 # http://localhost:5190/standia/
node --test standia/tests/calc.test.mjs      # 計算
node standia/tests/run.mjs                   # 画面（すべて。6 分ほど。速さの測定は 1 つずつ動かす）
node standia/tests/run.mjs ink.mjs 本番      # 名前の一部で選ぶ
```

Android の端末で試すときは、USB でつないで `adb reverse tcp:5190 tcp:5190` を実行し、端末の Chrome で同じアドレスを開きます。

## 直したあと

`node standia/tools/stamp.mjs` を動かします。忘れると、1 度開いた端末に新しい版が届きません。

同梱しているもの：pdf.js（Apache-2.0）、@cantoo/pdf-lib（MIT）、Bravura の輪郭の一部（OFL-1.1、`licenses/`）
