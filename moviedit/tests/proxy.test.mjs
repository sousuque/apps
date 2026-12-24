// プロキシ編集
import { ready, reopen, menu } from './lib.mjs';
const files = p => p.ev(async () => { const o = []; for await (const n of (await opfsDir('media')).keys()) o.push(n); return o.filter(n => n.startsWith('px-')).length; });
export default {
  async プロキシ(R, open) {
    const p = await ready(open);
    await p.ev(async () => {
      await T.fresh(1280, 720); const a = await T.add(await T.video({ name: 'a', hue: 0, sec: 4, w: 1280, h: 720, fine: true })), s = await T.add(await T.video({ name: 's', hue: 120, sec: 2 })); addClip(a, 0); addClip(s, null); zoomFit();
      const c = clipsOn('v1')[0]; ensureMotion(c); edit('t', () => { c.crop.top = 10; c.transform.rotation = 3; c.transform.scale = 90; }); await flushSave();
      // しまの濃さ（元の素材なら大きく、縮めたものなら小さい）
      T.fine = c => { const x = new OffscreenCanvas(c.width, c.height), g = x.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(Math.round(c.width * .84), Math.round(c.height * .82), Math.round(c.width * .08), 1).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i + 1]); hi = Math.max(hi, d[i + 1]); } return hi - lo; };
    });
    R.is('プロキシがなければ、ボタンは出ない', await p.ev(() => $('#pxBtn').hidden));
    const o = await p.ev(async () => { const c = await T.still(1); window.__o = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return { n: T.read(c).n, fine: T.fine(c) }; }); R.is('元の素材では、細かいしまが見える', o.fine > 150, o);
    // 作る
    const card = await p.ev(() => `#binGrid .card[data-id="${S.project.media[0].id}"]`); await menu(p, card, 'プロキシを作成…'); await p.click('[data-pxs="1"]'); await p.shot('proxy-dialog'); await p.click('#pxGo');
    await p.until(() => !!PX.now); R.is('作っている間も編集できる', await p.ev(() => { addMarker(); return S.project.markers.length === 1 && !$('#pxBtn').hidden; })); await p.key('Ctrl+Z');
    await p.until(() => !PX.now && S.project.media[0].proxy); R.eq('小さい動画ができて、表示が切り替わる', await p.ev(() => [S.project.media[0].proxy.w, S.project.media[0].proxy.h, PROJ.view.proxy, $('#pxBtn').getAttribute('aria-pressed'), S.project.media[1].proxy || null]), [640, 368, true, 'true', null]);
    const x = await p.ev(async () => { const c = await T.still(1), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let bad = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - __o[i]) > 60 || Math.abs(d[i + 1] - __o[i + 1]) > 60) bad++; return { n: T.read(c).n, fine: T.fine(c), bad: bad / (d.length / 4) }; });
    R.is('同じコマを、軽いほうで表示する', x.n === o.n && x.fine < 90, x); R.is('位置・大きさ・切り抜きは変わらない（違うのは縁と細かい所だけ）', x.bad < .06, x.bad); await p.shot('proxy-on');
    R.is('縁に、元の素材にない色が出ない', await p.ev(async () => { const c = await frameAt(S.project.media[0], 1), x = new OffscreenCanvas(c.width, c.height), g = x.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, c.height - 1, Math.round(c.width * .19), 1).data; let m = 0; for (let i = 0; i < d.length; i++) if (i % 4 < 3) m = Math.max(m, d[i]); return m < 8; }));
    R.eq('どのコマも同じ', await p.ev(async () => { const o = []; for (const t of [0, .5, 1.7, 3.9, 5]) o.push((await T.at(t)).n); return o; }), [0, 15, 51, 117, 30]);
    // 再生でも使う
    await p.ev(() => seekTo(0)); await p.key('Space'); const g = await p.ev(async () => { const o = []; for (let i = 0; i < 12; i++) { await __wait(130); o.push([S.t, T.read(cv).n]); } return { o, w: [...vpool.values()].map(v => v.videoWidth) }; }); await p.key('Space');
    R.is('再生中も小さい動画を使い、時計と合う', g.w.includes(640) && !g.w.includes(1280) && g.o.filter(x => x[0] > .4).filter(x => Math.abs(x[1] - x[0] * 30) <= 5).length >= 5, g);
    // 書き出し・PNG・フリーズフレーム・逆再生は元の素材
    const e = await p.ev(async () => { const f = await T.export({ mbps: 20 }), [c] = await T.frames(f, [1.01]); __made.length = 0; seekTo(1); await exportFramePng(); const png = await createImageBitmap(__made[0]); await freezeFrame(); const m = S.project.media.at(-1), fz = T.fine(mediaRt.get(m.id).bitmap); undo(); return { ex: T.fine(c), n: T.read(c).n, png: T.fine(png), fz }; }); R.is('書き出し・PNG・フリーズフレームは元の素材', e.ex > 120 && e.n === 30 && e.png > 150 && e.fz > 150, e);
    R.is('複合クリップの中も同じ', await p.ev(async () => { S.sel = new Set(S.project.clips.map(c => c.id)); makeCompound('x'); await readyStretch(); const a = T.fine(await T.still(1)), f = await T.export({ mbps: 20 }), [c] = await T.frames(f, [1.01]), b = T.fine(c); undo(); return a < 90 && b > 120; }));
    // 切り替え・ソースモニター・開き直し
    await p.click('#pxBtn'); R.is('元の素材に戻す', await p.ev(async () => T.fine(await T.still(1)) > 150 && !PROJ.view.proxy)); await p.click('#pxBtn');
    await p.dbl(card); R.is('ソースモニターでも使う', await p.ev(async () => { srcSeek(1); for (let i = 0; i < 300 && srcBusy; i++) await __wait(10); return T.read(srcCv).n === 30 && T.fine(srcCv) < 90; })); await p.ev(() => showMonitor('program'));
    await reopen(p); const mine = await p.ev(() => CUR); await p.until(() => !!mediaRt.get(S.project.media[0].id).px); await p.ev(() => { T.fine = c => { const x = new OffscreenCanvas(c.width, c.height), g = x.getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(Math.round(c.width * .84), Math.round(c.height * .82), Math.round(c.width * .08), 1).data; let lo = 255, hi = 0; for (let i = 0; i < d.length; i += 4) { lo = Math.min(lo, d[i + 1]); hi = Math.max(hi, d[i + 1]); } return hi - lo; }; }); R.is('開き直しても使う', await p.ev(async () => T.fine(await T.still(1)) < 90));
    await p.ev(() => gcMedia()); R.eq('使っているプロキシは片付けない', await files(p), 1);
    // やめる・消す・ないとき
    await p.ev(() => { PX.queue.push({ id: S.project.media[0].id, size: PX_SIZES[0], done: 0, token: PX.token }); runProxies(); }); await p.until(() => PX.now?.done > 0); await p.ev(() => cancelProxies()); await p.until(() => !PX.now); R.eq('途中でやめると、前のものが残る', [await p.ev(() => S.project.media[0].proxy.h), await files(p)], [368, 1]);
    const j = await p.ev(async () => { __made.length = 0; saveProjectFile(); return JSON.parse(await __made[0].text()).project; }); await p.ev(async j => { j.media[0].proxy.file = 'px-none'; await loadProjectData(j, uid(), 1, true); }, j); await p.until(() => !S.project.media[0].proxy); R.eq('プロキシのない端末で開くと、元の素材で表示する', await p.ev(async () => (await T.at(1)).n), 30);
    await p.goto('/moviedit/'); await p.until(() => storageOk && !$('#home').hidden && $$('[data-open]').length); await p.click(`[data-open="${mine}"]`); await p.until(() => CUR && !loadingProject && !!mediaRt.get(S.project.media[0]?.id)?.px);
    await menu(p, card, 'プロキシを削除'); await p.until(async () => { for await (const n of (await opfsDir('media')).keys()) if (n.startsWith('px-')) return false; return true; }); R.is('削除すると、ファイルも片付く', await p.ev(() => !S.project.media[0].proxy && $('#pxBtn').hidden));
  },
};
