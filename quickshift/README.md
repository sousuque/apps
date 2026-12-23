# QuickShift

画像・動画・音声を、ブラウザの中だけで変換・圧縮するツール。ファイルはどこにも送らない。詳しい決まりは [SPEC.md](SPEC.md)。

## 手元で開く

ES モジュールと Worker を使うので、`index.html` のダブルクリックでは動かない。

```
npm install
npm start        http://localhost:5180/
```

## 直すとき

- 画面の部品は `tools/index.src.html` を直して `npm run pages`（`index.html` と単機能ページを作り直す）
- ライブラリを上げたら `npm run vendor`
- `npm test` で確認（Chrome が要る）。`npm test -- 動画` のように組を選べる。`x-shots` は画面写し、`x-ffmpeg` は FFmpeg の確認（約 35MB を読む）
- `css/app.css` はスタイルガイドの写しなので書き換えない
