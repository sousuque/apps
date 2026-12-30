/* 右の設定。何も選んでいないときは、作品の設定を出す */
const tf=(id,label,v,o={})=>`<label class="fl"><span>${label}</span><input class="tf" id="${id}" value="${esc(v)}" maxlength="${o.max||99}" ${o.ph?`placeholder="${esc(o.ph)}"`:''} spellcheck="false" autocomplete="off"></label>`;
/* フォントの情報の欄。一覧の設定（i）と書き出しの画面（x）の両方で使うので、id の頭を分ける */
const infoHTML=(I,q)=>tf(q+'F','フォント名',I.family,{max:LIM.family})+tf(q+'A','英字の名前（書き出しに必要）',I.ascii,{max:LIM.ascii,ph:'例：My Handwriting'})+`<div class="g2">${tf(q+'B','作者名',I.by,{max:LIM.by})}${tf(q+'V','版番号',I.ver,{max:7})}</div>${tf(q+'C','著作権',I.copy,{max:LIM.copy,ph:I.by?`© ${new Date(A.doc.made).getFullYear()} ${I.by}`:'空なら作者名から作ります'})}<label class="fl"><span>利用条件</span><select class="sel" id="${q}L">${Object.entries(LICENSES).map(([k,l])=>`<option value="${k}" ${k===I.lic.kind?'selected':''}>${l.name}</option>`).join('')}</select></label><p class="hint" id="${q}Lt" ${I.lic.kind==='own'?'hidden':''}>${esc(LICENSES[I.lic.kind].text)}</p><label class="fl" id="${q}Tw" ${I.lic.kind==='own'?'':'hidden'}><span>利用条件の文</span><textarea class="tf" id="${q}T" maxlength="${LIM.lic}">${esc(I.lic.text)}</textarea></label>`;
/** 欄の値を読む。だめな所は直さず、わけを返す */
function readInfo(q,I){
  const v=k=>$('#'+q+k).value.trim(),asc=v('A').replace(/\s+/g,' '),ver=v('V').replace(/[０-９．]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)),m=/^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(ver),num=m?+(m[1]+'.'+(m[2]||'0')):0,badA=asc&&!isAscii(asc);
  return{bad:badA?'英字の名前は、英字で始まる英数字と空白で、27 字までにしてください':ver&&!(num>=.001)?'版番号は 0.001〜999.999 の数で入れてください':'',badId:q+(badA?'A':'V'),
    info:{...I,family:v('F')||I.family||A.doc.title.slice(0,LIM.family),ascii:badA?I.ascii:asc,by:v('B'),ver:num>=.001?num.toFixed(3):I.ver,copy:v('C'),lic:{kind:$('#'+q+'L').value,text:$('#'+q+'T').value.slice(0,LIM.lic)}}};
}
function wireInfo(q,on){for(const k of'FABVCLT')$('#'+q+k).addEventListener('change',e=>{if(k==='L'){const own=e.target.value==='own';$(`#${q}Lt`).hidden=own;$(`#${q}Lt`).textContent=LICENSES[e.target.value].text;$(`#${q}Tw`).hidden=!own}on?.()})}

