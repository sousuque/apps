# Folia

写真を選んで見開きに並べ、印刷できる写真集に仕上げるブラウザ用アプリ。写真はブラウザの中だけで処理し、どこにも送りません。

1. **選別**：写真（JPEG・PNG・WebP）を読み込み、P（採用）・U（保留）・X（不採用）で分ける
2. **全体**：「自動で並べる」で最初の並びを作り、ドラッグで順番を入れ替える
3. **編集**：10 種類のひな形、切り抜き、題名・説明・奥付（縦書きと横書き）
4. **書き出し**：印刷用 PDF（塗り足し 3 mm・トンボ）、画面で見る PDF、ページごとの画像。書き出す前に、解像度や裁断位置などを調べて知らせる

- 本は自動でこの端末に残る。写真を含めた 1 つのファイル（`.folia`）として、別の端末へ移せる
- パソコンの Chrome・Edge を基準とし、スマホでは選別と閲覧だけに対応する
- 仕様は [SPEC.md](SPEC.md)、開発の決まりは [CLAUDE.md](CLAUDE.md)

## 手元で開く・テスト

npm のパッケージは不要です。

```
node folia/tools/serve.mjs          # http://localhost:5186/folia/
node folia/tests/run.mjs            # すべて（heavy は 2〜5 分かかる）
node folia/tests/run.mjs app link   # 名前の一部で選ぶ
```

書体（`vendor/fonts/`）は SIL Open Font License 1.1、fontkit は MIT License。
