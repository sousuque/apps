# Apps メモ

ブラウザで動くアプリをまとめたリポジトリ。アプリごとに 1 フォルダで、`index.html`（直下）は一覧ページ。

## 公開先

- https://apps.sousuque.com （GitHub Pages、`main` ブランチの直下を公開。リポジトリは `sousuque/apps`）
- 各アプリは https://apps.sousuque.com/(フォルダ名)/ で開く。
- DNS は Cloudflare の CNAME `apps` → `sousuque.github.io`（プロキシはオフ）

## 守ること

- `CNAME` と `.nojekyll` を消したり書き換えたりしない。`CNAME` を消すと apps.sousuque.com で開けなくなる。
- フォルダ名は小文字にする。GitHub Pages は大文字と小文字を区別する。
- アプリの中のリンクや読み込みは相対パスで書く。`/` から始めると、ほかのアプリや一覧ページの場所を指してしまう。
- 全アプリが同じドメインなので、ブラウザの保存領域（localStorage・IndexedDB・OPFS）を共有する。保存名にはアプリ名を付け、`localStorage.clear()` は使わない。
- アプリを足したら、`index.html` の一覧にも足す。
- 一覧ページは検索結果に出さないので、`<meta name="robots" content="noindex, nofollow">` を消さない。
- 作業を始める前に `git pull` で最新を取り込む。force push で上書きはしない。

## アプリどうしの受け渡し（`applink.js`）

Moxion・Melodix・atelia・Imagedit・ScoreNoter で作ったものを moviedit の素材ビンに送り、あとから元のアプリで直して戻せる。Melodix の曲は Moxion にも送れる。atelia のアートボードと、ScoreNoter の譜面・歌詞は、レイヤーに分けて Moxion に送れる。ScoreNoter の楽譜と Melodix の曲は、パートごとの音符のまま互いに送れる。ScanScore で読み取った楽譜は、ScoreNoter と Melodix に送れる。atelia の写真は Imagedit で直して戻せ、Imagedit の写真は atelia に送れる。Folia の写真も Imagedit で直して戻せ、Folia で作った印刷用の PDF は PrintFit PDF に送れる。EasyEdit PDF の作品も PrintFit PDF に送れ、PrintFit PDF の PDF は EasyEdit PDF で直して戻せる。Imagedit で作った色は、moviedit と Moxion の映像にもかけられる。Palettia で写真から取り出した配色は、atelia のブランドカラーに送れる。Glyphia で作ったフォントは、atelia と Folia に送れる。Melodix の曲と Audios の音声は Wavision の音源にでき、Wavision の映像は moviedit に送れる。moviedit の映像を Melodix に渡して、見ながら曲を作ることもできる。しくみは直下の `applink.js` 1 つにまとめ、各アプリは `<script src="../applink.js"></script>` で読み込む。

- ScanScore と Glyphia は、CSP をゆるめないために、`applink.js` を `index.html` に組み込んで使う。`applink.js` を直したら `node scanscore/tools/build.mjs` と `node glyphia/tools/build.mjs` で作り直す。
- `applink.js` を消したり動かしたりしない。ただし、読み込めなくても各アプリが単独で動く形を保つ（`window.AppLink?.ok` を見て、なければメニューも出さない）。
- 渡すものは IndexedDB `apps-link` の `items` に置き、BroadcastChannel `apps-link` で開いているタブに知らせる。受け取ったら消す。受け取られないものは 30 日で消える。
- 開いているタブは Web Locks の `apps-link:tab:(アプリ):(タブ)` で数える。返事を待つ時間で決め打ちしない（裏のタブは返事に 1 秒近くかかることがある）。

| kind | 向き | 中身 |
|---|---|---|
| `media` | 送る側 → moviedit・Moxion・Melodix・ScoreNoter・atelia・Wavision（`to`） | 新しい素材。`file` と `from: { app, doc, docName, sub, opts }`。曲には `music` も付く |
| `palette` | Palettia → atelia | 配色。`palette: { name, colors: ['#rrggbb'…] }` と `from`。使う前に `AppLink.palette()` で形を確かめる |
| `font` | Glyphia → atelia・Folia | フォント。`font: { name, file }`（`name` は一覧に出す名前、`file` は OTF）と `from`。使う前に `AppLink.font()` で形を確かめる |
| `edit` | 受けた側 → 元のアプリ | 編集の依頼。`doc`・`sub`・`opts` と戻り先 `back`（`app`・`project`・`media`）。URL は `(アプリ)/?link=(id)` |
| `update` | 元のアプリ → 依頼した側 | 直した中身。`project` と `media` の素材を入れ替える |

