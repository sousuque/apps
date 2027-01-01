/* =========================================================
   音。楽器を録音した音源（sounds/*.bin）で鳴らす。届かないときだけ、計算した音で代わりに鳴らす
   ========================================================= */
/* ---------- 録音した音源 ---------- 形式は tools/make-sounds.mjs の頭を見る
   楽器 → ファイル。書いていない楽器は、楽器の ID と同じ名前。ピアノは強さの 3 段に分かれていて、先頭だけでも鳴らせる */
const SND_FILE={piano:["piano8","piano4","piano12"],voice:["choir"],sop:["choir"],alto:["choir"],tenor:["choir"],bass:["choir"],claA:["clarinet"],bcl:["clarinet"],hornC:["horn"],trpC:["trumpet"],flugel:["trumpet"],euph:["trombone"]},sndFiles=i=>SND_FILE[i]||[i];
/* やわらかい音色の楽器は、同じ録音の高い成分を落として鳴らす（ローパス。基音の倍数） */
const SND_DARK={flugel:5,euph:5};
/* 強さ（0〜1）→ 音の大きさ */
const sndVol=v=>Math.pow(clamp(v,.02,1),1.5);
const SND={ver:1,files:new Map(),bad:false,
  /* 手元のファイルとして開いたときは、公開ページから読む */url:n=>(typeof location!=="undefined"&&location.protocol==="file:"?"https://apps.sousuque.com/scorenoter/":"")+`sounds/${n}.bin?v=${SND.ver}`,
  /* ファイルを読む。戻り値は約束。失敗したら忘れて、次に呼ばれたときにやり直す */
  load(n){let f=SND.files.get(n);if(!f){f={ok:null,wait:null};f.wait=(async()=>{const r=await fetch(SND.url(n));if(!r.ok)throw new Error("sound "+r.status);const b=await r.arrayBuffer(),v=new DataView(b);if(v.getUint32(0)!==0x534e5344)throw new Error("sound");const len=v.getUint32(4,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,8,len)));return f.ok={name:n,g:h.g,s:h.s,z:h.z,b,at:8+len,buf:[],job:[]}})();f.wait.catch(()=>{if(SND.files.get(n)===f)SND.files.delete(n)});SND.files.set(n,f)}return f.wait},
  /* 高さ m・強さ v で鳴らす録音 [[ファイル, 鳴らし方]…]。まだ届いていなければ null。その強さの段が届いていなければ、いちばん近い段で代える */
  zones(inst,m,v,only){
    const F=(only||sndFiles(inst)).map(n=>SND.files.get(n)).filter(f=>f&&f.ok).map(f=>f.ok);if(!F.length)return null;const vel=clamp(Math.round(v*127),1,127),A=F.flatMap(f=>f.z.map(z=>[f,z])),off=(x,[a,b])=>x<a?a-x:x>b?x-b:0;
    const kd=Math.min(...A.map(([,z])=>off(m,z.k)));if(INST[inst].snd==="drum"&&kd)return null;const K=A.filter(([,z])=>off(m,z.k)===kd),vd=Math.min(...K.map(([,z])=>off(vel,z.v)));return K.filter(([,z])=>off(vel,z.v)===vd)},
  one(f,i){if(f.buf[i])return f.buf[i];return f.job[i]=f.job[i]||(async()=>{const[o,n]=f.s[i];SND.cx=SND.cx||new OfflineAudioContext(2,1,44100);return f.buf[i]=await SND.cx.decodeAudioData(f.b.slice(f.at+o,f.at+o+n))})()},
  /* 鳴らす音 [[楽器, 高さ, 強さ]…] の録音を、すぐ鳴らせる形にする */
  decode(L,only){const S=new Map();for(const[i,m,v]of L)for(const[f,z]of SND.zones(i,m,v,only)||[])S.set(f.name+"/"+z.s,[f,z.s]);return Promise.all([...S.values()].map(([f,i])=>SND.one(f,i)))},
  has(inst,m,v){const L=SND.zones(inst,m,v);return L?L.every(([f,z])=>f.buf[z.s]):false}};
