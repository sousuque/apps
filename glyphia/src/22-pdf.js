/* 記入用紙の PDF（仕様書の 6.4）。図形はそのまま、文字は 300 dpi の画像にして入れる */
const pressed=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const n3=v=>String(+v.toFixed(3));
/** pages = [{ page, img: { w, h, data: 明るさ（0〜255）か、z: それを縮めたもの } か null }] → Uint8Array */
async function makePDF(pages,title){
  const parts=[],at=[];let size=0;const put=b=>{if(typeof b==='string')b=Uint8Array.from(b,c=>c.charCodeAt(0)&255);parts.push(b);size+=b.length};
  const obj=async(n,dict,data)=>{at[n]=size;if(!data){put(`${n} 0 obj\n${dict}\nendobj\n`);return}const z=data.z||await pressed(data);put(`${n} 0 obj\n<<${dict}/Filter/FlateDecode/Length ${z.length}>>\nstream\n`);put(z);put('\nendstream\nendobj\n')};
  put('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n');
  const hexS='FEFF'+[...title].flatMap(c=>Array.from({length:c.length},(_,i)=>hex(c.charCodeAt(i)))).join(''),K=72/25.4,kids=pages.map((_,i)=>4+i*3);
  await obj(1,'<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>');await obj(2,`<</Type/Pages/Count ${pages.length}/Kids[${kids.map(k=>k+' 0 R').join(' ')}]>>`);await obj(3,`<</Title<${hexS}>/Producer(Glyphia)>>`);
  for(const[i,{page,img}]of pages.entries()){
    const n=kids[i],W=n3(PAPER.w*K),H=n3(PAPER.h*K),{rects,dots}=sheetShapes(page);
    let s=`q ${n3(K)} 0 0 ${n3(-K)} 0 ${H} cm\n`,g=-1;const gray=v=>{if(v!==g){g=v;s+=`${n3(1-v)} g\n`}};
    if(img)s+=`q ${PAPER.w} 0 0 ${-PAPER.h} 0 ${PAPER.h} cm /T Do Q\n`;
    for(const[x,y,w,h,v]of rects){gray(v);s+=`${n3(x)} ${n3(y)} ${n3(w)} ${n3(h)} re f\n`}
    gray(1);for(const[x,y,r]of dots){const k=r*.5523;s+=`${n3(x+r)} ${n3(y)} m ${n3(x+r)} ${n3(y+k)} ${n3(x+k)} ${n3(y+r)} ${n3(x)} ${n3(y+r)} c ${n3(x-k)} ${n3(y+r)} ${n3(x-r)} ${n3(y+k)} ${n3(x-r)} ${n3(y)} c ${n3(x-r)} ${n3(y-k)} ${n3(x-k)} ${n3(y-r)} ${n3(x)} ${n3(y-r)} c ${n3(x+k)} ${n3(y-r)} ${n3(x+r)} ${n3(y-k)} ${n3(x+r)} ${n3(y)} c f\n`}
    await obj(n,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${n+1} 0 R/Resources<<${img?`/XObject<</T ${n+2} 0 R>>`:''}>>>>`);await obj(n+1,'',ascii(s+'Q'));
    if(img)await obj(n+2,`/Type/XObject/Subtype/Image/Width ${img.w}/Height ${img.h}/ColorSpace/DeviceGray/BitsPerComponent 8`,img.z?img:img.data);else await obj(n+2,'null');
  }
  const x0=size,N=at.length;put(`xref\n0 ${N}\n0000000000 65535 f \n${at.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x0}\n%%EOF\n`);
  const out=new Uint8Array(size);let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out;
}