- `doc` は元のアプリの作品の ID、`sub` はその中の 1 枚（Moxion のコンポジション、atelia のアートボード）、`opts` は送ったときの設定。戻すときは同じ `opts` で書き出す。
- atelia・ScoreNoter → Moxion は、1 つの `file` の代わりに `scene`（大きさ・背景・レイヤーの一覧）と `files`（画像と音。名前は中身から作ったハッシュ）を渡す。作る側は `atelia/index.html` の `moxionPlan` と `scorenoter/src/55-film.js` の `filmLayers`、読む側は `moxion/index.html` の `receiveScene`。どれかを変えたら、ほかも合わせる。
  - 時刻のあるもの（ScoreNoter）は、`scene` に `dur`（ミリ秒）と `music`、レイヤーに `t`（出ている間 `[始まり, 終わり]`、ミリ秒）・`keys.pos`（位置のキー `[[ミリ秒, [x, y], 次まで止めるなら 1]]`）・`like`（仲間の名前。増えたときに見た目を引き継ぐ）・`alt`（行に入っている音節の番号。頭の音が変わっても同じ行だと分かるため）を足す。音は `kind: 'audio'`。
  - atelia は、`shape` と `text` に `grad`（グラデーション。`{ kind: 'lin' か 'rad', stops: [位置 %, R, G, B, 不透明度 %…], from: [x %, y %], to }`。割合は Moxion での外接枠に対するもの。読めない版のために、`fill` にはじめの色も入れる）、`text` に `vert`・`tcy`（縦書きと縦中横の桁）・`wrap`（折り返す長さ。`s` は元の文のまま）、レイヤーに `fx`（`[{ type: 'shadow', color, op, dir, dist, soft }]`。1 つまで）を足す。折り返しと縦書きの決まりは、atelia の `wrapPara`・`layoutVertical` と Moxion の `wrapLines`・`vertical` で同じにしておく（`moxion/tests/text.test.mjs` が比べる）。
  - atelia で動きを付けたアートボードは、`scene` に `dur`（ミリ秒）、レイヤーに `t`（出ている間）と `mo`（`{ in: { id, at, len, go?, box? }, out: 同じ, loop: { id, len } }`。`id` は Moxion の `MOVES`・`LOOPS` の名前、`at` はレイヤーの始まりからのミリ秒、`go` は画面の外までの動く量、`box` は文字のワイプで見せる範囲）を足す。大きさや角度の変わる文字には `ap`（軸の位置）も付く。Moxion は `putMove`・`putLoop` でふつうのキーにし、直して戻ってきたときは、Moxion で手を加えていない動きだけを付け直す。動きの種類・動く量・緩急は、atelia の `MOTIONS`・`MLOOPS`・`animState` と Moxion の `MOVES`・`LOOPS`・`putMove`・`putLoop` で同じにしておく。動きがなければ、どれも付けない。
  - レイヤーの `id` は、直しても同じものに同じ番号が付くようにする。番号が変わると、Moxion で付けた動きが外れる。
  - 書き出した音のデータは、同じ楽譜でも毎回わずかに違う。同じ音かどうかは、音符と音色から作った名前で見分ける。
- ScoreNoter ⇄ Melodix は、`file` の代わりに `score`（パートごとの音符）を渡す: `{ name, bpm, sig, key: ♯の数か null, len, parts: [{ id, name, prog, vol, drum?, notes: [[元の印, 位置, 長さ, 高さ, 強さ]] }], tempos?, sigs?, info }`（drum は ScoreNoter → Melodix だけ）。位置と長さは 4 分音符 = 480。`tempos`（`[{ t, bpm, ramp? }]`）と `sigs`（`[{ bar, sig }]`、`bar` は 0 から）は途中の変わり目で、両方の向きで渡す。Melodix は、これを渡す版であることを `info.map` で示す（ないときは、前の版から届いたものとして初めのテンポと拍子だけで扱う）。使う前に `AppLink.score()` で形を確かめる。`info` は、渡せなかったものを利用者に知らせるために使う。
  - `tempos` の `t` は小節の途中でもよく、`bpm` は小数 2 桁まで。どちらのアプリも、位置と値を丸めずに持つ（ScoreNoter は `measure.tempo` と `measure.tps`）。ScoreNoter の作品の `link.tp` は、この決まりで作った印。ないものは、途中のテンポを小節の頭へ動かし、整数に丸めていた前の版で受け取った楽譜なので、直して戻ってきたときに `mergeSong` が読み替える。
  - 作る側は `scorenoter/src/35-song.js` の `scoreToSong` と、`melodix/index.html` の `scoreOf`。受けた側は最後に届いた `score` を `base` として作品に持ち、直して戻ってきたら `base` と比べて違うところだけを反映する（Melodix は `mergeScore` で音ごと、ScoreNoter は `mergeSong` で小節ごと）。形を変えたら、両方とテストを合わせる。
  - 新しく届いた `score` は、起動画面から新しい作品として受け取れる。URL は `(アプリ)/?take=(id)`。開いている作品に足せないアプリ（ScoreNoter）は、`current()` で `solo: true` を返す。
- ScanScore → ScoreNoter・Melodix も `score` で渡す。Melodix には、ほかの楽譜と同じ形なので、特別な扱いはない（作る側は `scanscore/src/52-song.js` の `toSong`）。ScoreNoter には、声部・連符・スラー・くり返しが残るように、MusicXML を `xml` で付ける。
  - ScoreNoter は、`xml` があれば `score` の代わりに使う（`scorenoter/src/36-scan.js`）。`score` は、どのパートかの印（`parts[].id`。`xml` のパートと同じ順）と、`xml` を知らない版のためのもの。
  - 作品には `link.scan` の印と、届いた楽譜の要点（`scanMark`）を `base` として持つ。直して戻ってきたら、`mergeScan` が小節・声部ごとに `base` と比べて、変わったところだけを替える。
- Folia → PrintFit PDF は、`media` の `file` に PDF を入れて渡すだけで、戻ってこない（`applink.js` の渡し方 `pdf`）。PrintFit PDF は、`?take=(id)` で届いた 1 つを開く。
- EasyEdit PDF ⇄ PrintFit PDF は、PDF を `file` で渡す。作る側は `easyeditpdf/js/link.js` の `render`、PrintFit PDF は `printfitpdf/index.html` の「ほかのアプリとの受け渡し」。
  - EasyEdit PDF → PrintFit PDF（渡し方 `pdf`）は、注釈をページに焼き付ける（面付けすると、注釈として付けたものは消えるため）。`from.sub` は `{ all: 全ページか, ids: 渡したページの id, was?: 頼まれて作った作品が、受け取ったときのページの id }`。
  - PrintFit PDF の「EasyEdit PDF で直す」は、`edit` に元の PDF を `file` で付け、`key` を `printfit:(PDF を開いたときの番号)`、`back.project` をその番号にする。EasyEdit PDF から来た PDF なら `doc` と `sub` も付け、元の作品を開かせる。作品が消えていれば、`file` から新しい作品を作る。
  - 戻ってきた `update` は、前の `ids`（はじめて戻ったときは `was`）と今の `ids` を比べ、ページの選択・範囲・回転を同じページに付け直す（`carryOver`）。ページの id の付け方を変えたら、ここも見直す。
  - PrintFit PDF は作品を残さないので、タブを閉じたあとに戻ってきたものは `?project=(番号)` で開く。
  - パスワードの付いた PDF は PrintFit PDF で開けないので、同じ `edit` で EasyEdit PDF に渡し、外したものを受け取る。
  - PrintFit PDF → EasyEdit PDF の「送る」（渡し方 `work`）は、仕上がった PDF を新しい作品にするだけで、戻ってこない。
  - 受け渡しを変えたら `cd easyeditpdf && npm test -- PDF` を動かす（両方の本物を開いて往復する）。
