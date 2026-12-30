/* 濁点・小書きの字を、元の字から作る画面（仕様書の 10.4） */
const kanaOpt=()=>{const o=mem.get('kana',{});return{ms:clamp(+o.ms||100,60,150),ss:clamp(+o.ss||75,60,90)}};
/* 作った形 r を、作品に入れる字にする。b は元の字 */
const kanaG=(r,b)=>({c:r.c,src:r.src,...(r.m?{m:r.m}:{}),...(r.tight?{flag:1}:{}),made:printOf(b)});
const kanaTodo=()=>kanaList(A.doc).filter(q=>q.st==='none'||q.st==='old');
/** 開いている 1 字を、元の字から作る（すでに形があっても作り直す） */
function makeOne(cp){
  const o=originOf(cp),b=o&&G(o.base);if(!hasShape(b))return;endDraw();const K=kanaOpt(),r=makeKana(o.kind,b,o.kind==='sm'?null:markList(A.doc,o.kind)[0].part,{ms:K.ms/100,ss:K.ss/100});clearSel();
  commit(`「${chr(o.base)}」から作る：${chr(cp)}`,{glyphs:{[hex(cp)]:kanaG(r,b)}});if(r.tight)toast('濁点の置き場所がせまいので、「直す」の印を付けました');
}
/** まとめて作る画面 */
function kanaDialog(){
  if(!A.doc)return;endDraw();const all=kanaList(A.doc),can=all.filter(q=>q.st==='none'||q.st==='old'||q.st==='made'),lack=all.filter(q=>q.st==='lack');
  if(!can.length){toast(lack.length?'元になる字（「か」「は」「つ」など）を、先に書いてください':all.length?'作れる字は、すべて書いてあります':'範囲に、濁点や小書きの字がありません');return}
  const num=(k,v)=>can.filter(q=>q[k]===v).length,O={...kanaOpt(),kind:new Set(['dk','hk','sm']),st:new Set(num('st','none')+num('st','old')?['none','old']:['made']),off:new Set()},M={dk:markList(A.doc,'dk'),hk:markList(A.doc,'hk')},use={dk:M.dk[0].id,hk:M.hk[0].id},ver={dk:0,hk:0,sm:0},R=new Map();
  const list=()=>can.filter(q=>O.kind.has(q.kind)&&O.st.has(q.st)),chosen=()=>list().filter(q=>!O.off.has(q.cp)),fresh=q=>R.get(q.cp)?.ver===ver[q.kind];
  const chip=(k,v,t)=>num(k,v)?`<button class="chip" type="button" data-v="${v}" aria-pressed="${O[k].has(v)}">${t} ${num(k,v)}</button>`:'';
  const show=()=>{
    const e=$('#jP');if(!e)return;const L=list(),at=document.activeElement?.closest?.('#jP button')?.dataset.k;
    e.innerHTML=L.map(q=>{const r=R.get(q.cp)?.r;return`<button type="button" data-k="${hex(q.cp)}" aria-pressed="${!O.off.has(q.cp)}" aria-label="${esc(nameOf(q.cp))}" title="${esc(nameOf(q.cp))}　「${esc(chr(q.base))}」から${r?.tight?'（濁点の置き場所がせまい）':''}">${r?glyphSVG(q.cp,r):''}${r?.tight?'<i class="mk">!</i>':''}</button>`}).join('');if(at)e.querySelector(`[data-k="${at}"]`)?.focus();
    const n=chosen().length,t=chosen().filter(q=>R.get(q.cp)?.r.tight).length;$('#jN').textContent=L.length?`${n} 字を作ります。${n?'いらない字は、押すと外れます。':''}${t?`「!」の ${t} 字は、濁点の置き場所がせまいので「直す」の印を付けます。`:''}`:'作る字を、上で選んでください。';$('#dlg button[type=submit]').disabled=!n;
  };
  /* 計算は 1 つずつ進める。途中で設定が変わったら、終わってから新しい設定でもう一度 */
  let run=null;
  const make=()=>run||=(async()=>{
    try{for(let L;(L=list().filter(q=>!fresh(q))).length;){const v={...ver},part=k=>M[k].find(m=>m.id===use[k]).part,r=await job('kana',{list:L.map(q=>({kind:q.kind,g:G(q.base)})),marks:{dk:part('dk'),hk:part('hk')},ms:O.ms/100,ss:O.ss/100});L.forEach((q,i)=>R.set(q.cp,{r:r[i],ver:v[q.kind]}));if(!dlg.open)return true;show()}return true}
    catch(e){if(!stopped(e)){console.error(e);if($('#jN'))$('#jN').textContent='字を作れませんでした。'}return false}finally{run=null}
  })();
  let timer=0;const again=(...k)=>{for(const x of k)ver[x]++;clearTimeout(timer);timer=setTimeout(make,100)};
  const src=k=>num('kind',k)?`<div><label class="fl"><span>${KNAME[k]}の形</span><select class="sel" data-m="${k}">${M[k].map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>${M[k].some(m=>m.id===MARKCH[k])?'':`<button class="link" type="button" data-w="${k}">「${chr(MARKCH[k])}」を自分で書く</button>`}</div>`:'';
  dialog({title:'濁点・小書きを作る',sub:'元の字から',cls:'wide',ok:'作る',body:`<div class="chips" id="jK">${['dk','hk','sm'].map(k=>chip('kind',k,KNAME[k])).join('')}</div><div class="chips" id="jT" style="margin-top:8px" ${new Set(can.map(q=>q.st)).size>1?'':'hidden'}>${chip('st','none','まだの字')+chip('st','old','元の字を直した字')+chip('st','made','前に作った字')}</div>
      <div class="kn" id="jP" role="group" aria-label="作る字"></div><p class="hint" id="jN" aria-live="polite">作っています…</p>${lack.length?`<p class="hint">元の字がまだないので作れない字：${esc(lack.slice(0,30).map(q=>chr(q.cp)).join(''))}${lack.length>30?'…':''}（${lack.length} 字）</p>`:''}
      <div class="g2" style="margin-top:16px">${src('dk')}${src('hk')}</div><div style="max-width:380px;margin-top:10px">${num('kind','dk')+num('kind','hk')?sliderHTML('jD','濁点の倍率',60,150,O.ms,100):''}${num('kind','sm')?sliderHTML('jM','小書きの倍率',60,90,O.ss,75):''}</div><p class="hint" style="margin-top:12px">自分で書いた字は、上書きしません。</p>`,
    setup:d=>{
      for(const[id,k]of[['#jK','kind'],['#jT','st']])$(id,d).addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;const v=b.dataset.v,on=!O[k].has(v);O[k][on?'add':'delete'](v);b.setAttribute('aria-pressed',on);show();make()});
      $('#jP',d).addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const cp=cpOf(b.dataset.k);O.off.has(cp)?O.off.delete(cp):O.off.add(cp);show()});
      $$('[data-m]',d).forEach(s=>s.addEventListener('change',()=>{use[s.dataset.m]=+s.value;again(s.dataset.m)}));
      $$('[data-w]',d).forEach(b=>b.addEventListener('click',()=>{const c=MARKCH[b.dataset.w];dlg.close();addChars([c]);edit(c);toast(`「${chr(c)}」を書いてから、もう一度「濁点・小書きを作る」を開いてください`)}));
      if($('#jD',d))wireSlider($('#jD',d),v=>{O.ms=v;again('dk','hk')});if($('#jM',d))wireSlider($('#jM',d),v=>{O.ss=v;again('sm')});show();$('#jN').textContent='作っています…';make();
    },
    onOk:async()=>{
      clearTimeout(timer);do{if(!await make())return false}while(!chosen().every(fresh));const L=chosen();if(!L.length)return false;mem.set('kana',{ms:O.ms,ss:O.ss});clearSel();
      commit(`元の字から ${L.length} 字を作る`,{glyphs:Object.fromEntries(L.map(q=>[hex(q.cp),kanaG(R.get(q.cp).r,G(q.base))]))});const t=L.filter(q=>R.get(q.cp).r.tight).length;toast(`${L.length} 字を作りました${t?`。${t} 字は、濁点の位置を確かめてください`:''}`);
    }});
}