function panel(){
  if(!A.doc)return;const T=$('#pT'),B=$('#pB'),F0=document.activeElement,host=B.contains(F0)&&F0.closest('[id]:not(#pB)'),had=host&&[host.id,host===F0?-1:$$('input,button,select,textarea',host).indexOf(F0)],top=B.scrollTop;
  if(A.view==='edit')glyphPanel(T,B);else if(A.view==='test')testPanel(T,B);else if(A.sel.size)selPanel(T,B);else docPanel(T,B);
  B.scrollTop=top;if(had){const h=document.getElementById(had[0]);(had[1]<0?h:h&&$$('input,button,select,textarea',h)[had[1]])?.focus({preventScroll:true})}
}
function docPanel(T,B){
  const s=A.doc.set,d=A.doc.def,add=addedOf(s);T.innerHTML='Font<small>作品の設定</small>';
  B.innerHTML='<div class="accs">'+accHTML('range','文字の範囲','Characters',`<div class="chips" id="dG">${GROUPS.map(g=>`<button class="chip" type="button" data-v="${g.id}" aria-pressed="${s.groups.includes(g.id)}">${g.name} ${g.cps.length.toLocaleString()}</button>`).join('')}</div><p class="hint">全部で ${charsOf(s).length.toLocaleString()} 字。組から外しても、書いた字は残ります。</p><div class="links"><button class="link" type="button" id="dAdd">使う字を足す…</button>${kanaTodo().length?`<button class="link" type="button" id="dK">濁点・小書きを作る…（${kanaTodo().length} 字）</button>`:''}${s.off.length?`<button class="link" type="button" id="dBack">外した ${s.off.length} 字を戻す</button>`:''}</div>${add.length?`<p class="hint">足した字：${esc(add.slice(0,60).map(chr).join(''))}${add.length>60?'…':''}（${add.length} 字）</p>`:''}`)
    +accHTML('info','フォントの情報','Information',infoHTML(A.doc.info,'i')+(A.doc.info.ascii?'':'<p class="hint">英字の名前は、日本語に対応しないアプリで表示されます。</p>'))
    +accHTML('space','字幅','Spacing',`<div class="g2">${numField('dL','左の余白',d.lsb)}${numField('dR','右の余白',d.rsb)}</div><p class="hint">英数字の、はじめの余白。</p>${numField('dS','半角の空白の幅',d.space)}<p class="hint">1 文字の高さを 1000 とした値です。かなと漢字の幅は 1000 です。</p>`,false)+'</div>';
  $('#dG').addEventListener('click',e=>{const b=e.target.closest('.chip');if(b)toggleGroup(b.dataset.v)});$('#dAdd').addEventListener('click',addDialog);$('#dK')?.addEventListener('click',kanaDialog);$('#dBack')?.addEventListener('click',()=>commit('外した字を戻す',{set:{...A.doc.set,off:[]}}));
  wireInfo('i',()=>{const{info,bad}=readInfo('i',A.doc.info);if(bad)toast(bad,true);commit('フォントの情報',{info},{merge:'info'})});
  for(const[id,k,a,b]of[['dL','lsb',-500,2000],['dR','rsb',-500,2000],['dS','space',0,3000]])wireNum($('#'+id),a,b,v=>commit('はじめの余白',{def:{...A.doc.def,[k]:v}},{merge:'def'+k}));
}
const bigHTML=(cp,g)=>`<div class="big"><span class="bx">${hasShape(g)?glyphSVG(cp,g):smpHTML(cp)}</span><div><b>${esc(nameOf(cp))}</b><small>U+${hex(cp)}　${SNAME[stateOf(g,cp)]}</small></div></div>`;
function issHTML(g,cp){const L=issuesOf(g,cp);return L.length?`<ul class="iss">${L.map(k=>`<li>${ISSUE[k]}<button class="link" type="button" data-ok="${k}">このままでよい</button></li>`).join('')}</ul>`:''}
function selPanel(T,B){
  const L=picked(),n=L.filter(c=>hasShape(G(c))).length,one=L.length===1?L[0]:null,flags=L.filter(c=>G(c)?.flag).length;T.innerHTML=`Glyph<small>${one!=null?'選んだ字':L.length+' 字を選択'}</small>`;
  B.innerHTML=`<div class="inner">${one!=null?bigHTML(one,G(one))+issHTML(G(one),one):`<p>${esc(L.slice(0,80).map(chr).join(''))}${L.length>80?'…':''}</p><p class="hint">形のある字は ${n} 字です。</p>`}<div class="row">${one!=null?'<button class="btn sm" type="button" id="sE">編集する</button>':''}<button class="btn sm" type="button" id="sF" ${n?'':'disabled'}>${flags?'「直す」の印を外す':'「直す」の印を付ける'}</button></div><div class="links"><button class="link del" type="button" id="sD" ${n?'':'disabled'}>書いた形を消す</button><button class="link" type="button" id="sO">範囲から外す</button></div>${n?marginHTML(L.filter(c=>hasShape(G(c)))):''}</div>`;
  $('#sE')?.addEventListener('click',()=>edit(one));$('#sF').addEventListener('click',()=>setFlag(!flags));$('#sD').addEventListener('click',eraseGlyphs);$('#sO').addEventListener('click',dropChars);wireOk(B,one);if(n)wireMargin(L.filter(c=>hasShape(G(c))));
}
/* 選んだ字の余白を、まとめて同じ値にする */
function marginHTML(L){const M=L.map(c=>metrics(c,G(c),A.doc.def)),v=k=>M.every(m=>m[k]===M[0][k])?M[0][k]:'';return`<div class="sub" style="margin-top:22px">余白をそろえる</div><div class="g2">${numField('sL','左',v('l'))}${numField('sR','右',v('r'))}</div>${v('l')===''||v('r')===''?'<p class="hint">空の欄は、字によって違います。</p>':''}${L.some(c=>!isProp(c))?'<p class="hint">かなと漢字は、左を変えると字幅のまま動き、右を変えると字幅が変わります。</p><div class="links"><button class="link" type="button" id="sC2">かなと漢字を中央に置く</button></div>':''}`}
function wireMargin(L){
  const put=(label,f)=>commit(label,{glyphs:Object.fromEntries(L.map(c=>{const g=G(c),m=metrics(c,g,A.doc.def),q=f(c,m);return[hex(c),q?{...ownG(g),m:{...(g.m||{}),...q}}:g]}))}),R=v=>clamp(Math.round(v),-2000,2000);
  wireNum($('#sL'),-500,2000,v=>put('左の余白をそろえる',(c,m)=>isProp(c)?{l:v,r:m.r}:{x:R(v-m.b[0])}));wireNum($('#sR'),-500,2000,v=>put('右の余白をそろえる',(c,m)=>isProp(c)?{l:m.l,r:v}:{w:clamp(Math.round(m.b[2]+m.dx+v),0,3000)}));
  $('#sC2')?.addEventListener('click',()=>put('中央に置く',(c,m)=>isProp(c)?null:{x:R((m.adv-m.b[0]-m.b[2])/2)}));
}
function wireOk(B,cp){$$('[data-ok]',B).forEach(b=>b.addEventListener('click',()=>{const g=G(cp);commit('このままでよい',{glyphs:{[hex(cp)]:{...g,ok:[...(g.ok||[]),b.dataset.ok]}}})}))}
const VNOTE={mark:'枠の右上に置きます',small:'右に寄せて置きます',turn:'右に 90° 回します',flip:'右に 90° 回し、左右を裏返します'};
function glyphPanel(T,B){
  const cp=A.cur,g=G(cp),kn=originOf(cp),kb=kn&&hasShape(G(kn.base))?G(kn.base):null,m=metrics(cp,g,A.doc.def),P=penOps(),prop=isProp(cp),nb=mem.get('near',{}),vk=hasShape(g)&&!PHONE.matches&&vertKind(cp);T.innerHTML='Glyph<small>編集中の字</small>';
  B.innerHTML='<div class="accs">'+accHTML('g','字','Character',`${bigHTML(cp,g)}${issHTML(g,cp)}<div class="chips"><button class="chip" type="button" id="gF" aria-pressed="${!!g?.flag}" ${hasShape(g)?'':'disabled'}>「直す」の印</button></div><div class="links"><button class="link del" type="button" id="gD" ${hasShape(g)?'':'disabled'}>この字を消す</button>${PHONE.matches?'':'<button class="link" type="button" id="gI">SVG・画像を入れる…</button>'}${kb?`<button class="link" type="button" id="gK">「${chr(kn.base)}」から作${hasShape(g)?'り直す':'る'}</button>`:''}</div>${kb&&g?.made?`<p class="hint">${g.made===printOf(kb)?`「${chr(kn.base)}」から作った字です。`:`「${chr(kn.base)}」が、この字を作ったあとに変わっています。`}</p>`:''}`)
    +(hasShape(g)&&!PHONE.matches?accHTML('shape','輪郭','Outline',shapeHTML(g),SHAPE(A.tool)):'')
    +(P.length?accHTML('ink','書いた線','Strokes',sliderHTML('gW','太さ',...PEN.w,P[0].w,50)+sliderHTML('gS','手ぶれ補正',...PEN.sm,P[0].sm,30)+`<p class="hint">書いた ${P.length} 本の線すべてに使います。</p>`):'')
    +(imOf(g)?accHTML('im','元の画像','Source',sliderHTML('gD2','濃さ',-50,50,imOf(g).d,0)+sliderHTML('gN','なめらかさ',0,100,imOf(g).sm,50)+`<div class="chips" style="margin-top:8px"><button class="chip" type="button" id="gO" aria-pressed="${over}" ${imOf(g).fit?'disabled title="大きさを合わせた形には、重ねられません"':''}>画像を重ねる</button></div>${!['sheet','image','svg'].includes(g.src.kind)?'<p class="hint">動かすと元の画像から作り直すため、手で直した所と書き足した線は元に戻ります。</p>':''}`):'')
    +accHTML('w','字幅と余白','Spacing',hasShape(g)?`<div class="g2">${numField('gA','字幅',m.adv)}<span></span>${numField('gL','左の余白',m.l)}${numField('gR','右の余白',m.r)}</div>${!prop&&m.adv!==1000?'<p class="hint">全角（1000）ではありません。</p>':''}<div class="links">${prop?'':'<button class="link" type="button" id="gC">中央に置く</button>'}${g.m?'<button class="link" type="button" id="gM">はじめの値に戻す</button>':''}</div>`:'<p class="hint">字を書くと、ここで幅と余白を変えられます。</p>')
    +(vk?accHTML('v','縦書き','Vertical',`<div class="big"><span class="bx">${glyphSVG(cp,{c:vertC(cp,g,A.doc.def)})}</span><div><b>縦書きの形</b><small>${VNOTE[vk]}</small></div></div><div class="g2">${numField('gX','左右',g.v?.x||0)}${numField('gY','上下',g.v?.y||0)}</div><p class="hint">縦書きのときだけ、位置をずらします。右と上が正の値です。</p>${g.v?'<div class="links"><button class="link" type="button" id="gV">はじめの位置に戻す</button></div>':''}`,false):'')
    +(PHONE.matches?'':accHTML('kern','字間','Kerning',kernHTML(cp),false))
    +accHTML('near','前後の字','Context',`<div class="g2">${tf('nL','前の字',nb.l||'',{ph:near('l')!=null?chr(near('l')):'なし',max:4})}${tf('nR','次の字',nb.r||'',{ph:near('r')!=null?chr(near('r')):'なし',max:4})}</div><p class="hint">並べて釣り合いを見る字。形のある字だけを出します。</p>`,false)+'</div>';
  $('#gF').addEventListener('click',()=>setFlag(!g.flag));$('#gD').addEventListener('click',eraseGlyphs);$('#gI')?.addEventListener('click',chooseShape);$('#gK')?.addEventListener('click',()=>makeOne(cp));wireOk(B,cp);
  if(vk){const put=(q,o={merge:'v'+cp})=>{const w=G(cp),v={x:0,y:0,...w.v,...q},{v:_,...r}=ownG(w);commit(`縦書きの位置：${chr(cp)}`,{glyphs:{[hex(cp)]:v.x||v.y?{...r,v}:r}},o)};wireNum($('#gX'),-500,500,x=>put({x}));wireNum($('#gY'),-500,500,y=>put({y}));$('#gV')?.addEventListener('click',()=>put({x:0,y:0},{}))}
  if($('[data-acc=shape]',B))wireShape();if($('[data-acc=kern]',B))wireKern(cp);
  if(P.length){wireSlider($('#gW'),v=>tryOps({w:v}),v=>setOps('線の太さ',{w:v}));wireSlider($('#gS'),v=>tryOps({sm:v}),v=>setOps('手ぶれ補正',{sm:v}))}
  if(imOf(g)){wireSlider($('#gD2'),v=>tryTrace({d:v}),v=>setTrace({d:v}));wireSlider($('#gN'),v=>tryTrace({sm:v}),v=>setTrace({sm:v}));$('#gO').addEventListener('click',e=>{over=!over;mem.set('over',over);e.currentTarget.setAttribute('aria-pressed',over);paint()})}
  if(hasShape(g)){
    const put=q=>commit(`字幅：${chr(cp)}`,{glyphs:{[hex(cp)]:{...ownG(G(cp)),m:{...(G(cp).m||{}),...q}}}},{merge:'m'+cp}),W=m.b[2]-m.b[0];
    wireNum($('#gA'),0,3000,v=>put(prop?{l:m.l,r:clamp(Math.round(v-W-m.l),-500,2000)}:{w:v}));
    wireNum($('#gL'),-500,2000,v=>put(prop?{l:v,r:m.r}:{x:clamp(Math.round(v-m.b[0]),-2000,2000)}));
    wireNum($('#gR'),-500,2000,v=>put(prop?{l:m.l,r:v}:{x:clamp(Math.round(m.adv-v-m.b[2]),-2000,2000)}));
    $('#gC')?.addEventListener('click',()=>put({x:Math.round((m.adv-m.b[0]-m.b[2])/2)}));$('#gM')?.addEventListener('click',()=>{const{m:_,made,...q}=G(cp);commit(`字幅：${chr(cp)}`,{glyphs:{[hex(cp)]:q}})});
  }
  for(const[id,k]of[['nL','l'],['nR','r']])$('#'+id).addEventListener('change',e=>{const c=[...e.target.value.trim()][0]||'',o={...mem.get('near',{}),[k]:c};if(c&&!hasShape(G(c.codePointAt(0))))toast(`「${c}」はまだ書いていません`);mem.set('near',o);e.target.value=c;paint()});
}
function testPanel(T,B){
  const M=missing();T.innerHTML='Text<small>字間と足りない字</small>';const inR=M.filter(c=>inRange(A.doc.set,c)),out=M.filter(c=>!inR.includes(c)),add=out.filter(canAdd);
  B.innerHTML=`<div class="inner">${A.doc.test.wt?weightHTML(A.doc.test.wt):''}<div id="kC"></div><div class="sub">足りない字</div>${M.length?'':'<p class="hint">文章の字は、すべてそろっています。</p>'}${inR.length?`<div class="sub">まだ書いていない字（押すと書けます）</div><div class="miss">${inR.map(c=>`<button type="button" data-k="${hex(c)}" title="${esc(nameOf(c))}">${esc(chr(c))}</button>`).join('')}</div>`:''}${add.length?`<div class="sub">範囲にない字</div><div class="miss">${add.map(c=>`<button type="button" data-k="${hex(c)}" title="範囲に足す">${esc(chr(c))}</button>`).join('')}</div><div class="links"><button class="link" type="button" id="mA">${add.length} 字を範囲に足す</button></div>`:''}${M.length?'<p class="hint" style="margin-top:14px">足りない字は、薄い色の別の書体で出しています。</p>':''}</div>`;
  if($('#tW'))wireSlider($('#tW'),null,v=>setWeight(A.doc.test.wt,v));
  B.onclick=e=>{const b=e.target.closest('.miss [data-k]');if(!b||A.view!=='test')return;const c=cpOf(b.dataset.k);if(!inRange(A.doc.set,c)&&!addChars([c]))return;edit(c)};$('#mA')?.addEventListener('click',()=>{const n=addChars(add);if(n)toast(`${n} 字を足しました`)});caretKern();
}
$('#ePanel').addEventListener('click',()=>$('#ed').classList.toggle('pn-open'));
{ /* パネルの幅 */
  const s=$('#split'),set=w=>$('#ed').style.setProperty('--rw',w+'px');set(clamp(mem.get('rw',300),240,520));
  s.addEventListener('pointerdown',e=>{e.preventDefault();s.setPointerCapture(e.pointerId);s.classList.add('drag');const m=q=>{const w=clamp(innerWidth-q.clientX,240,520);set(w);mem.set('rw',w)},u=()=>{s.classList.remove('drag');s.removeEventListener('pointermove',m);s.removeEventListener('pointerup',u);s.removeEventListener('pointercancel',u)};s.addEventListener('pointermove',m);s.addEventListener('pointerup',u);s.addEventListener('pointercancel',u)});
}