- まだ作品がない相手に頼むときは、`edit` の `doc` を空にして `key`（合言葉）を渡す。受けた側の `open` は、同じ `key` の作品があれば続け、なければ作り、`{ doc }` を返す。戻るときの `back.media` も同じ `key` にする。
- atelia・Folia → Imagedit の `edit` には、いつも写真そのもの `file` と `photo: { orig }` を付ける。`orig` は、まだ一度も直していない写真かどうか。`key` は、はじめに送った画像の ID で、何度直しても変えない。
  - Imagedit は、写真を `ln:(key)` の名前で覚える。元の写真が残っていれば、`file` は使わず、元の写真を前の補正の続きから開く。残っていなければ `file`（今の見た目）から始める。直したあとの写真に、前の補正をもう一度かけないため。
  - 戻ってきた画像は、atelia の `asset.link`（`from` と `key`）に相手を持つ。`key` が同じ画像を使っている所を、まとめて差し替える。
  - Folia は、写真の `edit`（直したもの）に入れ、元の写真は残す。`key` は `folia:(本):(写真)`、`back.media` は写真の ID。Imagedit の `placed` に入っている相手（atelia・Folia）には、大きさを変えず、透かし・枠・額縁を付けずに返す。
  - 透明なところのある写真は PNG で渡す。何も変えていなければ、届いたファイルをそのまま返す。
- Imagedit → moviedit・Moxion は、写真（`file`）のほかに、写真の色（`lut`）だけも渡せる（`opts.make` が `color`）: `{ name, size, data }`。`data` は `[r,g,b]`（0〜65535 の `Uint16Array`）を、赤・緑・青の順に速く変わるように `size`³ 個並べたもの。入力も出力も sRGB。使う前に `AppLink.lut()` で形を確かめる。
  - 作る側は `imagedit/index.html` の `colorLut`。画面と同じ本処理を、すべての色を並べた小さな絵にかけて読み取る。場所で効き方が変わる補正（明瞭度・マスクなど）は入れない。`COLOR_KEYS` に色の補正を足したら、`notColor` も見直す。
  - 受ける側は、色の表を作品の JSON と履歴に入れない。moviedit は `project.luts`（中身は素材と同じ所）、Moxion は素材（`kind: 'lut'`）で持つ。直して戻ってきたら中身を新しい名前で置き、取り消しで前の色に戻れるようにする。
- moviedit → Melodix の `edit` には、見本の動画 `file` と `video: { name, dur, w, h, marks: [{ t: ミリ秒, name }] }` が付く。受け取ったあと `file` は置き場から消す。
- Melodix・Audios → Wavision は、作品の音源にする WAV を `file` で渡す。1 つの作品に音源は 1 つなので、作品を開いているタブに届いたら、新しい作品にするか差し替えるかを尋ねる。開いていなければ、URL の `take` で新しい作品にする。
  - Wavision の作品は、音源の `audio.link` に相手（`app`・`doc`・`sub`・`opts`）と合言葉 `key` を持つ。直しを頼むときの `back.media` は `key`。音源の ID は差し替えるたびに変わるので使わない。
  - Audios の `opts` は `range` のほかに、送ったときのモード `mode`（`wave` か `multi`）・素材 `file`・選択範囲 `a`・`b` を持つ。戻すときは、今どの画面を見ていても、送ったときの素材を渡し直す（`audios/index.html` の `renderLink`）。
  - 受け渡しを変えたら `node wavision/tests/run.mjs link` を動かす（Melodix・Audios・moviedit も本物を開いて往復する）。
- `music` は曲の拍と音の時刻: `{ bpm, sig, dur, lines: [{ id, name, t: [ミリ秒], v: [強さ 1〜100] }] }`。`id` は `bar`（小節の頭）・`beat`（拍）・`pad:36`（打楽器。GM の番号）・`ly`（歌詞の音節）・`tr:(トラックかパートの ID)`。作る側は Melodix の `musicOf` と ScoreNoter の `filmMusic`。Wavision は Melodix から届いたものを音源と一緒に持ち、使う範囲に合わせて切り出して（`WV.cutMusic`）、moviedit に送る映像に付ける。曲を直しても同じ音は同じ `id` になる。使う前に `AppLink.music()` で形を確かめる。
- `applink.js` の文は moviedit 向けに書き、ほかの送り先では `WORDS` で用語（素材ビン → 素材、プロジェクト → 作品）を置き換える。
- `palette` は作品に入れるものではないので、atelia は作品を開いていなくても受け取る（`deliver` も、作品を開いていないタブに届ける）。ほかの受けるアプリを足すときも、作品がなくても使えるものだけにする。
  - atelia は、配色ごとにブランドカラーの組を 1 つ作り、`link`（`app`・`doc`・送ったときの `name` と色 `got`）を持たせる。同じ `doc` が届いたら入れ替えるが、atelia で色を変えた組は残して、別の組にする。付け替えた名前も残す（`receivePalette`）。
  - 作品を開いていないタブでも受け取れる `kind` は、`AppLink.init` の `free` に並べる（Folia の `font`）。送る側は、そのタブがあれば「待つ」にせず、すぐに渡す。
  - Palettia は、CSP の `script-src` に `'self'` を足して `applink.js` を読む。`connect-src 'none'` はそのままなので、写真は外に出ない。
