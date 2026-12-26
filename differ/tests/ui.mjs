/* 画面のテスト。node differ/tests/ui.mjs [組の名前…]。組ごとに Chrome を 1 つ動かし、同時に進める */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { run, open, wait } from './lib.mjs';

const eq = assert.deepEqual, ok = assert.ok;
const A = '　レポートを書いた🎉。\n\n結論わ正しい。\n最後の行', Z = '　レポートを書き直した👨‍👩‍👧。\n\n結論は正しい。\n足した行\n最後の行';
const T = {
  /* 見せ方・選び方・取り消し */
  async pick(B) {
    const p = await open(B);
    ok(await p.ev(() => document.querySelector('#see').disabled), '片方だけでは比べない');
    await p.both('結論わ正しい。', '結論は正しい。');
    eq(await p.texts('#diff .m'), ['わ', 'は'], '1 文字だけの違い'); ok((await p.text('#now')).startsWith('⇄ 変更わ → は') || (await p.text('#now')).includes('わ → は'));
    await p.both(A, Z);
    eq(await p.ev(() => [...document.querySelectorAll('.r')].map(r => r.children.length)).then(x => new Set(x).size), 1);
    const n = await p.ev(() => +document.querySelector('#pos').textContent.split('/')[1]); ok(n >= 3);
    eq(await p.done(), A, '選ぶ前は左のまま'); await p.see('side');
    /* キーで 1 つずつ、すべて右を採る */
    await p.ev(() => document.querySelector('#diff').focus());
    for (let i = 0; i < n; i++) { await p.key('Right'); await p.key('n'); }
    eq(await p.done(), Z, 'すべて右を採ると、右と一致する');
    for (let i = 0; i < n; i++) await p.key('Ctrl+Z');
    eq(await p.text('#done'), A, '取り消し'); await p.key('Ctrl+Shift+Z'); ok(await p.text('#done') !== A); for (let i = 1; i < n; i++) await p.key('Ctrl+Y'); eq(await p.text('#done'), Z, 'やり直し');
    await p.see('uni'); await p.push('#alla'); eq(await p.done(), A); await p.see('uni'); await p.push('#allb'); eq(await p.done(), Z);
    /* 移動とボタン */
    await p.see('side'); eq(await p.ev(() => document.querySelectorAll('.m.cur').length > 0), true);
    const pos = () => p.text('#pos'), at = await pos(); await p.push('#next'); ok(await pos() !== at); await p.push('#prev'); eq(await pos(), at); await p.key('Alt+Down'); ok(await pos() !== at);
    await p.push('#pa'); eq(await p.ev(() => document.querySelector('#pa').getAttribute('aria-pressed')), 'true'); await p.push('#pa'); eq(await p.ev(() => document.querySelector('#pa').getAttribute('aria-pressed')), 'false', 'もう一度押すと外れる');
    /* 文章を直しても、離れた所の選択は残る */
    await p.both('一わ二。\n三四五', '一は二。\n三四六'); await p.push('#pb'); await p.put('a', '一わ二。\n三四五七'); await p.see('side'); await wait(60);
    eq(await p.ev(() => [...document.querySelectorAll('.m.on')].map(e => e.textContent)), ['は']);
    /* 仕上がりを左へ */
    await p.push('#allb'); await p.see('done'); await p.push('#refill'); await wait(80); eq(await p.ev(() => document.querySelector('#ta').value), '一は二。\n三四六');
    eq(p.errors, []);
  },
  /* 無視する違いと単位。どの組でも、すべて右を採れば右と一致する */
  async ignore(B) {
    const p = await open(B), a = 'ＡＢＣ と　がくせい\nHello World\n\n終わり', b = 'ABCとがくせい\r\nhello  world\n終わりだ'.replace('\r', '');
    await p.both(a, b);
    const n = () => p.ev(async () => { for (let i = 0; i < 200 && document.querySelector('#now').textContent.includes('比べています'); i++) await new Promise(r => setTimeout(r, 20)); return +(document.querySelector('#pos').textContent.split('/')[1] ?? 0); });
    const many = await n();
    for (const k of ['space', 'newline', 'width', 'case']) await p.push(`[data-ig=${k}]`);
    ok(many > await n()); eq(await n(), 1, '残るのは「だ」だけ'); ok(!(await p.ev(() => document.querySelector('#quiet').hidden)));
    for (const u of ['char', 'word', 'line']) {
      await p.push(`[data-unit=${u}]`); const c = await n(); ok(c >= 1);
      for (const v of ['side', 'uni']) { await p.see(v); await p.push('#allb'); eq(await p.done(), b, u + v); await p.see(v); await p.push('#alla'); eq(await p.done(), a, u + v); }
      await p.see('side');
    }
    eq(p.errors, []);
  },
  /* 文字数・選択範囲・目標 */
  async count(B) {
    const p = await open(B), num = k => p.ev(k => { const s = document.querySelector(`.st[data-of=${k}]`); return [s.querySelector('strong').textContent, ...[...s.querySelectorAll('span,.more')].map(e => e.textContent)].filter((x, i, l) => l.indexOf(x) === i); }, k);
    const t = '　私は👨‍👩‍👧と 行く。\n\n楽しい🎉！か\u3099';
    await p.put('a', t); await p.until(() => document.querySelector('.st strong').textContent === '15字');
    eq(await num('a'), ['15字', '空白を除く 13', '段落 2', '文 3', '原稿用紙 1 枚（3 行）']);
    ok(await p.ev(() => document.querySelector('#stats').dataset.one === 'a'), '片方だけのときは、広く見せる');
    await p.ev(() => { const e = document.querySelector('#ta'); e.focus(); e.setSelectionRange(1, 11); }); await p.until(() => document.querySelector('.st h2').textContent === '選択範囲');
    eq((await num('a'))[0], '3字', '絵文字 1 つと 2 文字'); await p.ev(() => document.querySelector('#ta').setSelectionRange(0, 0)); await p.until(() => document.querySelector('.st h2').textContent !== '選択範囲');
    /* 違いの画面で選ぶ。記号は数えない */
    await p.put('b', t.replace('私は', '僕が')); await p.see('side');
    await p.ev(() => { const c = document.querySelectorAll('.r [data-c=b]'); document.querySelector('#diff').dataset.sel = 'b'; getSelection().setBaseAndExtent(c[0], 0, c[2], c[2].childNodes.length); });
    await p.until(() => document.querySelector('.st[data-of=b] h2').textContent === '選択範囲'); eq((await num('b'))[0], '15字');
    /* 目標 */
    await p.push('[data-view=input]'); await p.ev(() => getSelection().removeAllRanges()); await wait(200);
    const set = async (lo, hi) => { await p.push('.st .gl'); await p.ev((lo, hi) => { document.querySelector('#lo').value = lo; document.querySelector('#hi').value = hi; document.querySelector('#goal [type=submit]').click(); }, lo, hi); await wait(40); return p.text('.st .gl'); };
    eq(await set('２０', ''), '下限まで あと 5 字'); eq(await set('', '10'), '上限を 5 字超過'); eq(await set('10', '20'), '目標の範囲内（上限まで 5 字）');
    await p.push('.st .gl'); await p.ev(() => { document.querySelector('#lo').value = '30'; document.querySelector('#hi').value = '20'; document.querySelector('#goal [type=submit]').click(); }); ok((await p.text('#gerr')).includes('上限')); await p.key('Escape');
    eq(p.errors, []);
  },
  /* 保存・残さない・打った文字の取り消し・別のタブ */
  async save(B) {
    let p = await open(B);
    await p.click('#ta'); await p.type('一つ目'); await wait(1100); await p.type('、二つ目'); eq(await p.ev(() => document.querySelector('#ta').value), '一つ目、二つ目');
    await p.key('Ctrl+Z'); eq(await p.ev(() => document.querySelector('#ta').value), '一つ目'); await p.key('Ctrl+Y'); eq(await p.ev(() => document.querySelector('#ta').value), '一つ目、二つ目');
    await p.both('一わ', '一は'); await p.push('#pb'); await p.saved(); await p.reload();
    await p.until(() => document.querySelectorAll('.m.on').length === 1); eq(await p.done(), '一は', '選んだものも残る');
    const q = await open(B); await q.until(() => document.querySelector('#state').textContent === '保存されません'); eq(await q.ev(() => document.querySelector('#ta').value), ''); await q.put('a', '別のタブ'); await wait(700); await q.close();
    await p.reload(); eq(await p.ev(() => document.querySelector('#ta').value), '一わ', '別のタブが上書きしない');
    await p.menu('file', '文章をこの端末に残す'); await p.put('a', '秘密'); await wait(700);
    eq(await p.ev(() => new Promise(r => { const o = indexedDB.open('differ'); o.onsuccess = () => { const g = o.result.transaction('work').objectStore('work').getAll(); g.onsuccess = () => { o.result.close(); r(g.result.length); }; }; })), 0, '残さない');
    await p.reload(); eq(await p.ev(() => document.querySelector('#ta').value), '');
    eq(p.errors, []);
  },
  /* 読み込み・書き出し・HTML を実行しない */
  async files(B) {
    const p = await open(B), bad = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>';
    const drop = (x, ...f) => p.ev(async (x, f) => { const d = new DataTransfer(); for (const [n, t] of f) d.items.add(new File([typeof t === 'string' ? t : new Uint8Array(t)], n)); for (const k of ['dragover', 'drop']) document.body.dispatchEvent(new DragEvent(k, { dataTransfer: d, clientX: x, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 150)); }, x, f);
    const val = () => p.ev(() => [document.querySelector('#ta').value, document.querySelector('#tb').value]);
    await drop(100, ['元.md', '\ufeff# 題\r\n' + bad]); await drop(1300, ['次.txt', [0x82, 0xa0, 0x82, 0xa2]]); eq(await val(), ['# 題\n' + bad, 'あい'], 'BOM・CRLF・Shift_JIS');
    await drop(100, ['絵.png', 'x']); ok((await p.texts('.toast')).some(t => t.includes('読み込めません')));
    await drop(100, ['一.txt', bad + 'は'], ['二.txt', bad + 'が　']); eq(await val(), [bad + 'は', bad + 'が　']);
    await p.see('uni'); await p.push('#allb'); await p.see('done');
    ok(!(await p.ev(() => window.hacked || document.querySelector('main img, main script'))), '文章を HTML として実行しない');
    await p.menu('export', '仕上げた文章（TXT）'); eq(await p.made(), ['元.txt', bad + 'が　']);
    await p.menu('export', '仕上げた文章（Markdown）'); eq(await p.made(), ['元.md', bad + 'が　']);
    await p.menu('export', '違いの一覧（HTML）'); const [n, h] = await p.made(); eq(n, '元-違い.html'); ok(!/<img|<script/.test(h) && h.includes('違い 1 か所'));
    eq(p.errors, []);
  },
  /* 2 万字どうし。画面が止まる時間を、描くたびの間隔で測る */
  async big(B) {
    const p = await open(B);
    const r = await p.ev(async () => {
      const s = 'レポートの推敲では、同じ言い回しが続いていないかを確かめる。主語と述語が離れすぎると、読み手は迷ってしまう。', wide = n => Array.from({ length: n }, (_, i) => i % 61 === 60 ? '\n' : String.fromCharCode(0x4e00 + Math.floor(Math.random() * 900))).join('');
      const base = Array.from({ length: 400 }, (_, i) => s + (i % 3 ? '' : '\n')).join('').slice(0, 20000), put = (id, t) => { const e = document.getElementById(id); e.value = t; e.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' })); }, res = {};
      for (const [name, a, b] of [['5% を変更', base, [...base].map(c => c !== '\n' && Math.random() < .05 ? '変' : c).join('')], ['まったく別', wide(20000), wide(20000)]]) for (const v of ['side', 'uni']) {
        document.querySelector('[data-view=input]').click(); let gap = 0, last = performance.now(), on = true; const tick = t => { gap = Math.max(gap, t - last); last = t; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
        const t0 = performance.now(); put('ta', a); put('tb', b); for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); /* 貼り付けた文章が見えてから押す */ document.querySelector(`[data-view=${v}]`).click();
        while (!/^.{0,8}(⇄|＋|−)/.test(document.querySelector('#now').textContent) || document.querySelector('#now').textContent.includes('比べています')) await new Promise(r => setTimeout(r, 10));
        const ms = performance.now() - t0; document.querySelector('#allb').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('[data-view=done]').click(); on = false;
        res[`${name} ${v}`] = { 結果まで: Math.round(ms), 止まった最長: Math.round(gap), 違い: document.querySelectorAll('#diff .m.on').length, 一致: document.querySelector('#done').textContent === b };
      }
      return res;
    });
    console.table(r); for (const [k, x] of Object.entries(r)) { ok(x.一致, k); ok(x.止まった最長 < 1000, k + ' ' + x.止まった最長); }
    eq(p.errors, []);
  },
  /* 通信なし・スマホ・色を使わない見分け */
  async look(B) {
    const p = await open(B); await p.both(A, Z);
    const look = s => p.ev(s => { const e = document.querySelector(s), c = getComputedStyle(e); return [getComputedStyle(e, '::before').content, c.textDecorationLine]; }, s);
    await p.put('a', '同じ削除\n違わ'); await p.put('b', '同じ\n違は追加'); await p.see('uni'); await wait(300); await p.both('消える同じわ', '同じは足す', 'uni'); await wait(300);
    const [ins, del] = [await p.ev(() => !!document.querySelector('ins')), await look('del.m')]; ok(ins); eq(del, ['"−"', 'line-through']);
    const mid = await look('del.mod').catch(() => null); if (mid) eq(mid[1], 'line-through'); eq((await look('ins.m'))[1], 'underline');
    await p.put('b', '消える同じわ足す'); await wait(400); eq(await look('ins.m'), ['"＋"', 'underline']);
    await p.both(A, Z); await p.shot('differ-side');
    await p.send('Emulation.setEmulatedVisionDeficiency', { type: 'achromatopsia' }); await p.shot('differ-gray'); await p.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
    await p.push('#theme'); await p.push('#theme'); await p.see('uni'); await p.shot('differ-uni-dark'); await p.push('[data-view=input]'); await p.shot('differ-input'); await p.push('[data-view=done]'); await p.shot('differ-done'); await p.menu('help', '数え方'); await p.shot('differ-how'); await p.key('Escape');
    /* 通信を切って開き直す */
    await p.saved(); await p.ev(async () => { await navigator.serviceWorker.ready; }); await p.reload(); await p.until(() => !!navigator.serviceWorker.controller);
    await p.send('Network.enable'); await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await p.reload(); await p.both('通信わ', '通信は'); eq(await p.texts('#diff .m'), ['わ', 'は'], '通信なしで比べられる'); eq(p.errors.filter(e => !/fonts/.test(e)), []); await p.saved(); await p.close();
    /* スマホ */
    const m = await open(B, { width: 390, height: 844, mobile: true }); await m.ev(() => localStorage.clear()); await m.reload(); await m.put('a', A); await m.put('b', Z); await m.shot('differ-m-input'); await m.until(() => !document.querySelector('#see').disabled); await m.tap('#see'); await m.until(() => document.querySelector('.m.cur')); await wait(100);
    eq(await m.ev(() => document.documentElement.dataset.view), 'uni', 'スマホでは「1つにまとめる」が初めの設定'); await m.shot('differ-m-uni'); await m.push('[data-view=side]'); await m.shot('differ-m-side');
    eq(await m.ev(() => [document.documentElement.scrollWidth <= innerWidth, document.querySelector('#work').clientHeight > 250]), [true, true]);
    eq(m.errors, []);
  },
};
const names = process.argv.slice(2), only = names.length ? names : Object.keys(T);
if (names.length === 1) { const t = Date.now(); let u = 0; await run(async B => { u = Date.now(); await T[names[0]](B); u = Date.now() - u; }); console.log(`ok ${names[0]}（${(u / 1000).toFixed(1)} 秒、Chrome の用意と片付け ${((Date.now() - t - u) / 1000).toFixed(1)} 秒）`); process.exit(); } // 土台に残る 60 秒のタイマーを待たない
else {
  const { spawn } = await import('node:child_process'); let bad = 0; const todo = [...only];
  /* 重い big は、ほかと重ねず最後に 1 つだけで測る */
  const big = todo.includes('big') && todo.splice(todo.indexOf('big'), 1), go = n => new Promise(r => { let out = ''; const c = spawn(process.execPath, [fileURLToPath(import.meta.url), n]); for (const s of [c.stdout, c.stderr]) s.on('data', d => out += d); c.on('close', x => { if (x) bad++; console.log(x ? `NG ${n}\n${out}` : out.trim()); r(); }); });
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) await go(todo.shift()); })); if (big) await go('big');
  process.exitCode = bad ? 1 : 0;
}
