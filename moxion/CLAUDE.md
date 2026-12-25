# Moxion メモ

## 公開先

- https://apps.sousuque.com/moxion/ （リポジトリ `sousuque/apps` の `moxion/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。

## テスト

- `node moxion/tests/run.mjs [名前の一部…]`。ヘッドレスの Chrome を 1 つ動かし、直す前の版（`tests/lib.mjs` の `BASES`）とも比べる。全部で 8 分ほど。
- 絵や音が変わる直し方をしたら `compat` と `mixed`、ほかのアプリとの受け渡しを変えたら `link` を必ず動かす。
- 項目（`{ v, k, x }`）の値は、描くとき・鳴らすときは `ev`、編集するときは `evk` で読む。新しい項目を足したら、`listProps`・`getDef`・`checkProject` にも足す。
