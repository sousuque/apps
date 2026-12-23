# IdeaCanvas

リファレンス画像のボード（PureRef 系）と、無限キャンバスのホワイトボードを 1 つにしたブラウザアプリ。画像も作品も端末の外へ送らない。

- 使う: https://apps.sousuque.com/ideacanvas/
- 手元で使う: `index.html` をブラウザで開く。サーバーもビルドも要らない
- 仕様: [SPEC.md](SPEC.md)
- 見た目: Sousuqué アプリ用スタイルガイド。標準の CSS は `css/app.css` に変更せずに写してある

## 確認

`python -m http.server 5187` で開き、開発者ツールで次を実行する。新しい作品を作って確かめ、最後に消す。

```js
await import("/tests/check.js").then(m => m.run())
```
