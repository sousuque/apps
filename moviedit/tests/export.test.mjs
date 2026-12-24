// 書き出したファイルそのものを確かめる
import { ready } from './lib.mjs';
// 番号の分かる動画（左 1.5 秒は a、そのあとは b）と字幕を置く
const setup = async () => {
  await T.fresh(); const a = await T.add(await T.video({ name: 'a', sec: 1.5, hue: 0 })), b = await T.add(await T.video({ name: 'b', sec: 1.5, hue: 120 })); addClip(a, 0); addClip(b, null);
  await importSubtitles(new File(['1\n00:00:00,500 --> 00:00:01,200\nはじめの<b>字幕</b>\n\n2\n00:00:01,500 --> 00:00:02,500\n2 つめ\n改行\n'], 'a.srt')); zoomFit(); seekTo(0);
};
export default {
  async GIF(R, open) {
    const p = await ready(open); await p.ev(setup);
    await p.ev(() => showExport()); await p.click('[data-exkind="gif"]'); await p.click('[data-exgw="320"]'); await p.click('[data-exgf="10"]'); R.is('音がないことと大きさが出る', (await p.ev(() => $('#exFmt').textContent)) === 'GIF（320×180・音なし）'); await p.shot('gif'); await p.click('[data-exsub="none"]'); await p.click('#exGo'); await p.until(() => __made.length && !EXJ);
    const read = () => p.ev(async () => { const f = __made.at(-1), d = new ImageDecoder({ data: await f.arrayBuffer(), type: 'image/gif' }); await d.completed; await d.tracks.ready; const n = d.tracks.selectedTrack.frameCount, o = []; let us = 0; for (let i = 0; i < n; i++) { const { image: v } = await d.decode({ frameIndex: i }), c = new OffscreenCanvas(v.displayWidth, v.displayHeight); c.getContext('2d').drawImage(v, 0, 0); const r = T.read(c); o.push([r.n, ...r.band.slice(0, 3)]); us += v.duration; v.close(); } return { name: f.name, size: f.size, n, rep: d.tracks.selectedTrack.repetitionCount, sec: us / 1e6, w: d.tracks.selectedTrack.frameCount && (await d.decode({ frameIndex: 0 })).image.displayWidth, o }; });
    let g = await read(); R.is('コマ数・長さ・くり返し・大きさ', g.name.endsWith('.gif') && g.n === 30 && Math.abs(g.sec - 3) < .02 && g.rep === Infinity | g.rep === null && g.w === 320, g); R.eq('コマの中身が、時刻と合う', g.o.map(v => v[0]), Array.from({ length: 30 }, (_, i) => (i * 3) % 45)); R.is('色が合う', g.o.slice(0, 15).every(v => v[1] > 200 && v[2] < 60) && g.o.slice(15).every(v => v[2] > 200 && v[1] < 60), g.o);
    // 端数のあるコマ数・1 回だけ・グラデーションの色
    await p.ev(async () => { await T.fresh(); const c = new OffscreenCanvas(640, 360), x = c.getContext('2d'), k = x.createLinearGradient(0, 0, 640, 360); k.addColorStop(0, '#103060'); k.addColorStop(.5, '#e0a060'); k.addColorStop(1, '#f0f0ff'); x.fillStyle = k; x.fillRect(0, 0, 640, 360); addClip(await T.add(new File([await c.convertToBlob()], 'g.png', { type: 'image/png' })), 0); edit('t', () => { S.project.clips[0].out = 1; }); Object.assign(EX, { kind: 'gif', range: 'all' }); Object.assign(EX.gif, { w: 480, f: 15, loop: false, dither: true }); __made.length = 0; await startExport(); });
    g = await read(); R.is('1 秒 15 コマでも、長さが合う', g.n === 15 && Math.abs(g.sec - 1) < .011 && !g.rep, g); R.is('なめらかな色の移り変わりも、もとの色に近い', await p.ev(async () => { const d = new ImageDecoder({ data: await __made[0].arrayBuffer(), type: 'image/gif' }), v = (await d.decode({ frameIndex: 0 })).image, sm = s => { const c = new OffscreenCanvas(24, 14), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, 24, 14); return x.getImageData(0, 0, 24, 14).data; }, a = sm(v), b = sm(await T.still(.5)); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m < 14; })); R.is('止まっている絵は、ほとんど増えない', g.size < 2.2e5, g.size);
    await p.ev(() => { Object.assign(EX, { kind: 'video' }); });
  },

  async 遅れて届く調べの結果(R, open) { // 形式を調べ終わる前に種類を切り替えても、前の結果で書き換えない
    const p = await ready(open); await p.ev(setup); const r = await p.ev(async () => {
      const keep = MB, slow = { ...MB }; Object.setPrototypeOf(slow, Object.getPrototypeOf(MB)); slow.canEncodeVideo = async (...a) => { await __wait(400); return false; }; MB = slow; EX.kind = 'video'; showExport(); await __wait(50); $('[data-exkind="gif"]').click(); await __wait(900); const o = [$('#exFmt').textContent, $('#exGo').disabled]; MB = keep; dlg.close(); EX.kind = 'video'; return o;
    }); R.is('GIF の欄は、そのまま', r[0].startsWith('GIF') && r[1] === false, r);
  },
  async 画像(R, open) {
    const p = await ready(open); await p.ev(setup); await p.ev(() => { seekTo(1); showExport(); }); await p.click('[data-exkind="image"]'); R.near('再生ヘッドのコマから始まる', await p.ev(() => EX.img.t), 1, .001);
    await p.ev(() => { const s = $('#exImgS'); s.value = 'yt'; s.onchange(); }); await p.ev(() => __wait(400)); await p.shot('thumb'); await p.click('#exGo'); await p.until(() => __made.length);
    const img = () => p.ev(async () => { const f = __made.at(-1), b = await createImageBitmap(f), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); return { name: f.name, type: f.type, size: f.size, w: b.width, h: b.height, n: T.read(c).n }; });
    let r = await img(); R.is('YouTube の大きさの JPEG', r.name.endsWith('.jpg') && r.type === 'image/jpeg' && r.w === 1280 && r.h === 720 && r.size < 2e6 && Math.abs(r.n - 30) <= 1, r);
    await p.ev(async () => { Object.assign(EX.img, { type: 'png', size: 'project', t: 2 }); await startExport(); }); r = await img(); R.is('PNG・プロジェクトの大きさ', r.type === 'image/png' && r.w === 640 && r.h === 360 && Math.abs(r.n - 15) <= 1, r); await p.ev(async () => { Object.assign(EX.img, { type: 'webp', size: '1080x1920' }); EX.fit = 'cover'; await startExport(); }); r = await img(); R.is('WebP・縦', r.type === 'image/webp' && r.w === 1080 && r.h === 1920, r);
    R.is('2 MB を超えるときは、画質を下げて収める', await p.ev(async () => { await T.fresh(1280, 720); const c = new OffscreenCanvas(1280, 720), x = c.getContext('2d'), d = x.createImageData(1280, 720); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255; x.putImageData(d, 0, 0); addClip(await T.add(new File([await c.convertToBlob()], 'n.png', { type: 'image/png' })), 0); const big = await makeThumb(0, 1280, 720, { type: 'jpeg', q: 100 }), ok = await makeThumb(0, 1280, 720, { type: 'jpeg', q: 100 }, 2e6); return big.blob.size > 2e6 && ok.blob.size <= 2e6 || [big.blob.size, ok.blob.size].join(); }).then(v => { if (v !== true) console.log('  ', v); return v === true; })); await p.ev(() => { EX.kind = 'video'; EX.fit = 'contain'; });
  },

  async コーデック(R, open) {
    const p = await ready(open); await p.ev(setup);
    for (const codec of ['hevc', 'av1']) {
      const ok = await p.ev(async c => !!await detectFormat(640, 360, 4e6, c), codec);
      if (!ok) { console.log(`  ${codec} は、この PC では書き出せないので飛ばす`); continue; }
      const r = await p.ev(async codec => { EX.codec = codec; EX.subs = 'none'; const f = await T.export({ mbps: 4 }); EX.codec = 'avc'; EX.subs = 'burn'; const inp = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack(), at = await inp.getPrimaryAudioTrack(), fr = await T.frames(f, [.5, 2.02]), g = fr[0].getContext('2d'), px = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3); return { codec: await vt.getCodec(), audio: await at.getCodec(), w: await vt.getDisplayWidth(), h: await vt.getDisplayHeight(), n: fr.map(c => T.read(c).n), dur: await inp.computeDuration(), rim: [px(600, 180), px(600, 358), px(600, 359), px(639, 180)] }; }, codec);
      if (codec === 'hevc') R.is('  縦横に余りのある大きさでも、見せる大きさが合う', await p.ev(async () => { const c = frameSource(854, 470, 'hevc', { bitrate: 4e6 }), o = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }); o.addVideoTrack(c.src); await o.start(); c.x.fillStyle = '#c04040'; c.x.fillRect(0, 0, 854, 470); for (let i = 0; i < 4; i++) await c.add(i / 30, 1 / 30); await o.finalize(); const [f] = await T.frames(new File([o.target.buffer], 'x'), [.05]), g = f.getContext('2d'), a = g.getImageData(853, 469, 1, 1).data; return f.width === 854 && f.height === 470 && Math.abs(a[0] - 192) < 6 && Math.abs(a[1] - 64) < 6; }));
      R.is(`${codec}：種類・大きさ・長さ`, r.codec === codec && r.audio === 'aac' && r.w === 640 && r.h === 360 && Math.abs(r.dur - 3) < .1, r); R.near(`${codec}：コマ`, r.n, [15, 15], 1); R.is(`${codec}：端がにじまない`, r.rim.every(c => c.every((v, i) => Math.abs(v - r.rim[0][i]) < 16)), r.rim);
    }
    // 使えないときは、理由を出して選べない
    await p.ev(async () => { const real = MB.canEncodeVideo; window.__no = true; const d = detectFormat; detectFormat = async (w, h, b, c) => (c === 'hevc' || c === 'av1' ? null : d(w, h, b, c)); window.__back = () => { detectFormat = d; }; EX.codec = 'hevc'; showExport(); await __wait(500); }); const s = await p.ev(() => [...$('#exCodec').options].map(o => [o.value, o.disabled])); R.eq('使えないコーデックは選べない', s, [['avc', false], ['hevc', true], ['av1', true]]); R.is('理由が出て、H.264 に戻る', await p.ev(() => !$('#exCodecNo').hidden && $('#exCodecNo').textContent.includes('書き出せません') && EX.codec === 'avc' && !$('#exGo').disabled)); await p.shot('codec'); await p.ev(() => { __back(); dlg.close(); });
  },

  async 字幕トラック(R, open) {
    const p = await ready(open); await p.ev(setup);
    // できたファイルの箱を、アプリとは別の読み方でたどる
    await p.ev(() => {
      T.boxes = async file => {
        const u = new Uint8Array(await file.arrayBuffer()), v = new DataView(u.buffer), str = (a, b) => String.fromCharCode(...u.subarray(a, b)), out = { top: [], subs: [], fileEnd: u.length };
        const kids = (a, b) => { const l = []; for (let p = a; p < b;) { let n = v.getUint32(p), h = 8; if (n === 1) { n = Number(v.getBigUint64(p + 8)); h = 16; } if (n < 8) throw new Error('箱の大きさ'); l.push({ t: str(p + 4, p + 8), a: p + h, b: p + n }); p += n; } return l; }, find = (l, t) => l.find(x => x.t === t);
        const top = kids(0, u.length); out.top = top.map(x => x.t); out.end = top.at(-1).b;
        for (const t of kids(find(top, 'moov').a, find(top, 'moov').b).filter(x => x.t === 'trak')) {
          const k = kids(t.a, t.b), md = kids(find(k, 'mdia').a, find(k, 'mdia').b), hd = find(md, 'hdlr'), mh = find(md, 'mdhd'); if (str(hd.a + 8, hd.a + 12) !== 'sbtl') continue;
          const st = kids(find(kids(find(md, 'minf').a, find(md, 'minf').b), 'stbl').a, find(kids(find(md, 'minf').a, find(md, 'minf').b), 'stbl').b), q = n => find(st, n).a, sz = q('stsz'), n = v.getUint32(sz + 8), scale = v.getUint32(mh.a + 12), lc = v.getUint16(mh.a + 20); let at = Number(v.getBigUint64(q('co64') + 8)), tm = 0; const durs = [], tt = q('stts'); for (let i = 0; i < v.getUint32(tt + 4); i++) for (let j = 0; j < v.getUint32(tt + 8 + i * 8); j++) durs.push(v.getUint32(tt + 12 + i * 8));
          const cues = []; for (let i = 0; i < n; i++) { const len = v.getUint32(sz + 12 + i * 4), tl = v.getUint16(at), text = new TextDecoder().decode(u.subarray(at + 2, at + 2 + tl)); if (tl) cues.push([tm / scale, (tm + durs[i]) / scale, text, len > tl + 2 ? str(at + 2 + tl + 4, at + 2 + tl + 8) + v.getUint16(at + 2 + tl + 8) + ':' + v.getUint16(at + tl + 12) + '-' + v.getUint16(at + tl + 14) + ':' + u[at + tl + 18] : '']); tm += durs[i]; at += len; }
          out.subs.push({ lang: String.fromCharCode((lc >> 10 & 31) + 96, (lc >> 5 & 31) + 96, (lc & 31) + 96), entry: str(q('stsd') + 12, q('stsd') + 16), dur: tm / scale, cues, id: v.getUint32(find(k, 'tkhd').a + 12) });
        }
        out.next = v.getUint32(find(kids(find(top, 'moov').a, find(top, 'moov').b), 'mvhd').b - 4); return out;
      };
      T.lit = c => { const d = c.getContext('2d').getImageData(150, 290, 340, 60).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++; return n; };
    });
    const plays = f => p.ev(async i => { const f = i === 'opfs' ? await loadMediaFile('subtest') : __made[0], fr = await T.frames(f, [.2, 1.02, 2.52]), v = loadVideoEl(URL.createObjectURL(f)); await waitEvent(v, 'loadedmetadata'); await seekVideo(v, 1); const s = await T.sound(f); return { n: fr.map(c => T.read(c).n), v: [v.videoWidth, +v.duration.toFixed(1)], hits: T.hits(s, 48000, .2).length, lit: fr.map(T.lit), sm: T.lit((await T.frames(f, [.8]))[0]) }; }, f);
    await p.ev(() => showExport()); await p.click('[data-exsub="track"]'); await p.shot('exsubs'); await p.ev(() => dlg.close());
    const base = await p.ev(async () => { EX.subs = 'burn'; const f = await T.export({ mbps: 4 }); return T.lit((await T.frames(f, [.8]))[0]); });
    const a = await p.ev(async () => { EX.subs = 'track'; const f = await T.export({ mbps: 4 }); return T.boxes(f); }); R.eq('字幕の時刻と文字（太字の範囲つき）', a.subs.map(s => [s.entry, s.lang, s.cues]), [['tx3g', 'jpn', [[.5, 1.2, 'はじめの字幕', 'styl1:4-6:1'], [1.5, 2.5, '2 つめ\n改行', '']]]]); R.is('箱のつながりと番号が正しい', a.end === a.fileEnd && a.next === a.subs[0].id + 1 && Math.abs(a.subs[0].dur - 3) < .01, a);
    const pa = await plays(0); R.near('映像の中身は変わらない', pa.n, [6, 30, 30], 1); R.is('音も残り、動画として再生できる', pa.v[0] === 640 && pa.v[1] === 3 && pa.hits === await p.ev(async () => { const f = await T.export({ mbps: 4, name: 'none' }); return T.hits(await T.sound(f), 48000, .2).length; }), pa); R.is('絵には字幕を焼き込まない', pa.sm < base / 4 && base > 100, [pa.sm, base]);
    // ファイルへ直接書くとき（目次が後ろに来る）。範囲を決めた書き出し
    await p.ev(async () => { EX.subs = 'both'; S.project.inPoint = 1; S.project.outPoint = 3; EX.range = 'inout'; const w = await (await (await opfsDir('media')).getFileHandle('subtest', { create: true })).createWritable(), st = exportSettings(); await runVideoExport({ ...st, bitrate: 4e6 }, await detectFormat(st.w, st.h, 4e6), 'x', w); EX.range = 'all'; S.project.inPoint = S.project.outPoint = null; });
    const b = await p.ev(async () => T.boxes(await loadMediaFile('subtest'))); R.is('目次が後ろのファイルでも、つながりが正しい', b.top.join() === 'ftyp,mdat,moov,mdat' && b.end === b.fileEnd, b); R.near('範囲の頭を 0 とした時刻になる', b.subs[0].cues.flatMap(c => c.slice(0, 2)), [0, .2, .5, 1.5], .002); const pb = await p.ev(async () => { const f = await loadMediaFile('subtest'), fr = await T.frames(f, [.02, 1.02]); return { n: fr.map(c => T.read(c).n), lit: T.lit(fr[1]) }; }); R.is('「両方」なら、絵にも焼き込む', pb.lit > 20 && Math.abs(pb.n[0] - 30) <= 1, pb);
    // 2 つの字幕トラックから選ぶ・入れない・複合クリップの中の字幕
    const c = await p.ev(async () => { await importSubtitles(new File(['1\n00:00:00,100 --> 00:00:02,900\nEnglish <i>text</i>\n'], 'b.srt')); EX.subs = 'track'; EX.subIds = null; const two = await T.boxes(await T.export({ mbps: 2 })); EX.subIds = new Set([tracksOf('subtitle')[1].id]); const one = await T.boxes(await T.export({ mbps: 2 })); EX.subIds = null; return [two.subs.map(s => s.lang), one.subs.map(s => [s.lang, s.cues[0][2]])]; }); R.eq('2 つのトラックを入れる・片方だけ入れる', c, [['jpn', 'eng'], [['eng', 'English text']]]);
    const d = await p.ev(async () => { EX.subs = 'none'; const f = await T.export({ mbps: 4 }), n = T.lit((await T.frames(f, [.8]))[0]), k = await T.boxes(f), still = T.lit(await T.still(.8)); EX.subs = 'burn'; return [n, k.subs.length, still]; }); R.is('「入れない」なら絵にもトラックにも入らず、画面の表示は変わらない', d[0] < base / 4 && d[1] === 0 && d[2] > 100, d);
    // WebM
    const w = await p.ev(async () => { EX.subs = 'track'; const df = detectFormat; detectFormat = async () => ({ container: 'webm', vcodec: 'vp9', acodec: 'opus', label: '', ext: 'webm', mime: 'video/webm' }); formatInfo = null; const f = await T.export({ mbps: 2 }); detectFormat = df; EX.subs = 'burn'; const t = new TextDecoder('latin1').decode(await f.arrayBuffer()); return [f.name, /[SD]_(TEXT\/WEBVTT|WEBVTT\/SUBTITLES)/.test(t), t.includes('English')]; }); R.eq('WebM では WebVTT のトラックになる', w, ['out.webm', true, true]);
  },

  async 端の色(R, open) {
    const p = await ready(open);
    // 1 色の絵を書き出し、いちばん下の行と右の列が、真ん中と同じ色になっているか
    for (const [w, h] of [[640, 360], [854, 480], [1920, 1080], [640, 368]]) {
      const r = await p.ev(async (w, h) => {
        await T.fresh(w, h, 30); const m = await T.add(await T.image('#808080', 'g', w, h)); addClip(m, 0); edit('t', () => { S.project.clips[0].out = .3; });
        const f = await T.export({ mbps: 8 }), [c] = await T.frames(f, [.1]), g = c.getContext('2d'), px = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3), inp = new MB.Input({ source: new MB.BlobSource(f), formats: MB.ALL_FORMATS }), vt = await inp.getPrimaryVideoTrack();
        const v = loadVideoEl(URL.createObjectURL(f)); await seekVideo(v, .1); const g2 = new OffscreenCanvas(v.videoWidth, v.videoHeight).getContext('2d'); for (let i = 0; i < 100; i++) { g2.drawImage(v, 0, 0); if (g2.getImageData(w >> 1, h >> 1, 1, 1).data[3] === 255) break; await __wait(20); } const pv = (x, y) => [...g2.getImageData(x, y, 1, 1).data].slice(0, 3);
        return { size: [c.width, c.height, v.videoWidth, v.videoHeight, await vt.getDisplayWidth(), await vt.getDisplayHeight()], mid: px(w >> 1, h >> 1), edge: [px(w >> 1, h - 1), px(w >> 1, h - 2), px(w - 1, h >> 1), px(w - 2, h >> 1), px(w - 1, h - 1), pv(w >> 1, h - 1), pv(w - 1, h >> 1)] };
      }, w, h);
      R.eq(`${w}×${h}：大きさ`, r.size, [w, h, w, h, w, h]);
      R.is(`${w}×${h}：下の行と右の列がにじまない`, r.edge.every(c => c.every((v, i) => Math.abs(v - r.mid[i]) <= 3)), r);
    }
    // 逆再生で作る素材も同じ
    const r = await p.ev(async () => { await T.fresh(300, 180); const m = await T.add(await T.video({ name: 'a', sec: 1, w: 300, h: 180, hue: 40 })); addClip(m, 0); await reverseClips(); const x = mediaById(clipsOn('v1')[0].mediaId), s = await frameAt(x, .5, true), g = new OffscreenCanvas(300, 180).getContext('2d'); g.drawImage(s, 0, 0); const px = (u, v) => [...g.getImageData(u, v, 1, 1).data].slice(0, 3); return { size: [x.width, x.height], a: px(270, 90), b: px(270, 179), c: px(299, 90), n: T.read(s).n }; });
    R.eq('逆再生の素材の大きさ', r.size, [300, 180]); R.is('逆再生の素材の端がにじまない', [r.b, r.c].every(c => c.every((v, i) => Math.abs(v - r.a[i]) <= 8)), r); R.near('逆再生のコマ', r.n, 14, 1);
  },
};
