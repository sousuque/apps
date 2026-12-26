# Palettia メモ

- `index.html` 1 つを直接直す（ビルドなし、外部ライブラリなし）。中は、ガイドの CSS（`<style id="app-css">`。写しなので変えない）→ Palettia だけの CSS → 画面 → `<script id="engine">`（色の計算）→ 画面の動き、の順。
- `<script id="engine">` は、画面・Worker・Node のテストで同じものを使う。DOM に触れない。
- CSP をゆるめない（`connect-src 'none'`）。写真を外に送らないための要。`fetch` は使えないので、data URL は `atob` で戻す。
- 保存名は `palettia.`（localStorage）と `palettia`（IndexedDB。`palettes` と、1 件だけの `draft`）。

## 色の取り出し

- 細かい色の表 `base`（`[HEX, 画素数]`、最大 32）ができたら、あとの計算は必ずこの表だけから行う。丸める前の値と混ぜると、まとめる組が変わり、保存した配色を開き直したときに結果がずれる。
- 保存した配色の `colors` は、計算を直しても変えない。色数を変えたときだけ計算し直す。今の計算と合わないときは、`Pal.match` で `base` を近い色に割り当てる。
- 数（まとめる隔たり 0.06、鮮やかさの効かせ方など）を変えたら、確認用の絵だけでなく、実際の写真でも前後を見比べる。

## 画面

- `cur` の中の配列は書き換えず、新しく作って入れ替える（履歴と中身を共有しているため）。変えたら `commit(名前)`。
- `cur.ent`（`id`・`saved`）は、同じ配色の履歴どうしで共有する。保存したあとに取り消しても、保存前には戻らない。
- 名前は読み込んだファイルから来ることがある。HTML に入れるときは `el()` の子として渡すか、`esc()` を通す。

## 公開先

- https://apps.sousuque.com/palettia/ （リポジトリ `sousuque/apps` の `palettia/`）
- 作業の決まりは、リポジトリ直下の `CLAUDE.md` を見る。
