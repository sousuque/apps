# Melodix のテスト

```
node --test melodix/tests/*.test.mjs     # 計算とデータの変換（ブラウザなし）
node melodix/tests/run.mjs [名前の一部]    # ヘッドレスの Chrome で、画面・音・以前の版との比較（tests/ui/）
```

`run.mjs` は Chrome を 1 つだけ起動し、終わると止める。途中で落ちて残ったものは、`--user-data-dir` に `melodix-test` が入っているので見分けられる。
