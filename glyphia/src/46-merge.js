/* 2 つの作品の字を 1 つにまとめる（仕様書の 15.4）。doc が今の作品、src が取り込む相手。どちらも書き換えない */
/** 範囲 s に字を足す。多すぎれば null。漢字は、組が入っていなければ「足した字」にする（1 字のために、組ごと入れない） */
function rangeWith(s,cps){
  const have=new Set(charsOf(s)),N=[...new Set(cps)].filter(c=>!have.has(c)&&canAdd(c)),off=new Set(s.off),groups=new Set(s.groups),add=[...s.add];
  for(const c of N){const g=GROUP_OF.get(c);if(isLoose(c)&&!groups.has(g)){add.push(c);off.delete(c);continue}if(!groups.has(g)){groups.add(g);for(const x of GROUPS.find(q=>q.id===g).cps)off.add(x)}off.delete(c)}
  if(have.size+N.length>MAX_CHARS)return null;return N.length?{groups:GROUPS.map(g=>g.id).filter(x=>groups.has(x)),add,off:[...off]}:s;
}
/** 相手の字の一覧 [{ cp, st, use }]。st = add（足す）・diff（形が違う）・same（同じ）。use は、はじめに相手の字を使うか */
function mergeList(doc,src){
  const have=new Set(charsOf(doc.set)),rank=(g,cp)=>(g.made?2:0)+(stateOf(g,cp)==='fix'?1:0),out=[];
  for(const cp of charsOf(src.set)){
    const a=doc.glyphs[hex(cp)],b=src.glyphs[hex(cp)];if(!hasShape(b))continue;
    if(!hasShape(a)){out.push({cp,st:'add',use:true});continue}
    const same=printOf(a)===printOf(b);if(same)out.push(have.has(cp)?{cp,st:'same',use:false}:{cp,st:'add',use:true});else out.push({cp,st:'diff',use:rank(b,cp)<rank(a,cp)});
  }
  return out;
}
/** 字 take を取り込んだときの変更 { glyphs, set, kern, n: 取り込む字間の数 }。字が多すぎれば null */
function mergeOf(doc,src,take,o={}){
  const T=new Set(take),glyphs=Object.fromEntries([...T].map(c=>[hex(c),src.glyphs[hex(c)]]));
  /* 今の作品にない組は、相手の範囲のまま足す */
  let set=doc.set;const more=GROUPS.filter(g=>!set.groups.includes(g.id)&&src.set.groups.includes(g.id)&&g.cps.some(c=>T.has(c)));
  if(more.length){const off=new Set(src.set.off),cps=new Set(more.flatMap(g=>g.cps)),added=new Set(doc.set.add);set={...set,groups:GROUPS.map(g=>g.id).filter(id=>set.groups.includes(id)||more.some(g=>g.id===id)),off:[...set.off.filter(c=>!cps.has(c)),...[...cps].filter(c=>off.has(c)&&!T.has(c)&&!added.has(c))]}}
  set=rangeWith(set,[...T]);if(!set||charsOf(set).length>MAX_CHARS)return null;
  const mine=new Set(T);for(const q of mergeList(doc,src))if(q.st==='same')mine.add(q.cp);
  const K=new Map(doc.kern.map(k=>[k[0]+','+k[1],k]));let n=0;
  if(o.kern!==false)for(const k of src.kern){const[l,r,v]=k,id=l+','+r,was=K.get(id);if(!v||!mine.has(l)||!mine.has(r)||(was?was[2]===v||!T.has(l)&&!T.has(r):K.size>=KMAX))continue;K.set(id,k);n++}
  return{glyphs,set,kern:n?[...K.values()]:doc.kern,n};
}
/** 印刷した用紙の記録を足す。番号の重なるものは、今の作品のものを残す */
function sheetsWith(doc,src){const have=new Set(doc.sheets.map(s=>s.id)),N=src.sheets.filter(s=>!have.has(s.id));return N.length?[...N,...doc.sheets].slice(-LIM.sheets):doc.sheets}
