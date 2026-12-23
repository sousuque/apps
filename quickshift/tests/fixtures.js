/* ページの中で素材を作り、結果を調べる道具。文字列にして送り込む */
export function fixtures(){
  const Q=window.quickshift,root=new URL(document.documentElement.dataset.route?"../":"./",location.href).href,M=()=>import(root+"node_modules/mediabunny/dist/bundles/mediabunny.min.mjs");
  const paint=(g,w,h,t=0,alpha)=>{g.clearRect(0,0,w,h);if(!alpha){const l=g.createLinearGradient(0,0,w,h);l.addColorStop(0,"#d9b48a");l.addColorStop(1,"#5d7f8a");g.fillStyle=l;g.fillRect(0,0,w,h)}
    for(let i=0;i<40;i++){g.fillStyle=`hsl(${i*37} 60% 50% / .7)`;g.beginPath();g.arc((i*97+t*160)%w,(i*61)%h,h/12,0,7);g.fill()}};
  const canvas=(w,h,a)=>{const c=new OffscreenCanvas(w,h);paint(c.getContext("2d"),w,h,0,a);return c};
  const fx={
    async image(name,type,w=640,h=400,alpha=false){return new File([await canvas(w,h,alpha).convertToBlob({type,quality:.95})],name,{type})},
    svg:(name="絵.svg")=>new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><circle cx="60" cy="40" r="30" fill="#1f4d5c"/></svg>'],name,{type:"image/svg+xml"}),
    async gif(name="動く.gif",n=8){const{GIFEncoder,quantize,applyPalette}=await import(root+"vendor/gif.js"),g=GIFEncoder(),c=canvas(160,100),x=c.getContext("2d");for(let i=0;i<n;i++){paint(x,160,100,i/8);const d=x.getImageData(0,0,160,100).data,p=quantize(d,128);g.writeFrame(applyPalette(d,p),160,100,{palette:p,delay:100})}g.finish();return new File([g.bytes()],name,{type:"image/gif"})},
    wav(name="音.wav",sec=2,rate=44100){const n=sec*rate,b=new ArrayBuffer(44+n*4),v=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));s(0,"RIFF");v.setUint32(4,36+n*4,true);s(8,"WAVEfmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,rate,true);v.setUint32(28,rate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);s(36,"data");v.setUint32(40,n*4,true);
      for(let i=0;i<n;i++){const a=Math.sin(i/rate*440*6.283)*12000;v.setInt16(44+i*4,a,true);v.setInt16(46+i*4,a/2,true)}return new File([b],name,{type:"audio/wav"})},
    /* 映像（VP9 か H.264）と Opus の音。sec 秒 */
    async video(name="動画.webm",{w=640,h=360,sec=2,fps=30,sound=true}={}){const m=await M(),mp4=/mp4$|mov$/.test(name),T=new m.BufferTarget,o=new m.Output({format:mp4?new m.Mp4OutputFormat():new m.WebMOutputFormat(),target:T}),c=canvas(w,h),x=c.getContext("2d"),
      vc=mp4&&await m.canEncodeVideo("avc",{width:w,height:h})?"avc":"vp9",v=new m.CanvasSource(c,{codec:vc,quality:new m.Quality({bitrate:3e6})});o.addVideoTrack(v,{frameRate:fps});let a;
      if(sound){a=fx.tone(m,sec);o.addAudioTrack(a.src)}await o.start();await Promise.all([(async()=>{for(let i=0;i<sec*fps;i++){paint(x,w,h,i/fps);await v.add(i/fps,1/fps)}v.close()})(),a&&a.go()]);await o.finalize();return new File([T.buffer],name,{type:mp4?"video/mp4":"video/webm"})},
    tone(m,sec){const src=new m.AudioBufferSource({codec:"opus",quality:new m.Quality({bitrate:96000})});return{src,async go(){const b=new AudioBuffer({length:48000*sec,sampleRate:48000,numberOfChannels:2});for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=Math.sin(i/48000*440*6.283)*.4}await src.add(b);src.close()}}},
    set(kind,patch){Q.commit(()=>{Q.S.settings={...Q.S.settings,[kind]:{...Q.S.settings[kind],...patch}}})},
    async convert(){await Q.run(Q.S.items);return Q.S.items.map(i=>({name:i.name,st:Q.status(i),err:i.error&&i.error.msg+" / "+String(i.error.detail).slice(0,300),size:Q.resultOf(i)&&Q.resultOf(i).blob.size}))},
    head:async(i=0,n=16)=>[...new Uint8Array(await Q.resultOf(Q.S.items[i]).blob.slice(0,n).arrayBuffer())],
    async dims(i=0){const b=await createImageBitmap(Q.resultOf(Q.S.items[i]).blob);return[b.width,b.height]},
    async media(i=0,blob){const m=await M(),I=new m.Input({source:new m.BlobSource(blob||Q.resultOf(Q.S.items[i]).blob),formats:m.ALL_FORMATS}),v=await I.getPrimaryVideoTrack(),a=await I.getPrimaryAudioTrack(),r={dur:await I.computeDuration()};if(v)Object.assign(r,{v:await v.getCodec(),w:await v.getDisplayWidth(),h:await v.getDisplayHeight(),fps:(await v.computePacketStats()).averagePacketRate});if(a)Object.assign(r,{a:await a.getCodec(),rate:await a.getSampleRate(),ch:await a.getNumberOfChannels()});return r},
    clear(){Q.commit(()=>{Q.S.items=[]})}
  };
  return fx;
}
