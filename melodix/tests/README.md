# Melodix のテスト

```
node --test melodix/tests/*.test.mjs     # 計算とデータの変換（ブラウザなし）
node melodix/tests/run.mjs [名前の一部]    # ヘッドレスの Chrome で、画面・音・以前の版との比較（tests/ui/）
```

`run.mjs` は Chrome を 1 つだけ起動し、終わると止める。途中で落ちて残ったものは、`--user-data-dir` に `melodix-test` が入っているので見分けられる。

- `ui/compat.mjs`: 第 6 回の前の版（`lib.mjs` の `BASES`）と同じ音になるか
- `ui/same.mjs`: 同じ作品を何度書き出しても、1 標本も違わないか（決まりは SPEC.md の 10.2.1）
- `ui/load.mjs`: 前の版との負荷の比較。名前を付けて頼んだときだけ動く（`node melodix/tests/run.mjs load`）
- `browser.js`: 開いている画面の中で直接動かす確認。先頭の説明を見る（`ui/basic.mjs` からも動かす）

ガイドの画像は `node melodix/tools/guide-shots.mjs` で撮り直す。
