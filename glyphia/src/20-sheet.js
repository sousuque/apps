/* 記入用紙の寸法と識別コード（仕様書の 6 章）。単位は mm、A4 の左上が原点 */
const PAPER={w:210,h:297},MARKS=[[15,15],[195,15],[195,282],[15,282]],MARK=9,DOT=.8,CROP=.7; // 四隅の印は左上から時計回り。CROP は、枠の外まで切り出す幅
const CODE={y:10.5,h:4,w:2.4,n:34,ver:1};CODE.x=(PAPER.w-CODE.n*CODE.w)/2;
const SHEETS=[
  {k:0,name:'標準',cols:10,rows:12,px:18,py:20,box:16,x:16,y:34},
  {k:1,name:'大きめ',cols:7,rows:9,px:25.5,py:26.5,box:22,x:17.5,y:34.5},
];
for(const S of SHEETS)S.cap=S.cols*S.rows;
const FREE_ID=1024,PAGES_MAX=16; // FREE_ID より小さい番号は、どの作品でも同じ用紙。1 つの番号で PAGES_MAX 枚まで
const boxAt=(S,i)=>({x:S.x+i%S.cols*S.px,y:S.y+Math.floor(i/S.cols)*S.py});
/** 用紙 { id, kind, chars } を、1 枚ずつに分ける */
function pagesOf(sh,name){const S=SHEETS[sh.kind],n=Math.max(1,Math.ceil(sh.chars.length/S.cap));return Array.from({length:n},(_,p)=>({id:sh.id,kind:sh.kind,page:p,pages:n,name,chars:sh.chars.slice(p*S.cap,(p+1)*S.cap)}))}
const groupSheet=(i,kind)=>({id:GROUPS[i].no,kind,chars:GROUPS[i].cps});
/** 番号 → 組が GROUPS の何番目か。組の用紙でなければ -1 */
const groupAt=id=>id<FREE_ID?GROUPS.findLastIndex(g=>g.no<=id):-1;
/** 番号から、用紙 1 枚を求める。list は作品が持つ用紙。分からなければ null */
function findPage(code,list){
  const i=groupAt(code.id),sh=i<0?(list||[]).find(s=>s.id===code.id&&s.kind===code.kind):groupSheet(i,code.kind);
  return sh?pagesOf(sh,i<0?'選んだ字':GROUPS[i].name)[(code.id-sh.id)*PAGES_MAX+code.page]||null:null;
}

/* 識別コード：様式 3・種類 1・番号 16・枚目 4・CRC-8 の 32 ビット。両端に黒と白の目印。
   枚目は 0〜15 しか入らないので、17 枚目からは次の番号にする（常用漢字の 18 枚目は、番号 17 の 1）。readBits が返すのは、書いてあるままの番号と枚目 */
function crc8(bits){let c=0xff;for(const b of bits){const t=(c>>7&1)^b;c=c<<1&0xff;if(t)c^=7}return c}
const toBits=(v,n)=>Array.from({length:n},(_,i)=>v>>n-1-i&1),fromBits=b=>b.reduce((v,x)=>v*2+x,0);
function codeBits(p){const b=[...toBits(CODE.ver,3),p.kind,...toBits(p.id+Math.floor(p.page/PAGES_MAX),16),...toBits(p.page%PAGES_MAX,4)];return[1,...b,...toBits(crc8(b),8),0]}
function readBits(b){if(b.length!==CODE.n||!b[0]||b[CODE.n-1])return null;const d=b.slice(1,25);if(crc8(d)!==fromBits(b.slice(25,33))||fromBits(d.slice(0,3))!==CODE.ver)return null;return{kind:d[3],id:fromBits(d.slice(4,20)),page:fromBits(d.slice(20,24))}}

/* ゆがみ直しの点。s は辺、t は辺に沿った位置 */
function dotsOf(S){const g=S.py-S.box,x0=S.x-(S.px-S.box)/2,L=[];
  for(let j=0;j<=S.rows;j++){const y=S.y-g+j*S.py;L.push({s:'L',x:10,y,t:y},{s:'R',x:200,y,t:y})}
  for(let i=0;i<=S.cols;i++){const x=x0+i*S.px;L.push({s:'T',x,y:26,t:x},{s:'B',x,y:273,t:x})}
  return L}
/** 紙面の図形。[x, y, 幅, 高さ, 濃さ] の四角と、[x, y, 半径] の点。書く枠の中には何も置かない */
function sheetShapes(p){
  const S=SHEETS[p.kind],rects=[],gap=S.px-S.box,tick=gap-CROP*2;
  for(const[x,y]of MARKS)for(const[m,g]of[[7,1],[5,0],[3,1]]){const w=MARK*m/7;rects.push([x-w/2,y-w/2,w,w,g])}
  codeBits(p).forEach((b,i)=>{if(b)rects.push([CODE.x+i*CODE.w,CODE.y,CODE.w,CODE.h,1])});
  p.chars.forEach((cp,i)=>{
    const b=boxAt(S,i),c=cellOf(cp),at=Y=>b.y+(c.y1-Y)/1000*S.box;
    rects.push([b.x-gap/2,b.y+S.box+CROP+.05,S.px,.12,.45]); // 枠の下の端。切り出す範囲のすぐ外
    for(const x of[b.x-gap/2,b.x+S.box+gap/2]){
      rects.push([x-.075,b.y,.15,S.box+CROP+.17,.5]);
      for(const[Y,w,g]of isProp(cp)?[[0,.4,1],[EM.xh,.2,.6],[EM.cap,.2,.6]]:[[(c.y0+c.y1)/2,.25,.7]])rects.push([x-tick/2,at(Y)-w/2,tick,w,g]);
    }
  });
  return{rects,dots:dotsOf(S).map(d=>[d.x,d.y,DOT])};
}
/** 紙面の文字。画面側で画像に描く。{ x, y（文字の下端）, s: 大きさ, t, a: 寄せ, g: 濃さ, mono } */
function sheetTexts(p){
  const S=SHEETS[p.kind],g=S.py-S.box,s=g-CROP*2,L=[{x:105,y:21,s:3.6,t:`Glyphia　${p.name}　${p.page+1} / ${p.pages}`,a:'center',g:.85},
    {x:105,y:281.6,s:2.7,t:'太さ 0.7 mm 以上の黒いペンで、枠の中に書いてください。英数字は、左右の太い目盛りをベースラインにします。',a:'center',g:.75},
    {x:105,y:285.6,s:2.7,t:'四隅の印と黒い点を隠さず、明るい所で、紙全体を真上から写してください。',a:'center',g:.75}];
  p.chars.forEach((cp,i)=>{const b=boxAt(S,i),y=b.y-CROP-s*.12;L.push({x:b.x+.2,y,s,t:chr(cp),g:.7,mono:cp===0x5c});if(HINT.has(cp))L.push({x:b.x+s*1.5,y,s:s*.74,t:HINT.get(cp),g:.6})});
  return L;
}
