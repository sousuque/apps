/* 読み取りの計算は、裏のスレッドで行う */
const WORKER_MAIN=`
let PG=null;onmessage=e=>{const{id,op,a}=e.data;try{let r,t=[];
  if(op==='prep'){const p=preparePage(a.g,a.W,a.H,a.opt||{}),R=p.staves.map(f=>rectify(p,f));r={p,R};t=[p.g.buffer,p.ink.buffer,...R.map(q=>q.img.buffer)]}
  else if(op==='net'){const q=decode(runNet(a.img,a.W),a.W);r={q,img:a.img};t=[q.seg.buffer,a.img.buffer]}
  else if(op==='read'){r=readPage(a.p,a.Q);for(const s of r)for(const m of s.R){delete m.bars}}
  else if(op==='build')r=buildDoc(a.pages);
  postMessage({id,r},t)}catch(x){postMessage({id,err:String(x&&x.stack||x)})}}`;
const POOL={w:[],q:[],n:0,url:null,job:new Map()};
function pool(){if(POOL.w.length)return;if(!POOL.url)POOL.url=URL.createObjectURL(new Blob([$('#engine').textContent+WORKER_MAIN],{type:'text/javascript'}));const n=clamp((navigator.hardwareConcurrency||4)-1,1,4);for(let i=0;i<n;i++){const w=new Worker(POOL.url);w.busy=null;w.onmessage=e=>{const j=w.busy;w.busy=null;if(j){e.data.err?j.no(new Error(e.data.err)):j.ok(e.data.r)}pump()};w.onerror=e=>{const j=w.busy;w.busy=null;j&&j.no(new Error(e.message||'worker'));pump()};POOL.w.push(w)}}
function pump(){for(const w of POOL.w)if(!w.busy&&POOL.q.length){const j=POOL.q.shift();w.busy=j;w.postMessage({id:++POOL.n,op:j.op,a:j.a},j.t)}}
const run=(op,a,t=[])=>new Promise((ok,no)=>{pool();POOL.q.push({op,a,t,ok,no});pump()});
function stopJobs(){for(const w of POOL.w){w.terminate();w.busy&&w.busy.no(new Say(''))}for(const j of POOL.q)j.no(new Say(''));POOL.w=[];POOL.q=[]}
/** 1 ページを読む。tick(進み 0〜1)。横向き・逆さまの画像は、音部記号の見える向きに直す */
async function readOne(img,opt,tick){
  const prep=async(g,turn)=>run('prep',{g,W:img.W,H:img.H,opt:{...opt,turn}},[g.buffer]),net=async(r,k)=>{const o=await run('net',{img:r.img,W:r.W},[r.img.buffer]);k&&k();return{q:o.q,r:{...r,img:o.img}}};
  const clefs=(p,Q)=>Q.filter((o,i)=>{const lim=(p.staves[i].x0-o.r.x0)/o.r.k+48;return o.q.syms.some(s=>s.g===2&&s.p>.5&&s.x<lim)}).length,all=(p,R,a,b)=>{let n=0;return Promise.all(R.map(r=>net(r,()=>tick(a+(b-a)*++n/R.length))))};
  const t0=opt.turn||0,copy=img.g.slice();let{p,R}=await prep(img.g,t0),Q=null;tick(.15);
  if(!R.length&&!t0){const a=await prep(copy.slice(),1);if(a.R.length){const b=await prep(copy.slice(),3),k=Math.min(3,a.R.length);
      const sc=async z=>{const L=z.R.slice(0,k),Q=await Promise.all(L.map(r=>net({...r,img:r.img.slice()})));return clefs({staves:z.p.staves.slice(0,k)},Q)};const[x,y]=await Promise.all([sc(a),sc(b)]);({p,R}=y>x?b:a)}}
  Q=await all(p,R,.15,.85);
  if(R.length>1&&!t0&&clefs(p,Q)<R.length*.3){const b=await prep(copy.slice(),2);if(b.R.length>1){const Q2=await all(b.p,b.R,.5,.88);if(clefs(b.p,Q2)>Math.max(1,clefs(p,Q)*2)){p=b.p;R=b.R;Q=Q2}}}
  tick(.9);const g=p.g,ink=p.ink,systems=R.length?await run('read',{p:{...p,g:null},Q},[ink.buffer,...Q.flatMap(q=>[q.q.seg.buffer,q.r.img.buffer])]):[];tick(1);return{g,W:p.W,H:p.H,s:p.s,small:p.small,tab:p.tab,systems}}
