# PrintFit PDF

PDF を印刷しやすく整える・冊子用に面付けする・印刷するページを選ぶ・向きを変える・メタデータを編集する単体 HTML アプリ（`index.html` 1 ファイル）。

- デザインは Sousuqué スタイルガイドに沿う（色は `--bg --ink --mute --line --acc --ph --warn`、細字 300／太字 500、角は 0 か 999px、影なし）。
- ライブラリは CDN から読み込む：pdf-lib 1.17.1（加工）、pdfjs-dist 4.10.38（サムネイルとプレビュー）。
- Folia・EasyEdit PDF との受け渡しは `../applink.js` を使う。決まりはリポジトリ直下の `CLAUDE.md`。変えたら `cd easyeditpdf && npm test -- PDF` で確かめる。
- 公開先は https://apps.sousuque.com/printfitpdf/ （リポジトリ `sousuque/apps` の `printfitpdf/`）。

## GitHubへの反映ルール

- このアプリに変更を加えたら、**毎回** 変更をコミットして GitHub リポジトリへプッシュすること。
- 作業のひと区切り（機能追加・バグ修正・設定変更など）ごとに、意味のある単位でコミットする。
- コミットメッセージは変更内容がわかるように書く。
- プッシュ前に、秘密情報（`.env`、認証情報、APIキーなど）がコミットに含まれていないか確認する。