/* ホールの響き。乱数の種を固定しているので、いつも同じ */
function hallWave(sr){const n=Math.floor(sr*1.9),pre=Math.floor(sr*.016),out=[];for(let c=0;c<2;c++){const d=new Float32Array(n);let s=c?48611:90001,a=0,b=0;for(let i=pre;i<n;i++){s=s*16807%2147483647;const t=(i-pre)/sr,k=.16+.5*Math.exp(-t*2.2);a+=k*((s/1073741824-1)-a);b+=.02*(a-b);d[i]=(a-b)*Math.exp(-t*4.1)*Math.min(1,t/.012+.15)}let e=0;for(const v of d)e+=v*v;e=1/Math.sqrt(e);for(let i=0;i<n;i++)d[i]*=e;out.push(d)}return out}

/* ---------- 計算で作る音（音源が届くまでと、届かないとき） ---------- */
/* 伸びる音：[倍音の強さ, 立ち上がり, 余韻, ローパス（基音の倍数）, ビブラートの深さ（セント）, 大きさ] */
const SUSTAIN={
 organ:[[1,.8,.5,.55,.1,.25,.05,.3],.012,.06,14,0,.2],voice:[[1,.62,.36,.2,.24,.12,.05,.03],.07,.14,7,16,.26],flute:[[1,.32,.12,.05,.02],.05,.09,7,10,.32],
 reed:[[.55,.8,1,.7,.5,.4,.3,.2,.15,.1],.03,.07,10,7,.15],clar:[[1,.05,.6,.06,.4,.05,.22,.03,.12],.035,.07,9,0,.23],sax:[[.9,1,.7,.55,.4,.3,.2,.14,.1,.06],.035,.08,8,9,.17],
 horn:[[1,.7,.42,.25,.14,.07,.04],.055,.11,6,0,.25],brass:[[.8,1,.9,.75,.6,.45,.35,.25,.18,.12,.08],.03,.08,8,5,.15],string:[[1,.62,.5,.36,.32,.24,.18,.15,.12,.1,.08,.06],.075,.16,10,13,.18]};
/* 減衰する音：t 秒の波形を作る関数 */
const PLUCKED={
 piano:(f,sr)=>partials(f,sr,3.8,n=>Math.pow(n,-1.15)*(n%7===0?.3:1)*Math.exp(-f*n/9000),n=>(.55+f/600)*(1+.32*n),n=>Math.sqrt(1+.00035*n*n),.012),
 epiano:(f,sr)=>partials(f,sr,3,n=>[0,1,.18,.1,.04,0,0,0,.12][n]||0,n=>n===8?9:.9+f/900,()=>1,.004),
 bell:(f,sr)=>partials(f,sr,3,n=>[0,1,.1,.32,.05,.12][n]||0,n=>.8+n*.7,n=>[1,1,1,1.0,1.1,1.36][n]||1,.004),
 mallet:(f,sr)=>partials(f,sr,.9,n=>[0,1,.04,.05,.3][n]||0,n=>4+f/250+n*3,()=>1,.01),
 timp:(f,sr)=>partials(f,sr,1.8,n=>[0,1,.55,.35,.2][n]||0,n=>1.8+n*.9,n=>[1,1,.75,.667,.625][n]||1,.02),
 pluck:(f,sr)=>string(f,sr,2.6,.5,.996),harp:(f,sr)=>string(f,sr,3.2,.32,.9975),bass:(f,sr)=>string(f,sr,2.6,.22,.998)};
function norm(b,g=.9){let m=0;for(const v of b)m=Math.max(m,Math.abs(v));if(m)for(let i=0;i<b.length;i++)b[i]*=g/m;const n=Math.min(2000,b.length);for(let i=0;i<n;i++)b[b.length-1-i]*=i/n;return b}
function partials(f,sr,sec,amp,dec,ratio,hit){
  const N=Math.floor(sr*sec),b=new Float32Array(N);for(let n=1;n<=24;n++){const a=amp(n),w=f*n*ratio(n);if(a<.004||w>sr*.42)continue;const c=2*Math.cos(2*Math.PI*w/sr),k=Math.exp(-dec(n)/sr);let y1=Math.sin(-2*Math.PI*w/sr),y2=Math.sin(-4*Math.PI*w/sr),e=a;const slow=n<4?.25*a:0,ks=Math.exp(-dec(n)*.32/sr);let es=slow;
    for(let i=0;i<N;i++){const y=c*y1-y2;y2=y1;y1=y;b[i]+=y*(e*.75+es);e*=k;es*=ks;if(e<1e-5&&es<1e-5)break}}
  let s=1234567,lp=0;const H=Math.floor(sr*hit);for(let i=0;i<H*4&&i<N;i++){s=s*16807%2147483647;lp+=.25*((s/1073741824-1)-lp);b[i]+=lp*.35*Math.exp(-i/H)}const at=Math.floor(sr*.0015);for(let i=0;i<at;i++)b[i]*=i/at;return norm(b);
}
/* 弦をはじく音（Karplus–Strong） */
function string(f,sr,sec,bright,loss){
  const N=Math.floor(sr*sec),b=new Float32Array(N),P=sr/f-.5,L=Math.floor(P),fr=P-L,d=new Float32Array(L+2);let s=7654321,lp=0;for(let i=0;i<d.length;i++){s=s*16807%2147483647;lp+=(bright+.3)*((s/1073741824-1)-lp);d[i]=lp}
  let p=0,ap=0,z=0,prev=0;const M=L+1,k=Math.pow(loss,1);for(let i=0;i<N;i++){const x=d[p],y=k*(.5*x+.5*z);z=x;const o=(1-fr)*prev+fr*y+0;prev=y;b[i]=x;d[p]=fr<.001?prev:o;p=(p+1)%M;ap=o}void ap;return norm(b);
}

