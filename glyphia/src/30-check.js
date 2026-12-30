/* 字の状態と、直したほうがよい理由（仕様書の 13 章） */
const ISSUE={high:'行の高さ（−300〜1000）からはみ出しています。アプリによっては切れて見えます',many:'点が 500 個より多くなっています。編集の「点を減らす」で減らせます',cut:'用紙の枠からはみ出して、切れているかもしれません',open:'閉じていない線を、まっすぐにつないで閉じました。形を確かめてください',deep:'余白が −200 より小さく、隣の字に深く重なります'};
const hasShape=g=>!!(g&&g.c&&g.c.length);
/** 直す理由のうち、「このままでよい」にしていないもの。cp が分かれば、余白も見る */
function issuesOf(g,cp){
  if(!hasShape(g))return[];
  const b=bboxOf(g.c),L=[];
  if(b[1]<EM.bottom||b[3]>EM.top)L.push('high');
  if(countPts(g.c)>500)L.push('many');
  if(g.cut)L.push('cut');if(g.open)L.push('open');
  const m=g.m||{};if(cp!=null&&(isProp(cp)?Math.min(m.l??0,m.r??0)<-200:b[0]+(m.x??0)<-200||(m.w??1000)-b[2]-(m.x??0)<-200))L.push('deep');
  return L.filter(k=>!(g.ok||[]).includes(k));
}
/* 形は変えるたびに新しいものに替えるので、答えを形ごとに覚えておける */
const STATE=new WeakMap();
/** none（まだ）・fix（直す）・done（できた） */
function stateOf(g,cp){
  if(!hasShape(g))return'none';
  let s=STATE.get(g);if(!s)STATE.set(g,s=g.flag||issuesOf(g,cp).length?'fix':'done');return s;
}
