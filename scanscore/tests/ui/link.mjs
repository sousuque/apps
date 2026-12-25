// ScoreNoter と Melodix への受け渡し：送る・受け取る・ここで直して戻す（../../applink.js）
import { ready, done, wait } from '../lib.mjs';
const demo = async open => { const p = await ready(open); await p.ev(() => { document.querySelector('#hDemo').click(); }); await done(p); return p; };
/* 送る画面で「送る」を押し、結果の文を返す */
const send = async (p, to, pick) => {
  await p.ev(to => { Link.send(to); }, to); await p.until(() => document.querySelector('dialog.alk .alk-act .pri')?.textContent === '送る'); const note = await p.ev(() => document.querySelector('dialog.alk').innerText);
  if (pick) await p.ev(t => { [...document.querySelectorAll('dialog.alk .chip')].find(b => b.textContent === t).click(); }, pick);
  await p.ev(() => { document.querySelector('dialog.alk .alk-act .pri').click(); }); await p.until(() => { const d = document.querySelector('dialog.alk'); return d && !d.lock && !d.querySelector('.alk-p') && d.querySelector('.alk-act .pri')?.textContent !== '送る'; });
  const text = await p.ev(() => document.querySelector('dialog.alk').innerText); await p.ev(() => { document.querySelector('dialog.alk').close(); }); return [note, text];
};
/* 「（アプリ）に戻す」を押す */
const back = async (p, name) => { await p.until(n => document.querySelector('.alk-bar .btn')?.textContent === n + ' に戻す', name); await p.front(); await p.ev(() => { document.querySelector('.alk-bar .btn').click(); }); await p.until(() => { const d = document.querySelector('dialog.alk'); return d && !d.lock && !d.querySelector('.alk-p') && d.querySelector('.alk-act .btn'); }); const t = await p.ev(() => document.querySelector('dialog.alk').innerText); await p.ev(() => { document.querySelector('dialog.alk').close(); }); return t; };
/* はじめの右手の音を 1 音上げ、2 小節目の右手の終わりを消す */
const fix = p => p.ev(() => { const e = A.doc.ms[0].ev.filter(e => e.row === 0).sort((a, b) => a.on - b.on)[0]; A.sel = { t: 'ev', ids: [e.id], h: null }; movePitch(1); return [e.id, A.doc.ms[0].ev.find(x => x.id === e.id).h[0].midi]; });

