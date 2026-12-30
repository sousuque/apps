// 画面のテストで使う、よくある操作
export const U='/glyphia/';
export async function make(open,o={}){const p=await open(U,o.page);await p.ev(async(t,g)=>{await createWork(t,g)},o.title||'試験の字',o.groups||['latin','hira','kata','sym']);return p}
/** 作業面に線を引く。座標は 1000 単位の枠 */
export async function line(p,pts,o={}){const S=await p.ev(L=>{const r=cv.getBoundingClientRect();return L.map(([x,y])=>[r.left+V.x+x*V.z,r.top+V.y-y*V.z])},pts);await p.move(...S[0],o);await p.mouse('mousePressed',...S[0],o);for(const s of S.slice(1))for(let i=1,a=S[S.indexOf(s)-1];i<=5;i++)await p.move(a[0]+(s[0]-a[0])*i/5,a[1]+(s[1]-a[1])*i/5,{...o,down:true});await p.mouse('mouseReleased',...S[S.length-1],o)}
export const info=(p,c)=>p.ev(c=>{const cp=c.codePointAt(0),g=G(cp),m=metrics(cp,g,A.doc.def);return{st:stateOf(g),b:m.b&&m.b.map(Math.round),adv:m.adv,l:m.l,r:m.r,n:g?.c.length||0,ops:g?.src?.ops?.length||0}},c);
export const cur=p=>p.ev(()=>A.cur==null?null:chr(A.cur)),saved=p=>p.until(()=>document.querySelector('#eState').textContent==='保存済み');
/** 線を並べた字を、まとめて書き込む */
export const fill=(p,s)=>p.ev(s=>{const gl={};let i=0;for(const c of s){const cp=c.codePointAt(0),b=cellOf(cp),ops=[{w:60,sm:0,p:[200,b.y0+300,.5,500+(i*37%300),b.y0+800,.5]},{w:60,sm:0,p:[250,b.y0+500+(i++*53%200),.5,800,b.y0+450,.5]}];gl[hex(cp)]={c:inkShape(ops),src:{kind:'pen',ops}}}commit('試験',{glyphs:gl})},s);
/** 20 秒だけ待つ。成り立たなければ、そのときの画面の文を添えて止まる（lib の until は 40 秒待つ） */
/* 同じ id が 2 つあると、別の部品に操作が届く。待つたびに確かめる */
const twins=p=>p.ev(()=>{const n={};for(const e of document.querySelectorAll('[id]'))n[e.id]=(n[e.id]||0)+1;return Object.keys(n).filter(k=>n[k]>1)});
export async function soon(p,fn,...a){const d=await twins(p);if(d.length)throw new Error('同じ id が 2 つある：'+d);for(const t=Date.now();Date.now()-t<20000;){if(await p.ev(fn,...a))return true;await new Promise(r=>setTimeout(r,60))}throw new Error('20 秒待っても成り立ちません：'+String(fn).slice(0,120)+' ／ '+(await p.ev(()=>(document.querySelector('dialog[open]')||document.body).innerText.slice(-160))))}
/* ほかのアプリに送る（atelia/tests/ui/font.ui.mjs からも使う） */
export const fileMenu=async(p,t)=>{await p.click('[data-menu=file]');await soon(p,()=>OPEN);await p.ev(t=>[...document.querySelectorAll('.mi')].find(b=>b.textContent.includes(t)).click(),t)};
/** 送って、送る前の画面の文と、結果の文を返す。chip は、送る前に押すチップ */
export async function sendFont(p,to,chip){const box=()=>p.ev(()=>document.querySelector('dialog.alk')?.textContent||'');await fileMenu(p,to+' に送る');await soon(p,()=>document.querySelector('dialog.alk .pri')&&!/準備中/.test(document.querySelector('dialog.alk').textContent));const before=await box();if(chip)await p.ev(t=>[...document.querySelectorAll('dialog.alk .chip')].find(b=>b.textContent===t).click(),chip);await p.click('dialog.alk .pri');await soon(p,()=>/入りました|届いています|渡せませんでした/.test(document.querySelector('dialog.alk')?.textContent||''));const after=await box();await p.key('Escape');await soon(p,()=>!document.querySelector('dialog.alk'));return[before,after]}
/** かなの字幅を変える */
export const setWidth=(p,c,w)=>p.ev((c,w)=>{const k=hex(c.codePointAt(0)),g=A.doc.glyphs[k];commit('幅',{glyphs:{[k]:{...ownG(g),m:{w}}}})},c,w);
