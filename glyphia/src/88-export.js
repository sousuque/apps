/* 書き出し */
/** 作ったファイルをブラウザに読み込み、字幅とカーニングが作品と合うかを確かめる。合わなかったものを返す */
async function verifyFont(bytes,f){
  const fam='GlyphiaCheck-'+(++fontN),ff=new FontFace(fam,bytes.slice().buffer),bad=[];
  try{await ff.load()}catch(e){console.warn(e);return['フォントを読み込めません']}
  document.fonts.add(ff);
  /* canvas は、かなどうしのカーニングを使わない（Chrome）。ふつうの文章と同じように、要素に入れて測る */
  const box=document.createElement('div');box.style.cssText=`position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;white-space:pre;letter-spacing:0;font:400 1000px "${fam}"`;document.body.append(box);
  try{
    const want=[],adv=new Map();for(const g of f.glyphs)for(const p of g.cps){adv.set(p,g.adv);want.push([chr(p),g.adv])}
    for(const[l,r,v]of f.kern){const a=f.glyphs[l].cps[0],b=f.glyphs[r].cps[0];if(kernWorks(a,b))want.push([chr(a)+chr(b),adv.get(a)+adv.get(b)+v])}
    for(let i=0;i<want.length;i+=500){const L=want.slice(i,i+500),S=L.map(([t])=>{const e=document.createElement('span');e.style.cssText='position:absolute;font-kerning:normal';e.textContent=t;return e});box.replaceChildren(...S);S.forEach((e,k)=>{if(Math.abs(e.getBoundingClientRect().width-Math.max(0,L[k][1]))>.05)bad.push(L[k][0])});await new Promise(r=>setTimeout(r))}
  }finally{box.remove();document.fonts.delete(ff)}
  return bad;
}
const fileOf=(I,ext='otf')=>I.ascii.replace(/ /g,'')+'-Regular.'+ext;
const FNOTE={otf:'Word やデザインのアプリで使うときの形式です。',woff2:'ウェブページに載せるときの形式です。中身は OTF と同じで、大きさは 6 割ほどになります。パソコンには入れられません。'};
function exportDialog(){
  if(!A.doc)return;endDraw();if(PHONE.matches&&matchMedia('(pointer:coarse)').matches){toast('書き出しは、パソコンかタブレットで使えます');return}
  const L=charsOf(A.doc.set),st=k=>L.filter(c=>stateOf(G(c),c)===k),none=st('none'),fix=st('fix'),n=L.length-none.length;if(!n){toast('まだ、形のある字がありません。先に字を書いてください');return}
  const I=A.doc.info,mark=fontMark(A.doc),ver=I.last&&I.last!==mark?nextVer(I.ver):I.ver,list=a=>esc(a.slice(0,60).map(chr).join(''))+(a.length>60?'…':''),FX={};
  for(const c of L)if(hasShape(G(c)))for(const k of cleanOf(G(c).c).fixes)(FX[k]??=[]).push(c);const mend=Object.keys(FX).length;
  dialog({title:'フォントを書き出す',cls:'wide',ok:'書き出す',body:`<div class="chips" id="xK" style="margin-bottom:8px"><button class="chip" type="button" data-v="otf" aria-pressed="true">OTF（パソコンに入れる）</button><button class="chip" type="button" data-v="woff2" aria-pressed="false">WOFF2（ウェブページ）</button></div><p class="hint" id="xN" style="margin-bottom:16px">${FNOTE.otf}</p><div class="sum"><p>${n} 字を入れます。</p>${none.length?`<p class="hint">足りない字 ${none.length}：${list(none)}<br>ない字は入れません。使うアプリが、ほかのフォントで補います。</p>`:''}${fix.length?`<p class="hint">「直す」の字 ${fix.length}：${list(fix)}</p><label class="chk"><input type="checkbox" id="xS">「直す」の字を除く</label>`:''}${mend?`<div id="xM"><p class="hint">書き出すファイルでは、次を自動で直します（作品の形は変わりません）。<br>${Object.entries(FX).map(([k,a])=>`${FIXES[k]} ${a.length} 字：${list(a)}`).join('<br>')}</p><button class="link" type="button" id="xR">作品にも反映する</button></div>`:''}</div>${infoHTML({...I,ver},'x')}${ver!==I.ver?`<p class="hint">前の書き出しから中身が変わったので、版番号を ${I.ver} から上げています。</p>`:''}`,
    setup:()=>{wireInfo('x');pick($('#xK'),v=>{$('#xN').textContent=FNOTE[v]});$('#xR')?.addEventListener('click',()=>{const N=[...new Set(Object.values(FX).flat())];commit(`${N.length} 字の輪郭を整える`,{glyphs:Object.fromEntries(N.map(c=>{const g=G(c);return[hex(c),{...g,c:cleanOf(g.c).c}]}))});$('#xM').innerHTML=`<p class="hint">${N.length} 字を整えました（取り消せます）。</p>`})},
    onOk:async d=>{
      const say=(t,id)=>{const m=$('#dlgMsg');m.textContent=t;m.classList.add('err-t');if(id)$('#'+id).focus();return false},r=readInfo('x',I);
      if(r.bad)return say(r.bad+'。',r.badId);if(!r.info.ascii)return say('英字の名前を入れてください。日本語に対応しないアプリで表示されます。','xA');
      if(JSON.stringify(r.info)!==JSON.stringify(I))commit('フォントの情報',{info:r.info});
      const f=fontInput(A.doc,{skip:$('#xS',d)?.checked});if(!f.cps.length)return say('入れる字がありません。「直す」の字を除かずに書き出してください。');
      /* WOFF2 は、OTF を裏のスレッドで縮める。どちらも、できたファイルそのものを読み込んで確かめる */
      const ext=$('#xK [aria-pressed=true]',d).dataset.v;let bytes,bad;try{bytes=makeOTF(f);if(ext==='woff2'){$('#dlgMsg').textContent='ウェブページ用に縮めています…';bytes=await job('woff2',{otf:bytes})}bad=await verifyFont(bytes,f)}catch(e){console.warn(e);bad=['フォントを作れません']}
      if(bad.length)return say(`書き出しに失敗しました（${bad.slice(0,12).join('、')}${bad.length>12?` ほか ${bad.length-12} 件`:''}）。`);
      saveAs(new Blob([bytes],{type:'font/'+ext}),fileOf(A.doc.info,ext));
      A.doc={...A.doc,info:{...A.doc.info,last:fontMark(A.doc)}};A.ver++;touch();setTimeout(()=>howDialog(`${fileOf(A.doc.info,ext)}（${f.cps.length} 字、${Math.max(1,Math.round(bytes.length/1024))} KB）を書き出しました。`,ext),0);
    }});
  if(!I.ascii)$('#xA').focus();
}
function howDialog(msg='',ext=''){
  const I=A.doc?.info,fam=I?.ascii||'My Font',css=`@font-face {\n  font-family: "${fam}";\n  src: url("${fileOf({ascii:fam},'woff2')}") format("woff2");\n  font-display: swap;\n}\nh1 {\n  font-family: "${fam}", sans-serif;\n}`,web=ext==='woff2';
  dialog({title:web?'ウェブページへの載せかた':'フォントの入れかた',cls:'wide',cancel:'',ok:'閉じる',body:`${msg?`<div class="sum"><p>${esc(msg)}</p></div>`:''}<dl class="how">${web?'':`<dt>Windows</dt><dd>ファイルを右クリックして「インストール」を選びます。前の版を入れてあれば、先に設定の「フォント」で消してから入れ、使うアプリを開き直します。</dd><dt>Mac</dt><dd>ファイルをダブルクリックし、Font Book で「インストール」を選びます。</dd><dt>atelia・Folia</dt><dd>ファイルを入れなくても、ファイルメニューの「atelia に送る…」「Folia に送る…」で直接渡せます。直したあとにもう一度送ると、前のフォントと入れ替わります。</dd>`}<dt>ウェブページ</dt><dd>${web?'書き出したファイル':'書き出しの画面で「WOFF2」を選んで作ったファイル'}を、ページと同じフォルダに置き、次の CSS を加えます。h1 の所は、使いたい所に合わせて変えてください。<pre id="hC">${esc(css)}</pre><button class="link" type="button" id="hB" style="margin-top:8px">CSS をコピー</button></dd></dl><p class="hint" style="margin-top:16px">ウェブページに載せたフォントは、見た人が取り出せます。配ってよいものだけを載せてください。</p>`,
    setup:d=>$('#hB',d).addEventListener('click',async()=>{try{await navigator.clipboard.writeText(css);$('#dlgMsg').textContent='コピーしました。'}catch{const s=getSelection();s.selectAllChildren($('#hC',d));$('#dlgMsg').textContent='選んだ状態にしました。Ctrl+C でコピーしてください。'}})});
}
/* スマホでは書き出せないので、右上のボタンを「ファイルに保存」にする */
$('#eExport').addEventListener('click',()=>PHONE.matches?saveFile():exportDialog());
const mainBtn=()=>{const b=$('#eExport');b.textContent=PHONE.matches?'ファイルに保存':'書き出す';b.title=PHONE.matches?'作品ファイル（.glyp）に保存':`書き出す（${keyTxt('Ctrl+E')}）`};mainBtn();PHONE.addEventListener('change',()=>{mainBtn();if(A.doc){if(SHAPE(A.tool)&&PHONE.matches)setTool('pen');panel()}});
