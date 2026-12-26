// 土台：寸法・向き・文字組み・画面と PDF の一致・切り抜き・情報の消去
import { wait } from '../lib.mjs';
const kit = async open => { const p = await open('/blank'); await p.ev(async () => { window.K = await import('/folia/tests/kit.js'); }); return p; };
async function typeset(R, open, F, pic) {
  const p = await kit(open), r = await p.ev(async FONTS => {
      const { M, G, run, pdf, draw, text, screen, diff, faces } = K, T = '「冬の朝、海へ。」スーパーの前で（少し）待って…！？\n12月26日、2026年〜Tokyo Station――ゃっとー：', out = { d: [], t: [] };
      for (const bind of ['left', 'right']) for (const [font, weight] of FONTS) {
        const b = M.newBook({ preset: 'A5', bind }); b.pages = [M.newPage(10, [], [M.newText('free', bind, { text: T, size: 16, font, weight })])]; await faces(b);
        const doc = await pdf((await run('pdf', b, { unit: 'single', bleed: 0, quality: .9 })).blob), a = await draw(doc, 1, 8), s = await screen(b, G.sheetsOf(b, 'single')[0], 8), d = diff(a, s, 110); if (d > .004) out.d.push([bind, font, weight, d]);
        const got = await text(doc, 1); if (got.replace(/\s/g, '') !== T.replace(/\s/g, '')) out.t.push([bind, font, got]); if (font === 'zenmin' && weight === 400) out['pic' + bind] = await K.url(a);
      } return out;
    }, F);
    R.eq('絵の違いが 0.4% 以下', r.d, []); R.eq('字が読む順に取り出せる', r.t, []);
    const fs = await import('node:fs'), { OUT } = await import('../lib.mjs'); if (pic) for (const k of ['left', 'right']) fs.writeFileSync(`${OUT}/text-${k}.png`, Buffer.from(r['pic' + k].split(',')[1], 'base64'));
}
export default {
  async 'PDF の寸法（全判型・向き・塗り足し・トンボ・単位）'(R, open) {
    const p = await kit(open), bad = await p.ev(async () => {
      const { M, G, run, pdf } = K, bad = []; let n = 0;
      const jobs = []; for (const [pre, dir] of [['A4', 'port'], ['A4', 'land'], ['A5', 'port'], ['A5', 'land'], ['B5', 'port'], ['B5', 'land'], ['SQ', 'port']]) for (const [bleed, marks] of [[0, 0], [3, 0], [0, 1], [3, 1]]) for (const unit of ['single', 'spread']) jobs.push([pre, dir, bleed, marks, unit]);
      const one = async ([pre, dir, bleed, marks, unit]) => {
        const b = M.newBook({ preset: pre, dir }); b.pages = Array.from({ length: 4 }, () => M.newPage(10));
        const s = new TextDecoder('latin1').decode(await (await run('pdf', b, { unit, bleed, marks: !!marks, quality: .9 })).blob.arrayBuffer()), box = k => [...s.matchAll(new RegExp('/' + k + '\\[([^\\]]+)\\]', 'g'))].map(m => m[1].split(' ').map(v => v / 72 * 25.4));
        const Mb = box('MediaBox'), T = box('TrimBox'), B = box('BleedBox'), want = unit === 'single' ? [1, 1, 1, 1] : [1, 2, 1], m = marks ? 15 : bleed, eq = (a, v) => Math.abs(a - v) <= .01; n++;
        if (Mb.length !== want.length) bad.push([pre, dir, unit, 'ページ数', Mb.length]);
        want.forEach((k, i) => { const w = b.size.w * k, h = b.size.h; if (!(eq(Mb[i][2], w + m * 2) && eq(Mb[i][3], h + m * 2) && eq(T[i][0], m) && eq(T[i][2] - T[i][0], w) && eq(T[i][3] - T[i][1], h) && eq(T[i][0] - B[i][0], bleed) && eq(B[i][3] - T[i][3], bleed))) bad.push([pre, dir, bleed, marks, unit, i, Mb[i], T[i], B[i]]); });
      };
      for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one)); if (n !== 56) bad.push('数 ' + n); return bad;
    }); R.eq('56 通りの誤差が 0.01 mm 以内', bad, []);
  },
  async '写真の向き 1〜8 が、画面・PDF・画像で同じ'(R, open) {
    const p = await kit(open), r = await p.ev(async () => {
      const { M, G, run, pdf, draw, px, near, photo, takeAll, screen } = K, files = []; for (let o = 1; o <= 8; o++) files.push(await photo(`o${o}.jpg`, 600, 400, { orient: o })); const ph = await takeAll(files), out = [];
      const col = { tl: [255, 0, 0], tr: [0, 255, 0], bl: [0, 0, 255], br: [255, 255, 0] }, test = (c, v, k, turn, tag) => { const at = (u, w) => px(c, (v.x + v.w * u) * k, (v.y + v.h * w) * k), C = [at(.05, .05), at(.95, .05), at(.95, .95), at(.05, .95)], W = [col.tl, col.tr, col.br, col.bl]; for (let i = 0; i < 4; i++) if (!near(C[i], W[(i - turn / 90 + 4) % 4], 60)) { out.push([tag, i, C[i]]); break; } };
      for (const turn of [0, 90, 270]) for (const mode of ['raw', 'crop']) {
        const b = M.newBook(); b.photos = ph.map(q => ({ ...q, turn })); if (ph.some(q => q.w !== 600 || q.h !== 400)) out.push('大きさ');
        b.pages = ph.map(q => { const g = M.newPage(2, [q.id]); return mode === 'raw' ? g : { ...g, items: g.items.map(i => ({ ...i, fit: 'cover' })) }; });
        const doc = await pdf((await run('pdf', b, { unit: 'single', bleed: 3, dpi: mode === 'raw' ? 0 : 350, quality: .95 })).blob), sh = G.sheetsOf(b, 'single'), jp = (await run('images', b, { unit: 'single', dpi: 50, type: 'image/png', base: 'x' }));
        for (let i = 0; i < 8; i++) {
          const L = K.layoutPage(b, sh[i].faces[0].slot, { face: K.face, photo: id => b.photos.find(x => x.id === id) }), it = L.items[0].view, v = mode === 'raw' ? it.draw : it.clip, tag = `${mode} 回す${turn} 向き${i + 1}`;
          if (mode === 'crop') { const c = await draw(doc, i + 1, 2), s = await screen(b, sh[i], 2, 3); const d = K.diff(c, s); if (d > .01) out.push([tag, '画面との違い', d]); continue; }
          test(await draw(doc, i + 1, 2), { ...v, x: v.x + 3, y: v.y + 3 }, 2, turn, tag + ' PDF'); test(await screen(b, sh[i], 2), v, 2, turn, tag + ' 画面');
        }
      }
      return out;
    }); R.eq('すべて同じ向き', r, []);
  },
  async '縦書き・横書き（Zen）：画面と PDF が一致し、字を取り出せる'(R, open) { await typeset(R, open, [['zenmin', 400], ['zenmin', 700], ['zengo', 300], ['zengo', 500]], true); },
  async '縦書き・横書き（BIZ UDP）：画面と PDF が一致し、字を取り出せる'(R, open) { await typeset(R, open, [['bizmin', 400], ['bizmin', 700], ['bizgo', 400], ['bizgo', 700]]); },
  async '見開きの分割・ノド側の塗り足し・右開き'(R, open) {
    const p = await kit(open), r = await p.ev(async () => {
      const { M, G, run, pdf, draw, px, near, photo, takeAll } = K, out = [], ph = await takeAll([await photo('a.jpg', 1500, 1000)]);
      for (const bind of ['left', 'right']) {
        const b = M.newBook({ bind }); b.photos = ph; b.pages = [M.newPage(10), M.newPage(8, [ph[0].id]), M.newPage(1, [ph[0].id])];
        const one = await pdf((await run('pdf', b, { unit: 'single', bleed: 3, quality: .95 })).blob), two = await pdf((await run('pdf', b, { unit: 'spread', bleed: 3, quality: .95 })).blob); if (one.numPages !== 4 || two.numPages !== 3) out.push(['ページ数', one.numPages, two.numPages]);
        const k = 2, w = await draw(two, 2, k), L = await draw(one, bind === 'left' ? 2 : 3, k), Rr = await draw(one, bind === 'left' ? 3 : 2, k); // 2 ページ目は、左開きなら左、右開きなら右
        if (w.width !== (420 + 6) * k || L.width !== 216 * k) out.push(['幅', w.width, L.width]);
        let worst = 0; for (let y = 10; y < L.height; y += 23) for (let x = 2; x < L.width - 2; x += 7) { const a = px(w, x, y), c = px(L, x, y), e = px(w, x + 210 * k, y), f = px(Rr, x, y); worst = Math.max(worst, ...a.map((v, i) => Math.abs(v - c[i])), ...e.map((v, i) => Math.abs(v - f[i]))); }
        out.push([bind, worst < 90 ? '一致' : worst]);
      } return out;
    }); R.eq('左右の半分が、見開きの絵とノドの 3 mm まで一致', r, [['left', '一致'], ['right', '一致']]);
  },
  async '切り抜いた部分・位置情報・あとに付いたデータが残らない'(R, open) {
    const p = await kit(open), r = await p.ev(async () => {
      const { M, run, photo, takeAll, rawBytes, find, jpegs } = K, f = await photo('g.jpg', 900, 600, { gps: true, model: 'SECRETCAM', tail: 'TRAILSECRET' }), src = await rawBytes(f), ph = await takeAll([f]), b = M.newBook(); b.photos = ph;
      b.pages = [M.newPage(2, [ph[0].id]), { ...M.newPage(1, [ph[0].id]) }]; b.pages[1].items[0] = { ...b.pages[1].items[0], z: 2, cx: 0, cy: 0 };
      const x = await rawBytes((await run('pdf', b, { unit: 'single', bleed: 3, quality: .95 })).blob), im = jpegs(x), sz = []; for (const j of im) { const q = await createImageBitmap(new Blob([j], { type: 'image/jpeg' })); sz.push([q.width, q.height]); }
      const z = await rawBytes((await run('images', b, { unit: 'single', dpi: 72, type: 'image/jpeg', quality: .9, base: 'x' })).blob);
      return { src: find(src, 'SECRET'), pdf: find(x, 'SECRET') + find(x, 'Exif'), img: find(z, 'SECRET') + find(z, 'Exif'), sz };
    }); R.eq('元の写真には印がある', r.src >= 3, true); R.eq('PDF に残らない', r.pdf, 0); R.eq('画像に残らない', r.img, 0); R.eq('1 枚目はそのまま、2 枚目は見える所だけ', [r.sz[0], r.sz[1][0] < 300 && r.sz[1][1] <= 301], [[900, 600], true]);
  },
  async '透明のある写真と、ほかの色空間でない PNG・WebP'(R, open) {
    const p = await kit(open), r = await p.ev(async () => {
      const { M, G, run, pdf, draw, px, photo, takeAll, screen, diff } = K, ph = await takeAll([await photo('t.png', 600, 600, { clear: true, type: 'image/png' }), await photo('w.webp', 600, 400, { type: 'image/webp' })]), b = M.newBook({ preset: 'SQ' }); b.photos = ph; b.bg = '#224466'; b.pages = [M.newPage(2, [ph[0].id]), M.newPage(2, [ph[1].id])];
      const doc = await pdf((await run('pdf', b, { unit: 'single', bleed: 0, quality: .95 })).blob), sh = G.sheetsOf(b, 'single'); return { alpha: ph.map(q => !!q.alpha), d: [diff(await draw(doc, 1, 3), await screen(b, sh[0], 3)), diff(await draw(doc, 2, 3), await screen(b, sh[1], 3))] };
    }); R.eq('透明の印', r.alpha, [true, false]); R.is('背景が透けて見える', r.d.every(v => v < .01), r.d);
  },
};
