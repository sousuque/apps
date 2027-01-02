# quizstudio

早押しクイズ問題管理

https://apps.sousuque.com/quizstudio/

- いくつもの一覧（大会用、練習用など）をタブで開いておける。CSV は、ファイルごとに新しい一覧で開くか、今の一覧に加えるか、置き換えるかを選ぶ。
- 「CSVの型」で、見出しと記入例だけの CSV をダウンロードできる。列は「保存」と同じ（`CSV_HEADER`）。
- 問題は、選んでほかの一覧に移すかコピーできる。
- タブの「✕」で閉じる。閉じた一覧の問題はブラウザから消えるので、必ず確認を出し、CSV に保存してから閉じることもできるようにしている。最後の 1 つを閉じると、空の「メイン」になる。同期しているときは、「この端末でだけ閉じる」（問題は残り、「＋ 新しい一覧」からまた開ける）と「すべての端末から消す」を選ぶ。
- 「quiznote から」は、[quiznote](../quiznote/) から送られた問題の一覧。決まりは [quiznote/SPEC.md](../quiznote/SPEC.md) の §9 にある。
- 「同期」で Google にログインすると、一覧と問題がほかの端末とそろう。入れなければ、外への通信は書体だけ。決まりは [quiznote/SYNC.md](../quiznote/SYNC.md) の §10 にある。

## 保存するところ（localStorage）

| 名前 | 中身 |
|---|---|
| `quizstudio.lists` | 一覧の名前と順番 `{ v: 1, lists: [{ id, name }] }`。なければ「メイン」1 つとみなす |
| `quiz-manager-data-v1` | はじめの一覧（`id` は `main`）の問題。一覧が 1 つだった頃の名前のまま使う |
| `quizstudio.list.(id)` | ほかの一覧の問題 |
| `quizstudio.quiznote` | quiznote から送られた問題。quiznote も書き込む |
| `quizstudio.active` | 最後に見ていた一覧 |
| `quiz-manager-participants-v1` | 参加者と得点。同期しない |
| `quizstudio.sync`、`.changed`、`.removed`、`.hidden` | 同期を入れたときだけ使う（SYNC.md の §10.4） |

- 一覧ごとに別の名前で保存する。1 つを保存しても、ほかの一覧には触れない。
- 見出し（`quizstudio.lists`）から外れた一覧が見つかったら、「復元した一覧」として戻す。
- 問題を作り直すときは `patchQuiz` を使う。決まった項目だけで作り直すと、読み・別解・解説が消える。
- 一覧と問題を変えるときは、必ず `writeQuizzes` と `writeIndex` を通す。ここで前の中身と比べて、同期のための「直した時刻」と「消した控え」を残している。同期が受け取ったものだけは、控えを残さない `storeQuizzes` と `storeIndex` で書く。

## テスト

`node quiznote/tests/browser.mjs send studio lists` と `node --test quiznote/tests/quizstudio.test.mjs`（quiznote のテストと一緒に置いてある）。

保存と同期を直したら、`node --test quiznote/tests/studiosync.test.mjs`（合わせ方の計算）と `RULES=(sousuque.com の firestore.rules) node quiznote/tests/studiosync.mjs`（手元の試し用 Firebase と Chrome 2 つ。10 分ほど）でも確かめる。後ろに `clash using` のように組の名前を付けると、その組だけを動かす。
