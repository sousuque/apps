/* はじめての案内。はじめて作品を作ったときに 1 度だけ出し、ヘルプからもう一度見られる */
let TOUR=null;
const tourSteps=()=>PHONE.matches?[
  ['#grid .cells','字の一覧','作る字が並んでいます。押すと、その字を書く画面になります。'],
  ['#vtabs','3 つの画面','一覧で選び、書いて、試し書きで並べて確かめます。'],
  ['#eExport','ファイルに保存','作品は自動で保存されます。フォントにするときは、このファイルをパソコンに移して開きます。'],
]:[
  ['#grid .cells','字の一覧','作る字が並んでいます。ダブルクリックすると、その字を書けます。全部そろわなくても、フォントにできます。'],
  ['#lSheet,#lScan','紙に書くとき','用紙を印刷してペンで書き、写真を撮って取り込みます。たくさんの字を作るなら、こちらが早く済みます。'],
  ['#views','3 つの画面','一覧で選び、編集で書いて整え、試し書きで並べて確かめます。'],
  ['#panel','設定','作る文字の範囲と、フォントの名前を決めます。字を選ぶと、その字の設定に変わります。'],
  ['#eExport','書き出す','できた字だけで、いつでもフォントにできます。作品は自動で保存されます。'],
];
function startTour(){
  endTour();setView('list');const S=tourSteps().filter(([q])=>$$(q).some(e=>e.getClientRects().length)),ring=document.createElement('div'),box=document.createElement('div'),back=document.activeElement;ring.className='gring';box.className='gbox';box.setAttribute('role','dialog');box.setAttribute('aria-label','使いかたの案内');document.body.append(ring,box);let i=0;
  const place=()=>{
    const R=$$(S[i][0]).filter(e=>e.getClientRects().length).slice(0,i&&S[i][0].includes(',')?9:1).map(e=>e.getBoundingClientRect()),x0=Math.max(4,Math.min(...R.map(r=>r.left))-4),y0=Math.max(4,Math.min(...R.map(r=>r.top))-4),x1=Math.min(innerWidth-4,Math.max(...R.map(r=>r.right))+4),y1=Math.min(innerHeight-4,Math.max(...R.map(r=>r.bottom))+4);
    ring.style.cssText=`left:${x0}px;top:${y0}px;width:${x1-x0}px;height:${y1-y0}px`;const w=box.offsetWidth,h=box.offsetHeight,below=y1+12+h<innerHeight,above=y0-12-h>0;box.style.left=clamp((x0+x1)/2-w/2,12,innerWidth-w-12)+'px';box.style.top=(below?y1+12:above?y0-12-h:clamp((y0+y1)/2-h/2,12,innerHeight-h-12))+'px';if(!below&&!above&&x0>w+24)box.style.left=x0-w-12+'px';
  };
  const show=()=>{const[,t,s]=S[i],end=i===S.length-1;box.innerHTML=`<h3>${t}</h3><p>${s}</p><div class="acts"><span class="n">${i+1} / ${S.length}</span>${end?'':'<button class="link" type="button" data-skip>スキップ</button>'}<button class="btn sm" type="button" data-next>${end?'始める':'次へ'}</button></div>`;$('[data-next]',box).addEventListener('click',()=>{if(end)return endTour();i++;show()});$('[data-skip]',box)?.addEventListener('click',endTour);place();$('[data-next]',box).focus({preventScroll:true})};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();endTour()}else if(e.key!=='Tab'&&!box.contains(e.target))return;else e.stopPropagation()};
  addEventListener('resize',place);document.addEventListener('keydown',key,true);TOUR={end(){removeEventListener('resize',place);document.removeEventListener('keydown',key,true);ring.remove();box.remove();back?.focus?.({preventScroll:true})}};box.classList.add('ed');show();
}
function endTour(){if(!TOUR)return;TOUR.end();TOUR=null;mem.set('tour',true)}
