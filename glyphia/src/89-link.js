/* ほかのアプリへの受け渡し：atelia と Folia に、フォントを直接送る（../../applink.js。仕様書の 16 章） */
const Link=window.AppLink?.ok&&window.AppLink.font?window.AppLink:null;
/** 送るフォントを作る。英字の名前がまだなければ、作品ごとに違う仮の名前を入れる（印刷用の PDF などで、ほかの作品のフォントと混ざらないように）。
    作成時刻は作品を作った時刻にする。中身が同じなら同じファイルになり、受けた側で「変わったところがない」と分かる */
async function linkFont(skip,w,tick){
  const I=A.doc.info,f=await fontOf(w,{skip,now:A.doc.made},{...A.doc,info:{...I,ascii:I.ascii||'Glyphia '+A.id.replace(/[^a-z0-9]/gi,'').slice(-8)}},tick);if(!f.cps.length)throw Link.fail('入れる字がありません');
  const bytes=makeOTF(f),bad=await verifyFont(bytes,f);if(bad.length){console.warn(bad);throw Link.fail('フォントを作れませんでした')}
  return{name:f.names.family+(w?' '+WEIGHTS[w].name:''),file:new File([bytes],f.names.ps+'.otf',{type:'font/otf'})};
}
const linkMenu=()=>Link?[['atelia に送る…','',()=>Link.send('atelia')],['Folia に送る…','',()=>Link.send('folia')]]:[];
Link?.init({
  app:'glyphia',slot:'#eExport',toast,current:()=>A.id?{doc:A.id,name:A.doc.title}:null,save:()=>save(),open:()=>false,font:()=>true,
  check:to=>{if(PHONE.matches&&coarse())return`${Link.NAMES[to]} に送る機能は、パソコンかタブレットで使えます`;endDraw();return charsOf(A.doc.set).some(c=>hasShape(G(c)))?'':'まだ、形のある字がありません。先に字を書いてください'},
  options:()=>{const n=charsOf(A.doc.set).filter(c=>stateOf(G(c),c)==='fix').length;return[{k:'wt',label:'太さ',v:'',list:[['','ふつう'],['l','細い'],['b','太い']]},...(n?[{k:'skip',label:`「直す」の字（${n} 字）`,v:false,list:[[false,'入れる'],[true,'除く']]}]:[])]},
  note:()=>{const L=charsOf(A.doc.set),n=L.filter(c=>!hasShape(G(c))).length;return n?[`まだの字 ${n} 字は入りません。送った先が、ほかの書体で補うか、□ で出します。`]:[]},
  async render(q,job){job.tick(.2);await new Promise(r=>setTimeout(r));const w=Object.hasOwn(WEIGHTS,q.opts.wt)?q.opts.wt:'',font=await linkFont(q.opts.skip===true,w,t=>job.tick(.2+t*.6));job.tick(1);return{font,sub:w||null}} // 太さごとに、別のフォントとして届く,
});
