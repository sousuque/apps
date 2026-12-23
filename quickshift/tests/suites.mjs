const near=(a,b,e)=>Math.abs(a-b)<=e,until=(p,f,...a)=>p.waitForFunction(f,{timeout:20000,polling:60},...a);
export const SUITES={
  async 画像の書き出し({page,ok,open,ext}){
    await open();await page.evaluate(async()=>quickshift.add([await fx.image("写真.png","image/png")]));
    const magic={webp:[82,73,70,70],jpeg:[255,216,255],png:[137,80,78,71],avif:[null,null,null,null,102,116,121,112],gif:[71,73,70,56],bmp:[66,77],tiff:[73,73,42,0]};
    for(const f in magic){const r=await page.evaluate(async f=>{fx.set("image",{format:f});const[x]=await fx.convert();return{x,h:x.st==="done"&&await fx.head(),d:x.st==="done"&&f!=="tiff"?await fx.dims():[640,400]}},f);
      ok(r.x.st==="done"&&magic[f].every((b,i)=>b===null||b===r.h[i])&&r.d[0]===640&&r.d[1]===400,`${f} ${r.x.size} バイト`,r)}
    /* TIFF は自分で書いたものを読み直して、画素まで確かめる */
    const px=await page.evaluate(async()=>{const b=quickshift.resultOf(quickshift.S.items[0]).blob,U=(await import("./vendor/tiff.js")).default,buf=await b.arrayBuffer(),i=U.decode(buf);U.decodeImage(buf,i[0],i);const a=U.toRGBA8(i[0]),s=await createImageBitmap(quickshift.S.items[0].file),c=new OffscreenCanvas(640,400).getContext("2d");c.drawImage(s,0,0);const d=c.getImageData(0,0,640,400).data;let m=0;for(let k=0;k<d.length;k++)m=Math.max(m,Math.abs(a[k]-d[k]));return m});ok(px===0,"TIFF の画素が元と同じ",px);
    ok(!ext.some(u=>!/fonts\.(googleapis|gstatic)\.com/.test(u)),"外への通信は書体だけ",ext);
  },
  async 画像の読み込みと大きさ({page,ok,open}){
    await open();
    const r=await page.evaluate(async()=>{await quickshift.add([await fx.image("a.png","image/png",1200,800),await fx.image("透明.png","image/png",300,200,true),fx.svg()]);fx.set("image",{format:"tiff"});await fx.convert();
      const t=new File([quickshift.resultOf(quickshift.S.items[0]).blob],"t.tiff");fx.set("image",{format:"bmp"});await fx.convert();const b=new File([quickshift.resultOf(quickshift.S.items[0]).blob],"b.bmp");fx.clear();await quickshift.add([t,b,fx.svg()]);
      const out={};fx.set("image",{format:"png",size:"scale",scale:50});out.a=await fx.convert();out.d=[await fx.dims(0),await fx.dims(1),await fx.dims(2)];
      fx.set("image",{size:"long",long:600});await fx.convert();out.long=[await fx.dims(0),await fx.dims(2)];fx.set("image",{size:"box",w:500,h:500,fit:"cover"});await fx.convert();out.cover=await fx.dims(0);fx.set("image",{fit:"contain"});await fx.convert();out.contain=await fx.dims(0);fx.set("image",{fit:"fill"});await fx.convert();out.fill=await fx.dims(0);fx.set("image",{h:null,w:300});await fx.convert();out.auto=await fx.dims(0);return out});
    const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);ok(r.a.every(x=>x.st==="done"),"TIFF・BMP・SVG を読める",r.a);ok(eq(r.d,[[600,400],[600,400],[60,40]]),"割合 50%",r.d);ok(eq(r.long,[[600,400],[600,400]]),"長辺 600（SVG は拡大する）",r.long);ok(eq(r.cover,[500,500]),"埋める",r.cover);ok(eq(r.contain,[500,333]),"収める",r.contain);ok(eq(r.fill,[500,500]),"引き伸ばす",r.fill);ok(eq(r.auto,[300,200]),"幅だけ",r.auto);
    const bg=await page.evaluate(async()=>{fx.clear();await quickshift.add([await fx.image("透明.png","image/png",300,200,true)]);const o=[];for(const c of["#ffffff","#000000"]){fx.set("image",{format:"jpeg",size:"keep",bg:c});await fx.convert();const b=await createImageBitmap(quickshift.resultOf(quickshift.S.items[0]).blob),g=new OffscreenCanvas(300,200).getContext("2d");g.drawImage(b,0,0);const d=g.getImageData(0,0,300,200).data;let n=0;for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-(c==="#ffffff"?255:0))<4&&Math.abs(d[i+1]-(c==="#ffffff"?255:0))<4)n++;o.push(n)}return o});ok(bg.every(n=>n>3000),"透明なところを白と黒で塗る",bg);
  },
  async 動画({page,ok,open}){
    await open();await page.evaluate(async()=>quickshift.add([await fx.video("動画.webm")]));
    const go=(s)=>page.evaluate(async s=>{fx.set("video",s);const[x]=await fx.convert();return{x,m:x.st==="done"?await fx.media():null}},s);
    for(const f of["mp4","webm","mov","mkv"]){const r=await go({format:f,res:0,fps:0,mute:false,quality:"std"});ok(r.m&&r.m.w===640&&r.m.h===360&&near(r.m.dur,2,.15)&&!!r.m.a,`${f} ${r.m&&r.m.v}/${r.m&&r.m.a}`,r)}
    let r=await go({format:"mp4",res:240,fps:15,mute:true});ok(r.m&&r.m.h===240&&near(r.m.fps,15,1)&&!r.m.a,"240p・15 fps・ミュート",r);
    r=await go({format:"mkv",res:0,fps:0,mute:false,quality:"keep"});ok(r.m&&r.m.v==="vp9"&&r.m.a==="opus","再圧縮せずに入れ替え",r);
    r=await page.evaluate(async()=>{fx.set("video",{format:"gif",gif:{w:320,fps:10,colors:64,loop:true}});const[x]=await fx.convert();return{x,h:x.st==="done"&&await fx.head(0,6),d:x.st==="done"&&await fx.dims()}});ok(r.x.st==="done"&&r.h[0]===71&&r.d[0]===320&&r.d[1]===180,"GIF にする",r);
  },
  async 音声と抽出({page,ok,open}){
    await open();await page.evaluate(async()=>quickshift.add([fx.wav(),await fx.video("音つき.webm")]));
    const codec={mp3:"mp3",m4a:"aac",aac:"aac",ogg:"opus",wav:"pcm-s16",flac:"flac"};
    for(const f in codec){const r=await page.evaluate(async f=>{fx.set("audio",{format:f});fx.set("video",{format:f});const x=await fx.convert();return{x,m:x.every(y=>y.st==="done")?[await fx.media(0),await fx.media(1)]:null}},f);ok(r.m&&r.m.every(m=>m.a===codec[f]&&!m.v&&near(m.dur,2,.2)),`${f}（音声と動画から）`,r)}
    const r=await page.evaluate(async()=>{fx.set("audio",{format:"wav",ch:1,rate:22050});await fx.convert();return fx.media(0)});ok(r.ch===1&&r.rate===22050,"モノラル・22050 Hz",r);
  },
  async 動くGIF({page,ok,open}){
    await open();const r=await page.evaluate(async()=>{await quickshift.add([await fx.gif()]);const it=quickshift.S.items[0],o={kind:it.kind};const x=await fx.convert();o.x=x;o.m=x[0].st==="done"&&await fx.media();fx.set("video",{format:"gif",gif:{w:80,fps:5,colors:32,loop:true}});o.y=await fx.convert();o.d=o.y[0].st==="done"&&await fx.dims();return o});
    ok(r.kind==="video"&&r.m&&near(r.m.dur,.8,.1)&&r.m.w===160,"GIF から MP4",r);ok(r.d&&r.d[0]===80&&r.d[1]===50,"GIF を小さく",r);
    const s=await page.evaluate(async()=>{const it=quickshift.S.items[0];quickshift.commit(()=>{it.kind="image"});fx.set("image",{format:"png"});const x=await fx.convert();return{x,d:x[0].st==="done"&&await fx.dims()}});ok(s.d&&s.d[0]===160,"1 枚目だけを画像に",s);
  },
  async まとめて変換({page,ok,open}){
    await open();const r=await page.evaluate(async()=>{const f=[];for(let i=0;i<4;i++)f.push(await fx.image("同じ名前.png","image/png",800,600));f.push(await fx.image("同じ名前.jpg","image/jpeg"),new File([new Uint8Array(500).fill(7)],"壊れ.jpg"),new File([new Uint8Array(500).fill(7)],"壊れ.mp4"),new File(["a"],"書類.pdf"));await quickshift.add(f);const n=quickshift.S.items.length,x=await fx.convert();let blob;const old=URL.createObjectURL;URL.createObjectURL=b=>{blob=b;return old.call(URL,b)};await quickshift.saveOut(quickshift.S.items);
      const u=new Uint8Array(await blob.arrayBuffer()),names=[],dv=new DataView(u.buffer);for(let i=0;i<u.length-46;i++)if(dv.getUint32(i,true)===0x02014b50)names.push(new TextDecoder().decode(u.subarray(i+46,i+46+dv.getUint16(i+28,true))));return{n,x,names,t:document.querySelector("#toasts").textContent}});
    ok(r.n===7,"PDF はキューに入れない",r.n);ok(r.x.filter(x=>x.st==="done").length===5&&r.x.slice(5).every(x=>x.st==="error"),"壊れたものがあっても残りは終わる",r.x);ok(r.names.length===5&&new Set(r.names).size===5&&r.names.includes("同じ名前 (5).webp"),"ZIP の中の名前が重ならない",r.names);ok(/5 件を変換しました（2 件は失敗）/.test(r.t),"お知らせ",r.t);
  },
  async 止めると固まらない({page,ok,open}){
    await open();const r=await page.evaluate(async()=>{const f=[];for(let i=0;i<10;i++)f.push(await fx.image(i+".png","image/png",2400,1600));f.push(await fx.video("長い.webm",{w:1280,h:720,sec:3}));fx.set("image",{format:"avif"});await quickshift.add(f);let gap=0,last=performance.now(),go=true;const tick=()=>{const t=performance.now();gap=Math.max(gap,t-last);last=t;if(go)setTimeout(tick,4)};tick();const p=fx.convert();await new Promise(a=>setTimeout(a,900));quickshift.stopAll();await p;go=false;const mid=quickshift.S.items.map(quickshift.status),batch=!!quickshift.S.batch;
      fx.set("image",{format:"jpeg"});const x=await fx.convert();return{gap,mid,batch,x}});
    ok(r.gap<200,`画面が止まった長さ ${Math.round(r.gap)}ms`,r.gap);ok(!r.batch&&!r.mid.some(s=>s==="running"||s==="queued"),"止まる",r.mid);ok(r.x.every(x=>x.st==="done"),"止めたあとに、もう一度変換できる",r.x);
  },
  async 画面の操作({page,ok,open}){
    await open();ok(await page.$eval("#app",e=>e.hidden),"はじめは起動画面");
    await page.evaluate(async()=>quickshift.add([await fx.image("一枚.png","image/png",1200,800),await fx.image("二枚.png","image/png",900,900)]));
    await until(page,()=>quickshift.status(quickshift.S.items[0])==="done");ok(true,"選んだ画像は、変換を押さなくても見比べられる");
    await until(page,()=>/約/.test(document.querySelector("#q2 .to").textContent));ok(true,"ほかの画像は見込みサイズが出る");
    const txt=s=>page.$eval(s,e=>e.textContent),chip=t=>page.evaluate(t=>[...document.querySelectorAll("#set .chip")].find(c=>c.textContent===t).click(),t);
    await chip("JPEG");await until(page,()=>quickshift.S.settings.image.format==="jpeg"&&quickshift.status(quickshift.S.items[0])==="done");
    await page.focus('[data-k="q.jpeg"]');await page.keyboard.press("ArrowLeft");await page.keyboard.press("ArrowLeft");ok(await page.evaluate(()=>quickshift.S.settings.image.q.jpeg===78&&document.activeElement.dataset.k==="q.jpeg"),"矢印キーで品質が変わり、フォーカスが残る");
    await page.keyboard.down("Control");await page.keyboard.press("z");await page.keyboard.press("z");await page.keyboard.press("z");await page.keyboard.up("Control");ok(await page.evaluate(()=>quickshift.S.settings.image.format==="webp"&&quickshift.status(quickshift.S.items[0])==="done"),"取り消すと設定も変換ずみも戻る",await page.evaluate(()=>[quickshift.S.settings.image,quickshift.status(quickshift.S.items[0])]));
    await chip("選んだファイルだけ");await chip("PNG");ok(await page.evaluate(()=>{const[a,b]=quickshift.S.items;return a.own.format==="png"&&!b.own&&quickshift.S.settings.image.format==="webp"}),"このファイルだけの設定");
    await page.click("#convert");await until(page,()=>quickshift.S.items.every(i=>quickshift.status(i)==="done")&&!document.querySelector("#export").disabled&&document.querySelector("#export").classList.contains("pri"));ok(await page.$eval("#convert",e=>e.hidden),"すべて終わると主ボタンが「書き出す」になる");
    await page.click("#removeAll");ok(await page.evaluate(()=>quickshift.S.items.length===0),"すべて外す");await page.evaluate(()=>quickshift.undo());ok(await page.evaluate(()=>quickshift.S.items.length===2),"外したものを取り消しで戻す");
    await page.click("[data-menu=edit]");await page.waitForSelector(".menu .mi");ok((await txt(".menu")).includes("やり直し"),"メニューが開く");await page.keyboard.press("Escape");await page.keyboard.press("?");ok(!!await page.$("dialog[open]"),"? で一覧");await page.keyboard.press("Escape");
    ok(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem("quickshift.settings"));return s.image.format==="webp"}),"設定を端末に覚える");
  },
  async 単機能ページ({page,ok,open}){
    await open("png-to-jpg/");ok(await page.title()==="PNG を JPEG に変換 — QuickShift","題",await page.title());
    const r=await page.evaluate(async()=>{await quickshift.add([await fx.image("a.png","image/png")]);const x=await fx.convert();return{x,h:await fx.head(),kept:localStorage.getItem("quickshift.settings")}});ok(r.h[0]===255&&r.h[1]===216,"JPEG になる",r);ok(r.kept===null,"覚えている設定を変えない",r.kept);
  },
  /* 見た目を目で確かめるための画面写し。tests/out/ に置く */
  async "x-shots"({page,ok,open}){
    const wait=ms=>new Promise(a=>setTimeout(a,ms)),shot=n=>page.screenshot({path:`tests/out/${n}.png`});await open();await page.evaluate(()=>document.fonts.ready);await wait(1500);await shot("home");
    await page.evaluate(async()=>{await quickshift.add([await fx.image("冬の羽田.png","image/png",2400,1600),await fx.image("富士山の夕焼け-とても長い名前のファイル-2026-12-14.jpg","image/jpeg",1800,1200),fx.svg("図.svg"),await fx.video("夜景.webm",{sec:1}),fx.wav("風の音.wav"),new File([new Uint8Array(99)],"壊れた写真.jpg")])});
    await until(page,()=>quickshift.status(quickshift.S.items[0])==="done"&&!document.querySelector("#sum").textContent.includes("計算中"));await wait(700);await shot("edit");
    await page.evaluate(()=>{quickshift.pick(4)});await wait(1500);const v=await page.evaluate(()=>{const v=document.querySelector("#vid"),r=v.getBoundingClientRect(),c=new OffscreenCanvas(64,36).getContext("2d");c.drawImage(v,0,0,64,36);return{rs:v.readyState,w:v.videoWidth,h:v.videoHeight,t:v.currentTime,box:[r.width,r.height],px:[...c.getImageData(32,18,1,1).data],err:v.error&&v.error.message}});ok(v.rs>=2&&v.px[3]===255&&v.box[1]>100,"動画の最初のコマが出る "+JSON.stringify(v));await page.click("#play");await wait(500);ok(await page.evaluate(()=>document.querySelector("#vid").currentTime>0),"再生できる");await shot("video");await page.evaluate(()=>{quickshift.pick(1);document.querySelector("[data-theme-toggle]").click();document.querySelector("[data-theme-toggle]").click()});await until(page,()=>!document.querySelector("#pillB").hidden&&/（/.test(document.querySelector("#pillB").textContent));await page.click("[data-menu=file]");await wait(500);await shot("dark");await page.keyboard.press("Escape");
    await page.setViewport({width:900,height:800});await page.click("#panelBtn");await wait(700);await shot("w900");await page.click("#scrim",{offset:{x:20,y:20}});
    const over=()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);await page.setViewport({width:375,height:812});await wait(700);ok(await over()<=0,"375px で横にはみ出さない",await over());await shot("w375");await page.evaluate(()=>scrollTo(0,620));await wait(300);await shot("w375b");await page.evaluate(()=>{scrollTo(0,0);document.querySelector("#brand").click()});await wait(1600);ok(await over()<=0,"起動画面も 375px ではみ出さない",await over());await shot("w375home");
  },
  /* 部品（約 35MB）を CDN から読むので、名前を付けたときだけ走る */
  async "x-ffmpeg"({page,ok,open,ext}){
    await open();const r=await page.evaluate(async()=>{const src=await fx.video("元.mp4",{w:320,h:180,sec:1}),run=(file,job)=>new Promise((a,b)=>{const w=new Worker("./js/workers/ffmpeg.js",{type:"module"});w.onerror=e=>b(new Error(e.message));w.onmessage=({data:m})=>{if("ok"in m){w.terminate();a(m)}};w.postMessage({id:1,file,job})}),o={};
      const jobs={mp4:{type:"video",format:"mp4",codec:"avc",res:0,fps:0,quality:"std",abr:128},webm:{type:"video",format:"webm",codec:"vp9",res:0,fps:0,quality:"low",abr:96},mp3:{type:"audio",format:"mp3",bitrate:128,rate:0,ch:0},ogg:{type:"audio",format:"ogg",bitrate:96,rate:48000,ch:0},gif:{type:"gif",format:"gif",w:160,fps:10,colors:64,loop:true}};
      /* 1 つで数百 MB 使うので、順番に */
      for(const[k,j]of Object.entries(jobs)){const m=await run(src,j);o[k]=m.ok?{size:m.blob.size,m:k==="gif"?null:await fx.media(0,m.blob)}:{error:m.error,detail:m.detail}}return o});
    for(const k in r)ok(!r[k].error&&r[k].size>500,k+" "+JSON.stringify(r[k].m||""),r[k]);
    /* アプリの中で：ブラウザが読めない入れ物とみなして、自動で切り替わるか */
    const a=await page.evaluate(async()=>{await quickshift.add([await fx.video("古い.mp4",{w:320,h:180,sec:1})]);const it=quickshift.S.items[0];it.type="avi";it.info={external:true};const x=await fx.convert();return{x,m:x[0].st==="done"&&await fx.media()}});ok(a.m&&a.m.v==="avc"&&a.m.w===320,"読めない形式は自動で FFmpeg に切り替わる",a);
  }
};
