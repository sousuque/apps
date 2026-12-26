import { make, info, saved, fill, cur, U, soon } from '../kit.mjs';
export default {
  async '一覧：絞り込み・まとめて選ぶ・範囲を変える'(R, open) {
    const p = await make(open, { groups: ['hira'] }); await fill(p, 'あいうえ'); const n = () => p.ev(() => document.querySelectorAll('.cell').length), txt = s => p.ev(s => document.querySelector(s).textContent, s);
    R.eq('数', [await n(), await txt('#lCount')], [83, '4 / 83 できた']); await p.click('#lFilter [data-v=done]'); R.eq('できた字だけ', await n(), 4); await p.click('#lFilter [data-v=all]');
    await p.click('[data-k="3042"]'); await p.click('[data-k="3046"]', { mods: 8 }); R.eq('Shift で続けて選ぶ', await p.ev(() => [...A.sel].map(chr).join('')), 'あぃいぅう');
    await p.click('#sF'); R.eq('「直す」の印', [(await info(p, 'い')).st, await txt('#lCount')], ['fix', '1 / 83 できた　直す 3']); await p.key('Delete'); R.eq('まとめて消す', await txt('#lCount'), '1 / 83 できた'); await p.key('Ctrl+Z'); R.eq('まとめて戻す', (await info(p, 'う')).st, 'fix');
    await p.click('#sO'); R.eq('範囲から外す', [await n(), await p.ev(() => !!A.doc.glyphs['3042'])], [78, true]); await p.ev(() => select(null)); await p.click('#dBack'); R.eq('外した字を戻すと、形も戻る', [await n(), (await info(p, 'あ')).st], [83, 'fix']);
    await p.click('#dAdd'); await p.type('手書きの文字ABあ 😀'); R.is('拾う字を先に見せる', /6 字を足します：手書文字AB/.test(await txt('#dC')), await txt('#dC')); await p.click('#dlg button[type=submit]'); R.eq('漢字は「足した字」、英字はその 2 字だけ入る', await p.ev(() => rangeOf(A.doc.set).map(g => [g.id, g.cps.length])), [['latin', 2], ['hira', 83], ['add', 4]]);
    await p.click('[data-k="3042"]'); await p.key('ArrowRight'); R.eq('矢印で動く', await cur(p), 'ぃ'); await p.key('Enter'); R.eq('Enter で編集', await p.ev(() => A.view), 'edit');
    await p.key('1'); await p.click('#dG [data-v=hira]').catch(() => { }); await p.ev(() => { select(null); toggleGroup('hira'); toggleGroup('latin'); dropChars(); }); await p.ev(() => commit('空', { set: { groups: [], add: [], off: [] } })); R.eq('字が 1 つもなくても止まらない', [await n(), await cur(p)], [0, null]); await p.key('2'); R.eq('編集には入らない', await p.ev(() => A.view), 'list');
  },
  async '版と、2 つのタブ'(R, open) {
    const p = await make(open, { title: '版の字' }); await fill(p, 'あ'); await saved(p); const id = await p.ev(() => A.id);
    await p.ev(() => Keep.show()); await soon(p, () => document.querySelector('dialog.akp input')); await p.click('dialog.akp input'); await p.type('はじめ'); await p.click('dialog.akp .akp-new .btn'); await soon(p, () => /はじめ/.test(document.querySelector('dialog.akp ul').textContent)); R.is('版に見本が出る', await p.ev(() => !!document.querySelector('dialog.akp li svg path'))); await p.click('dialog.akp .akp-act .btn');
    await fill(p, 'いう'); await saved(p); await p.ev(() => Keep.show()); await soon(p, () => document.querySelector('dialog.akp li .link')); await p.ev(() => [...document.querySelectorAll('dialog.akp li')].find(l => /はじめ/.test(l.textContent)).querySelector('.link').click()); await soon(p, () => !document.querySelector('dialog.akp') && A.id && !hasShape(G(0x3044))); R.eq('版に戻る', [(await info(p, 'あ')).st, (await info(p, 'い')).st], ['done', 'none']);
    const q = await open(U + '#' + id); await soon(q, () => document.querySelector('dialog.akp-wall')); R.is('ほかのタブで開くと知らせる', /別のタブで編集/.test(await q.ev(() => document.querySelector('dialog.akp-wall').textContent)));
    await fill(p, 'え'); await q.click('dialog.akp-wall .btn.pri'); await soon(q, () => !document.querySelector('dialog.akp-wall') && A.id && hasShape(G(0x3048))); R.eq('移すと、もう一方の最新の内容になる', (await info(q, 'え')).st, 'done'); await soon(p, () => document.querySelector('dialog.akp-wall')); R.eq('元のタブは保存しない', await p.ev(() => AppKeep.away), true);
  },
  async '起動画面：名前の変更・複製・削除・壊れた作品'(R, open) {
    const p = await make(open, { title: '一つめ' }); await fill(p, 'あ'); await p.click('#eHome'); await soon(p, () => document.querySelector('.rc')); const names = () => p.ev(() => [...document.querySelectorAll('.rc .nm')].map(e => e.textContent).sort());
    await p.click('.rc [data-do=copy]'); await soon(p, () => document.querySelectorAll('.rc').length === 2); R.eq('複製', await names(), ['一つめ', '一つめ のコピー']);
    await p.click('.rc [data-do=name]'); await p.fill('#dN', '二つめ'); await p.click('#dlg button[type=submit]'); await soon(p, () => !dlg.open); R.is('名前の変更', (await names()).includes('二つめ'));
    await p.click('.rc [data-do=del]'); await p.click('#dlg button[type=submit]'); await soon(p, () => document.querySelectorAll('.rc').length === 1); R.eq('削除', (await names()).length, 1);
    await p.ev(async () => { const [w] = await listWorks(), r = await readWork(w.id); await tx(['docs'], 'readwrite', d => { d.put({ id: w.id, doc: { ...r.doc, glyphs: { ...r.doc.glyphs, '3044': { c: 'x' }, '__proto__x': 1 } } }); }); }); await p.click('.rc .nm'); await soon(p, () => A.id); R.is('読めない字だけ除いて開く', (await info(p, 'あ')).st === 'done' && await p.ev(() => __said.some(t => /読めない字が 2 個/.test(t))));
    R.eq('外への通信をしない', await p.ev(async () => { try { await fetch('https://example.com/'); return '送れた'; } catch { return '止まる'; } }), '止まる'); p.errors.length = 0;
  },
};