/* 打楽器。種を固定した乱数で作るので、いつも同じ音になる */
function drumWave(m,sr){
  let seed=m*7919+13;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2147483648-1},make=(sec,fn)=>{const n=Math.floor(sec*sr),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=fn(i/sr);return o},
    hp=(a,fc)=>{const k=Math.exp(-2*Math.PI*fc/sr);let l=0;for(let i=0;i<a.length;i++){l=(1-k)*a[i]+k*l;a[i]-=l}return a},mix=(a,b,g)=>{const n=Math.max(a.length,b.length),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=(a[i]||0)+(b[i]||0)*g;return o},
    tone=(sec,f0,f1,fd,ad,click=0)=>{let ph=0;return make(sec,t=>{ph+=2*Math.PI*(f1+(f0-f1)*Math.exp(-t/fd))/sr;return Math.sin(ph)*Math.exp(-t/ad)+(click?rnd()*Math.exp(-t/.002)*click:0)})},
    metal=(sec,fs,dec,nz)=>{const ph=fs.map(()=>0);return make(sec,t=>{let s=0;for(let k=0;k<fs.length;k++){ph[k]=(ph[k]+fs[k]/sr)%1;s+=ph[k]<.5?1:-1}return(s/fs.length*(1-nz)+rnd()*nz)*Math.exp(-t/dec)})},noise=(sec,ad)=>make(sec,t=>rnd()*Math.exp(-t/ad)),HAT=[2050,3070,4155,5430,6110,8215];let w;
  switch(m){case 36:w=tone(.45,165,52,.028,.13,.45);break;case 38:w=mix(tone(.3,250,185,.02,.07),hp(noise(.35,.095),1100),1.2);break;case 37:w=mix(tone(.08,1750,1650,.01,.012),hp(noise(.05,.006),2500),.6);break;
    case 39:w=hp(make(.35,t=>{let e=0;for(const d of[0,.011,.023])if(t>=d)e=Math.max(e,Math.exp(-(t-d)/.006));if(t>=.03)e=Math.max(e,.75*Math.exp(-(t-.03)/.07));return rnd()*e}),900);break;
    case 42:w=hp(metal(.12,HAT,.028,.5),6500);break;case 44:w=hp(metal(.09,HAT,.018,.6),5200);break;case 46:w=hp(metal(.7,HAT,.2,.5),6000);break;case 43:w=tone(.6,135,88,.05,.17,.12);break;case 47:w=tone(.55,180,122,.045,.15,.12);break;case 50:w=tone(.5,235,166,.04,.13,.12);break;
    case 49:w=hp(mix(metal(1.9,[1310,2217,3411,4427,5871,7433],.5,.6),noise(.3,.04),.6),3000);break;case 51:w=mix(hp(metal(1.4,[2960,3787,4973,5921,7213,8819],.4,.25),4500),tone(.5,3150,3150,1,.12),.18);break;default:w=hp(mix(tone(.4,562,562,1,.09),tone(.4,845,845,1,.09),1),500)}
  return norm(w,{36:.95,38:.8,37:.55,39:.6,42:.42,44:.36,46:.42,43:.8,47:.75,50:.72,49:.5,51:.36}[m]||.45)}
