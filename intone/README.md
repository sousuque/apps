# Intone

公開ページ: https://apps.sousuque.com/intone/

吹いている音の高さとずれを大きく表示する、吹奏楽用のチューナー。楽譜に書いてある音（記譜音）と、実際に鳴る音（実音）を並べて出します。

音は端末の中だけで調べます。どこにも送らず、録音も残しません。

1 度開けば、通信のない所でも使えます。

**実際のマイクと楽器での確認は、これからです。** 検出の値は合成音で決めました。確かめたことと残りは [SPEC.md](SPEC.md) の §5.4・§19・§20 にあります。

## 使い方

1. マイクをつなぎ、「測定を始める」を押す
2. 上の帯のマイクの名前を確かめ、マイクを軽くたたいて、大きさの帯が動くことを確かめる
3. 楽器と基準の高さ（430〜450Hz）を選ぶ
4. 吹く。±5 セント以内に入ると「合っています」と出る

吹かないときに音名が出るなら、マイクの設定の「静かな状態を測る」を、吹かずに押してください。

「検出中」は、音は聞こえているが高さを決められないときに出ます。合奏の中では、まわりの音より自分の音を大きく拾えるように、楽器に付けるマイクを使ってください。

### 和音の中で合わせる

「目標」で、自分が受け持つ音（根音・短3度・長3度・完全5度）を選びます。よく響く高さが 0 になります。目盛りの点線は平均律の位置です。

### 基準音とメトロノーム

下の帯のボタンか、`B` と `Space` で始めます。名前を押すと設定が開きます。

基準音を鳴らしている間は測りません。イヤホンか、楽器に付けたマイクを使うときは「鳴らしながら測る」を入れると、続けて測れます。根音を鳴らしながら、自分は長3度を吹く、といった練習に使えます。

### くせ診断

低い音から半音ずつ吹くと、音ごとのずれを一覧にします。測っている間は、ずれを見せません。見て直すと、くせが出ないためです。結果は「全体のずれ」（管の抜き差しなどで動かせる分の目安）と「音ごとのくせ」に分けて出します。`←` で前の音に戻り、`→` で飛ばします。

### ロングトーン

「始める」のあと、1 つの音を 3 秒以上のばします。音程と音量の揺れを線で描き、安定度（0〜100）を出します。

### 記録

くせ診断とロングトーンの結果は、終わるたびに端末の中へ自動で残します。日付ごとに並べ、楽器を選ぶと変化の線が出ます。「診断を比べる」で、2 回の診断を音ごとに並べられます。

記録は、このブラウザの中にだけあります。「記録を書き出す…」でファイルに残し、別の端末では「記録を読み込む…」で足せます。

## 手元で動かす

マイクは `https://` か `localhost` でしか使えません。リポジトリの直下で次を実行し、http://localhost:8137/intone/ を Chrome で開きます。

```
node intone/tests/serve.mjs
```

Android のスマホで試すときは、USB でつないで次を実行し、スマホの Chrome で同じアドレスを開きます。

```
adb reverse tcp:8137 tcp:8137
```

## 直すとき

ビルドはありません。ファイルを直したら、コミットの前に次を実行します。通信なしで開くためのファイルの版を付け直します。忘れると、使っている人に新しい版が届きません（テストが知らせます）。

```
node intone/tools/version.mjs
```

## テスト

```
node --test intone/tests/engine.test.mjs intone/tests/sound.test.mjs intone/tests/survey.test.mjs intone/tests/long.test.mjs intone/tests/records.test.mjs intone/tests/version.test.mjs intone/tests/sweep.test.mjs intone/tests/noise.test.mjs intone/tests/range-44100.test.mjs intone/tests/range-48000.test.mjs
node --test --test-force-exit --test-concurrency=1 intone/tests/ui.test.mjs intone/tests/ui-mic.test.mjs intone/tests/ui-sound.test.mjs intone/tests/ui-practice.test.mjs intone/tests/ui-records.test.mjs intone/tests/ui-offline.test.mjs intone/tests/ui-layout.test.mjs
```

上は計算（合成音の検出、拍の間隔など）、下は画面のテストです。画面のテストは、ヘッドレスの Chrome に合成音を仮のマイクとして聞かせます。`SHOT=1` を付けると、一時フォルダーの `intone-test` に画面を残します。
