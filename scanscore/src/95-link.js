/* ---------- ほかのアプリとの受け渡し（../../applink.js。決まりはリポジトリ直下の CLAUDE.md） ---------- */
const Link=window.AppLink?.ok?window.AppLink:null,LINKS=[['scorenoter','ScoreNoter'],['melodix','Melodix']];
/* 送る前に、そのままでは渡らないものを知らせる */
function linkNote(to,o={}){const w=A.doc.ms.filter(m=>m.warn&&!m.okd).length,L=w?[`要確認の小節が ${w} つ残っています。先に直しておくと、送った先での手直しが減ります。`]:[];if(to!=='melodix')return['音符・連符・声部・スラー・くり返し・奏法を、楽譜の形のまま渡します。',...L];
  const s=toSong(A.doc,{repeat:o.repeat!==false}),I=s.info;return['音の高さと長さを渡します。アクセントは音の強さに、スタッカートは長さにします。スラーなどの記号と、途中の調号は渡りません。',...(I.was?[`Melodix の拍子は選べる種類が決まっているため、${s.sig.join('/')} にします。`]:[]),...(I.sig?['拍の合わない小節か、Melodix で表せない拍子があるため、途中から小節の区切りがずれます。']:[]),...L]}
Link?.init({app:'scanscore',slot:'#eExport',toast,tr:s=>s.replaceAll('素材','楽譜'),
  current:()=>A.doc?{doc:A.id,name:A.name}:null,score:()=>true,note:linkNote,
  check(){if(busyOn)return'読み取りが終わってから操作してください';stopPlay();return A.doc&&resolve(A.doc).length?'':'先に楽譜を読み取ってください'},
  save:()=>save(),
  async open(it){if(A.doc&&A.id===it.doc)return true;if(busyOn)return false;if(A.doc)await home();return openWork(it.doc,true)},
  options:(last,to)=>to==='melodix'&&playOrder(A.doc,true).length!==A.doc.ms.length?[{k:'repeat',label:'くり返し記号',v:last.repeat??true,list:[[true,'くり返して渡す'],[false,'1 回だけ']]}]:[],
  /* ScoreNoter には、書き方まで残る MusicXML も付ける。score は、どのパートかの印と、MusicXML を受け取れない版のため */
  render(q,job){job.tick(.5);const m=q.to==='melodix',score=toSong(A.doc,{repeat:m&&q.opts.repeat!==false,name:A.name});if(!score.parts.some(p=>p.notes.length))throw Link.fail('音符がありません');return{score,...(m?{}:{xml:toMusicXML(A.doc)})}}});
