/* 音名を、五線の下（上）に振る。元の画像の上でも読めるように、白でふちどる */
const NMF='500 100px "Zen Kaku Gothic New","Hiragino Sans","Yu Gothic UI",sans-serif',NMAC={1:['sharp',44],'-1':['flat',40],2:['dsharp',46],'-2':['dflat',68]};
/** 音名を置く場所。sh は小節の番号 → shapes の R（なければここで求める） */
function layoutNames(c,doc,pg,o,sh){const rows=new Map(),out=[];c.save();c.font=NMF;const W={},F=doc.sys.filter(S=>S.pg===pg).flatMap(S=>S.rows.filter(Boolean).map(r=>r.f)),tw=t=>W[t]??(W[t]=c.measureText(t).width*(t==='ファ'?.74:1));
  doc.ms.forEach((m,mi)=>{if(doc.sys[m.sys].pg!==pg)return;const G=nameGroups(doc,mi,o);if(!G.length)return;const R=sh&&sh.get(mi)||shapes(doc,mi).R;
    for(const g of G){const f=rowF(doc,m,g.row);if(!f)continue;const s=staffS(f,g.x),z=s*1.6*(g.g?.7:1),ref=yAt(f,g.x,o.up?8:0),dir=o.up?-1:1;let d=0;
      for(const e of g.E){const q=R.get(e);if(!q)continue;const ps=e.h.map(h=>h.p),head=yAt(f,e.x,o.up?Math.max(...ps):Math.min(...ps))+dir*.55*q.s;d=Math.max(d,(head-ref)*dir);if(e.d>1&&(q.sd>0)===!!o.up)d=Math.max(d,(q.tip-ref)*dir);
        const ar=e.ar||[],side=ar.filter(a=>/stacc|tenuto|accent/.test(a)).length;if(side&&(q.sd>0)!==!!o.up)d=Math.max(d,(head-ref)*dir+side*1.1*s);if(o.up&&side<ar.length)d+=2*s}
      const w=Math.max(...g.L.map(n=>tw(n.t)+(n.al?NMAC[n.al][1]:0)))*z/100,k=m.sys+'.'+g.row;if(!rows.has(k))rows.set(k,[]);/* となりの五線までの空き */const room=Math.min(1e9,...F.filter(q=>q!==f&&g.x>q.x0-s&&g.x<q.x1+s).map(q=>(yAt(q,g.x,o.up?0:8)-ref)*dir).filter(v=>v>0))-.35*s;rows.get(k).push({g,f,s,z,ref,dir,d,w,room,x:g.x,h:z*g.L.length})}});
  c.restore();
  for(const L of rows.values()){L.sort((a,b)=>a.x-b.x);/* 五線の近くの音は高さをそろえ、大きく離れた音だけ、その音のそばに置く */
    const base=Math.max(0,...L.filter(q=>q.d<=2.4*q.s).map(q=>q.d));
    /* 混んだ所は幅を詰め、それでも重なるときは段を分ける */
    L.forEach((q,i)=>{const r=p=>p?Math.abs(p.x-q.x)/((p.w+q.w)/2+.12*q.s):9;q.k=clampN(Math.min(r(L[i-1]),r(L[i+1])),.66,1)});
    L.forEach((q,i)=>{q.off=Math.max(base,q.d)+.4*q.s;if(q.off+q.h>q.room){/* となりの五線にかかるなら、音に寄せ、それでも足りなければ字を小さくする */q.off=Math.max(q.d+.2*q.s,Math.min(q.off,q.room-q.h));const r=clampN((q.room-q.off)/q.h,.7,1);q.z*=r;q.h*=r;q.w*=r}for(let t=0;t<8;t++){const p=L.slice(Math.max(0,i-8),i).find(p=>q.x-p.x<(p.w*p.k+q.w*q.k)/2-.05*q.s&&q.off<p.off+p.h-.01&&p.off<q.off+q.h-.01);if(!p)break;q.off=p.off+p.h}
      const N=q.g.L.length;q.g.L.forEach((n,j)=>out.push({t:n.t,al:n.al,tie:n.tie,row:q.g.row,x:q.x,y:q.ref+q.dir*(q.off+q.z*(.5+(q.dir>0?j:N-1-j))),z:q.z,k:q.k,w:tw(n.t),aw:n.al?NMAC[n.al][1]:0}))})}
  return out}
function drawNames(c,doc,pg,o,col,sh){const L=layoutNames(c,doc,pg,o,sh);c.save();c.font=NMF;c.textAlign='left';c.textBaseline='middle';c.lineJoin='round';c.fillStyle=col;c.strokeStyle='#fff';
  for(const ink of[0,1])for(const q of L){c.save();c.translate(q.x,q.y);c.scale(q.k*q.z/100,q.z/100);c.translate(-(q.w+q.aw)/2,0);c.globalAlpha=ink&&q.tie?.45:1;c.lineWidth=26;
    c.save();if(q.t==='ファ')c.scale(.74,1);ink?c.fillText(q.t,0,0):c.strokeText(q.t,0,0);c.restore();
    if(q.al){const g=NMAC[q.al][0];c.translate(q.w+2,-10);c.scale(40/250,40/250);if(ink)c.fill(glyph(g));else{c.lineWidth=26*250/40;c.stroke(glyph(g))}}c.restore()}
  c.restore();return L}
