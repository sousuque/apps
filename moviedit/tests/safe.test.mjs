// 作品ファイルから来る値が、画面を作る文字列にそのまま入らないことを、項目を 1 種類ずつ入れ替えて確かめる
import { ready } from './lib.mjs';

// 使っている項目をひととおり持つ作品を作り、項目を組に分け、画面を順に開く道具を置く
export const setup = async () => {
  await T.fresh(); S.project.name = '確認';
  const v = await T.add(await T.video({ name: 'a', sec: 2, w: 160, h: 90 })), im = await T.add(await T.image('#c08040', 'img', 80, 40)), tn = await T.add(T.wav(T.tone(2, 330, .3), 'tone'));
  addClip(v, null); addClip(im, null, 'v1');
  const [a, b] = clipsOn('v1'); ensureMotion(a); ensureMotion(b);
  a.keyframes['transform.scale'] = [{ s: 0, v: 100, ease: 'easeInOut' }, { s: 1, v: 160, ease: 'linear' }]; a.fit = 'blurFill';
  putTransition('v1', a, b, 'crossfade', .5);
  addClip(tn, 0, addTrack('audio').id);
  const t = selClips()[0]; t.keyframes = { 'audio.pan': [{ s: 0, v: -100, ease: 'linear' }] }; t.duck = { volume: 0, kf: null, db: 12 };
  addGen('text', { preset: 'telop', content: 'あ' }, null, 0); addGen('shape', { shape: 'arrow' }, null, 0); addGen('shape', { shape: 'roundrect' }, null, 0); addGen('color', {}, null, 0); addGen('censor', { mode: 'fill' }, null, 0);
  await importSubtitles(new File(['1\n00:00:00,000 --> 00:00:01,000\n字幕\n'], 'a.srt')); setOver(S.project.clips.at(-1), 'color', '#ff0000');
  S.project.luts = [{ id: 'l1', name: '色', file: 'lutsafe1', link: { app: 'imagedit', doc: 'd', docName: 'n', sub: null, opts: { a: 1 } } }];
  const d = new Uint16Array(24); lutRt.set('lutsafe1', { size: 2, data: d }); await persistMedia('lutsafe1', new File([d], 'l')); a.filters.lut = 'l1';
  const M = S.project.media;
  M[0].mark = { in: .2, out: 1.5 };
  M[1].link = { app: 'atelia', doc: 'd', docName: 'n', sub: 's', opts: { a: 1 } };
  M[2].link = { app: 'melodix', doc: 'd', docName: 'n', sub: null, opts: {} };
  M[2].music = { bpm: 120, sig: [4, 4], dur: 2000, lines: [{ id: 'bar', name: '小節', t: [0, 500], v: [90, 90] }] }; M[2].marks = { clip: t.id, line: 'bar', every: 1 };
  PROJ.folders = [{ id: 'f', name: 'F', parent: '' }, { id: 'g', name: 'G', parent: 'f' }]; M[1].folder = 'f';
  setTrackH(track('v1'), 100); track('v1').name = '主';
  addMarker(); S.project.markers.push({ id: 'mb', time: 1, name: 'x', color: '#2fb2a8', beat: tn });
  S.project.inPoint = 0; S.project.outPoint = 2; S.project.score = { key: 'k', a: 0, b: 2, was: 1 };
  clipsOn('a1')[0].groupId = clipsOn('v1')[0].groupId = 'grp';
  const n = clipsOn('v1')[0]; edit('t', () => setRamp(n, [{ s: 0, v: 1 }, { s: 2, v: 2 }]));
  // 新しい項目を足したら、ここにも足す
  t.audio.eq = { hp: 80, lp: 9000, off: false, bands: [{ f: 100, g: 3, q: 1 }, { f: 300, g: 0, q: 1 }] }; t.audio.nr = 40; n.blend = 'screen'; n.masks = [{ id: 'k1', form: 'rect', x: 0, y: 0, w: 50, h: 40, r: 0, feather: 5, expand: 1, opacity: 90, invert: false, off: false }, { id: 'k2', form: 'path', x: 0, y: 0, w: 50, h: 40, r: 0, feather: 5, expand: 0, opacity: 100, smooth: true, pts: [[0, -.5], [.5, .5], [-.5, .5]] }]; n.key = { color: '#00ff00', tol: 20, soft: 10, shade: 30, spill: 50, choke: 5, off: false }; n.grade = { curve: { m: [[0, 0], [.5, .6], [1, 1]], r: [[0, .1], [1, 1]] }, wheel: { lift: [.1, 0, .1], gain: [0, .1, 0] }, sharp: 50, sharpR: 2 }; stabRt.set('stabsafe', new Float32Array(50)); await persistMedia('stabsafe', new File([stabRt.get('stabsafe')], 's')); n.stab = { file: 'stabsafe', media: n.mediaId, a: 0, b: 2, smooth: 50, limit: 130, fix: false }; n.fx = { shake: { amount: 10, speed: 3, rot: 5, fit: true, seed: 3 }, glitch: { amount: 20, speed: 9, split: 10, lines: 10, seed: 4 }, mblur: { angle: 90 } }; { const z = addGen('adjust'); z.grade = { sharp: 10 }; z.fx = { glitch: { amount: 20, speed: 9, split: 10, lines: 10, seed: 4 } }; } n.keyframes['masks.0.x'] = [{ s: 0, v: 1, ease: 'linear' }];
  let e = null; edit('t', () => { e = addSeq('下', cloneSeqData(PROJ)); });
  edit('t', () => { S.project.clips.push(makeClip(seqMedia(e.id), addTrack('video').id, 0)); });
  await flushSave();
  window.__src = projectJson();
  // 同じ形の項目は、まとめて 1 つの組にする（クリップは種類ごと）
  const groups = new Map(), put = (k, path) => { k = k.replace('.seqs[].data.', '.'); (groups.get(k) || groups.set(k, []).get(k)).push(path); }; // 開いていないタイムラインの中も、一緒に入れ替える
  const walk = (o, path, name) => {
    for (const k of Object.keys(o)) {
      const x = o[k], at = [...path, k], nm = name + (Array.isArray(o) ? `[${x?.kind || x?.type || ''}]` : '.' + k);
      if (x && typeof x === 'object') { put(nm + ' 全体', at); walk(x, at, nm); } else put(nm, at);
      if (/keyframes$|over$|opts$/.test(name)) put(nm + ' の名前', [...at, null]); // 名前が決まっていない所
    }
  };
  walk(JSON.parse(__src), [], '');
  window.__groups = [...groups];
  window.__bad = (name, i) => `x${i}"><b data-xss="1"></b><img src=x onerror="window.__xss=1">'${name}`;
};
// 画面に出る所をひととおり開き、紛れ込んだ所の名前を返す
export const tour = () => {
  window.__tour = async () => {
    const hit = [];
    const look = where => { if (document.querySelector('[data-xss]') || window.__xss) { hit.push(where); for (const e of $$('[data-xss]')) e.replaceWith(''); window.__xss = 0; } };
    const go = async (where, fn) => { try { await fn(); } catch { } look(where); if (dlg.open) dlg.close(); };
    await go('開く', () => { }); await go('タイムライン', () => renderTimeline());
    for (const c of S.project.clips.slice()) await go('クリップの設定', () => { S.selTr = null; S.sel = new Set([c.id]); maskSel = { id: c.id, i: 0 }; subScope = 'clip'; renderInspector(); updateSelOverlay(); subScope = 'track'; renderInspector(); });
    await go('いくつか選ぶ', () => { S.sel = new Set(S.project.clips.map(c => c.id)); renderInspector(); });
    await go('字幕をいくつか選ぶ', () => { S.sel = new Set(S.project.clips.filter(c => c.kind === 'subtitle').map(c => c.id)); renderInspector(); });
    for (const t of S.project.transitions.slice()) await go('トランジションの設定', () => { S.selTr = t.id; renderInspector(); });
    S.selTr = null; S.sel = new Set();
    for (const m of S.project.media.slice()) { await go('素材の設定', () => { S.selMedia = m.id; renderInspector(); }); await go('ソースモニター', () => openSource(m.id)); await go('ソースモニターを閉じる', () => showMonitor('program')); }
    S.selMedia = null;
    await go('作品の設定', () => renderInspector());
    await go('素材ビン', () => { renderBin(); renderFxBin(); renderSeqTabs(); });
    for (const d of (PROJ.folders || []).slice()) await go('フォルダー', () => openFolder(d.id));
    await go('未使用のみ', () => { BIN.unused = true; renderBin(); BIN.unused = false; BIN.dir = ''; renderBin(); });
    await go('フォルダーへ移動', () => askMove(S.project.media.map(m => m.id)));
    await go('トラックの名前', () => renameTrack(S.project.tracks[0].id)); await go('トラックの名前を終える', () => renaming?.(false));
    await go('履歴', () => { toggleHistory(true); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }); await go('履歴を閉じる', () => toggleHistory(false));
    await go('マーカーの一覧', () => showMarkers());
    for (const m of S.project.markers.slice()) await go('マーカー', () => editMarker(m.id));
    await go('書き出し', () => showExport()); await go('字幕の書き出し', () => showSubExport()); for (const f of ['edl', 'fcpxml', 'otio']) await go('ほかの編集ソフトへ', () => { XF.fmt = f; showExchange(); }); await go('新しいタイムライン', () => newSeqDialog());
    const one = (l, key) => l.filter((x, i) => l.findIndex(y => key(y) === key(x)) === i); // 種類ごとに 1 つずつ
    for (const t of one(S.project.tracks, t => t.type)) await go('トラックの音量', () => trackSettings(t.id));
    await go('ダッキング', () => { S.sel = new Set(S.project.clips.filter(isAudioClip).slice(-1).map(c => c.id)); showDuck(); });
    await go('効果の貼り付け', () => { S.sel = new Set(S.project.clips.map(c => c.id)); copySel(); showPasteAttrs(); });
    await go('拍をマーカーに', () => beatDialog(musicClip())); await go('自動字幕', () => showAutoSubs()); await go('プロキシ', () => proxyDialog()); await go('曲を付ける', () => scoreDialog());
    for (const c of S.project.clips.slice(0, 2)) await go('速度', () => { S.sel = new Set([c.id]); showSpeed(); });
    await go('見つからない素材', () => askRelink(S.project.media));
    for (const el of one($$('.clip', lanesEl), e => clipById(e.dataset.id)?.kind + isAudioClip(clipById(e.dataset.id)))) await go('右クリック', () => { const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); });
    for (const el of one($$('.tl-th', headsEl), e => track(e.dataset.track)?.type)) await go('見出しの右クリック', () => { const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); });
    for (const el of $$('#binGrid .card')) await go('素材の右クリック', () => { const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); });
    closeCtx();
    for (const id of seqIds()) await go('ほかのタイムライン', () => { openSeq(id); for (const c of one(S.project.clips, c => c.kind + isAudioClip(c))) { S.sel = new Set([c.id]); renderInspector(); } });
    return [...new Set(hit)];
  };
  // いくつかの組をまとめて入れ替えて開く。素材の読み込みは省く
  const rts = S.project.media.map(m => mediaRt.get(m.id));
  initMedia = async m => { const i = S.project.media.indexOf(m), rt = { ...rts[i], url: '' }; mediaRt.set(m.id, rt); renderBin(); return rt; };
  window.__try = async list => {
    const d = JSON.parse(__src);
    let n = 0;
    for (const [name, paths] of list.map(i => __groups[i])) for (const at of paths) {
      const key = at.at(-1) === null, w = key ? at.slice(0, -1) : at;
      let o = d;
      for (const k of w.slice(0, -1)) o = o?.[k];
      if (!o || typeof o !== 'object') continue;
      const bad = __bad(name.replace(/[^\w.]/g, ''), n++);
      if (key) o[bad] = o[w.at(-1)]; else o[w.at(-1)] = bad;
    }
    let err = '';
    await __wait(30); for (const e of $$('[data-xss]')) e.replaceWith(''); window.__xss = 0; // 前の回の名残を消す
    try { await loadProjectData(d, 'safe' + list[0], 1, true); } catch (e) { err = String(e.stack || e).split('\n').slice(0, 2).join(' '); }
    return { hit: await __tour(), err };
  };
};

