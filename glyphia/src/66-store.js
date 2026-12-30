/* 端末への保存（IndexedDB の glyphia）
   works 見出し { id, title, at, made, n, all, thumb } ／ docs 作品（字のほか）{ id, doc, rev: 保存のたびに変わる印 } ／ glyphs 字。名前は [id, 文字コード]
   hist 取り消しの履歴の並び { id, undo: [番号], redo: [番号] } ／ steps 履歴の 1 手ずつ。名前は [id, 番号] ／ imgs 画像（取り込みで使う）
   字と履歴を 1 つずつ分けて置き、保存では変わったものだけを書く。3,000 字を書いた作品を丸ごと書くと、1 字直すたびに画面が 2 秒ほど止まるため。
   版 1 では、丸ごと docs の doc と、hist の undo・redo に置いていた（rev がない）。そのまま読めて、次に保存したときに分かれる */
let DBP=null;
function db(){return DBP||(DBP=new Promise((res,rej)=>{const r=indexedDB.open('glyphia',2);r.onupgradeneeded=e=>{const d=r.result;if(e.oldVersion<1){for(const n of['works','docs','hist'])d.createObjectStore(n,{keyPath:'id'});d.createObjectStore('imgs')}d.createObjectStore('glyphs');d.createObjectStore('steps')};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();DBP=null};res(r.result)};r.onerror=()=>rej(r.error)}).catch(e=>{DBP=null;throw e}))}
async function tx(stores,mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(stores,mode);let out,err;t.oncomplete=()=>res(out);t.onabort=()=>rej(t.error||err||new Error('保存できませんでした'));
  /* 途中でだめなら、書きかけを残さず全部やめる。わけ（容量が足りないなど）は、やめたあとの t.error で分かる */
  const no=e=>{err=e;try{t.abort()}catch{setTimeout(()=>rej(e),500)}};(async()=>fn(...stores.map(s=>t.objectStore(s))))().then(v=>out=v,no)})}
const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const listWorks=async()=>(await tx(['works'],'readonly',s=>rq(s.getAll()))).sort((a,b)=>b.at-a.at);
const metaOf=(id,doc)=>{const L=charsOf(doc.set);return{id,title:doc.title,at:doc.at,made:doc.made,n:L.filter(c=>hasShape(doc.glyphs[hex(c)])).length,all:L.length,thumb:thumbOf(doc)}};
const WORK=['works','docs','hist','glyphs','steps'],SLICE=200,rangeAll=id=>IDBKeyRange.bound([id],[id,[]]);
/** 作品を書く。base は、前に書いたときか読んだときの覚え { id, rev, glyphs, steps: Map(手 → [番号, 時刻]), next }。
    渡せば、変わった字と手だけを書く。なければ（ほかのタブが書いて rev が変わっていたときも）全部を書き直す。次に使う覚えを返す */
