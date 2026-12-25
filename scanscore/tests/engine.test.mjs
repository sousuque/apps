// 計算の部分のテスト（ブラウザなし）： node scanscore/tests/engine.test.mjs
import fs from 'node:fs';import vm from 'node:vm';import zlib from 'node:zlib';
const src=fs.readdirSync(new URL('../src/',import.meta.url)).filter(f=>/^[1-5]\d-.*\.js$/.test(f)).sort().map(f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8')).join('\n');
const E=vm.runInContext(src+';({solveBar,solveAll,solveOne,resolve,toMusicXML,toMIDI,toMXL,TQ,baseDur,evDur,keyFrom,timeFrom,mapRows,playOrder,capOf,findStaves,preparePage,rectify,runNet,initNet,decode,groupStaves,restsFor,posOf})',vm.createContext({console,WebAssembly,TextEncoder,TextDecoder,Blob,Response,CompressionStream,atob,btoa}));
let ok=0,ng=0;const is=(n,v,i)=>{if(v)ok++;else{ng++;console.log('  NG',n,i===undefined?'':JSON.stringify(i))}},eq=(n,a,b)=>is(n,JSON.stringify(a)===JSON.stringify(b),{got:a,want:b});
let id=0;const ev=(x,d,o={})=>({id:'q'+(++id),row:0,x,k:'n',d,dots:0,h:[{p:o.p??4,a:null,t:0}],sd:0,bm:0,g:0,...o}),rest=(x,d,o={})=>({...ev(x,d,o),k:'r',h:[]}),on=L=>L.map(e=>e.on/E.TQ),C44=E.TQ*4,S=10;
/* 拍の決め方 */
{const L=[ev(10,4),ev(40,8,{bm:1}),ev(60,8,{bm:1}),ev(80,2)],r=E.solveBar(L,C44,S);eq('1 つの声部',on(L),[0,1,1.5,2]);eq('問題なし',r.why,[]);}
{const L=[ev(10,2,{sd:-1,p:0,dots:1}),ev(10,4,{sd:1,p:6}),ev(40,4,{sd:1,p:7}),ev(70,4,{sd:1,p:8})],r=E.solveBar(L,E.TQ*3,S);eq('2 つの声部の始まり',on(L),[0,0,1,2]);eq('上の声部が 0',L.map(e=>e.v),[1,0,0,0]);eq('2 声でも問題なし',r.why,[]);}
{const L=[ev(10,8,{bm:1}),ev(30,8,{bm:1}),ev(50,8,{bm:1}),ev(70,4),ev(100,2)],r=E.solveBar(L,C44,S,[{row:0,x:30,k:'tup3',p:.9}]);eq('3 連符',on(L).map(v=>+v.toFixed(3)),[0,.333,.667,1,2]);is('3:2 の印',L[0].tu&&L[0].tu[0]===3&&!L[3].tu);eq('数字があれば問題なし',r.why,[]);}
{const L=[ev(10,8,{bm:1}),ev(30,8,{bm:1}),ev(50,8,{bm:1}),ev(70,4),ev(100,2)],r=E.solveBar(L,C44,S,[],{trip:1});is('数字のない 3 連符は推し量って知らせる',L[1].tu&&r.why.includes('tup'),r);}
{const L=[ev(10,4),ev(60,8),ev(80,2)],r=E.solveBar(L,C44,S);eq('抜けた付点を補う',on(L),[0,1.5,2]);is('知らせる',r.why.includes('dur'),r.why);}
{const L=[rest(50,1)],r=E.solveBar(L,E.TQ*3,S);is('全休符 1 つは 1 小節の休み',L[0].mr===1&&!r.why.length);}
{const L=[ev(10,4)],r=E.solveBar(L,E.TQ*3,S,[],{first:true});eq('弱起は長さのまま',[r.len/E.TQ,r.why],[1,[]]);}
{const L=[ev(10,4,{row:0}),ev(10,2,{row:1}),ev(40,4,{row:0}),ev(70,2,{row:0}),ev(70,2,{row:1})];E.solveBar(L,C44,S);eq('段をまたいで縦をそろえる',on(L),[0,0,1,2,2]);}
{const L=[ev(10,4,{vd:-1}),ev(40,4,{vd:-1}),ev(10,2,{vd:1,p:8}),ev(70,2,{vd:1,p:8}),ev(70,2,{vd:-1})];E.solveBar(L,C44,S);eq('声部の指定を守る',L.map(e=>e.v),[1,1,0,0,1]);}
{const L=Array.from({length:48},(_,i)=>ev(10+i*14,32,{bm:1+(i>>3),row:i%2}));const t=Date.now();E.solveBar(L,C44*2,S);is('長い小節も 3 秒以内',Date.now()-t<3000,Date.now()-t);}
/* 調号と拍子 */
{const f=(k,L)=>L.map((p,i)=>({k,x:20+i*8,pos:p+(k==='flat'?1.05:0),p:.9}));eq('♯3 つ',E.keyFrom(f('sharp',[8,5,9]),'G').k,3);eq('♭2 つ（ヘ音記号）',E.keyFrom(f('flat',[2,5]),'F').k,-2);eq('なし',E.keyFrom([],'G').k,0);eq('♯1 つ（アルト）',E.keyFrom(f('sharp',[7]),'C3').k,1);}
{const t=(k,x,pos)=>({k,x,pos,p:.9});const r=E.timeFrom([t('t1',50,6),t('t2',57,6),t('t8',54,2)],40,90);eq('12/8',[r.n,r.d],[12,8]);const c=E.timeFrom([t('cut',50,4)],40,90);eq('2/2',[c.n,c.d,c.sym],[2,2,'cut']);is('指番号は拍子にしない',!E.timeFrom([t('t3',50,12)],40,90));}
eq('隠れた段の割り当て',E.mapRows(2,['G','F'],3,['G','G','F']),[1,2]);
/* 書き出し */
const f0=y=>({f:{xs:[0,500],ys:[y,y],ss:[10,10],s:10,x0:0,x1:500},clef:'G',key:1});
const mkDoc=()=>{const b=f0(200);b.clef='F';return{v:1,title:'題 <A&B>',composer:'',tempo:90,rows:2,parts:[{name:'ピアノ',rows:[0,1],prog:0}],slurs:[],sys:[{pg:0,x0:0,x1:500,s:10,rows:[f0(100),b]}],ms:[
  {sys:0,x0:0,x1:200,bl:'S',br:'',ts:{n:4,d:4},key:null,clefs:[],tup:[],ev:[ev(10,4,{p:1}),ev(40,4,{p:5,h:[{p:5,a:'sharp',t:0},{p:7,a:null,t:0}]}),ev(70,2,{p:5,h:[{p:5,a:null,t:1}]}),ev(10,1,{row:1,p:4}),ev(35,8,{g:1,p:4})]},
  {sys:0,x0:200,x1:500,bl:'',br:'E',ts:null,key:null,clefs:[{row:1,x:300,c:'G'}],tup:[{row:0,x:260,k:'tup3',p:.9}],ev:[ev(220,4,{p:5}),ev(240,8,{bm:1}),ev(260,8,{bm:1}),ev(280,8,{bm:1}),ev(320,2),rest(230,2,{row:1}),ev(320,2,{row:1,p:2})]}]}};
{const D=mkDoc();E.solveAll(D);const N=E.resolve(D);eq('調号の♯（ファ♯）',N.find(n=>n.m===0&&n.on===0&&n.row===0).midi,66);const c=N.filter(n=>n.m===0&&n.on===E.TQ);eq('臨時記号',c.map(n=>n.midi),[73,76]);const t=N.find(n=>n.m===0&&n.on===2*E.TQ);eq('臨時記号は小節の中で続き、タイで次の小節へ渡る',[t.midi,t.dur/E.TQ],[73,3]);eq('途中の音部記号',N.filter(n=>n.row===1).map(n=>n.midi),[50,67]);
  const x=E.toMusicXML(D);is('特殊文字を置き換える',x.includes('題 &lt;A&amp;B&gt;'));/* タグの対応 */const st=[];let bad=0;for(const m of x.matchAll(/<(\/?)([a-z][\w-]*)([^>]*?)(\/?)>/g)){if(m[1]){if(st.pop()!==m[2])bad++}else if(!m[4])st.push(m[2])}is('XML の対応',!bad&&!st.length,{bad,st});
  const dv=+/<divisions>(\d+)/.exec(x)[1];x.split('<measure ').slice(1).forEach((s,i)=>{let p=0,mx=0;for(const m of s.matchAll(/<(note|backup|forward)>([\s\S]*?)<\/\1>/g)){const d=+(/<duration>(\d+)/.exec(m[2])||[0,0])[1];if(m[1]==='backup')p-=d;else if(!/<chord\/>|<grace/.test(m[2]))p+=d;mx=Math.max(mx,p)}eq(`小節 ${i+1} の長さ`,[p,mx],[dv*4,dv*4])});
  is('くり返し',x.includes('<repeat direction="forward"/>')&&x.includes('<repeat direction="backward"/>'));is('連符',(x.match(/<actual-notes>3</g)||[]).length===3&&x.includes('<tuplet type="stop"/>'));is('タイ',x.includes('<tie type="start"/>')&&x.includes('<tie type="stop"/>'));is('前打音',x.includes('<grace'));is('けた',/<beam number="1">begin/.test(x)&&/<beam number="1">end/.test(x));
  const a=E.toMIDI(D,false),b=E.toMIDI(D,true);eq('MIDI の頭',[...a.slice(0,4)],[0x4d,0x54,0x68,0x64]);is('くり返しを展開すると長い',b.length>a.length);let p=14;const v=Buffer.from(a);for(let k=v.readUInt16BE(10);k--;){eq('トラックの頭',v.toString('latin1',p,p+4),'MTrk');p+=8+v.readUInt32BE(p+4)}eq('長さが合う',p,a.length);
  const z=Buffer.from(await E.toMXL(D));eq('はじめは mimetype（圧縮なし）',[z.readUInt32LE(0),z.toString('latin1',30,38),z.readUInt16LE(8)],[0x04034b50,'mimetype',0]);let o=0,got={};while(z.readUInt32LE(o)===0x04034b50){const m=z.readUInt16LE(o+8),n=z.readUInt32LE(o+18),l=z.readUInt16LE(o+26),name=z.toString('utf8',o+30,o+30+l),d=z.subarray(o+30+l,o+30+l+n);got[name]=m?zlib.inflateRawSync(d):d;is('CRC '+name,zlib.crc32(got[name])===z.readUInt32LE(o+14));o+=30+l+n}is('中身は MusicXML',got['score.musicxml'].toString().startsWith('<?xml')&&got['META-INF/container.xml'].toString().includes('score.musicxml'));}
eq('くり返しの順',E.playOrder({ms:[{},{bl:'S'},{br:'E'},{}]},true),[0,1,2,1,2,3]);
eq('1 番・2 番かっこ',E.playOrder({ms:[{},{vol:1,br:'E'},{vol:2},{},{br:'E'},{}]},true),[0,1,0,2,3,4,3,4,5]);
{const D=mkDoc();D.ms[1].vol=1;E.solveAll(D);const x=E.toMusicXML(D);is('かっこを書く',/<ending number="1" type="start">1\.<\/ending>/.test(x)&&/<ending number="1" type="stop"\/><repeat/.test(x),x.match(/<barline.*/g));}
eq('休符に分ける',E.restsFor(E.TQ*2.5).out.map(r=>r[0]),[2,8]);
/* 画像 */
{const W=900,H=400,g=new Uint8Array(W*H).fill(240);const ln=(y0,x0,x1)=>{for(let x=x0;x<x1;x++){const y=Math.round(y0+Math.sin(x/250)*5+x*.02);g[y*W+x]=g[(y+1)*W+x]=20}};for(let k=0;k<5;k++)ln(80+k*13,40,860);for(let k=0;k<5;k++)ln(240+k*13,40,860);for(let k=0;k<3;k++)ln(350+k*13,40,500);const p=E.preparePage(g,W,H);eq('傾いて曲がった五線が 2 つ',p.staves.length,2);is('間隔',Math.abs(p.s-13)<.5,p.s);const r=E.rectify(p,p.staves[0]);let on=0,n=0;for(let x=60;x<r.W-60;x+=7)for(let k=0;k<5;k++){n++;let v=0;for(let d=-1;d<2;d++)v=Math.max(v,r.img[(64+k*8+d)*r.W+x]);if(v>.4)on++}is('まっすぐな帯になる',on/n>.97,on/n);const q=E.decode(E.runNet(r.img,r.W),r.W);is('線だけなら、音符は出ない',!q.syms.some(s=>s.g===0&&s.p>.5),q.syms.slice(0,3));eq('白い紙',E.preparePage(new Uint8Array(W*H).fill(255),W,H).staves.length,0);eq('小さな画像でも止まらない',E.preparePage(new Uint8Array(30*20).fill(200),30,20).staves.length,0);}
console.log(`計算：${ok} 件が通り、${ng} 件が違いました`);process.exit(ng?1:0);
