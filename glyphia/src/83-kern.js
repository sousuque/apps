/* 字間（カーニング）。組は doc.kern の [左, 右, 値]。値が 0 の組は残さない */
/* 組に使う字。形を借りている字は、元の字の組にする。「叱」などは、自分の形があればそのまま使う */
function mainCp(c){const m=MAIN.get(c);if(!m)return c;const r=x=>inRange(A.doc.set,x);for(const ok of[x=>r(x)&&hasShape(G(x)),r])for(const x of[c,m])if(ok(x))return x;return TWIN.has(m)?c:m}
const kernOf=(l,r)=>{const k=A.doc.kern.find(k=>k[0]===l&&k[1]===r);return k?k[2]:0};
function setKern(l,r,v,merge){
  v=clamp(Math.round(v),-500,500);const K=A.doc.kern,i=K.findIndex(k=>k[0]===l&&k[1]===r);if(i<0?!v:K[i][2]===v)return false;if(i<0&&K.length>=KMAX){toast(`字間は ${KMAX.toLocaleString()} 組までです`,true);return false}
  return commit(`字間：${chr(l)}${chr(r)} ${v}`,{kern:i<0?[...K,[l,r,v]]:v?K.map((k,j)=>j===i?[l,r,v]:k):K.filter((_,j)=>j!==i)},merge?{merge:`k${l},${r}`}:{});
}
/* 組の見本 */
function pairSVG(l,r,v){const a=G(l),b=G(r);if(!hasShape(a)||!hasShape(b))return'';const p=metrics(l,a,A.doc.def),q=metrics(r,b,A.doc.def),w=p.adv+v+q.adv;return`<span class="kbig"><svg viewBox="-40 -920 ${w+80} 1240" aria-hidden="true"><path d="${pathD(cleanOf(a.c).c,p.dx)}"/><path d="${pathD(cleanOf(b.c).c,p.adv+v+q.dx)}"/></svg></span>`}
const kernNote=(l,r)=>[kernWorks(l,r)?'':'ブラウザでは効きません（文字の種類が変わる所のため）',[l,r].filter(c=>!hasShape(G(c))).length?'まだ書いていない字があるため、書き出すまでに書いてください':''].filter(Boolean).join('。');
let kernAll=false;
function kernHTML(cp){
  const K=A.doc.kern,L=(kernAll?[...K]:K.filter(k=>k[0]===cp||k[1]===cp)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),S=L.slice(0,60);
  return`<div class="kadd"><label class="fl"><span>2 文字</span><input class="tf" id="kP" maxlength="6" placeholder="例：${isProp(cp)?'AV':'りっ'}" autocomplete="off" spellcheck="false"></label>${numField('kN','値',-50)}<button class="btn sm" type="button" id="kA">足す</button></div><p class="hint">負の値で近づきます。1 文字の高さが 1000 です。</p>
    ${K.length?`<div class="chips" id="kF" style="margin:12px 0 6px"><button class="chip" type="button" data-v="" aria-pressed="${!kernAll}">この字の組 ${K.filter(k=>k[0]===cp||k[1]===cp).length}</button><button class="chip" type="button" data-v="1" aria-pressed="${kernAll}">すべて ${K.length}</button></div>`:''}${S.map(([l,r,v],i)=>`<div class="kr${kernWorks(l,r)?'':' no'}" data-l="${l}" data-r="${r}" title="${esc(kernNote(l,r))}"><b>${esc(chr(l)+chr(r))}</b>${numField('kr'+i,'値',v)}<button class="ib sm del" type="button" data-x aria-label="${esc(chr(l)+chr(r))} の字間を消す" title="消す">${ico('trash')}</button></div>`).join('')}${L.length>S.length?`<p class="hint">ほかに ${L.length-S.length} 組あります。</p>`:''}${S.some(([l,r])=>!kernWorks(l,r))?'<p class="hint">薄い色の組は、文字の種類が変わる所なので、ブラウザでは効きません。</p>':''}`;
}
function wireKern(){
  let nv=-50;wireNum($('#kN'),-500,500,v=>{nv=v});
  const add=()=>{const c=cpsOf($('#kP').value.trim()).map(mainCp);if(c.length!==2){toast('左と右の 2 文字を入れてください');$('#kP').focus();return}if(kernOf(...c))toast(`「${chr(c[0])}${chr(c[1])}」の値を変えました`);const n=kernNote(...c);if(setKern(...c,nv)&&n)toast(n);const p=$('#kP');if(p){p.value='';p.focus()}};
  $('#kA').addEventListener('click',add);$('#kP').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add()}});
  const f=$('#kF');if(f)pick(f,v=>{kernAll=!!v;panel()});
  $$('#pB .kr').forEach(e=>{const l=+e.dataset.l,r=+e.dataset.r;wireNum($('.nf',e),-500,500,v=>setKern(l,r,v,true));$('[data-x]',e).addEventListener('click',()=>setKern(l,r,0))});
}
/* 試し書き：カーソルの前後の 2 文字 */
function caretPair(){
  const t=$('#tText'),p=t.selectionStart;if(t.selectionEnd!==p)return null;const a=[...t.value.slice(0,p)].pop(),b=[...t.value.slice(p)][0];if(!a||!b||/\s/.test(a+b))return null;return[mainCp(a.codePointAt(0)),mainCp(b.codePointAt(0))];
}
function caretKern(){
  const box=$('#kC');if(!box||A.view!=='test')return;const q=caretPair(),k=q?q.join()+':'+kernOf(...q)+':'+A.doc.test.kern+!!A.doc.test.vert:'';if(box.dataset.k===k&&box.innerHTML)return;box.dataset.k=k;
  box.innerHTML='<div class="sub">字間</div>'+(q?`${pairSVG(...q,kernWorks(...q)?kernOf(...q):0)}${numField('kT',`${esc(chr(q[0])+chr(q[1]))} の間`,kernOf(...q))}<p class="hint">${esc(kernNote(...q))||`${keyTxt('Alt+')}← → で 10 ずつ、Shift も押すと 1 ずつ変わります。`}${A.doc.test.kern?'':'<br>今は「カーニング」を切っています。'}${A.doc.test.vert?'<br>縦書きでは、字間の調整は使われません。':''}</p>`:`<p class="hint">文章の、字と字の間にカーソルを置くと、ここで間隔を変えられます。</p>`);
  if(q)wireNum($('#kT'),-500,500,v=>{setKern(...q,v,true);refreshTest(true)});
}
function bumpKern(d){const q=caretPair();if(!q){toast('字と字の間にカーソルを置いてください');return}if(!q.every(c=>hasShape(G(c)))){toast('まだ書いていない字との間は、変えられません');return}const was=kernOf(...q);setKern(...q,was+d,true);refreshTest(true);const n=kernNote(...q);if(!was&&n)toast(n)}
document.addEventListener('selectionchange',()=>{if(A.view==='test'&&document.activeElement===$('#tText'))caretKern()});
