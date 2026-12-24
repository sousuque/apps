// tests/browser.js の確認を、そのまま動かす
import { ready } from '../lib.mjs';
export default {
  async 基本の確認(R, open) {
    const p = await ready(open), id = p.errors;
    await p.ev(() => { const s = document.createElement('script'); s.src = 'tests/browser.js'; document.head.append(s); });
    for (let i = 0; i < 6; i++) try { await p.until(() => window.TR?.at(-1) === 'done'); break; } catch (e) { if (i === 5) throw e; }
    for (const s of await p.ev(() => TR)) if (s !== 'done') R.is(s.replace(/^(ok|NG) /, ''), s.startsWith('ok'));
    // 壊れたファイルを開く確認が、わざと 1 つ出す
    R.is('出たエラーは、壊れたファイルのものだけ', p.errors.length <= 1 && p.errors.every(e => /壊れて/.test(e)), p.errors); p.errors.length = 0;
  },
};
