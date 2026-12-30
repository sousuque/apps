/* 字の状態と、直したほうがよい理由（仕様書の 13 章） */
const ISSUE={high:'行の高さ（−300〜1000）からはみ出しています。アプリによっては切れて見えます',many:'点が 500 個より多くなっています',cut:'用紙の枠からはみ出して、切れているかもしれません'};
const hasShape=g=>!!(g&&g.c&&g.c.length);
/** 直す理由のうち、「このままでよい」にしていないもの */
function issuesOf(g){
  if(!hasShape(g))return[];
  const b=bboxOf(g.c),L=[];
  if(b[1]<EM.bottom||b[3]>EM.top)L.push('high');
  if(countPts(g.c)>500)L.push('many');
  if(g.cut)L.push('cut');
  return L.filter(k=>!(g.ok||[]).includes(k));
}
/* 形は変えるたびに新しいものに替えるので、答えを形ごとに覚えておける */
const STATE=new WeakMap();
/** none（まだ）・fix（直す）・done（できた） */
function stateOf(g){
  if(!hasShape(g))return'none';
  let s=STATE.get(g);if(!s)STATE.set(g,s=g.flag||issuesOf(g).length?'fix':'done');return s;
}
