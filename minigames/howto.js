/* どのゲームにも共通の部品。各ゲームは <script src="../howto.js"></script> で読み込み、最後に
     window.Howto&&Howto({get mode(){return mode},get paused(){return paused},pause(){pause(true)}})
   を呼ぶ。読み込めなくても、ゲームは単独で遊べる。
   1. 「?」のボタン: 開始画面と一時停止の間だけ出て、そのゲームの遊び方を開く。文章は入口の index.html の
      <details> をそのまま読むので、ここには書かない。遊んでいる間は H キーで開け、一時停止になる。閉じても再開しない
   2. 結果の画面: スペースキーか Enter キーでも「もういちど」を押せる。出た直後は、キーもボタンも受け付けない */
(()=>{'use strict';
const WAIT=1000,CALM=500,MOST=2500; // 受け付けるまでの時間、連打が止んだとみなす間、待たせるいちばん長い時間（ミリ秒）
const STYLE=`
#how{left:calc(64px + env(safe-area-inset-left))}
#again{transition:opacity .2s}
#again.wait{opacity:.35;cursor:default}
#howto{width:min(620px,100% - 24px);max-width:none;max-height:min(84vh,760px);margin:auto;padding:0;border:4px solid #6a68b0;background:#17142f;color:#fff3da;font:400 15px/1.85 "Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;user-select:text;-webkit-user-select:text}
#howto::backdrop{background:rgba(10,11,20,.6)}
#howto header{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:8px 8px 8px 20px;background:#17142f;border-bottom:2px solid #3b3f7c}
#howto h2{font-size:18px;font-weight:600;letter-spacing:.04em}
#howto header button{display:grid;place-items:center;width:44px;height:44px;border:0;padding:0;background:none;cursor:pointer}
#howto header button:hover{background:#3b3f7c}
#howto header button:focus-visible{outline:2px solid #ffc766;outline-offset:-2px}
#howto canvas{width:24px;height:24px;image-rendering:pixelated}
#howto .hb{padding:12px 20px 22px}
#howto dt{margin-top:12px;color:#ffc766;font-size:13px;font-weight:600;letter-spacing:.1em}
#howto dd+dd{margin-top:6px}
#howto a{color:#ffc766}`;
const ASK='............ ...WWWWWW... ..WWWWWWWW.. ..WW....WW.. ........WW.. ......WWWW.. .....WWW.... .....WW..... ............ .....WW..... .....WW..... ............',
  SHUT='............ .WW......WW. .WWW....WWW. ..WWW..WWW.. ...WWWWWW... ....WWWW.... ....WWWW.... ...WWWWWW... ..WWW..WWW.. .WWW....WWW. .WW......WW. ............';
const icon=s=>{const c=document.createElement('canvas'),g=c.getContext('2d');c.width=c.height=12;g.fillStyle='#fff3da';s.split(' ').forEach((r,y)=>[...r].forEach((v,x)=>{if(v==='W')g.fillRect(x,y,1,1)}));return c};
const el=(t,o={},...k)=>{const e=Object.assign(document.createElement(t),o);e.append(...k);return e};
window.Howto=G=>{
  const $=i=>document.getElementById(i),name=location.pathname.replace(/\/(index\.html)?$/,'').split('/').pop();
  document.head.append(el('style',{textContent:STYLE}));
  /* ---------- 遊び方 ---------- */
  const how=el('button',{id:'how',className:'b',type:'button',hidden:true},icon(ASK));how.setAttribute('aria-label','遊び方');$('home').after(how);
  const title=el('h2',{id:'howt',textContent:document.title}),shut=el('button',{type:'button'},icon(SHUT)),body=el('div',{className:'hb'});shut.setAttribute('aria-label','閉じる');
  const dlg=el('dialog',{id:'howto'},el('header',{},title,shut),body);dlg.setAttribute('aria-labelledby','howt');document.body.append(dlg);
  let ready=false,esc=false;
  async function load(){
    try{const r=await fetch('../');if(!r.ok)throw 0;const d=new DOMParser().parseFromString(await r.text(),'text/html'),q=d.querySelector('#help summary img[src="'+name+'/thumb.png"]').closest('details').querySelector('.hb');
      body.replaceChildren(...[...q.childNodes].map(n=>document.importNode(n,true)));ready=true}
    catch(e){body.replaceChildren(el('p',{},'読み込めませんでした。',el('a',{href:'../',textContent:'ゲームの一覧'}),'の「?」でも読めます。'))}}
  function open(){if(dlg.open)return;if(G.mode==='play'&&!G.paused)G.pause();if(G.mode!=='demo'&&!G.paused)return;dlg.showModal();dlg.scrollTop=0;if(!ready)load()}
  how.addEventListener('click',open);shut.addEventListener('click',()=>dlg.close());dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  /* 閉じたあとのスペースキーが、またボタンを押さないようにする */
  dlg.addEventListener('close',()=>document.activeElement&&document.activeElement.blur());
  /* ---------- 結果の画面 ---------- */
  const over=$('over'),again=$('again');let shown=0,until=0,was=false,timer=0;
  const locked=()=>performance.now()<until,more=()=>{until=Math.min(shown+MOST,Math.max(until,performance.now()+CALM));tick()};
  function tick(){clearTimeout(timer);const d=until-performance.now();again.classList.toggle('wait',d>0);if(d>0)timer=setTimeout(tick,d+5)}
  addEventListener('click',e=>{if(again.contains(e.target)&&locked()){e.preventDefault();e.stopImmediatePropagation();more()}},true);
  addEventListener('keydown',e=>{
    if(dlg.open){if(e.code==='Escape')esc=true;e.stopImmediatePropagation();return}
    if(e.code==='Escape'&&esc&&e.repeat){e.stopImmediatePropagation();return}
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='KeyH'&&!e.repeat){open();return}
    if(G.mode!=='over'||e.code!=='Space'&&e.code!=='Enter')return;
    if(e.target.closest&&e.target.closest('.b'))return;
    e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;if(locked())more();else again.click()},true);
  addEventListener('keyup',e=>{if(e.code==='Escape')esc=false;if(G.mode==='over'&&e.target===again&&e.code==='Space')e.preventDefault()},true);
  /* ---------- 画面の切り替わりを見る ---------- */
  function sync(L){how.hidden=!(G.mode==='demo'||G.mode==='play'&&G.paused);const o=over.classList.contains('show');if(o&&(!was||L&&L.some(r=>r.target===over))){shown=performance.now();until=shown+WAIT;tick()}was=o}
  const m=new MutationObserver(sync);m.observe($('pau'),{attributes:true,childList:true});m.observe($('go'),{attributes:true,attributeFilter:['hidden']});m.observe(over,{attributes:true,attributeFilter:['class']});sync();
};
})();