- `font` は、同じ作品の同じ太さ（`from.app`・`from.doc`・`from.sub`。`sub` は `l`・`b` か、ふつうなら `null`）からもう一度届いたら、前のフォントと入れ替える。中身が同じなら何も変えない（Glyphia は、同じ内容なら 1 バイトも違わないファイルを作る。作成時刻は、作品を作った時刻にしてある）。
  - atelia は、作品の `assets` に `type: 'font'` で入れ、`link` に送り元を持つ。入れ替えても `family`（文字が指している名前）は変えない。別の作品から同じ名前のものが届いたら、`(名前) 2` にする（`receiveFont`）。
  - Folia は、端末の `fonts` に入れ、`link` に送り元を持つ。書体の ID は中身のハッシュなので、入れ替えると ID が変わる。前の書体は、ほかの本が使っていることがあるので消さず、`next` に新しい ID を付けて一覧から隠す。開いている本はその場で入れ替え（取り消せる）、ほかの本は開いたときに尋ねる（`swapFonts`・`offerFonts`）。
  - 受け渡しを変えたら `node glyphia/tests/run.mjs i-link`（Folia）と `node atelia/tests/run.mjs font`（atelia）を動かす。どちらも本物を開いて往復する。
- 送る側を増やすときは、`AppLink.init` に `current`・`check`・`options`・`render`・`save`・`open` を渡し（受ける側は `canTake`・`receive`・`changed` も）、`applink.js` の `NAMES` に足す。新しい渡し方を足すときは、`applink.js` の `TEXT` に文も足す。
- 受け取りの後片づけは、作品そのものを保存できたあとにする。`receive` が `false` を返すと、届いたものは残る。見本の画像づくりなど、遅れることのある処理は待たない。
- 送る前の画面で、ほかの項目しだいで使わない項目は、`options` の `when(選んだ値)` で隠す。隠した項目は `opts` に入らない。
- `opts` はプロジェクトファイルから来ることもあるので、使う側で決まった値だけを受け付ける。
- atelia の画面に出る文を足したら、`atelia/index.html` の英語の辞書にも足す。Melodix も英語の表示があるので、Melodix でも出る文なら `melodix/index.html` の `WORDS` にも足す（`melodix/tests/i18n.test.mjs` が確かめる）。

## quiznote → quizstudio

quiznote で作った問題を、quizstudio の「quiznote から」に送る。`applink.js` は使わず、localStorage の `quizstudio.quiznote` に入れる。決まりは `quiznote/SPEC.md` の §9 にある。

- quizstudio だけを直すときも、`node quiznote/tests/browser.mjs send studio lists` と `node --test quiznote/tests/quizstudio.test.mjs` で確かめる（quizstudio のテストはここにまとめてある）。
- 2 つのアプリの端末どうしの同期は、直下の `quizsync.js` 1 つにまとめてある。決まりは `quiznote/SYNC.md`。ログインは 2 つで共通。
- 見た目は 2 つでそろえている。色や部品の形を変えたら、もう一方の CSS も合わせる。

## 作品の保護（`keep.js`）

atelia・Imagedit・moviedit・Moxion・Melodix・ScoreNoter・Folia は、直下の `keep.js` を `<script src="../keep.js"></script>` で読み込み、次の 2 つに使う。使い方は `keep.js` の `init` の前の説明にある。

- **編集するタブを 1 つにする**: 作品ごとの Web Locks（`apps-keep:doc:(アプリ):(作品)`）を持つタブだけが保存できる。ほかのタブで開くと「別のタブで編集中」を出し、「このタブで編集する」で、もう一方に保存してもらってから読み込み直す。
  - 作品を開くところで `enter(ID, { fresh })`、起動画面に戻るところで `leave()` を呼ぶ。
  - `AppKeep.away` の間は、自動保存も、閉じるときの保存もしない。保存する関数の先頭で必ず見る。
  - 返事のないタブ（重い処理で固まっているなど）からは 3 秒で移す。そのタブだけにあった変更は、版として残す。
  - 起動画面の一覧で、削除や名前の変更をする前に `busy(ID)` を見る。
- **版の履歴**: 自動保存ができたあとに `saved()` を呼ぶと、前の版から 5 分たっていれば残す。開いたとき・戻す前・ファイルに替える前にも残す。
  - 置き場は IndexedDB `apps-keep`（`vers` 見出し、`body` 中身、`parts` 版どうしで共有する大きなもの）。1 時間より前は 1 時間に 1 つ、1 日より前は 1 日に 1 つに間引き、30 日で消す。名前を付けた版は消さない。
  - `snap()` で渡す `data` には、保存のたびに変わるもの（更新日時など）を入れない。同じ内容の版が増えてしまう。
  - 素材を別に置くアプリは、`snap()` の `refs` に素材の名前を入れ、使われていない素材を消す前に `refs()` にあるものを除く。
  - 作品を消したら `drop(ID)` で版も消す。
- Wavision も使う（音源を端末に残さない作品では、版の `refs` に音源を入れない）。
- Arborant も使う。
- Patterna も使う（素材は作品の中に入れているので、`refs` はない）。
- Glyphia も使う。CSP をゆるめないために、`keep.js` を `index.html` に組み込んでいるので、`keep.js` を直したら `node glyphia/tools/build.mjs` で作り直す。
- Vertexia も使う（読み込んだ形は、名前を版の `refs` に入れる）。
- 読み込めなくても各アプリが単独で動く形を保つ（`window.AppKeep?.ok` を見る）。
- 文は「作品」で書き、アプリでの呼び名は `words` で置き換える。文を足したら、`atelia/index.html` の英語の辞書と `melodix/index.html` の `WORDS` にも足す（`atelia/tests/i18n.test.mjs` と `melodix/tests/i18n.test.mjs` が確かめる）。

