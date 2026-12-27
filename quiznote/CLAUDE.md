# quiznote メモ

- 仕様は `SPEC.md`。動きを変えたら、ここも直す。リポジトリ全体の決まりは、直下の `CLAUDE.md` を見る。
- 見た目は quizstudio にそろえている（`SPEC.md` の §2.4）。`css/quiznote.css` の値は `../quizstudio/index.html` の `.qm-*` から写したもの。どちらかを変えたら、もう一方も合わせる。Sousuqué アプリ用スタイルガイドには従わない。
- `js/core.js` は計算だけ（画面にも保存にも触れない）、`js/store.js` は保存、`js/app.js` は画面。

## 直したあとに必ずすること

1. `node quiznote/tools/stamp.mjs` … `sw.js` に新しい版を書き込む。**忘れると、一度開いたことのある端末には新しい版が届かない。** ファイルを足したら、`tools/stamp.mjs` の `FILES` にも足す。
2. `node --test quiznote/tests/*.test.mjs` … 計算、CSV を quizstudio の実物で読めるか、`sw.js` の版
3. `node quiznote/tests/browser.mjs` … 画面。`browser.mjs edit buzz` のように組の名前を渡すと、その組だけを動かす。Chrome の動かし方は `moviedit/tests/lib.mjs` のものを使う

## 守ること

- 問題（`db` の中身）は書き換えずに、`change()` で新しいものに替える。比べるための値を、問題そのものに結び付けて覚えている（`core.js` の `keys`）ため、直接書き換えると検索と重複が古いままになる。
- 入力のたびに `localStorage` の `quiznote.pending.(id)` に書いてから IndexedDB に書く。閉じた瞬間の文字を失わないための順番なので、入れ替えない。
- 同期は、直下の `quizsync.js` と `SYNC.md`。`quizsync.js` か `app.js` の「同期」を直したら、`tests/sync.mjs` でも確かめる。`quizsync.js` は quizstudio も使うので、`tests/studiosync.mjs` も動かす（同時には動かさない）。
- CSP で、外への通信と `eval`・インラインのスクリプトを止めている。HTML の中に `style=` や `onclick=` を書いても動かない。
- quizstudio へは、置き場 `quizstudio.quiznote`（localStorage）に入れて渡す（`SPEC.md` の §9）。quizstudio のほかの一覧（`quiz-manager-data-v1`、`quizstudio.list.(id)`）には書き込まない。`core.js` の `toStudio` か quizstudio の `readBox` を変えたら、もう一方も合わせ、`browser.mjs send studio lists` で確かめる。
