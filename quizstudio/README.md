# quizstudio

早押しクイズ問題管理

https://apps.sousuque.com/quizstudio/

- いくつもの一覧（大会用、練習用など）をタブで開いておける。CSV は、ファイルごとに新しい一覧で開くか、今の一覧に加えるか、置き換えるかを選ぶ。
- 問題は、選んでほかの一覧に移すかコピーできる。
- タブの「✕」で閉じる。閉じた一覧の問題はブラウザから消えるので、必ず確認を出し、CSV に保存してから閉じることもできるようにしている。最後の 1 つを閉じると、空の「メイン」になる。
- 「quiznote から」は、[quiznote](../quiznote/) から送られた問題の一覧。決まりは [quiznote/SPEC.md](../quiznote/SPEC.md) の §9 にある。

## 保存するところ（localStorage）

| 名前 | 中身 |
|---|---|
| `quizstudio.lists` | 一覧の名前と順番 `{ v: 1, lists: [{ id, name }] }`。なければ「メイン」1 つとみなす |
| `quiz-manager-data-v1` | はじめの一覧（`id` は `main`）の問題。一覧が 1 つだった頃の名前のまま使う |
| `quizstudio.list.(id)` | ほかの一覧の問題 |
| `quizstudio.quiznote` | quiznote から送られた問題。quiznote も書き込む |
| `quizstudio.active` | 最後に見ていた一覧 |
| `quiz-manager-participants-v1` | 参加者と得点 |

- 一覧ごとに別の名前で保存する。1 つを保存しても、ほかの一覧には触れない。
- 見出し（`quizstudio.lists`）から外れた一覧が見つかったら、「復元した一覧」として戻す。
- 問題を作り直すときは `patchQuiz` を使う。決まった項目だけで作り直すと、読み・別解・解説が消える。

## テスト

`node quiznote/tests/browser.mjs send studio lists` と `node --test quiznote/tests/quizstudio.test.mjs`（quiznote のテストと一緒に置いてある）。
