// index.html の中の関数・定数を名前で取り出して、Node で単体テストできるようにする
import fs from 'node:fs';

export const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const lines = source.split('\n');

function parses(code) { try { new Function(code); return true; } catch { return false; } }

export function grab(name) {
  const re = new RegExp(`^(?:async )?(?:function|class) ${name}\\b|^(?:const|let) ${name}\\b`);
  const i = lines.findIndex(l => re.test(l));
  if (i < 0) throw new Error(`index.html に ${name} がありません`);
  let code = '';
  for (let j = i; j < lines.length; j++) {
    code += lines[j] + '\n';
    if (parses(code)) return code;
  }
  throw new Error(`${name} の終わりが見つかりません`);
}

// names を取り出して評価し、{名前: 値} で返す。globals は取り出したコードから見える値
export function load(names, globals = {}) {
  const code = names.map(grab).join('\n') + `\nreturn {${names.join(',')}};`;
  return new Function(...Object.keys(globals), code)(...Object.values(globals));
}
