/* 試し書き。書き出しと同じ makeOTF で作ったフォントを、ブラウザに読み込んで使う */
const SAMPLES=[
  ['英字の全部入り','The quick brown fox jumps over the lazy dog.\nPACK MY BOX WITH FIVE DOZEN LIQUOR JUGS.\n0123456789 (!?) & @'],
  ['いろは歌','いろはにほへと ちりぬるを\nわかよたれそ つねならむ\nうゐのおくやま けふこえて\nあさきゆめみし ゑひもせす'],
  ['五十音',['あいうえお かきくけこ さしすせそ','たちつてと なにぬねの はひふへほ','まみむめも やゆよ らりるれろ わをん','アイウエオ カキクケコ サシスセソ','タチツテト ナニヌネノ ハヒフヘホ','マミムメモ ヤユヨ ラリルレロ ワヲン'].join('\n')],
  ['縦書き','「ちょっと、まって！」\nきょうは、ゆっくり…\nコーヒーを のんだ。',true],
  ['手紙','こんにちは。「きょうは、とても いい てんき」ですね！\nコーヒーを のみながら、ゆっくり かいています。'],
];
let fontDirty=true,fontN=0,FF=null,inFont=new Set(),buildT=0,building=null;
/* 作品のフォントを読み込む。前のものは、新しいものに替わってから外す */
function buildFont(){
  return building=(building||Promise.resolve()).then(async()=>{
    if(!fontDirty||!A.doc)return;fontDirty=false;const id=A.id,fam='Glyphia-'+(++fontN);
    try{const f=await fontOf(A.doc.test.wt,{},A.doc,t=>{if(A.view==='test')$('#tInfo').textContent=`太さを変えています… ${Math.round(t*100)}%`});if(A.id!==id)return;const ff=new FontFace(fam,makeOTF(f).buffer);await ff.load();if(A.id!==id)return;document.fonts.add(ff);$('#vTest').style.setProperty('--tf',`"${fam}"`);if(FF)document.fonts.delete(FF);FF=ff;inFont=new Set([0x20,0xa0,0x3000,...f.glyphs.flatMap(g=>g.cps)])}
    catch(e){console.warn(e);toast('試し書きのフォントを作れませんでした',true)}
  });
}
/* 足りない字。「填」のように形を借りる字は、書けば両方に出る「塡」のほうを挙げる */
const missing=()=>[...new Set(cpsOf(A.doc.test.text).filter(c=>!inFont.has(c)&&!/\s/.test(chr(c))).map(mainCp))];
/* 足りない字だけ、別の書体で薄く出す */
function markText(t){let out='',buf='',bad=false;const flush=()=>{if(buf)out+=bad?`<i>${esc(buf)}</i>`:esc(buf);buf=''};for(const c of t){const b=!inFont.has(c.codePointAt(0))&&!/\s/.test(c);if(b!==bad){flush();bad=b}buf+=c}flush();return out}
function showText(){
  const t=A.doc.test,v=$('#vTest');v.style.setProperty('--ts',t.size+'px');v.style.setProperty('--tl',t.line);v.classList.toggle('kern',t.kern);v.classList.toggle('nokern',!t.kern);
  const html=markText(t.text)+(/\n$|^$/.test(t.text)?' ':''),multi=mem.get('multi',false);$('.tbox',v).hidden=multi;$('#tRows').hidden=!multi;$('#tKern').setAttribute('aria-pressed',t.kern);$('#tMulti').setAttribute('aria-pressed',multi);
  $('#tVert').setAttribute('aria-pressed',!!t.vert);$$('#tWt .chip').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===(t.wt||'')));if(v.classList.contains('v')!==!!t.vert){v.classList.toggle('v',!!t.vert);requestAnimationFrame(()=>{v.scrollLeft=t.vert?v.scrollWidth:0})}
  if(multi)$('#tRows').innerHTML=[12,16,24,48,96].map(s=>`<div class="trow"><small>${s} px</small><p style="font-size:${s}px">${html}</p></div>`).join('');else $('#tMir').innerHTML=html;
  const n=missing().length;$('#tInfo').textContent=n?`足りない字 ${n}`:'';
}
async function refreshTest(now){clearTimeout(buildT);showText();if(!fontDirty)return;const go=async()=>{await buildFont();if(A.doc&&A.view==='test'){showText();panel()}};if(now)await go();else buildT=setTimeout(go,300)}
function setTest(p){A.doc={...A.doc,test:{...A.doc.test,...p}};A.ver++;showText();touch()}
function openTest(){
  const t=A.doc.test,ta=$('#tText');if(ta.value!==t.text)ta.value=t.text;
  $('#tSet').innerHTML=sliderHTML('tS','大きさ',8,400,t.size,48,'px')+sliderHTML('tL','行の高さ',20,60,Math.round(t.line*20),30);
  wireSlider($('#tS'),v=>setTest({size:v}));const l=$('#tL'),num=$('.num',l),r=$('input[type=range]',l);
  /* 行の高さは 0.05 刻み。欄には倍率で出す */
  const show=v=>{r.value=Math.round(v*20);num.value=v.toFixed(2);l.classList.toggle('mod',v!==1.5);const a=25,b=(v-1)/2*100;r.style.setProperty('--a',Math.min(a,b)+'%');r.style.setProperty('--b',Math.max(a,b)+'%')};
  r.addEventListener('input',()=>{const v=+r.value/20;show(v);setTest({line:v})});num.addEventListener('focus',()=>num.select());num.addEventListener('change',()=>{const v=calc(num.value),w=v==null?A.doc.test.line:Math.round(clamp(v,1,3)*20)/20;show(w);setTest({line:w})});for(const e of[$('label',l),r])e.addEventListener('dblclick',()=>{show(1.5);setTest({line:1.5})});show(t.line);
  refreshTest(true);
}
$('#tText').addEventListener('input',e=>{setTest({text:e.target.value});if(!e.isComposing)panel()});$('#tText').addEventListener('compositionend',()=>panel());
$('#tKern').addEventListener('click',()=>setTest({kern:!A.doc.test.kern}));$('#tVert').addEventListener('click',()=>{const{vert,...t}=A.doc.test;A.doc={...A.doc,test:t};setTest(vert?{}:{vert:true});caretKern()});$('#tMulti').addEventListener('click',()=>{mem.set('multi',!mem.get('multi',false));showText()});
const putText=(t,vert)=>{mem.set('multi',false);$('#tText').value=t;setTest({text:t,...(vert?{vert:true}:{})});panel();$('#tText').focus()};
$('#tSample').addEventListener('click',e=>{const b=e.currentTarget,r=b.getBoundingClientRect();if(OPEN&&OPEN.btn===b)return closeMenu();openMenu([...SAMPLES.map(([n,t,v])=>[n,'',()=>putText(t,v)]),'-',['できた字だけ','',()=>{const L=rangeOf(A.doc.set).map(g=>g.cps.filter(c=>hasShape(G(c))).map(chr).join('')).filter(Boolean);L.length?putText(L.join('\n')):toast('まだ、できた字がありません')}],['はじめの文章','',()=>putText(TEST_TEXT)]],r.left,r.bottom+2,b)});
