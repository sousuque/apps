// src/ をつなげて、公開する index.html を作る（node tools/build.mjs）。PDF を読む部品（pdf.js）は ../easyeditpdf/vendor から取り、圧縮して入れる。アプリどうしの受け渡し（../applink.js）も、そのまま入れる
import fs from 'node:fs';import zlib from 'node:zlib';
const src=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const all=fs.readdirSync(new URL('../src/',import.meta.url)).filter(f=>/^\d+-.*\.js$/.test(f)).sort(),eng=all.filter(f=>+f.slice(0,2)<60),app=all.filter(f=>+f.slice(0,2)>=60);
const pj=f=>zlib.gzipSync(fs.readFileSync(new URL('../../easyeditpdf/vendor/pdfjs/'+f,import.meta.url)),{level:9}).toString('base64');
const PDF={main:'pdf.min.mjs',worker:'pdf.worker.min.mjs',jbig2:'wasm/jbig2.wasm',openjpeg:'wasm/openjpeg.wasm'};
const put={'/*APP_GUIDE_CSS*/':src('app-guide.css'),'/*APP_CSS*/':src('app.css'),'<!--ICONS-->':src('icons.html').trim(),'/*ENGINE_JS*/':eng.map(src).join('\n'),'/*APP_JS*/':app.map(src).join('\n'),'/*APPLINK_JS*/':fs.readFileSync(new URL('../../applink.js',import.meta.url),'utf8').replace(/\r\n/g,'\n'),'/*PDFJS*/':JSON.stringify(Object.fromEntries(Object.entries(PDF).map(([k,f])=>[k,pj(f)])))};
let html=src('index.html');for(const[k,v]of Object.entries(put)){if(html.split(k).length!==2)throw new Error('差し込む場所がない: '+k);if(/_JS\*\/$/.test(k)&&/<\/script/i.test(v))throw new Error('JS の中に </script> がある');html=html.replace(k,()=>v)}
fs.writeFileSync(new URL('../index.html',import.meta.url),html);console.log('index.html',(html.length/1024).toFixed(0)+'KB');
