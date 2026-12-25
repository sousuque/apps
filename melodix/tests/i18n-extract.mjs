// index.html の中の日本語の文言を取り出す。テンプレート文字列の ${…} は {} にする
import fs from 'node:fs';
export const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

export const JA = /[ぁ-んァ-ヶ一-龠々ー]/;

export function jsStrings(code) {
  const out = [];
  let i = 0, last = '';
  const n = code.length;
  const regexAllowed = () => last === '' || /[(,=:[!&|?{};+\-*%<>~^]$/.test(last) || /\b(return|typeof|case|of|in)$/.test(last);
  function str(q) {
    let s = ''; const at = i; i++;
    while (i < n && code[i] !== q) {
      if (code[i] === '\\') { const c = code[i + 1]; s += c === 'n' ? '\n' : c; i += 2; continue; }
      s += code[i++];
    }
    i++; out.push({ s, at });
  }
  function template() {
    let s = ''; const at = i; i++;
    while (i < n && code[i] !== '`') {
      if (code[i] === '\\') { const c = code[i + 1]; s += c === 'n' ? '\n' : c; i += 2; continue; }
      if (code[i] === '$' && code[i + 1] === '{') { i += 2; scan('}'); s += '{}'; continue; }
      s += code[i++];
    }
    i++; out.push({ s, at });
  }
  function scan(end) {
    let depth = 0;
    last = '(';
    while (i < n) {
      const c = code[i];
      if (end && c === end && depth === 0) { i++; last = 'x'; return; }
      if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
      if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i + 2) + 2; continue; }
      if (c === '"' || c === "'") { str(c); last = 'x'; continue; }
      if (c === '`') { template(); last = 'x'; continue; }
      if (c === '/' && regexAllowed()) {
        i++; let cls = false;
        while (i < n && (cls || code[i] !== '/')) { if (code[i] === '\\') i++; else if (code[i] === '[') cls = true; else if (code[i] === ']') cls = false; i++; }
        i++; last = 'x'; continue;
      }
      if (c === '{') depth++; else if (c === '}') depth--;
      if (!/\s/.test(c)) last = /[\w$]/.test(c) && /[\w$]$/.test(last) && !/\s/.test(code[i - 1]) ? last + c : c;
      i++;
    }
  }
  scan(null);
  return out;
}

const part = id => source.split(`<script id="${id}">`)[1].split('</script>')[0];
export const parts = { core: part('core'), engine: part('engine'), app: part('app') };
export const markup = source.slice(source.indexOf('<body>'), source.indexOf('<script id="core">'));
// 画面に出る静的な HTML の文言
export function htmlTexts(html) {
  const out = [], body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
  for (const m of body.matchAll(/>([^<]+)</g)) out.push(m[1].trim());
  for (const m of body.matchAll(/\b(?:title|aria-label|placeholder|alt|value)="([^"]*)"/g)) out.push(m[1]);
  return out.filter(s => JA.test(s));
}
