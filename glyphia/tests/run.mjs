// node glyphia/tests/run.mjs [名前の一部…]　… ブラウザで動かすテスト（tests/ui/）を順に動かす。V=1 で通ったものも出す。土台は ScanScore のものを使う
import fs from 'node:fs';
import { start } from '../../scanscore/tests/lib.mjs';
const want=process.argv.slice(2),dir=new URL('ui/',import.meta.url);
const R={ok:0,ng:0,group:'',is(name,v,info){if(v){R.ok++;if(process.env.V)console.log('  ok '+name)}else{R.ng++;console.log(`  NG ${name}${info===undefined?'':' '+(typeof info==='string'?info:JSON.stringify(info))}`.slice(0,1500))}return!!v},eq(name,a,b){const x=JSON.stringify(a),y=JSON.stringify(b);return R.is(name,x===y,x===y?undefined:`${x} ≠ ${y}`)}};
const B=await start(),t0=Date.now();
try{
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.mjs')).sort()){
    const mod=await import(new URL(f,dir));
    for(const[name,fn]of Object.entries(mod.default)){
      if(want.length&&!want.some(w=>f.includes(w)||name.includes(w)))continue;const t1=Date.now();
      {const c=await B.open('/blank');await c.send('Storage.clearDataForOrigin',{origin:B.url,storageTypes:'all'});await c.close()}
      const pages=[],open=async(u,o)=>{const p=await B.open(u,o);pages.push(p);if(!o?.tour)await p.ev(()=>{try{localStorage.setItem('glyphia.tour','true')}catch{}});return p}; // はじめての案内は、試すとき（tour: true）だけ出す
     R.group=name;console.log('■',f.replace('.mjs',''),'/',name);
      try{await fn(R,open,B);for(const p of pages)R.eq('コンソールにエラーが出ない',p.errors,[])}catch(e){R.is('最後まで動く',false,String(e.stack||e).split('\n').slice(0,4).join('\n'));for(const[i,p]of pages.entries())try{console.log('  画面：',await p.shot(`glyphia-fail-${i}`),p.errors.join('\n').slice(0,800))}catch{}}
      for(const p of pages)try{await p.close()}catch{}
      if(process.env.V)console.log(`  ${((Date.now()-t1)/1000).toFixed(1)} 秒`);
    }
  }
}finally{await B.stop()}
console.log(`\n${R.ok} 件が通り、${R.ng} 件が違いました（${Math.round((Date.now()-t0)/1000)} 秒）`);process.exit(R.ng?1:0);
