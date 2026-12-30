/* 裏のスレッド（Worker）でする仕事。画面側は src/76-worker.js */
const JOBS={
  /** 写真 1 枚を読み、文字を切り分けて輪郭まで作る。a = { g, W, H, corners, turn, page, sheets, d, sm } */
  read(a,tick){
    const P={g:a.g,W:a.W,H:a.H},{map,...s}=scanSheet(P,a),out={...s,flat:null,cells:[]};
    if(!map)return out;if(!s.ok){out.flat=flatPage(P,map).g;return out}
    const C=cutCells(P,{...s,map}),n=C.cells.length;Object.assign(out,{flat:C.F.g,th:C.th,blur:C.blur});
    C.cells.forEach((q,i)=>{const t=q.crop?traceCrop(q.crop,q.cp,{th:C.th,blur:C.blur,d:a.d,sm:a.sm}):{c:[],cut:false};out.cells.push({...q,...t});if(i%6===5)tick((i+1)/n)});
    return out;
  },
  /** 切り抜きから輪郭を作り直す。a.list = [{ crop, cp, th, blur }] */
  /** 濁点・小書きの字を作る。a = { list: [{ kind, g }], marks: { dk, hk }, ms, ss } */
  kana(a,tick){return a.list.map((q,i)=>{if(i%8===7)tick((i+1)/a.list.length);return makeKana(q.kind,q.g,a.marks[q.kind],a)})},
  /** OTF を、ウェブページ用の WOFF2 にする。a = { otf } */
  woff2(a){return woff2Of(a.otf)},
  /** 線の太さを変える。a = { list: [輪郭], k } */
  weight(a){return a.list.map(c=>weighC(c,a.k))},
  trace(a){return a.list.map(q=>traceCrop(q.crop,q.cp,{th:q.th,blur:q.blur,d:a.d,sm:a.sm}))},
};
