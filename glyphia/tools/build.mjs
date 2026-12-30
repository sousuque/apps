// src/ をつなげて、公開する index.html を作る（node tools/build.mjs）。作品の保護（../keep.js）とアプリどうしの受け渡し（../applink.js）は、CSP をゆるめないために、外から読まずそのまま入れる
import fs from 'node:fs';
const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n'),all=fs.readdirSync(new URL('../src/',import.meta.url)).filter(f=>/^\d+-.*\.js$/.test(f)).sort();
const root=f=>fs.readFileSync(new URL('../../'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const put={'/*APP_GUIDE_CSS*/':src('app-guide.css'),'/*APP_CSS*/':src('app.css'),'<!--ICONS-->':src('icons.html').trim(),'/*KEEP_JS*/':root('keep.js'),'/*APPLINK_JS*/':root('applink.js'),'/*ENGINE_JS*/':all.filter(f=>+f.slice(0,2)<60).map(src).join('\n'),'/*APP_JS*/':all.filter(f=>+f.slice(0,2)>=60).map(src).join('\n')};
let html=src('index.html');
for(const[k,v]of Object.entries(put)){if(html.split(k).length!==2)throw new Error('差し込む場所がない: '+k);if(/_JS\*\/$/.test(k)&&/<\/script/i.test(v))throw new Error('JS の中に </script> がある');html=html.replace(k,()=>v)}
fs.writeFileSync(new URL('../index.html',import.meta.url),html);console.log('index.html',(html.length/1024).toFixed(0)+'KB');