export default {
  async ScoreNoterに送って直して戻す(R, open) {
    const p = await demo(open), want = await p.ev(() => { const N = resolve(A.doc); return [A.doc.ms.length, N.length, N.find(n => n.row === 0).midi, A.id]; });
    R.eq('メニューに出る', await p.ev(() => MENUS.file().filter(x => x !== '-').map(x => x[0]).filter(t => /に送る/.test(t))), ['ScoreNoter に送る…', 'Melodix に送る…']);
    const [note, sent] = await send(p, 'scorenoter'); R.is('送る前の説明', /楽譜の形のまま/.test(note) && /ScanScore で直す/.test(note) && !/moviedit|素材/.test(note), note); R.is('受け取り待ち', /新しい楽譜になります/.test(sent), sent);
    const q = await open('/scorenoter/'); await q.ev(() => { localStorage.setItem('scorenoter.toured', 'true'); }); await q.until(() => !document.querySelector('#hInbox').hidden); R.is('起動画面に出る', await q.ev(() => /ScanScore「見本 よろこびの歌」/.test(document.querySelector('#hInbox').innerText)));
    await q.ev(async () => { const [x] = await Link.inbox(); await Link.take(x.id); }); await q.until(() => E.S && E.S.link);
    const got = await q.ev(() => { const P = perform(E.S); return [E.S.measures.length, P.notes.length, Math.max(...P.notes.filter(n => n.t === 0).map(n => n.m)), E.S.link.doc, E.S.parts.length, E.S.parts[0].staves, E.S.title, E.S.measures[0].key]; });
    R.eq('同じ楽譜になる', got, [want[0], want[1], want[2], want[3], 1, 2, '見本 よろこびの歌', 2]); R.eq('受け取ったら置き場から消える', await q.ev(async () => (await Link.inbox()).length), 0);
    await q.front(); await wait(400); await q.shot('link-scorenoter');
    /* ScoreNoter で歌詞を付けてから、ScanScore で直す */
    await q.ev(() => { edit('歌詞', S => { setLyric(S.measures[1].st[S.parts[0].id][0].v[0][0], 0, { t: 'ラ' }); setLyric(S.measures[0].st[S.parts[0].id][0].v[0][0], 0, { t: 'ド' }); }); });
    R.eq('メニューの名前', await q.ev(() => MENUS[0][1]().filter(x => /直す/.test(x[0])).map(x => x[0])), ['元の楽譜を ScanScore で直す']); await q.ev(() => editSource()); await p.until(() => !!document.querySelector('.alk-bar')); await p.shot('link-back');
    const [, midi] = await fix(p); await p.ev(() => save()); const t = await back(p, 'ScoreNoter'); R.is('戻した知らせ', /変更を反映しました/.test(t), t);
    await q.until(m => Math.max(...perform(E.S).notes.filter(n => n.t === 0).map(n => n.m)) === m, midi); R.eq('変わった小節だけが替わり、歌詞は残る', await q.ev(() => [__said ? __said.at(-1).includes('変更 1 小節') : 0, ...[0, 1].map(b => E.S.measures[b].st[E.S.parts[0].id][0].v[0][0].ly?.[0].t)]), [true, 'ド', 'ラ']);
    await q.ev(() => { undo(); }); R.eq('取り消せる', await q.ev(() => Math.max(...perform(E.S).notes.filter(n => n.t === 0).map(n => n.m))), want[2]);
  },
  async Melodixに送って直して戻す(R, open) {
    const p = await demo(open), n = await p.ev(() => { A.doc.ms[0].bl = 'S'; A.doc.ms[3].br = 'E'; after(); return resolve(A.doc).length; });
    const q = await open('/melodix/'); await q.ev(() => { localStorage.setItem('melodix.tour', 'true'); localStorage.setItem('melodix.toured', 'true'); });
    const [note] = await send(p, 'melodix'); R.is('くり返しを選べる', /くり返して渡す/.test(note) && /1 回だけ/.test(note), note);
    await q.until(() => !document.querySelector('#inbox').hidden); await q.ev(async () => { const [x] = await Link.inbox(); await Link.take(x.id); }); await q.until(() => P && P.links);
    const got = await q.ev(() => [P.tracks.length, P.tracks[0].name, P.tracks[0].clips[0].notes.length, P.sig.join('/'), P.bpm, C.songEnd(P) / 1920]); R.eq('1 本のトラックになり、くり返しが展開される', [got[0], got[1], got[3], got[4], got[5]], [1, 'ピアノ', '4/4', 100, 20]); R.is('音の数', got[2] > n, got);
    await q.front(); await wait(400); await q.shot('link-melodix');
    R.eq('戻る先が分かる', await q.ev(() => MENUS.file().filter(x => /直す/.test(x[0])).map(x => x[0])), ['元の楽譜を ScanScore で直す']);
    /* Melodix で動かした音は残り、ScanScore で直した音は 2 回とも変わる */
    const was = await q.ev(() => { const N = P.tracks[0].clips[0].notes; N.sort((a, b) => a.t - b.t || b.p - a.p); N.at(-1).p = 100; commit('試し'); return N[0].p; }); await q.ev(() => editScore(links()[0])); await p.until(() => !!document.querySelector('.alk-bar')); const [, midi] = await fix(p); await p.ev(() => save()); const t = await back(p, 'Melodix'); R.is('戻した知らせ', /変更を反映しました/.test(t), t);
    await q.until(m => P.tracks[0].clips[0].notes.filter(n => n.t === 0 && n.p === m).length > 0, midi); R.eq('直した音だけが変わる', await q.ev(m => { const N = P.tracks[0].clips[0].notes; return [N.filter(n => n.t === 0 && n.p === m).length, N.filter(n => n.t === 1920 * 4 && n.p === m).length, N.some(n => n.p === 100)]; }, midi), [1, 1, true]); R.is('はじめと違う音', was !== midi);
  },
  async 閉じている作品を開いて直す(R, open) {
    const p = await demo(open); await send(p, 'scorenoter'); await p.ev(() => home()); const id = await p.ev(async () => { const it = (await Link.inbox().catch(() => [])); return it.length; }); R.eq('ScanScore には届かない', id, 0);
    const q = await open('/scorenoter/'); await q.until(() => !document.querySelector('#hInbox').hidden); await q.ev(async () => { const [x] = await Link.inbox(); await Link.take(x.id); }); await q.until(() => E.S && E.S.link); const link = await q.ev(async () => { window.open = () => null; await editSource(); return (await new Promise(r => { const o = indexedDB.open('apps-link'); o.onsuccess = () => { const g = o.result.transaction('items').objectStore('items').getAll(); g.onsuccess = () => r(g.result); }; })).find(x => x.kind === 'edit').id; });
    const s = await open('/scanscore/?link=' + link); await s.until(() => A.doc && !!document.querySelector('.alk-bar')); R.eq('保存した作品が開く', await s.ev(() => [A.doc.ms.length, document.querySelector('.alk-bar').innerText.includes('ScoreNoter に戻す')]), [16, true]); await s.ev(() => home()); await s.until(() => !document.querySelector('.alk-bar')); R.is('起動画面に戻ると片付く', await s.ev(() => !location.search));
    const bad = await open('/scanscore/?link=nothing'); await bad.until(() => __said.some(t => t.includes('編集の依頼が見つかりませんでした'))); R.is('見つからない依頼を知らせる', true);
  },
  async 書き出しの画面と送れないとき(R, open) {
    const p = await ready(open); await p.ev(() => { Link.send('melodix'); }); await p.until(() => __said.some(t => t.includes('先に楽譜を読み取って'))); await p.ev(() => { document.querySelector('#hDemo').click(); }); await p.until(() => busyOn); await p.ev(() => { Link.send('melodix'); }); await p.until(() => __said.some(t => t.includes('読み取りが終わってから'))); await done(p);
    await p.key('Ctrl+E'); await p.until(() => $('#dlg').open); await p.shot('link-export'); await p.click('#xL [data-to=scorenoter]'); await p.until(() => document.querySelector('dialog.alk .pri')?.textContent === '送る'); R.is('書き出しの画面からも送れる', await p.ev(() => !$('#dlg').open)); await p.shot('link-send'); await p.key('Space'); await p.key('Escape'); R.is('閉じる', await p.ev(() => !document.querySelector('dialog.alk')));
    R.is('外への通信を許していない', await p.ev(async () => { const c = document.querySelector('meta[http-equiv]').content; return /connect-src blob: data:;/.test(c) && /script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:;/.test(c); }));
  },
};
