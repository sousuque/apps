/* 太さ違い：作品の字から、細い版・太い版の中身を作る（仕様書の 14.8）。作品の字は変えない */
const WTC=new WeakMap(); // 字 → { l: { k, g }, b: { k, g } }。変わった字だけを作り直す
async function weightDoc(w,doc=A.doc,tick){
  const k=wtOf(doc)[w]/100,L=[],out={};for(const h in doc.glyphs){const g=doc.glyphs[h];if(!hasShape(g))continue;const m=WTC.get(g)?.[w];if(m&&m.k===k)out[h]=m.g;else L.push([h,g])}
  if(L.length){const R=await job('weight',{list:L.map(([,g])=>cleanOf(g.c).c),k},{tick});L.forEach(([h,g],i)=>{const{src,...q}=g;keepClean(R[i].c,R[i].r);out[h]={...q,c:R[i].c};WTC.set(g,{...WTC.get(g),[w]:{k,g:out[h]}})})}
  return{...doc,glyphs:out};
}
/** 太さ w（なければ、ふつう）のフォントの中身。入れる字は、どの太さでも同じにする。tick には、太さを変えた割合（0〜1）が届く */
async function fontOf(w,o={},doc=A.doc,tick){const f=fontInput(doc,o);return w?fontInput(await weightDoc(w,doc,tick),{...o,w,cps:f.cps}):f}
/* 試し書きの、太さの切り替えと設定 */
$('#tWt').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b||b.dataset.v===(A.doc.test.wt||''))return;const{wt,...t}=A.doc.test;A.doc={...A.doc,test:t};setTest(b.dataset.v?{wt:b.dataset.v}:{});fontDirty=true;refreshTest(true);panel()});
const weightHTML=w=>{const W=WEIGHTS[w];return`<div class="sub">${W.name}版の太さ</div>${sliderHTML('tW','太さ',W.min,W.max,wtOf(A.doc)[w],W.def,'%')}<p class="hint" style="margin-bottom:22px">ふつうを 100 とした太さです。書き出しと送信にも使います。</p>`};
/* はじめの値のままなら、作品には持たない */
const setWeight=(w,v)=>{const t={...wtOf(A.doc),[w]:v};commit(`${WEIGHTS[w].name}版の太さ`,{wt:t.l===WEIGHTS.l.def&&t.b===WEIGHTS.b.def?undefined:t},{merge:'wt'+w})};
