# EasyEdit PDF

ブラウザだけで動く PDF エディタ。ファイルはどこにも送りません。

- **ページ**：結合・分割・抽出・並べ替え・回転・複製・削除・白紙の追加
- **注釈**：ハイライト・下線・取り消し線・ペン・付箋・図形・矢印・スタンプ
- **編集**：テキスト・画像・ページ番号・ヘッダー／フッター・透かし・しおり
- **署名**：手書き・画像・日付・チェック
- **Scandia**：書類や板書の写真の傾きと影を直して PDF に（四隅の自動検出・白黒・板書）
- **書き出し**：PDF（圧縮・パスワード・情報の消去）・PNG・JPEG・テキスト、印刷
- **PrintFit PDF との連携**：冊子や割り付けにするために送る、PrintFit PDF で開いた PDF を直して戻す

詳しい仕様は [SPEC.md](SPEC.md)。

## 手元で動かす

ES Modules を使うため、`index.html` を直接開いても動きません。

```
npm start        # http://localhost:5178/easyeditpdf/
npm install      # テストを使うときだけ
npm test         # 端末の Chrome で受け入れ条件を確かめる
```

ビルドは不要です。このフォルダをそのまま静的サイトとして公開できます（PrintFit PDF との連携だけは、1 つ上の `applink.js` が要ります）。

## 同梱しているもの

pdf.js（Apache-2.0）、@cantoo/pdf-lib・@cantoo/fontkit（MIT）、BIZ UDPゴシック・BIZ UDP明朝（OFL-1.1）。ライセンスは `vendor/` の各フォルダにあります。
