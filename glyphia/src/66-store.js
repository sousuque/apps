/* 端末への保存（IndexedDB の glyphia）
   works 見出し { id, title, at, made, n, all, thumb } ／ docs 作品 { id, doc } ／ hist 取り消しの履歴 { id, undo, redo } ／ imgs 画像（取り込みで使う） */
let DBP=null;
function db(){return DBP||(DBP=new Promise((res,rej)=>{const r=indexedDB.open('glyphia',1);r.onupgradeneeded=()=>{const d=r.result;for(const n of['works','docs','hist'])d.createObjectStore(n,{keyPath:'id'});d.createObjectStore('imgs')};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();DBP=null};res(r.result)};r.onerror=()=>rej(r.error)}).catch(e=>{DBP=null;throw e}))}
async function tx(stores,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(stores,mode);let out;Promise.resolve(fn(...stores.map(s=>t.objectStore(s)))).then(v=>out=v,rej);t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error||new Error('保存できませんでした'))})}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const listWorks=async()=>(await tx(['works'],'readonly',s=>rq(s.getAll()))).sort((a,b)=>b.at-a.at);
const metaOf=(id,doc)=>{const L=charsOf(doc.set);return{id,title:doc.title,at:doc.at,made:doc.made,n:L.filter(c=>hasShape(doc.glyphs[hex(c)])).length,all:L.length,thumb:thumbOf(doc)}};
async function putWork(id,doc,hist){return tx(['works','docs','hist'],'readwrite',(w,d,h)=>{w.put(metaOf(id,doc));d.put({id,doc});if(hist)h.put({id,...hist})})}
const readWork=id=>tx(['docs','hist'],'readonly',async(d,h)=>{const a=rq(d.get(id)),b=rq(h.get(id));return{doc:(await a)?.doc,hist:await b}});
const dropWork=id=>tx(['works','docs','hist'],'readwrite',(...S)=>{for(const s of S)s.delete(id)});
/* 画像。名前は中身のハッシュなので、同じ画像は 1 つだけになり、複製した作品どうしでも共有できる */
async function putImg(blob){const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');await tx(['imgs'],'readwrite',s=>{s.put({b:blob,at:Date.now()},h)});return h}
const getImg=async k=>(await tx(['imgs'],'readonly',s=>rq(s.get(k))))?.b||null;
/* どの作品からも、取り消しの履歴からも、版からも使われていない画像を消す。入れたばかりのもの（1 日以内）は、保存の途中かもしれないので残す */
async function sweepImgs(){try{
  const used=await Keep?.refs()||new Set();await tx(['docs','hist'],'readonly',async(d,h)=>{for(const x of await rq(d.getAll()))for(const k of imgsOf(x.doc||{}))used.add(k);for(const x of await rq(h.getAll()))for(const e of[...(x.undo||[]),...(x.redo||[])])for(const p of[e.a,e.b])for(const k of imgsOf(p||{}))used.add(k)});
  await tx(['imgs'],'readwrite',async s=>{for(const k of await rq(s.getAllKeys())){if(used.has(k))continue;const v=await rq(s.get(k));if(!v||Date.now()-v.at>864e5)s.delete(k)}});
}catch(e){console.warn(e)}}
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const when=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}.${z(d.getMonth()+1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`};
