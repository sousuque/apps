// 計算の部分（src の 60 より前）を Node で読み込む
import fs from 'node:fs';
import vm from 'node:vm';
const dir=new URL('../src/',import.meta.url),files=fs.readdirSync(dir).filter(f=>/^\d+-.*\.js$/.test(f)&&+f.slice(0,2)<60).sort();
const src=files.map(f=>fs.readFileSync(new URL(f,dir),'utf8')).join('\n'),names=[...src.matchAll(/^(?:const|let|function|class) +([A-Za-z_$][\w$]*)/gm)].map(m=>m[1]);
export const E=vm.runInThisContext(`(()=>{"use strict";${src}\nreturn{${[...new Set(names)].join(',')}}})()`,{filename:'glyphia-engine.js'});