class Player{
  constructor(){this.cx=null;this.on=false;this.rate=1;this.shift=0;/* 練習用の移調（半音）。再生だけに効く */this.metro=false;this.count=false;this.bufs=new Map();this.waves={};this.mix=[];this.onEnd=()=>{}}
  init(){
    if(!this.cx){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw new Error("audio");this.wire(new C({latencyHint:"interactive"}))}
    if(this.cx.state==="suspended")this.cx.resume();return this.cx}
  /* 音の出口を作る */
  wire(cx){this.cx=cx;this.out=cx.createGain();const c=cx.createDynamicsCompressor(),g=cx.createGain(),s=cx.createGain(),r=cx.createConvolver(),H=hallWave(cx.sampleRate),b=cx.createBuffer(2,H[0].length,cx.sampleRate);c.threshold.value=-10;c.knee.value=12;c.ratio.value=3;g.gain.value=1.2;H.forEach((d,i)=>b.copyToChannel(d,i));r.normalize=false;r.buffer=b;s.gain.value=.2;this.out.connect(c);this.out.connect(s).connect(r).connect(c);/* 割れないように、大きい所（0.7 から上）だけをなめらかに丸める。入力は ±2.5 まで */const w=cx.createWaveShaper(),h=cx.createGain();h.gain.value=.4;w.curve=Float32Array.from({length:4097},(_,i)=>{const x=(i/2048-1)*2.5,a=Math.abs(x);return a<.7?x:Math.sign(x)*(.7+.28*Math.tanh((a-.7)/.28))});c.connect(g).connect(h).connect(w).connect(cx.destination);
    this.vib=cx.createOscillator();this.vib.frequency.value=5.3;this.vib.start()}
  wave(k){if(!this.waves[k]){const h=SUSTAIN[k][0],im=new Float32Array(h.length+1);h.forEach((v,i)=>im[i+1]=v);this.waves[k]=this.cx.createPeriodicWave(new Float32Array(h.length+1),im)}return this.waves[k]}
  buf(k,m){const r=Math.round(m/4)*4,key=k+r;if(!this.bufs.has(key)){const sr=this.cx.sampleRate,d=PLUCKED[k](440*2**((r-69)/12),sr),b=this.cx.createBuffer(1,d.length,sr);b.copyToChannel(d,0);this.bufs.set(key,b)}return[this.bufs.get(key),2**((m-r)/12)]}
  /* 録音した音を鳴らす。まだ用意できていなければ null */
  sample(inst,m,at,dur,v,to,ex,only){
    const L=SND.zones(inst,m,v,only);if(!L||!L.length||!L.every(([f,z])=>f.buf[z.s]))return null;const cx=this.cx,drum=INST[inst].snd==="drum",b=ex&&ex.b,out=[];
    for(const[f,z]of L){const B=f.buf[z.s],[,,sr,ls,le]=f.s[z.s],s=cx.createBufferSource(),g=cx.createGain(),r=drum?2**(-z.r/12)*2**(m/12):2**((m-z.r)*(z.sc||100)/1200),A=f.g*10**(z.db/20)*sndVol(v);let n=s;s.buffer=B;
      if(b){s.playbackRate.setValueAtTime(r*2**(b[0][1]/12),at);for(const[t,x]of b)s.playbackRate.linearRampToValueAtTime(r*2**(x/12),at+Math.max(t,1e-4))}else s.playbackRate.value=r;if(le){s.loop=true;s.loopStart=ls/sr;s.loopEnd=le/sr}
      /* ローパス：弱い音ほど暗くする。立ち上がりだけ明るくなる楽器もある */
      const hz=z.f==null?2e4:8.1758*2**((z.f-(z.fv||0)*(1-v))/1200),dark=ex&&ex.x?900:SND_DARK[inst]?440*2**((m-69)/12)*SND_DARK[inst]*(.6+v*.7):2e4,F=Math.min(hz,dark);if(F<18e3||z.fe&&z.fe<0){const q=cx.createBiquadFilter(),top=x=>clamp(x,40,2e4);q.type="lowpass";q.Q.value=Math.min(z.q||0,12);q.frequency.setValueAtTime(top(F),at);if(z.fe&&F===hz){const a=clamp(z.fa,.002,Math.max(.002,dur*.5)),pk=top(F*2**(z.fe/1200));q.frequency.exponentialRampToValueAtTime(pk,at+a);if(z.fu<.99)q.frequency.setTargetAtTime(top(F*2**(z.fe*z.fu/1200)),at+a,Math.max(z.fd/4,.01))}s.connect(q);n=q}
      n.connect(g).connect(to);
      const a=clamp(z.a*(z.av?2**(z.av*(1-v)/1200):1),.0015,Math.max(.0015,Math.min(.25,dur*.5))),p=g.gain,T=le?Infinity:B.duration/r,off=at+dur,hold=at+a+(z.h>.002?z.h:0);p.setValueAtTime(0,at);p.linearRampToValueAtTime(A,at+a);
      let end;if(drum){end=at+T;if(m===42||m===44||m===46){/* ハイハットは、次に叩くと前の音が止まる */if(this.hat&&this.hat.cx===cx&&this.hat.at<at)this.hat.p.setTargetAtTime(0,at,.012);this.hat={cx,p,at}}}
      else{if(z.u<.995&&hold<off)p.setTargetAtTime(A*z.u,hold,Math.max(z.d/11.5,.004));const k=ex&&ex.x?.012:clamp(z.e/11.5,.018,1.2);if(z.cut&&at+T-1.5<off)p.setTargetAtTime(0,at+T-1.5,.3);else p.setTargetAtTime(0,off,k);end=Math.min(at+T,off+k*8)}
      s.start(at);s.stop(end+.01);out.push([end,s])}
    out.sort((x,y)=>y[0]-x[0]);const x=out[0][1];x.also=out.slice(1).map(o=>o[1]);return x}
  /* k は計算で作るときの音色、inst は楽器。ex = { b: 高さの動き [[秒, 半音], …], x: 鳴らさない音（弦を触れるだけ） } */
  voice(k,m,at,dur,v,to,ex,inst){
    const real=inst&&this.sample(inst,m,at,dur,v,to,ex);if(real)return real;
    const cx=this.cx,g=cx.createGain(),b=ex&&ex.b;g.connect(to);
    /* 半音の数 → 値、の折れ線。はじめの値を置いてから、あいだをまっすぐ動かす */const glide=(p,fn)=>{p.setValueAtTime(fn(b[0][1]),at);for(const[t,s]of b)p.linearRampToValueAtTime(fn(s),at+Math.max(t,1e-4))};
    if(k==="drum"){const key="drum"+m;if(!this.bufs.has(key)){const d=drumWave(m,cx.sampleRate),b=cx.createBuffer(1,d.length,cx.sampleRate);b.copyToChannel(d,0);this.bufs.set(key,b)}const s=cx.createBufferSource();s.buffer=this.bufs.get(key);g.gain.value=.8*(.12+v*v*.95);s.connect(g);s.start(at);return s}
    if(PLUCKED[k]){const[B,r]=this.buf(k,m),s=cx.createBufferSource(),ring=["bell","mallet","timp","harp"].includes(k),f=cx.createBiquadFilter();s.buffer=B;s.playbackRate.value=r;if(b)glide(s.playbackRate,x=>r*2**(x/12));f.type="lowpass";f.frequency.value=ex&&ex.x?Math.min(900,300+v*900):Math.min(18000,1200+v*v*11000);const a=.42*(.15+v*v*.95);g.gain.setValueAtTime(a,at);let end=at+B.duration/r;if(!ring){g.gain.setValueAtTime(a,at+dur);g.gain.setTargetAtTime(0,at+dur,ex&&ex.x?.012:.07);end=Math.min(end,at+dur+.5)}s.connect(f).connect(g);s.start(at);s.stop(end);return s}
    const[,atk,rel,cut,vib,amp]=SUSTAIN[k]||SUSTAIN.flute,o=cx.createOscillator(),f=cx.createBiquadFilter(),hz=440*2**((m-69)/12);o.setPeriodicWave(this.wave(SUSTAIN[k]?k:"flute"));o.frequency.value=hz;if(b)glide(o.frequency,x=>hz*2**(x/12));f.type="lowpass";f.frequency.value=Math.min(16000,hz*cut*(.45+v*.8)+300);
    const a=amp*(.18+v*v*.95),up=Math.min(atk,dur*.4);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(a,at+up);g.gain.setTargetAtTime(a*.82,at+up,.25);g.gain.setTargetAtTime(0,at+dur,rel/3);o.connect(f).connect(g);
    let q=null;if(vib&&dur>.35){q=cx.createGain();q.gain.setValueAtTime(0,at);q.gain.linearRampToValueAtTime(vib,at+Math.min(.6,dur));this.vib.connect(q);q.connect(o.detune);o.onended=()=>{try{this.vib.disconnect(q)}catch(e){}}}
    o.start(at);o.stop(at+dur+rel*2.2);return o}
  click(at,strong,to){const cx=this.cx,o=cx.createOscillator(),g=cx.createGain();o.type="triangle";o.frequency.value=strong?1760:1175;g.gain.setValueAtTime(strong?.5:.32,at);g.gain.exponentialRampToValueAtTime(.001,at+.05);o.connect(g).connect(to);o.start(at);o.stop(at+.06);return o}
  /* 入力した音を短く鳴らす */
  preview(ms,inst,v=.66){try{this.init()}catch(e){return}const L=ms.slice(0,8),go=()=>{const at=this.cx.currentTime+.005;for(const m of L)this.voice(INST[inst].snd,m,at,.45,v,this.out,null,inst)},n=this.pv=(this.pv||0)+1;
    /* 録音は届いているが、まだ鳴らせる形になっていなければ、用意してから鳴らす（ふつうは 1/50 秒ほど） */if(SND.zones(inst,L[0],v)&&!L.every(m=>SND.has(inst,m,v)))SND.decode(L.map(m=>[inst,m,v])).then(()=>{if(n===this.pv)go()},go);else{this.warm([inst]);go()}}
  /* 楽器の録音を読み始める */
  warm(insts){if(typeof fetch!=="undefined")for(const n of new Set(insts.flatMap(sndFiles)))SND.load(n).catch(()=>{})}
  /* 曲で使う音 */
  uses(P,S,shift=0){const M=new Map();for(const n of P.notes){const i=S.parts[n.pi].inst,m=INST[i].snd==="drum"?n.m:clamp(n.m+shift,0,127);M.set(i+"/"+m+"/"+Math.round(n.v*127),[i,m,n.v])}return[...M.values()]}
  ready(P,S){return this.uses(P,S,this.shift).every(([i,m,v])=>SND.has(i,m,v)||SND.zones(i,m,v)&&!SND.zones(i,m,v).length)}
  /* 曲の録音を読んで、鳴らせる形にする。all なら、すべての強さの段がそろうまで待つ。戻り値：全部の楽器がそろったか */
  async prepare(P,S,{all=false,shift=this.shift}={}){const L=this.uses(P,S,shift),I=uniq(L.map(x=>x[0]));if(typeof fetch==="undefined")return false;const r=await Promise.allSettled(I.flatMap(i=>{const F=sndFiles(i);this.warm([i]);return(all?F:F.slice(0,1)).map(n=>SND.load(n))}));await SND.decode(L).catch(()=>{});SND.bad=r.some(x=>x.status!=="fulfilled");return!SND.bad}
  /* パートの音の通り道。左右は、真ん中なら何も通さない（これまでと同じ音になる）。振るときは、合わせた大きさが変わらないようにする */
  lane(p,gain,to){const cx=this.cx,g=cx.createGain(),v=clamp(+p.pan||0,-1,1);g.gain.value=gain;if(!v||!cx.createStereoPanner){g.connect(to);return g}const s=cx.createStereoPanner(),k=cx.createGain();s.pan.value=v;k.gain.value=Math.SQRT2;g.connect(k).connect(s).connect(to);g.pan=s.pan;return g}
  setMix(parts){const solo=parts.some(p=>p.solo);this.mix=parts.map(p=>p.mute||solo&&!p.solo?0:clamp(p.vol,0,1)*1.15);if(this.on)this.gains.forEach((g,i)=>{g.gain.setTargetAtTime(this.mix[i]||0,this.cx.currentTime,.02);if(g.pan&&parts[i])g.pan.setTargetAtTime(clamp(+parts[i].pan||0,-1,1),this.cx.currentTime,.02)})}
  /* P = perform() の結果。from・to は展開後の位置。loop なら [a, b) をくり返す。count は予備拍の小節の数 */
  play(P,S,{from=0,loop=null,count=this.count}={}){
    count=+count;this.stop(true);const cx=this.init();this.P=P;this.S=S;this.setMix(S.parts);this.bus=cx.createGain();this.bus.connect(this.out);this.gains=S.parts.map((p,i)=>this.lane(p,this.mix[i],this.bus));
    const a=loop?loop[0]:0,b=loop?loop[1]:P.ticks;if(from<a||from>=b)from=a;this.lp=!!loop;this.A=tickToSec(P,a);this.B=tickToSec(P,b);const s0=tickToSec(P,from);
    this.ev=P.notes.map(n=>({s:tickToSec(P,n.t),n})).filter(e=>e.s<this.B-1e-6);const beats=[];for(const r of P.bars){const c=isCompound(r.ts)&&r.ts.d>=8?WHOLE/r.ts.d*3:WHOLE/r.ts.d;for(let t=0;t<r.cap-1;t+=c)beats.push({s:tickToSec(P,r.t+t),c:t===0&&r.num>0?2:1})}
    this.ev.push(...beats.filter(e=>e.s<this.B-1e-6));this.ev.sort((x,y)=>x.s-y.s);
    let t0=cx.currentTime+.09;this.live=new Set();this.runs=[];
    if(count){const r=barAt(P,from),c=isCompound(r.ts)&&r.ts.d>=8?WHOLE/r.ts.d*3:WHOLE/r.ts.d,spt=segFind(P.segs,"tick",from).spt/this.rate,n=Math.round(WHOLE*r.ts.n/r.ts.d/c);for(let i=0;i<n*count;i++)this.live.add(this.click(t0+i*c*spt,i%n===0,this.bus));t0+=n*count*c*spt}
    this.begin(t0,s0);this.on=true;this.pump();this.timer=setInterval(()=>this.pump(),30)}
  begin(t0,s0){this.runs.push({t0,s0});if(this.runs.length>4)this.runs.shift();let i=0;while(i<this.ev.length&&this.ev[i].s<s0-1e-4)i++;this.i=i}
  pump(){
    const cx=this.cx,now=cx.currentTime,lim=now+(document.hidden?1.6:.22);
    for(let guard=0;guard<50;guard++){const r=this.runs[this.runs.length-1];while(this.i<this.ev.length){const e=this.ev[this.i],at=r.t0+(e.s-r.s0)/this.rate;if(at>lim)return this.check(now);this.i++;if(at<now-.05)continue;
          let x;if(e.c){if(!this.metro)continue;x=this.click(Math.max(at,now),e.c===2,this.bus)}else{const n=e.n,d=(tickToSec(this.P,noteEnd(n))-e.s)/this.rate;const snd=INST[this.S.parts[n.pi].inst].snd,m=snd==="drum"?n.m:clamp(n.m+this.shift,0,127);x=this.voice(snd,m,Math.max(at,now),Math.max(.03,d),n.v,this.gains[n.pi],voiceEx(this.P,n,e.s,this.rate),this.S.parts[n.pi].inst)}
          this.live.add(x);x.addEventListener("ended",()=>this.live.delete(x))}
      const end=r.t0+(this.B-r.s0)/this.rate;if(!this.lp||this.B-this.A<.05){this.endAt=end;return this.check(now)}if(end>lim)return;this.begin(end,this.A)}}
  check(now){if(!this.lp&&this.i>=this.ev.length&&now>this.endAt+.25){this.stop();this.onEnd()}}
  /* 今の位置（展開後） */
  pos(){if(!this.on)return null;const t=this.cx.currentTime-(this.cx.outputLatency||0);let r=this.runs[0];for(const q of this.runs)if(q.t0<=t)r=q;return clamp(secToTick(this.P,clamp(r.s0+Math.max(0,t-r.t0)*this.rate,this.lp?this.A:0,this.B)),0,this.P.ticks)}
  stop(){if(!this.on)return;this.on=false;clearInterval(this.timer);const b=this.bus,n=this.cx.currentTime;b.gain.setTargetAtTime(0,n,.02);const L=this.live;setTimeout(()=>{L.forEach(x=>{for(const q of[x,...(x.also||[])])try{q.stop()}catch(e){}});b.disconnect()},150)}
}
/* 高さの動きなどを、秒で表して voice に渡す形にする */
function voiceEx(P,n,s,rate=1){return n.b||n.x?{x:n.x,b:n.b&&n.b.map(([t,v])=>[(tickToSec(P,n.t+t)-s)/rate,v])}:undefined}
/* 曲の頭から終わりまでを、待たずに音にする。P = perform() の結果。ミュート・ソロ・音量・左右は再生と同じ（移調して再生は入れない）。
   戻り値：波形の並び [左, 右]（mono なら [1 本]）。大きすぎるときは割れないように、左右とも同じだけ下げる */
