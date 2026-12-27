/* 音符に振る音名（ドレミ・CDE） */
const STEPJ='ドレミファソラシ'.match(/ファ|./g),STEPE='CDEFGAB';
/** 1 音の音名。o.lang が 'en' なら CDE。o.mv なら移動ド（長調の主音をド、短調の主音をラと読む）で、記号は調からのずれだけにする */
function noteName(h,key,o){let s=h.step,al=h.al||0;if(o.mv&&o.lang!=='en'){al=Math.max(-2,Math.min(2,al-keyAlter(key,s)));s-=key*4}return{t:(o.lang==='en'?STEPE:STEPJ)[((s%7)+7)%7],al}}
/** 小節の音名を、同じ行で同時に鳴る音ごとにまとめる。L は高い音から。tie はタイで伸びているだけの音。先に resolve(doc) がいる */
function nameGroups(doc,mi,o){const m=doc.ms[mi],{key}=stateAt(doc,mi),s=doc.sys[m.sys].s,G=[];
  for(const e of[...m.ev].sort((a,b)=>a.x-b.x)){if(e.k!=='n'||!e.h.length)continue;let g=e.g?null:G.find(g=>!g.g&&g.row===e.row&&Math.abs(g.on-e.on)<1&&Math.abs(g.x-e.x)<s*2.5);if(!g)G.push(g={row:e.row,x:e.x,on:e.on,g:e.g?1:0,E:[],L:[]});g.E.push(e);
    for(const h of e.h){const n={...noteName(h,key[e.row]||0,o),step:h.step,tie:h.ti&&!e.g?1:0},q=g.L.find(q=>q.step===n.step&&q.al===n.al);if(q)q.tie=q.tie&&n.tie;else g.L.push(n)}}
  for(const g of G)g.L.sort((a,b)=>b.step-a.step||b.al-a.al);return G}
