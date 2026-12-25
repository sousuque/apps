/* 端末への保存（IndexedDB の scanscore） */
let DBP=null;
function db(){return DBP||(DBP=new Promise((res,rej)=>{const r=indexedDB.open('scanscore',1);r.onupgradeneeded=()=>{r.result.createObjectStore('works',{keyPath:'id'});r.result.createObjectStore('bodies',{keyPath:'id'});r.result.createObjectStore('pages')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}).catch(e=>{DBP=null;throw e}))}
async function tx(stores,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(stores,mode);let out;Promise.resolve(fn(...stores.map(s=>t.objectStore(s)))).then(v=>out=v,rej);t.oncomplete=()=>res(out);t.onerror=t.onabort=()=>rej(t.error)})}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const listWorks=async()=>(await tx(['works'],'readonly',s=>rq(s.getAll()))).sort((a,b)=>b.at-a.at);
async function loadWork(id){return tx(['works','bodies','pages'],'readonly',async(w,b,p)=>{const m=await rq(w.get(id)),d=await rq(b.get(id));if(!m||!d)return null;const pages=[];for(const k of d.pages)pages.push(await rq(p.get(k)));return{meta:m,doc:d.doc,pages,keys:d.pages}})}
async function saveWork(meta,doc,keys,blobs){return tx(['works','bodies','pages'],'readwrite',async(w,b,p)=>{w.put(meta);b.put({id:meta.id,doc,pages:keys});for(const[k,v]of blobs)p.put(v,k)})}
async function dropWork(id){return tx(['works','bodies','pages'],'readwrite',async(w,b,p)=>{const d=await rq(b.get(id));w.delete(id);b.delete(id);if(d)for(const k of d.pages)p.delete(k)})}
async function prunePages(id,keep){return tx(['pages'],'readwrite',async p=>{const all=await rq(p.getAllKeys(IDBKeyRange.bound(id+':',id+';')));for(const k of all)if(!keep.includes(k))p.delete(k)})}
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const when=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}.${z(d.getMonth()+1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`};
