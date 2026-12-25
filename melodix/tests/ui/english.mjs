// 英語の表示：切り替え、訳し忘れ、文字のはみ出し、作品の中の名前
import { ready, pick, wait } from '../lib.mjs';
import { tools } from './bus.mjs';
// 画面に残っている日本語を集める。利用者の付けた名前（translate="no"）の中は見ない
const watch = p => p.ev(() => {
  const JAP = /[ぁ-んァ-ヶ一-龠々ー（）「」。、]/; window.LEFT = new Set();
  const own = s => (s || '').replace(/冬の朝|[笛歌音譜]/g, '').replace(/“[^”]*”/g, ''); /* このテストで付けた名前と、日本語だけのアプリ（moviedit など）のボタンの名前 */ window.look = (where, root = document.body) => { const w = document.createTreeWalker(root, 5); for (let n = w.currentNode; n; n = w.nextNode()) { const e = n.nodeType === 3 ? n.parentElement : n; if (!e || e.closest('[translate=no],script,style,noscript,svg')) continue; if (n.nodeType === 3) { if (JAP.test(own(n.data))) LEFT.add(where + '：' + n.data.trim()); } else { for (const a of ['title', 'aria-label', 'placeholder', 'alt', 'aria-valuetext']) if (JAP.test(own(n.getAttribute(a)))) LEFT.add(where + '（' + a + '）：' + n.getAttribute(a)); if (n.matches('input') && JAP.test(own(n.value))) LEFT.add(where + '（値）：' + n.value); } } };
  // 入りきらずに切れている文字（… で省く名前の欄は除く）
  window.WIDE = new Set(); window.tight = where => { for (const e of document.querySelectorAll('button,.chip,label,.tab,h2,h3,dt,.link,option,.sub span,.obar span,summary')) { if (!e.offsetParent || e.closest('[translate=no],[hidden]') || !e.textContent.trim()) continue; const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' && s.display !== 'inline') WIDE.add(where + '：' + e.textContent.trim().slice(0, 50) + ` ${e.scrollWidth}>${e.clientWidth}`); if (s.display.includes('grid') || s.display.includes('flex')) continue; const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), b = e.getBoundingClientRect(); if (e.matches('button') && a.width > b.width + 1) WIDE.add(where + '：' + e.textContent.trim().slice(0, 50) + ` ${Math.round(a.width)}>${Math.round(b.width)}`); } };
});
const enter = async (p, first) => { await p.ev(() => { localStorage.setItem('melodix.lang', '"en"'); }); await p.goto('/melodix/'); await p.until(() => typeof tr === 'function'); await watch(p); await tools(p); };
export default {
  async 切り替え(R, open) {
    const p = await ready(open); R.eq('初めは日本語', await p.ev(() => [document.documentElement.lang, $('#hNew').textContent, $('[data-lang]').textContent]), ['ja', '新しく作る', 'English']);
    await p.click('[data-lang]'); await wait(600); await p.until(() => document.documentElement.lang === 'en'); R.eq('起動画面のボタンで英語になる', await p.ev(() => $('#hNew').textContent), 'New project'); await p.shot('en-home');
    await p.goto('/melodix/'); R.eq('開き直しても英語', await p.ev(() => $('#hNew').textContent), 'New project');
    // 作品を開いたまま日本語に戻す。作品の中の名前は変わらない
    await p.ev(() => window.Melodix.openProject(window.Melodix.demo(), true)); R.eq('新しく作るデモ曲の名前は英語', await p.ev(() => [P.name, P.tracks[0].name, P.tracks[0].clips[1].name]), ['Winter morning', 'Drums', '8-beat']); const id = await p.ev(() => P.id);
    await p.click('[data-menu=help]'); await pick(p, 'Language'); await pick(p, '日本語'); await p.until(() => !!document.querySelector('dialog[open]')); await p.shot('en-dialog'); await p.click('dialog [type=submit]'); await wait(800); await p.until(() => document.documentElement.lang === 'ja' && !!P);
    R.eq('同じ作品が開き、名前はそのまま', await p.ev(() => [P.id, P.name, P.tracks[0].name, $('.hdr .nm').textContent]), [id, 'Winter morning', 'Drums', 'Drums']); R.eq('画面は日本語', await p.ev(() => $('[data-menu=file]').textContent), 'ファイル');
    // 日本語の名前の作品を、英語で開く
    await p.ev(async () => { await window.Melodix.openProject(window.Melodix.demo(), true); addBus('ret', 'rev', { from: P.tracks[0] }); await save(); setLang('en'); }); await p.until(() => !!document.querySelector('dialog[open]')); await p.click('dialog [type=submit]'); await wait(800); await p.until(() => document.documentElement.lang === 'en' && !!P);
    R.eq('日本語の名前は、英語の画面でも変わらない', await p.ev(() => { openTab('mix'); return [P.tracks[0].name, $('.hdr .nm').textContent, $('.hdr .nm').title, $('.ch .hn span').textContent, $('.ch.ret .hn span').textContent, $('.snd span').textContent, $('#dname').value]; }), ['ドラム', 'ドラム', 'ドラム', 'ドラム', 'リバーブ', 'リバーブ', '冬の朝']);
  },
  async 訳し忘れとはみ出し(R, open) {
    const p = await ready(open); await enter(p); const see = (w, wide = true) => p.ev((w, wide) => { look(w); if (wide) tight(w); }, w, wide); await see('起動画面');
    await p.click('#hNew'); await p.until(() => !!document.querySelector('dialog[open]')); await see('新しい作品'); await p.shot('en-new'); await p.key('Escape');
    // いろいろな種類のものが入った作品
    await p.ev(async () => {
      const M = window.Melodix, { makeFont, makeSf2 } = await import('/melodix/tests/sf2.mjs'); await M.openProject(M.demo(), true); await M.importFiles([new File([makeSf2()], '音.sf2')]); const id = Object.keys(P.assets)[0]; addInst(sfInst(id, { bank: 0, prog: 5 }), '笛');
      const a = Float32Array.from({ length: 48000 * 2 }, (_, i) => Math.sin(i / 48000 * 2 * Math.PI * (i < 48000 ? 225 : 340)) * .4 + Math.sin(i / 48000 * 4 * Math.PI * (i < 48000 ? 225 : 340)) * .2); await M.importFiles([new File([Core.encodeWav([a], 48000, 16)], '歌.wav')], { at: 1920 }); addInst(Engine.samplerInst(null), tr('サンプラー')); P.tracks.push(P.tracks.splice(-2, 1)[0]);
      const b = addBus('bus', 'empty', { from: P.tracks[0] }); for (const k of ['rev', 'delay', 'cho', 'empty']) addBus('ret', k, { from: P.tracks[1] }); P.tempos = [{ t: 3840, bpm: 100, ramp: true }]; P.sigs = [{ bar: 5, sig: [3, 4] }]; for (const k of Engine.CHAIN) P.tracks[1].fx[k].on = true; P.links = [{ key: 'k', app: 'scorenoter', doc: 'd', docName: '譜', own: true, base: { parts: [] } }]; P.tracks[2].src = { k: 'k', id: 'p' }; P.tracks[1].auto = { vol: [[0, 0], [960, -6]] }; commit('x'); UI.bh = 420; layout();
    });
    const tracks = await p.ev(() => P.tracks.length);
    for (const tab of ['roll', 'step', 'mix', 'fx', 'auto', 'pit']) for (const i of [0, 1, tracks - 3, tracks - 2, tracks - 1]) { await p.ev((tab, i) => { const t = P.tracks[i]; S.track = t.id; S.clips = new Set(t.clips.slice(0, 1).map(c => c.id)); S.clip = t.type !== 'audio' && t.clips[0]?.id || null; S.aud = null; openTab(tab); $$('#ins .acc:not(.open) .grp').forEach(b => b.click()); }, tab, i); await wait(60); await see(`${tab} ${i}`); }
    await p.shot('en-pit'); await p.ev(() => { [...$$('#bview button')].find(b => b.textContent === 'Detect pitch').click(); }); await p.until(() => !!pitClip()?.c.pc); await wait(100); await see('音程'); await p.shot('en-pitch');
    for (const tab of ['auto', 'fx', 'mix']) { await p.ev(tab => { S.track = P.tracks[1].id; openTab(tab); }, tab); await see(tab); await p.shot('en-' + tab); }
    for (const b of await p.ev(() => P.buses.map(b => b.id))) { await p.ev(id => { S.track = id; refresh(true); $$('#ins .acc:not(.open) .grp').forEach(b => b.click()); }, b); await see('バス'); } await p.shot('en-bus');
    await p.ev(() => { S.track = null; S.clips.clear(); refresh(true); $$('#ins .acc:not(.open) .grp').forEach(b => b.click()); }); await see('作品の設定'); for (const k of ['inst', 'smp', 'tpl']) { await p.ev(k => { UI.ltab = k; renderLib(); $$('#lib .acc:not(.open) .grp').forEach(b => b.click()); }, k); await see('ライブラリ ' + k); await p.shot('en-lib-' + k); }
    // メニュー（サブメニューも）
    for (const m of ['file', 'edit', 'track', 'view', 'help']) { await p.ev(async m => { S.track = P.tracks[0].id; openMenu(MENUS[m](), 200, 60); await __wait(10); look('メニュー ' + m); for (const b of $$('.menu .mi[aria-haspopup]')) { if (b.disabled) continue; openSub(b); await __wait(10); look('メニュー ' + m); } closeMenu(); }, m); }
    for (const f of ['trackItems(P.tracks[0])', 'busItems(P.buses[0])', 'busItems(P.buses[1])', 'addItems()', 'pitMenu', 'marksOf().map(m=>[m.s,"",()=>{}])']) if (f !== 'pitMenu') await p.ev(async f => { openMenu(eval(f), 300, 100); await __wait(10); look('右クリック'); for (const b of $$('.menu .mi[aria-haspopup]')) { openSub(b); await __wait(10); look('右クリック'); } closeMenu(); }, f);
    // ダイアログ
    const box = async (name, src) => { await p.ev(src); await p.until(() => !!document.querySelector('dialog[open]')); await wait(80); await see(name); await p.shot('en-' + name.replace(/\W/g, '') + Math.random().toString(36).slice(2, 5)); await p.key('Escape'); await wait(60); };
    await box('ショートカット', '(()=>{keyDialog()})()'); await box('テンポ', '(()=>{tempoMark(1920)})()'); await box('拍子', '(()=>{sigMark(3)})()'); await box('名前', '(()=>{askName("トラックの名前","x")})()'); await box('版の履歴', '(()=>{Keep.show()})()');
    await p.key('Ctrl+E'); for (const f of ['WAV', 'MP3', 'OGG', 'MIDI']) { await p.ev(f => { [...$$('dialog .chip')].find(b => b.textContent === f).click(); }, f); await see('書き出し ' + f); await p.ev(() => { [...$$('dialog .chip')].find(b => b.textContent === 'Separate tracks')?.click(); }); await see('書き出し ' + f); } await p.ev(() => { [...$$('dialog .chip')].find(b => b.textContent === 'WAV').click(); }); await p.shot('en-export'); await p.key('Escape');
    for (const to of ['moviedit', 'moxion', 'scorenoter']) { await p.ev(to => { Link.send(to); }, to); await p.until(() => !!document.querySelector('dialog.alk .chip')); await see('送る ' + to); await p.shot('en-send-' + to); await p.key('Escape'); }
    // 案内
    await p.ev(() => { tour(); }); for (let i = 0; i < 5; i++) { await see('案内'); if (!i) await p.shot('en-tour'); await p.ev(() => $('.gbox .pri')?.click()); }
    // 履歴：いろいろな操作をして、残った名前を見る
    await p.ev(async () => { S.track = P.tracks[1].id; const c = P.tracks[1].clips[0]; S.clips = new Set([c.id]); S.clip = c.id; UI.rtab = 'hist'; toggleLoop(); toggleMetro(); dup(); UI.rtab = 'set'; openTab('roll'); S.focus = 'roll'; S.notes = new Set(openClip().c.notes.slice(0, 2).map(n => n.id)); transpose(1); dup(); UI.rtab = 'hist'; renderIns(true); }); await see('履歴'); await p.shot('en-hist'); await p.ev(() => { UI.rtab = 'set'; });
    // 知らせ：コードにある文を、そのまま出してみる
    const said = await p.ev(() => { const L = [$t`「${'歌'}」を保存しました`, '「a.mid」を開けませんでした（ノートがありません）', 'テンポと拍子は、この作品のものを使います（途中の変更も読み込むには、起動画面から開いてください）', '3 件のファイルは対応していない形式です', '2 本のトラックを書き出しました：x_tracks.zip（音割れを防ぐため、全部を同じだけ下げました）', '書き出しました：x.wav', '残り（目安） 00:12', '音を作っています 45%', '1 / 3 本目「x」 12%']; $('#toasts').replaceChildren(); for (const s of L) toast(s); return new Promise(r => setTimeout(() => r($$('#toasts .toast').map(x => x.textContent)), 60)); });
    R.is('知らせが訳される', said.every(s => !/[ぁ-んァ-ヶ一-龠]/.test(s.replace(/“[^”]*”/g, ''))), said);
    R.eq('名前の範囲に、アプリの言葉が混ざっていない', await p.ev(() => { const L = new Set(); for (const e of $$('[translate=no]')) { const s = e.textContent.trim(); if (/[ぁ-んァ-ヶ一-龠]/.test(s.replace(/冬の朝|日本語|[笛歌音譜]/g, ''))) L.add(s.slice(0, 40)); } return [...L]; }), []);
    R.eq('画面に日本語が残っていない', await p.ev(() => [...LEFT]), []); R.eq('文字が切れていない', await p.ev(() => [...WIDE]), []);
  },
};