async function renderSong(S,P,{sr=48000,tail=1.2,tick=()=>{},signal,mono=false}={}){
  await new Player().prepare(P,S,{all:true,shift:0});if(signal&&signal.aborted)throw new Error("stop");
  const ch=mono?1:2,len=Math.ceil((P.secs+tail)*sr),cx=new OfflineAudioContext(ch,len,sr),pl=new Player();pl.wire(cx);pl.setMix(S.parts);const bus=S.parts.map((p,i)=>pl.lane(p,pl.mix[i],pl.out));
  const ev=P.notes.map(n=>({n,s:tickToSec(P,n.t),e:tickToSec(P,noteEnd(n))})).sort((a,b)=>a.s-b.s);let i=0;const put=to=>{for(;i<ev.length&&ev[i].s<to;i++){const{n,s,e}=ev[i];if(pl.mix[n.pi]>0)pl.voice(INST[S.parts[n.pi].inst].snd,n.m,s,Math.max(.03,e-s),n.v,bus[n.pi],voiceEx(P,n,s),S.parts[n.pi].inst)}};
  /* 長い曲でも重くならないように、4 秒ごとに止めて次の音を足す */
  const step=4;if(cx.suspend){put(step*2);for(let t=step;t<len/sr-.05;t+=step)cx.suspend(t).then(()=>{if(signal&&signal.aborted)return;put(t+step*2);tick(t*sr/len);cx.resume()})}else put(Infinity);
  const buf=await Promise.race([cx.startRendering(),new Promise((_,ng)=>signal&&signal.addEventListener("abort",()=>ng(new Error("stop")),{once:true}))]),D=Array.from({length:ch},(_,i)=>buf.getChannelData(i));let m=0;for(const d of D)for(const v of d)m=Math.max(m,Math.abs(v));if(m>.97)for(const d of D)for(let j=0;j<d.length;j++)d[j]*=.97/m;return D;
}
/* MP3。D は波形の並び。変換のライブラリは使うときだけ取りに行き、Worker で動かす */
const LAME={url:"https://cdn.jsdelivr.net/npm/@breezystack/lamejs@1.2.7/dist/lamejs.iife.js",hash:"sha256-C+IC7BYqowQtXFxOYoitMmz/jOxzEsKJSgqRrS+a7aE="};let lame=null;
async function encodeMp3(D,sr,kbps,{tick=()=>{},signal}={}){
  if(!lame){const r=await fetch(LAME.url,{integrity:LAME.hash});if(!r.ok)throw new Error("lame");lame=await r.text()}
  const code=lame+`;onmessage=e=>{const{D,sr,k}=e.data,L=D[0].length,E=new lamejs.Mp3Encoder(D.length,sr,k),N=1152*40;for(let i=0;i<L;i+=N){const n=Math.min(N,L-i),O=D.map(d=>{const o=new Int16Array(n);for(let j=0;j<n;j++)o[j]=Math.max(-32768,Math.min(32767,Math.round(d[i+j]*32767)));return o}),m=E.encodeBuffer(...O);if(m.length)postMessage({d:new Uint8Array(m)});postMessage({p:Math.min(1,(i+N)/L)})}const m=E.flush();if(m.length)postMessage({d:new Uint8Array(m)});postMessage({end:1})}`,url=URL.createObjectURL(new Blob([code],{type:"text/javascript"})),w=new Worker(url),out=[];
  try{return await new Promise((ok,ng)=>{signal&&signal.addEventListener("abort",()=>ng(new Error("stop")),{once:true});w.onerror=e=>ng(new Error(e.message));w.onmessage=({data:m})=>{if(m.d)out.push(m.d);else if(m.p)tick(m.p);else ok(new Blob(out,{type:"audio/mpeg"}))};w.postMessage({D,sr,k:kbps})})}finally{w.terminate();URL.revokeObjectURL(url)}}
/* 波形の並び → WAV（16 ビット） */
function wavOf(D,sr=48000){const c=D.length,L=D[0].length,size=L*2*c,b=new DataView(new ArrayBuffer(44+size)),s=(o,t)=>[...t].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));s(0,"RIFF");b.setUint32(4,36+size,true);s(8,"WAVEfmt ");b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,c,true);b.setUint32(24,sr,true);b.setUint32(28,sr*2*c,true);b.setUint16(32,2*c,true);b.setUint16(34,16,true);s(36,"data");b.setUint32(40,size,true);
  for(let k=0;k<c;k++){const d=D[k];for(let i=0;i<L;i++)b.setInt16(44+(i*c+k)*2,Math.round(clamp(d[i],-1,1)*32767),true)}return b.buffer}
