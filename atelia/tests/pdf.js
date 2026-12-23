// ベクター PDF の確認用。bench.js と同じく開発サーバーの画面で読み込む。
//   await import('/tests/pdf.js'); const r = await pdfCheck()   // r.pdf（Blob）と r.png（画面の描画）
await import('/tests/bench.js?pdf');
window.__e(`window.__pdfdoc=async()=>{
  const doc=createDocObj({name:'pdfcheck',w:800,h:1000,unit:'px',dpi:72});const ab=doc.children[0];
  const lin=(a,s)=>({type:'linear',angle:a,visible:true,stops:s.map(([pos,color,alpha=1])=>({pos,color,alpha}))});
  const ic=document.createElement('canvas');ic.width=ic.height=200;const x=ic.getContext('2d');x.fillStyle='#2e7d32';x.fillRect(0,0,100,200);x.fillStyle='#f4a300';x.fillRect(100,0,100,100);
  doc.assets.a1={id:'a1',type:'image',data:ic.toDataURL('image/png'),w:200,h:200,name:'i'};
  const R=(o)=>mkNode('rect',o),sol=(c,a=1)=>({type:'solid',color:c,alpha:a,visible:true});
  const K=[];
  K.push(R({x:30,y:30,w:200,h:130,fills:[lin(30,[[0,'#ffcc00'],[1,'#cc0066',.3]])],radius:[24,0,24,0]}));
  K.push(mkNode('ellipse',{x:250,y:30,w:160,h:130,fills:[{type:'radial',visible:true,stops:[{pos:0,color:'#ffffff',alpha:1},{pos:1,color:'#1f6fd1',alpha:1}]}],strokes:[mkStroke('#0b2a55',12,{align:'outside'})]}));
  K.push(mkNode('star',{x:440,y:30,w:150,h:150,fills:[sol('#e60012')],strokes:[mkStroke('#111111',10,{align:'inside'})]}));
  K.push(R({x:620,y:30,w:150,h:130,fills:[{type:'conic',angle:0,visible:true,stops:[{pos:0,color:'#ff0000',alpha:1},{pos:.5,color:'#00ff00',alpha:1},{pos:1,color:'#ff0000',alpha:1}]}]}));
  const T=(o,t)=>{const n=mkNode('text',o);Object.assign(n.text,t);n.fills=[sol('#16181d')];const L=layoutText(n);n.w=L.w;n.h=L.h;return n};
  const t1=T({x:30,y:200},{content:'ベクター PDF の確認 ABC',size:52,weight:700});t1.fills=[lin(90,[[0,'#d4a017'],[1,'#8a5a00']])];t1.strokes=[mkStroke('#3b2500',4,{align:'outside'})];K.push(t1);
  const t2=T({x:640,y:200},{content:'縦書き（テスト）。12',size:32,vertical:true});K.push(t2);
  const t3=T({x:30,y:300},{content:'下線と打ち消し\\n中央揃え',size:30,underline:true,strike:false,align:'center'});K.push(t3);
  K.push(R({x:30,y:420,w:160,h:120,fills:[sol('#ffffff')],effects:[{type:'shadow',visible:true,color:'#000000',alpha:.45,x:10,y:14,blur:24}]}));
  const m1=mkNode('ellipse',{x:220,y:420,w:120,h:120,fills:[sol('#000000')]}),m2=mkNode('image',{asset:'a1',x:230,y:420,w:140,h:140,ix:0,iy:0,iw:140,ih:140});
  K.push(mkNode('group',{mask:true,children:[m1,m2]}));
  K.push(R({x:390,y:420,w:150,h:120,fills:[sol('#1f6fd1')]}));K.push(R({x:450,y:470,w:150,h:120,fills:[sol('#f4a300')],blend:'multiply'}));
  K.push(mkNode('group',{opacity:.5,children:[R({x:620,y:420,w:90,h:90,fills:[sol('#c8102e')]}),R({x:660,y:460,w:90,h:90,fills:[sol('#111111')]})]}));
  K.push(mkNode('image',{asset:'a1',x:30,y:600,w:150,h:150,ix:0,iy:0,iw:150,ih:150,rotation:10}));
  const lab=R({x:220,y:600,w:180,h:90,fills:[sol('#eef2f5')],strokes:[mkStroke('#1f4d5c',2,{dash:'dash'})],label:'図形の中の文字'});K.push(lab);
  K.push(mkNode('line',{x:220,y:730,w:200,h:0,strokes:[mkStroke('#111111',6,{end:'triangle'})]}));
  const ch=mkNode('chart',{x:450,y:620,w:320,h:220,chart:chartData()});K.push(ch);
  ab.children=K;loadDoc(doc);await new Promise(r=>setTimeout(r,2500));relayoutTexts();return S.doc.children[0];
};
window.__pdfrun=async()=>{
  await __pdfdoc();await imagesReady();
  const ab=artboards()[0],st={ab:ab.id,scope:'ab',scale:1,q:.9,pdf:'vector'};
  const r=await buildVectorPDF(Object.assign({},st,{q:90}));
  const d=await buildVectorPDF(Object.assign({},st,{q:90}),true);
  const png=renderArtboardCanvas(ab,1,false,'#ffffff');
  return{blob:r.blob,reasons:r.reasons,errors:[...r.errors],dry:{size:d.blob.size+d.chars*500,reasons:d.reasons},png:await new Promise(q=>png.toBlob(q,'image/png'))};
};`);
window.pdfCheck = () => window.__e('__pdfrun()');
