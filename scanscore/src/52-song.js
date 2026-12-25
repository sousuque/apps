/* ほかのアプリに渡す形：パートごとの音符（../applink.js の score()）。位置と長さは 4 分音符 = 480 */
const MX_SIGS=[[4,4],[3,4],[2,4],[5,4],[6,8],[7,8],[9,8],[12,8]];/* Melodix にある拍子 */
/** Melodix にない拍子は、小節の長さが合うものに替える（scorenoter/src/35-song.js の nearSig と同じ決まり） */
function nearSig(ts){const c=s=>s[0]/s[1],w=ts.n/ts.d,by=f=>MX_SIGS.find(s=>s[1]===ts.d&&f(s))||MX_SIGS.find(f);return by(s=>s[0]===ts.n&&s[1]===ts.d)||by(s=>c(s)===w)||by(s=>Number.isInteger(c(s)/w))||by(s=>Number.isInteger(w/c(s)))||[4,4]}
/** 途中の拍子を [{ bar, sig }] にする。lead は弱起の前に空ける長さ。小節の区切りが合わなくなったら、そこでやめて lost にする */
function sigList(doc,bars,total,sig,lead){const L=[],len=q=>WHOLE*q[0]/q[1],edge=new Set(bars.map(b=>Math.round(b.at)));edge.add(Math.round(total));let bar=0,pos=-lead,cur=sig,k=0;
  while(pos<total-1){while(k+1<bars.length&&bars[k+1].at<=Math.max(0,pos)+1)k++;const b=bars[k],ts=tsAt(doc,b.m),ok=q=>pos+len(q)>=total-1||edge.has(Math.round(pos+len(q)));
    let q=pos<0||b.len===capOf(ts)?nearSig(ts):null;if(!q||!ok(q))q=MX_SIGS.find(x=>len(x)===b.len&&x[1]===ts.d)||MX_SIGS.find(x=>len(x)===b.len);if(!q)return{L,lost:true};
    if(q[0]!==cur[0]||q[1]!==cur[1]){if(!bar)return{L:[],lost:true};L.push({bar,sig:q.slice()});cur=q}pos+=len(q);bar++}
  return{L,lost:false}}
/** パートの印。行の番号から作るので、名前や音色を変えても、ページを足しても変わらない */
const partId=p=>'r'+p.rows.join('-');
/** 音符の元の印は「音符の番号・和音の何番目か・くり返しの何回目か」。直したあとも同じ音を見つけるため */
function toSong(doc,{repeat=true,name=''}={}){
  const{notes,bars,total}=performance_(doc,repeat),f=doc.ms[bars[0].m],ts=tsAt(doc,bars[0].m),sig=nearSig(ts),cap=capOf(ts),lead=f.len<cap?cap-f.len:0,S=sigList(doc,bars,total,sig,lead),K=v=>Math.round((lead+v)*480/TQ);
  const cnt={},nth=bars.map(b=>cnt[b.m]=(cnt[b.m]||0)+1);
  return{v:1,name:doc.title||name||'無題',bpm:Math.min(300,Math.max(20,doc.tempo||100)),sig,...(S.L.length?{sigs:S.L}:{}),key:stateAt(doc,0).key.find(k=>k!=null)??0,len:Math.max(480,K(total)),
    parts:doc.parts.map((p,i)=>{const seen=new Set();return{id:partId(p),name:p.name,prog:p.prog||0,vol:.8,notes:notes.filter(n=>n.part===i&&n.midi>=0&&n.midi<128).map(n=>{const t=K(n.on);return[`${n.e.id}.${n.k}.${nth[n.b]}`,t,Math.max(1,Math.round((K(n.on+n.dur)-t)*(n.st?.5:1))),n.midi,n.ac?100:80]}).filter(n=>{const k=n[3]+'@'+n[1];return!seen.has(k)&&seen.add(k)})}}),
    info:{tempo:'',sig:S.lost,was:ts.n+'/'+ts.d===sig.join('/')?'':ts.n+'/'+ts.d}}}