## はじめての人向けのガイド（`guide.html`）

- moviedit・atelia・Imagedit・Moxion・Melodix・ScoreNoter・Audios・Wavision・Palettia・Patterna・Glyphia・Folia・ScanScore にある（atelia と Imagedit は `guide/index.html`）。
- 画像を撮る土台は `.guide/shoot.mjs`、リンク・画像・はみ出しの確認は `node .guide/check.mjs (アプリ)`。新しいガイドは、これを使う `(アプリ)/tools/guide-shots.mjs` を作り、本文の手順どおりに操作しながら撮る。
- `.guide/` は公開するアプリではないので、一覧には載せない。

## ミニゲーム集（`minigames/`）

`minigames/index.html` が入口で、ゲームは 1 つずつ `minigames/(ゲーム名)/` に入れる。

- ルールは言葉で説明せず、記号と動きで伝える。入口で画面に出す文字は、ヒーローの「games」とゲームの名前だけ（数字は使ってよい）。言葉での説明は、入口の「?」で開く遊び方（`#help`）にだけ書く。読み上げ用の `aria-label` は付ける。
- 入口の見た目は sousuque.com（色・書体・余白・動き）に合わせる。アイコンはドット絵の SVG。
- ゲームを足すときは、入口の `<li>`（`data-r` に地域、`data-at` に「緯度,経度」、`data-c` に国の名前）と、遊び方の `<details>` を増やし、`(ゲーム名)/thumb.png`（360×240 のドット絵）を置く。`apps` 直下の一覧には足さない。
- 入口は「一覧」と「世界地図」を切り替えられる（`#list`・`#map`・`#map-(地域)`）。地図は `minigames/map.js` がブラウザの中で描き、`<li>` の `data-r`・`data-at`・`data-c` を読んで印を立てる。地域は `europe`・`mideast`（中東と北アフリカ）・`africa`・`east`（東・北アジア）・`south`（南・東南アジア）・`oceania`・`north`（北アメリカ）・`latin`（中南米）の 8 つ。ゲームが 1 つもない地域は灰色で選べず、ゲームを足すと自動で選べるようになる。海岸線は経度と緯度の点を手で並べたもので、`map.js` の `LAND` を直せば形が変わる。地域の名前と国の名前は、画面には出さず読み上げにだけ使う。
- 保存名は `minigames.(ゲーム名).` で始める。
- 名前・絵・音は、どれもオリジナルにする。
- `balon`（カッパドキアの熱気球）: 絵は小さい canvas に 1 ドットずつ描き、画面の整数倍に広げる（`U` が 1 ドットの大きさ）。配置や速さを変えたら、コンソールで `__balon.trial(150, true)` を何度か動かし、自動操縦で `hits` が 0 のままか確かめる。絵を変えたら、`__balon.shot()`（960×640 の画面で撮ると 360×240 になる）で `thumb.png` も撮り直す。
- `tiandeng`（台湾の天燈上げ）: ドット絵の道具・ボタン・音の土台は `balon` と同じもの。片方の土台を直したら、もう片方も見る。遊ぶ場所は幅 `FW` で固定なので、難しさは画面の大きさで変わらない。トゲの実と星は `spawn` がでたらめな位置に出し、通り抜けられる道（`open`）がなくなる置き方だけやり直す。速さは始めてからの秒数で上がる（`speed`、上限 `SMAX`）。変えたら、`__tiandeng.trial(200, true, true)`（無敵なしの自動操縦）が 2 分以上、`trial(200, true, true, 0.15)`（反応が遅れる人のまね）が 1 分前後もつことを、何度か動かして確かめる。サムネイルは `__tiandeng.shot()`。
- `hanabi`（隅田川の花火師）: 土台は `balon`・`tiandeng` と同じもの。玉が頂点に着く時刻を太鼓の拍にそろえ、押した時刻とのずれで花火の形（座り・盆・肩・消え口）と点が決まる。速さや間隔を変えたら、`__hanabi.trial(100, 0.18, 0.08)`（押すのがずれる人のまね）が 1 分前後で終わり、`trial(100, 0)` が終わらないことを確かめる。花火の形は `__hanabi.show(種類, 大きさ, ゆがみ, 秒, 横の位置)` で 1 つずつ見られる。サムネイルは `__hanabi.shot()`。
- `krathong`（タイのロイクラトン）: 土台はほかのゲームと同じもの。川は手前 `Y=0` から奥 `Y=L` へ流れ、`px`・`py` で画面に、`back` で押した所を川の上に直す。岩は、クラトンの流れ道（`SLOT`）の上に置く。波の強さや障害物を変えたら、`__krathong.trial(150, 5, 0)`（上手な操縦）が 100 秒前後、`trial(120, null)`（何もしない）が 1 分たたずに終わることを確かめる。サムネイルは `__krathong.shot()`。
- `zellij`（モロッコのタイル）: 土台はほかのゲームと同じもの。場所はすべてドットで数える。`make(k)` が k 枚目の窓を作り、模様は 8 通りの対称で、空いた所と同じ組のタイルを必ず 1 枚は見せておく。3 枚に 1 枚は、見本を見せてから裏返す「記憶の窓」（`mem`）。タイルの形は `reg` にあり、左右対称の形だけを使う（鏡に映した形が、回すだけで作れるように）。作り方を変えたら、`__zellij.check(k)` が 0 のままか、`trial(400, 2.4, 0.08)` が 3〜4 分前後で終わるかを確かめる。サムネイルは `__zellij.shot()`。
- `revontulet`（オーロラの犬ぞり）: 土台はほかのゲームと同じもの。先頭の犬の通った高さを `path` に残し、後ろの犬とそりは同じ場所で同じ高さになるので、当たり判定は先頭だけ。谷の氷の道は上下 2 本で、`hue`（今のオーロラの色）と同じ色だけが固まる。跳ぶ高さや速さ、色の変わる間隔を変えたら、`__revontulet.trial(150, 0)`（ずれのない操縦）の `hits` が、横長でも縦長でも 0 のままか確かめる。山と雪道は `prepare` で先に描いておく（毎回描くと重い。重さは `cost()` で測る）。サムネイルは `__revontulet.shot()`。
- `soffio`（ヴェネツィアの吹きガラス）: 土台はほかのゲームと同じもの。ガラスは底から口までの半径 `r`（40 段）で持ち、見本 `goal` との重なり（`fit`）で点が決まる。見本の形は `FORMS` に足せる。ふくらむ幅 `swell` と速さ（`378/T`）は、反応の速い人で約 0.93、遅い人で約 0.84 になるように決めてある。変えたら、`__soffio.trial(300, 0.2)`（反応の速い人のまね）が終わらず、`trial(300, 0.65)`（遅い人のまね）が 3〜4 分で終わることを確かめる。サムネイルは `__soffio.shot()`。
- `bayang`（インドネシアの影絵とガムラン）: 土台はほかのゲームと同じもの。曲が主役で、`beat`（拍）が進むと `half` が楽器を鳴らし、`goal.due` の拍（いつも 4 の倍数。クノンかゴングが鳴る）で影の重なり `miss` を確かめる。拍の割り当ては 16 拍の TWTN TPTN TPTN TPTG。旋律は `compose` が毎回作り、既存の曲は使わない。人形は `DOLLS` の多角形で、実在の役は写さない。変えたら、`__bayang.tune()` が 0、`trial(240, 0.5)`（慣れた人のまね）が終わらず、`trial(240, 1.5)`（慣れない人のまね）が 1 分前後で終わることを確かめる。サムネイルは `__bayang.shot()`。
- `fetu`（ポリネシアの星の航海）: 土台はほかのゲームと同じもの。船と島は平らな海の座標で持ち、`dir`（船首の向き、度）との差で画面の横位置が決まる（`sx`）。目ざす島は 32 に分けた方位のどれかにあり、その方位から昇る星が道しるべ。海の筋は `seaDraw` が見下ろした座標で計算するので、舵を切ると本当に回る。島の鳥と雲は `SIGN`、島の姿は `SEE` の距離から見える（夜は雲と鳥を出さない）。変えたら、`__fetu.trial(900, 1)`（読みまちがえない人）が 6 分あまり、`trial(900, 70)`（大きく読みまちがえる人）が 4〜6 分で終わり、`trial(300, null)`（舵を切らない）が島に着かないことを確かめる。実在の船や島は写さない。サムネイルは `__fetu.shot()`。
- `molen`（オランダの風車番）: 土台はほかのゲームと同じもの。角度は 0 が画面の手前で、`wf` が風の来る向き、`cap` が風車の向き。`wv` は「帆布を全部張って真正面を向いたとき、1 分に羽根が何枚通るか」で、帆布の段（`CLOTH`）と向きのずれ（`face`）を掛けた速さが `LOW`〜`HIGH` なら水がよく上がる。風の強さ `WIND` は、4 段の帆布のどれかで必ず緑に入るように決めてある。次の風は `next` に先に入り、遠くの景色と点滅する矢が先に動く。花が咲く畑は、画面の大きさごとに `landMake` が広く見える順に選ぶ。変えたら、`__molen.trial(900, 0.4)`（手の速い人のまね）が 6 分あまり、`trial(900, 1.3)` が 5 分前後、`trial(900, 3)`（遅い人）が 4 分前後、`trial(900, null)`（何もしない）が 3 分たたずに終わることを確かめる。サムネイルは `__molen.shot()`。
- `ofrenda`（メキシコの死者の日）: 土台はほかのゲームと同じもの。ただし、村の広さを 55×30 ますに固定し、それが入る大きさにドットを決める（横長では墓地が左、縦長では上）。ますの種類は `solid`、花びらの残りは `pet`。なぞった道は `extend` が `route`（道さがし）でつなぐので、塀や橋は自動でよける。難しさの数は `Q` にまとめてあり、コンソールで `__ofrenda.Q` を書きかえて試せる。変えたら、`__ofrenda.trial(700, 0.4)`（手の速い人のまね）がたいてい 10 分以上、`trial(700, 1.5)` が 4 分半前後、`trial(700, 4)`（遅い人）が 2 分半〜4 分、`trial(700, null)`（何もしない）が 1 分たたずに終わることを確かめる。今も続く行事なので、怖い絵やハロウィン風にはせず、カトリーナや映画の人物に似せない。サムネイルは `__ofrenda.shot()`。
- `kagari`（長良川の鵜飼い）: 土台はほかのゲームと同じもの。`row` が川での鵜の並び、`hand` が縄の元の並びで、鵜が動くときは 1 羽だけが別の場所へ移る（`shift`）ので、縄の元を 1 回動かせば必ず直る。縄が交わったかは、見えている線のとおりに `cross` が決める。難しさの数は `Q` にまとめてあり、コンソールで `__kagari.Q` を書きかえて試せる。変えたら、`__kagari.trial(1200, 0.4)`（手の速い人のまね）が 10 分前後、`trial(1200, 1.1)` が 4〜5 分半、`trial(1200, 2.4)`（遅い人）が 3 分前後、`trial(1200, null)`（何もしない）が 1 分半たたずに終わることを確かめる。今も続く仕事なので、鵜を痛めつける絵にはせず、実在の鵜匠や岐阜城は描かない。サムネイルは `__kagari.shot()`。
- `tictac`（スイスの時計職人）: 土台はほかのゲームと同じもの。歯車は半径 `r`（歯の数も同じ）で、軸の間が半径の和と同じならかみ合う。`run` がぜんまいから順に向き・速さ・歯の位置を伝え、向きが食い違う輪ができると動かない（`jam`）。針の速さは、針の軸の歯車の大きさだけで決まる。`attempt(k)` が k 番目の時計を、先に答えを組んでから作る。答えと違う並べ方でも、見本どおりに回れば完成になる。難しさの数は `Q`。変えたら、`__tictac.check(k)`（k は 1〜25）の `bad` と `easy` が 0 のままか、`trial(1200, 1.2)`（手の速い人のまね）が 10 分前後、`trial(1200, 3)` が 5 分前後、`trial(1200, 4.5)`（遅い人）が 2〜4 分、`trial(1200, null)`（何もしない）が 1 分半たたずに終わるかを確かめる。実在のメーカーの時計や印は描かない。サムネイルは `__tictac.shot()`。
- `drave`（カナダの丸太流し）: 土台はほかのゲームと同じもの。川の横幅は `FW` で固定。`logs` は川の流れに沿った座標（`s` が下流へ増える）で持ち、列（`lane`）ごとに前の丸太や岩、詰まりの先（`J`）で止まる。体の傾き `P.L` は、丸太の向き `dir` と太さ、乗っていた時間 `heat` で増え、反対側へ跳ぶと `P.L*.15` になる。変えたら、`__drave.trials([.5, 1, 1.7, null])` で、手の速い人のまね（0.5）が 4〜8 分、ふつう（1）が 3〜6 分、遅い人（1.7）が 2〜4 分、何もしないと 30 秒ほどで終わることを確かめる。実際の作業は危険で亡くなった人も多いので、落ちた場面は助け上げられる絵にし、結果の画面は丸太のない静かな川にする。 サムネイルは `__drave.shot()`。
- `sillage`（フランス、グラースの調香師）: 土台はほかのゲームと同じもの。香りは `NOTE` の 9 本で、波の細かさ `k` とずれ `p` が決まっている。いま入っている量 `amt` と見本 `goal` の差の合計が `Q.fit` より小さくなると完成。上の段は `fade` の速さで量が減る。難しさの数は `Q`。変えたら、`__sillage.trials([1, 2, 3.2, null])` で、手の速い人のまね（1）が 5〜8 分、ふつう（2）が 4〜6 分、遅い人（3.2）が 2〜4 分半、何もしないと 1 分半たたずに終わることを確かめる。実在の香水や会社の瓶は描かない。 サムネイルは `__sillage.shot()`。
- `inle`（ミャンマー、インレー湖の片足漕ぎ）: 土台はほかのゲームと同じもの。湖を横から見た断面で、`bx` が舟の場所。漕ぐ間合い `Q.beat` に近いほど、1 回で進む力が大きい。網は `NETW` の幅で、着いた所にいる魚をとる。魚・水草・杭は舟のまわりに作り、遠くなったら消す。1 日は `Q.day` 秒で、`quota(日)` の数をとる。変えたら、`__inle.trials([.5, 1, 1.8, null])` で、上手な人のまね（0.5）がいちばん長く、下手な人（1.8）がいちばん短く、どれも 3〜8 分に収まり、何もしないと 3 分ほどで終わることを確かめる。今も続く暮らしなので、敬意のある描き方にする。 サムネイルは `__inle.shot()`。
- `nasca`（ペルー、ナスカの地上絵）: 土台はほかのゲームと同じもの。絵は `FIG` の点の番号の列で持ち、続けて読むと一筆書きになる。`next` が向き（回転と裏返し）を決め、`job.E` の線のうちまだ通っていないものが `left`。`FIG` に足すときは、同じ線を 2 回通らないことを `__nasca.check()` が空の配列を返すことで確かめる。実在の地上絵（ハチドリ、サル、クモなど）は写さず、オリジナルの絵だけを使う。変えたら、`__nasca.trials([.5, 1, 1.8, null])` で、速い人のまね（0.5）が 8 分以上、ふつう（1）が 5〜7 分、遅い人（1.8）が 3〜5 分、何もしないと 1 分あまりで終わることを確かめる。 サムネイルは `__nasca.shot()`。
- `azalai`（サハラ砂漠の塩の隊商）: 土台はほかのゲームと同じもの。考えて選ぶゲームで、`phase` が pick（選ぶ）→ walk（歩く）→ stop（着いた）と進む。水の減り方は `cost(道)`（日数・日なたか日かげか夜か・ラクダの数・暑さ `heat`）で決まり、札の青い線と同じ数を使う。変えたら、`__azalai.trials([0, .6, 1.5, 3, null], 8)` で、よく考える人のまね（0）の点がいちばん高く、あまり考えない人（3）がいちばん低いこと、平均で 3〜9 分に収まり、何もしないと 4 分たたずに終わることを確かめる。今も続く仕事なので、敬意のある描き方にする。 サムネイルは `__azalai.shot()`。
- `maha`（ネパールの崖の蜂蜜採り）: 土台はほかのゲームと同じもの。`x` は、はしごの揺れ（ばねの式）で、つかまっている間は止まり、離すと反対へ `Q.kick` だけけり出す。煙は `smokeX(列, 深さ)` のまわり `SMW` にあり、中の巣では怒り `anger` がほとんど増えない。1 つの崖の長さは `Q.len`、集める数は `quota(崖)`。変えたら、`__maha.trials([.5, 1, 3, null])` で、上手な人のまね（0.5）の点がいちばん高く、下手な人（3）がいちばん低く、どれも 5〜7 分に収まり、何もしないと 3 分ほどで終わることを確かめる。今も続く仕事なので、蜂も人も傷つく絵にはしない。 サムネイルは `__maha.shot()`。
- `desfile`（ブラジル、リオのカーニバルの行進）: 土台はほかのゲームと同じもの。升目は `NR` 行 ×`NC` 列で、`grid[行][列]` が踊り手。列 0 が先頭（左）。`push` の間隔 `Q.push` ごとに、どの行にも後ろへ 1 人ずつ足し、空きのない行からはみ出した踊り手の数だけ調和 `har` が減る。そろったかどうかは `find`、消すのは次の拍（`beat`）。変えたら、`__desfile.trials([1, 2, 3, 4.5, null])` で、手の速い人のまね（1）が 10 分前後、ふつう（2〜3）が 5〜8 分、遅い人（4.5）が 4 分前後、何もしないと 1 分たたずに終わることを確かめる。実在のチームの衣装や曲は使わない。 サムネイルは `__desfile.shot()`。
- `reniala`（マダガスカルのバオバブの夜）: 土台はほかのゲームと同じもの。世界は横 `WW`・縦 `WH` で、画面はコウモリを追う。花は `flowers`（`k` が色の組、`tree` が木の番号）で、`open` の間だけ香りの輪を出す。花粉 `pol` は {k, tree, t}。別の木の同じ色の花に着くと実がなる。オオコウモリは音の反響にはほとんど頼らないとされるので、音の輪ではなく香りの輪にした。変えたら、`__reniala.trials([.4, 1, 2, null])` で、上手な人のまね（0.4）とふつう（1）が 5〜8 分、下手な人（2）が 3〜6 分、何もしないと 1 分ほどで終わることを確かめる。 サムネイルは `__reniala.shot()`。
- `payo`（フィリピン、イフガオの棚田の水番）: 土台はほかのゲームと同じもの。田は `F`（段 `r`、横の範囲 `a`〜`b`、水 `l`、育ち `g`）、水口は `G`（上の田 `u`、下の田 `d`、`on`）。水が `LO`〜`HI` の間だけ稲が育つ。いちばん上の段には、森の水 `src` が水路の口（`u` が -1）から入る。変えたら、`__payo.trials([.5, 1, 2, 3, null])` で、手の速い人のまね（0.5）が 5 分前後、ふつう（1）が 3〜6 分、遅い人（2〜3）が 1 分半〜3 分、何もしないと 1 分あまりで終わることを確かめる。 サムネイルは `__payo.shot()`。
- `gereh`（イランの絨毯織り）: 土台はほかのゲームと同じもの。図案は `design(番号)` が毎回作る左右対称の絵で、`W_`×`H_` 目。`pat[段][目]` が色の番号、`row` がいま織っている段。織り上げた絨毯の図案は保存名 `minigames.gereh.rugs` に 6 枚まで残し、壁に掛ける。変えたら、`__gereh.trials([.5, 1, 1.8, null])` で、手の速い人のまね（0.5）が 8 分以上、ふつう（1）が 4〜8 分、遅い人（1.8）が 2〜4 分、何もしないと 1 分半たたずに終わることを確かめる。実在の絨毯の図案は写さない。 サムネイルは `__gereh.shot()`。
- `solas`（スコットランドの灯台守）: 土台はほかのゲームと同じもの。灯台は `LX, LY`、光の向きは `ba`（反対側にも同じ光が出る）。船 `ships` の `know` は、岩の場所が分かっている度合いで、照らすと増え、時間で減る。0 より大きい間だけ、船は岩をよける。変えたら、`__solas.trials([.5, 1, 2, null])` で、上手な人のまね（0.5）が 6〜9 分、ふつう（1）が 5〜8 分、下手な人（2）が 3〜5 分、何もしないと 1 分たたずに終わることを確かめる。実在の灯台の形は写さない。 サムネイルは `__solas.shot()`。
- `nanoq`（北極の流氷を渡るシロクマの親子）: 土台はほかのゲームと同じもの。氷は `floes`（`r` が大きさ、`life` が残り、`old` が沈みにくい厚い氷）。母グマ `ma` と子グマ `cub` は、`on` が乗っている氷、`j` が跳んでいる途中。子グマは、母グマのいる氷が跳べる広さ `Q.cub` の中に来てから、少し待って跳ぶ。冷え `warm` は水の中で減り、一緒にいると戻る。変えたら、`__nanoq.trials([.5, 1, 2, 3, null])` で、点が、上手な人のまね（0.5）で 3000 前後、下手な人（3）で 1500 前後と差が出て、長さはどれも 4〜5 分、何もしないと 1〜2 分で終わることを確かめる。 サムネイルは `__nanoq.shot()`。
- `dalu`（スリランカの紅茶摘み）: 土台はほかのゲームと同じもの。芽は `buds`（`g` が育ち。`RIPE` から 1 までが摘みごろ、`k` が 1 なら休み芽）。なぞった道は `touch(x, y)` が 1 か所ずつ調べる。手の中は `hand`。質 `power` は、間違いと摘み遅れで減る。変えたら、`__dalu.trials([.5, 1, 2, null])` で、上手な人のまね（0.5）が 5〜7 分、ふつう（1）が 5〜6 分、下手な人（2）が 3〜4 分半、何もしないと 30 秒ほどで終わることを確かめる。 サムネイルは `__dalu.shot()`。
- どのゲームも、▶ と、結果の画面の ↻ を押したときだけ始まる。新しいゲームも同じにする。

## 元のリポジトリ

- 2026-12-23 に、アプリごとのリポジトリから最新版を写した。元のリポジトリは 2026-12-28 に削除した（`quizstudio` だけは変更履歴を見るために、アーカイブ済み・非公開で残してある）。
- `markdowner/` は Web 版だけ。Android 版は GitHub になく、手元のバックアップにだけある。直すときはユーザーに確認する。