// 時間がかかるので、前半と後半に分ける（別々に動かせる）
const half = part => async (R, open) => {
    const p = await ready(open);
    await p.ev(setup); await p.ev(tour);
    const n = await p.ev(() => __groups.length), bad = [], stuck = [];
    // 離れた所の 16 組ずつ。見つかったら、1 組ずつ調べ直す
    const K = 16, step = Math.ceil(n / K), one = async l => { const r = await p.ev(l => __try(l), l), nm = await p.ev(l => l.map(i => __groups[i][0]).join('、'), l); if (r.err) stuck.push(`${nm} ${r.err}`); return r.hit.length ? `${nm}（${r.hit.join('・')}）` : ''; };
    for (let i = part; i < step; i += 2) {
      const l = Array.from({ length: K }, (_, k) => i + k * step).filter(x => x < n);
      if (await one(l)) for (const x of l) { const h = await one([x]); if (h) bad.push(h); }
      if (bad.length > 60) break;
    }
    R.is(`${n} 種類の項目の半分のどれも、画面の部品として動かない`, !bad.length, bad); if (bad.length) console.log('  ' + bad.join('\n  '));
    R.is('壊れた項目があっても、開ける', !stuck.length, stuck); if (stuck.length) console.log('  ' + stuck.join('\n  '));
    R.is('正しい作品は、1 文字も変えずに開く', await p.ev(async () => { await loadProjectData(JSON.parse(__src), 'safeok', 1, true); return projectJson() === __src; }));
    p.errors.length = 0; // 壊した値の計算で出る警告は、ここでは見ない
};
export default { '作品ファイルの値・前半': half(0), '作品ファイルの値・後半': half(1) };
