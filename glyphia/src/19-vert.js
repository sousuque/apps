/* 縦書き用の字形（仕様書の 14.6）。横書きの形から作り、フォントの vert 機能で差し替える */
const VMARK=new Set(cpsOf('、。，．')),VTURN=new Set(cpsOf('「」『』（）〔〕［］｛｝〈〉《》【】〘〙〚〛〝〟…‥―—–‐＝−：；')),VFLIP=new Set(cpsOf('ー〜')),VMID=(EM.asc+EM.desc)/2;
/** 縦書きで形か位置を変える字の種類。mark（句読点）・small（小書き）・turn（右に 90° 回す）・flip（回して裏返す）。変えない字は null */
const vertKind=cp=>VMARK.has(cp)?'mark':SMALL.has(cp)?'small':VTURN.has(cp)?'turn':VFLIP.has(cp)?'flip':null;
const VERTC=new WeakMap();
/** 縦書きの形。枠は横書きと同じ 1000 × 1000（Y −120〜880）で、字幅は 1000。g.v = { x, y } は、利用者が決めたずらし */
function vertC(cp,g,def){
  let r=VERTC.get(g);if(r)return r;const k=vertKind(cp),K=cleanOf(g.c).c,m=metrics(cp,g,def),b=m.b,p=m.dx+(1000-m.adv)/2,v=g.v||{x:0,y:0};let M;
  /* 字を並べる向きが変わるので、左の余白を上の余白に、下の余白を右の余白に読み替える。小書きは、縦と横の長さが違うので、左右の余白ではなく真ん中で読み替える */
  if(k==='mark'||k==='small'){const right=b[1]-EM.desc,x=1000-right-b[2],y=k==='mark'?EM.asc-(b[0]+p)-b[3]:EM.asc-((b[0]+b[2])/2+p)-(b[1]+b[3])/2;M=[1,0,0,1,x,y]}
  else if(k==='turn')M=[0,-1,1,0,500-VMID,VMID+500-p]; // (x, y) → (500 + (y − 中央), 中央 − (x − 500))
  else M=[0,-1,-1,0,500+VMID,VMID+500-p]; // 回したあと左右を裏返す。書き始めが上に来て、筆の入りの向きも縦書きの形になる
  M[4]+=v.x;M[5]+=v.y;r=transformC(K,null,M);VERTC.set(g,r);return r;
}
