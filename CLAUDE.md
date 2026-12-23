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

## 元のリポジトリ

- 2026-12-23 に、アプリごとのリポジトリから最新版を写した。それ以前の変更履歴は元のリポジトリにある。
- `markdowner/` は Web 版だけ。Android 版は `sousuque/Markdowner` にある。
