// 計算の部分（src の 60 より前）を Node で読み込む。E.名前 で、一番外にある名前をどれでも取り出せる
import fs from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../src/',import.meta.url),files=fs.readdirSync(dir).filter(f=>/^\d+-.*\.js$/.test(f)&&+f.slice(0,2)<60).sort();
const ev=vm.runInThisContext(`(()=>{"use strict";${files.map(f=>fs.readFileSync(new URL(f,dir),'utf8')).join('\n')}\nreturn n=>eval(n)})()`,{filename:'glyphia-engine.js'}),got={};
export const E=new Proxy(got,{get:(o,k)=>typeof k!=='string'?undefined:k in o?o[k]:o[k]=ev(k)});
