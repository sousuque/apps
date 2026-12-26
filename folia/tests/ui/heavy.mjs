// 受け入れ条件 1・10：2,400 万画素の写真 100 枚で 40 ページの本を作り、PDF を最後まで書き出す
import { ready } from '../lib.mjs';
export const slow = { '100 枚・40 ページを最後まで書き出せる': 9 };
export default {
  async '100 枚・40 ページを最後まで書き出せる'(R, open) {
    const p = await ready(open), r = await p.ev(async () => {
      /* 6000×4000 の JPEG を 6 種類作り、撮影日時を変えて 100 枚にする（中身のバイト列は 1 枚ずつ違う） */
      const base = []; for (let i = 0; i < 6; i++) { const v = i % 3 === 1; base.push(new Uint8Array(await (await K.photo('b', v ? 4000 : 6000, v ? 6000 : 4000, { noise: i + 1, bare: true, q: .9 })).arrayBuffer())); }
      const F = Array.from({ length: 100 }, (_, i) => { const e = K.exif({ at: `2026:12:${String(1 + (i / 25 | 0)).padStart(2, '0')} 09:${String(i % 60).padStart(2, '0')}:00`, ss: String(i).padStart(2, '0') }), n = e.length + 2, b = base[i % 6]; return new File([b.subarray(0, 2), Uint8Array.of(0xff, 0xe1, n >> 8, n & 255), e, b.subarray(2)], `K1_${String(i).padStart(4, '0')}.jpg`, { type: 'image/jpeg' }); });
      const book = K.M.newBook({ name: '百枚の本' }), t0 = performance.now(); await __folia.start(book); await __folia.importPhotos(F); const t1 = performance.now(), S = __folia.S;
      const a = K.M.autoPages(S.book, S.book.photos, { count: 40, title: true, colophon: true, style: 'std' }), b2 = K.M.autoPages(S.book, S.book.photos, { count: 40, title: true, colophon: true, style: 'std' }), shape = q => q.pages.map(g => [g.tpl, ...g.items.map(i => i.photo)]);
      __folia.change({ ...S.book, pages: a.pages }, '自動'); const order = a.pages.flatMap(g => g.items.map(i => i.photo).filter(Boolean)), t2 = performance.now();
      const res = await K.run('pdf', S.book, { unit: 'single', bleed: 3, marks: true, dpi: 350, quality: .95 }), t3 = performance.now(), doc = await K.pdf(res.blob); let opened = 0; for (let i = 1; i <= doc.numPages; i++) { const g = await doc.getPage(i); await g.getOperatorList(); g.cleanup(); opened++; }
      return { photos: S.book.photos.length, total: a.total, same: JSON.stringify(shape(a)) === JSON.stringify(shape(b2)), order: JSON.stringify(order) === JSON.stringify(S.book.photos.map(q => q.id)), pages: res.pages, opened, peak: res.peak, mb: Math.round(res.blob.size / 1e6), src: Math.round(F.reduce((s, f) => s + f.size, 0) / 1e6), 読み込み秒: Math.round((t1 - t0) / 1000), 書き出し秒: Math.round((t3 - t2) / 1000) };
    }); console.log('  ', JSON.stringify(r));
    R.eq('100 枚を 40 ページに', [r.photos, r.total, r.pages, r.opened], [100, 40, 40, 40]); R.eq('同時に開く写真は 1 枚まで', r.peak, 1); R.eq('自動配置は毎回同じで、写真の順を変えない', [r.same, r.order], [true, true]);
  },
};
