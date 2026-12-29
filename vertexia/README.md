# Vertexia

図形を組み合わせて立体の形を作り、3Dプリント用のデータに書き出す3D制作アプリ。ブラウザだけで動き、作品はどこにも送りません。

公開ページ（予定）: https://apps.sousuque.com/vertexia/

仕様は [18-vertexia.md](18-vertexia.md)、開発の決まりは [CLAUDE.md](CLAUDE.md)。

## 今できること（段階1）

- **図形**：立方体、球、円柱、円すい、輪、平面、立体の文字（手持ちの TTF・OTF も使える）
- **操作**：移動、回転、拡大縮小。取っ手、キー（G / R / S）、数値の欄のどれでも行える
- **寸法**：幅・奥行き・高さを mm で指定。2 点の距離と、3 点の角度を測る
- **そろえる**：格子・頂点・面への吸着、整列、等間隔
- **物の一覧**：名前、親子、まとまり、表示と固定
- **読み込み**：GLB / glTF、OBJ、STL、PLY　**書き出し**：GLB、OBJ、STL
- **保存**：端末への自動保存、版の履歴、作品ファイル（`.vertexia`）

読み込みでは、質感の画像・透明度・動き・骨組みは入りません（色・金属らしさ・粗さは入る）。Draco などで圧縮した glTF は読めません。

## 手元で動かす・テスト

npm のパッケージは不要です。画面のテストは手元の Chrome を使います。

```
node vertexia/tools/serve.mjs                # http://localhost:5196/vertexia/
node --test vertexia/tests/calc.test.mjs     # 計算
node vertexia/tests/run.mjs                  # 画面（すべて。2 分ほど）
node vertexia/tests/run.mjs 条件             # 名前の一部で選ぶ（条件1〜4 は、段階1の完了の条件）
```

直したあとは `node vertexia/tools/stamp.mjs` を動かします。忘れると、1 度開いた端末に新しい版が届きません。

## 同梱しているもの

three.js 0.188.0（MIT）、three-mesh-bvh 0.10.1（MIT）、Manifold 4.0.0（Apache-2.0）、fontkit（MIT）、BIZ UDPゴシック・BIZ UDP明朝（OFL-1.1）。利用条件は `vendor/` の各フォルダーにあります。three-mesh-bvh は、three.js の読み込み先だけを書き換えています。
