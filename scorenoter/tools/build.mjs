// src/ をつなげて、公開する index.html を作る（node tools/build.mjs）
import fs from 'node:fs';
const src = f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const js = fs.readdirSync(new URL('../src/', import.meta.url)).filter(f => /^\d+-.*\.js$/.test(f)).sort();
const put = { '/*APP_GUIDE_CSS*/': src('app-guide.css'), '/*APP_CSS*/': src('app.css'), '<!--ICONS-->': src('icons.html').trim(), '/*APP_JS*/': js.map(src).join('\n') };
let html = src('index.html');
for (const [k, v] of Object.entries(put)) { if (html.split(k).length !== 2) throw new Error('差し込む場所がない: ' + k); html = html.replace(k, () => v); }
if (/<\/script>[\s\S]*<\/script>/.test(put['/*APP_JS*/'])) throw new Error('JS の中に </script> がある');
fs.writeFileSync(new URL('../index.html', import.meta.url), html);
console.log('index.html', (html.length / 1024).toFixed(0) + 'KB', js.join(' '));