async function putWork(id,doc,hist,base){
  const{glyphs,...rest}=doc,rev=rid(),undo=[...hist.undo],redo=[...hist.redo];let steps,next;
  await tx(WORK,'readwrite',async(w,d,h,g,s)=>{
    const write=async was=>{
      steps=new Map();next=was?was.next:1;if(!was){g.delete(rangeAll(id));s.delete(rangeAll(id))}
      /* 字は書き換えずに新しいものへ置きかえる決まりなので、同じものかどうかを見れば、変わったかが分かる。多いときは、画面が止まらないように区切って書く */
      const old=was?was.glyphs:{},had=was?was.steps:new Map();let n=0;for(const k in old)if(!glyphs[k])g.delete([id,k]);
      for(const k in glyphs)if(glyphs[k]!==old[k]){const r=g.put(glyphs[k],[id,k]);if(++n%SLICE===0)await rq(r)}
      for(const l of[...undo,...redo]){const p=had.get(l),no=p?p[0]:next++;if(!p||p[1]!==l.t)s.put(l,[id,no]);steps.set(l,[no,l.t])}
      for(const[l,[no]]of had)if(!steps.has(l))s.delete([id,no]);
      h.put({id,undo:undo.map(l=>steps.get(l)[0]),redo:redo.map(l=>steps.get(l)[0])});
    };
    /* 印の確かめを待たずに書き始める（画面を閉じるときの保存が間に合うように）。違っていたら、続けて全部を書き直す */
    const mine=base?.id===id?base:null,seen=mine&&rq(d.get(id));seen?.catch(()=>{});w.put(metaOf(id,doc));d.put({id,doc:rest,rev});await write(mine);
    if(mine&&(await seen)?.rev!==mine.rev)await write(null);
  });
  return{id,rev,glyphs,steps,next};
}
/* 名前の範囲にあるものを、区切って読む → [[名前, 中身]]。each を渡せば、ためずに 1 つずつ渡す */
async function readAll(s,lo,hi,each){const out=[];for(let at=lo,open=false;;open=true){const R=hi?IDBKeyRange.bound(at,hi,open):open?IDBKeyRange.lowerBound(at,true):null,K=rq(s.getAllKeys(R,SLICE)),V=rq(s.getAll(R,SLICE)),k=await K,v=await V;k.forEach((q,i)=>each?each(v[i]):out.push([q,v[i]]));if(k.length<SLICE)return out;at=k[k.length-1]}}
/** 作品を読む → { doc, hist, rev, nos: Map(手 → 番号) } */
const readWork=id=>tx(WORK.slice(1),'readonly',async(d,h,g,s)=>{
  const a=await rq(d.get(id)),b=await rq(h.get(id));if(!a?.rev)return{doc:a?.doc,hist:b};
  const G=await readAll(g,[id],[id,[]]),T=new Map((await readAll(s,[id],[id,[]])).map(([k,l])=>[k[1],l])),nos=new Map([...T].map(([n,l])=>[l,n])),pickAll=L=>(L||[]).map(n=>T.get(n)).filter(Boolean);
  return{doc:{...a.doc,glyphs:Object.fromEntries(G.map(([k,v])=>[k[1],v]))},hist:{undo:pickAll(b?.undo),redo:pickAll(b?.redo)},rev:a.rev,nos};
});
/** 読んで確かめた作品 doc から、putWork に渡す覚えを作る。読めない字があったときは、次の保存で書き直すように、作らない */
function baseOf(id,r,doc,skip){if(!r.rev||skip)return null;const steps=new Map([...r.nos].map(([l,n])=>[l,[n,l.t]]));return{id,rev:r.rev,glyphs:doc.glyphs,steps,next:Math.max(0,...r.nos.values())+1}}
const dropWork=id=>tx(WORK,'readwrite',(w,d,h,g,s)=>{for(const x of[w,d,h])x.delete(id);for(const x of[g,s])x.delete(rangeAll(id))});
/* 画像。名前は中身のハッシュなので、同じ画像は 1 つだけになり、複製した作品どうしでも共有できる */
/* 小さい画像（1 字の切り抜き）は、Blob ではなく中身 u と種類 t で置く。Blob は 1 つずつ別のファイルになり、3,000 枚を読むのに 10 秒ほどかかるため。前に Blob（b）で置いたものも読む */
const IMG_SMALL=65536,imgBlob=v=>!v?null:v.b||(v.u?new Blob([v.u],{type:v.t}):null);
async function putImg(blob){const u=new Uint8Array(await blob.arrayBuffer()),h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',u))].slice(0,16).map(b=>b.toString(16).padStart(2,'0')).join('');await tx(['imgs'],'readwrite',s=>{s.put({...(u.length<=IMG_SMALL?{u,t:blob.type}:{b:blob}),at:Date.now()},h)});return h}
const getImg=async k=>imgBlob(await tx(['imgs'],'readonly',s=>rq(s.get(k))));
/** 画像をまとめて読む → Map(名前 → Uint8Array)。ないものは入らない */
async function getImgs(keys){const K=[...new Set(keys)],out=new Map();for(let i=0;i<K.length;i+=SLICE){const P=K.slice(i,i+SLICE),R=await tx(['imgs'],'readonly',s=>Promise.all(P.map(k=>rq(s.get(k)))));R.forEach((v,j)=>{if(v?.u)out.set(P[j],v.u)});const L=R.map((v,j)=>[P[j],v?.b]).filter(q=>q[1]),u=new Uint8Array(await new Blob(L.map(q=>q[1])).arrayBuffer());let at=0;for(const[k,b]of L)out.set(k,u.slice(at,at+=b.size))}return out}
/* どの作品からも、取り消しの履歴からも、版からも使われていない画像を消す。入れたばかりのもの（1 日以内）は、保存の途中かもしれないので残す */
async function sweepImgs(){try{
  const used=await Keep?.refs()||new Set();const mark=d=>{for(const k of imgsOf(d||{}))used.add(k)},step=e=>{mark(e.a);mark(e.b)};
  await tx(['docs','hist','glyphs','steps'],'readonly',async(d,h,g,s)=>{for(const x of await rq(d.getAll()))mark(x.doc);for(const x of await rq(h.getAll()))if(typeof(x.undo?.[0]??x.redo?.[0])==='object')[...(x.undo||[]),...(x.redo||[])].forEach(step);await readAll(g,null,null,x=>mark({glyphs:[x]}));await readAll(s,null,null,step)});
  await tx(['imgs'],'readwrite',async s=>{for(const k of await rq(s.getAllKeys())){if(used.has(k))continue;const v=await rq(s.get(k));if(!v||Date.now()-v.at>864e5)s.delete(k)}});
}catch(e){console.warn(e)}}
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const when=t=>{const d=new Date(t),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}.${z(d.getMonth()+1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`};
