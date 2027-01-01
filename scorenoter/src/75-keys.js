/* =========================================================
   キーの割り当て（画面に依存しない）
   Flat.io 式と Sibelius 式。両方に同じ操作があるものは COMMON にまとめる。
   値は "キー キー …"（先頭を画面に出す）。Num は テンキー。
   ========================================================= */
const COMMON={
  slur:"S",repeat:"R",play:"Space",esc:"Escape",del:"Delete",backDel:"Backspace",
  prev:"Left",next:"Right",prevBar:"Ctrl+Left",nextBar:"Ctrl+Right",extPrev:"Shift+Left",extNext:"Shift+Right",extUp:"Shift+Up",extDown:"Shift+Down",headUp:"Alt+Up",headDown:"Alt+Down",
  diaUp:"Up",diaDown:"Down",octUp:"Ctrl+Up",octDown:"Ctrl+Down",semiUp:"Shift+PageUp",semiDown:"Shift+PageDown",
  undo:"Ctrl+Z",redo:"Ctrl+Y Ctrl+Shift+Z",copy:"Ctrl+C",cut:"Ctrl+X",paste:"Ctrl+V",delBars:"Ctrl+Backspace",
  ly:"Ctrl+L",ch:"Ctrl+K",tx:"Ctrl+E",open:"Ctrl+O",save:"Ctrl+S",print:"Ctrl+P",export:"Ctrl+Shift+S",zoomIn:"Ctrl+= Ctrl++ Ctrl+;",zoomOut:"Ctrl+-"
};
const KEYMAPS={
  flat:{...COMMON,editMode:"I",
    dur1:"1",dur2:"2",dur4:"3",dur8:"4",dur16:"5",dur32:"6",dur64:"7",rest:"8",grace:"9",durUp:"Alt+Shift+Right",durDown:"Alt+Shift+Left",dot:".",tie:",",
    sharp:"=",flat:"-",natural:"0",sharpLast:"Shift+=",flatLast:"Shift+-",naturalLast:"Shift+0",respell:"J",
    tu2:"Shift+2",tu3:"Shift+3",tu4:"Shift+4",tu5:"Shift+5",tu6:"Shift+6",tu7:"Shift+7",tu9:"Shift+9",
    up2:"Alt+2",up3:"Alt+3",up4:"Alt+4",up5:"Alt+5",up6:"Alt+6",up7:"Alt+7",up8:"Alt+8",dn2:"Alt+Shift+2",dn3:"Alt+Shift+3",dn4:"Alt+Shift+4",dn5:"Alt+Shift+5",dn6:"Alt+Shift+6",dn7:"Alt+Shift+7",dn8:"Alt+Shift+8",
    voiceT:"V",voice1:"Shift+V",flip:"K",staffUp:"Ctrl+Shift+Up",staffDown:"Ctrl+Shift+Down",first:"Home",last:"End",goBar:"Ctrl+G",selPart:"Ctrl+A",selAll:"Ctrl+Shift+A",
    cresc:"Shift+, <",dim:"Shift+. >","art:trill":"Shift+T",modeNote:"Ctrl+2",modeArt:"Ctrl+3",modeOrn:"Ctrl+4",modeDyn:"Ctrl+5",
    addBar:"Ctrl+Shift+Enter",brkLine:"Ctrl+Enter",rs:"[",re:"]",resume:"Shift+Space",playStart:"Ctrl+Space",loop:"L",zoom100:"Ctrl+0",fit:"Ctrl+1",full:"Ctrl+Shift+F",panels:"Ctrl+\\",help:"Alt+/ ?",
    pedal:"P",ottava:"Ctrl+Shift+8",ottavb:"Ctrl+Shift+9",rn:"Ctrl+Shift+K",fb:"Ctrl+B",record:"Shift+R"},
  sibelius:{...COMMON,input:"N",
    dur1:"Num6",dur2:"Num5",dur4:"Num4",dur8:"Num3",dur16:"Num2",dur32:"Num1",rest:"Num0",dot:"Num.",tie:"NumEnter",natural:"Num7",sharp:"Num8",flat:"Num9","art:accent":"Num/","art:stacc":"Num*","art:tenuto":"Num-",respell:"Enter",brkLine:"Enter",brkPage:"Ctrl+Enter",
    tu2:"Ctrl+2",tu3:"Ctrl+3",tu4:"Ctrl+4",tu5:"Ctrl+5",tu6:"Ctrl+6",tu7:"Ctrl+7",tu9:"Ctrl+9",
    up2:"2",up3:"3",up4:"4",up5:"5",up6:"6",up7:"7",up8:"8",up9:"9",dn2:"Shift+2",dn3:"Shift+3",dn4:"Shift+4",dn5:"Shift+5",dn6:"Shift+6",dn7:"Shift+7",dn8:"Shift+8",dn9:"Shift+9",
    voice0:"Alt+1",voice1:"Alt+2",voice2:"Alt+3",voice3:"Alt+4",crossDown:"Ctrl+Shift+2",crossUp:"Ctrl+Shift+3",headX:"Alt+Shift+1",headDia:"Alt+Shift+2",resetPos:"Ctrl+Shift+P",hideEmpty:"Ctrl+Alt+Shift+H",record:"Ctrl+Shift+F",recordSet:"Ctrl+Shift+O",modeNote:"F7",modeMore:"F8",modeTrem:"F9",flip:"X",staffUp:"Ctrl+Alt+Up",staffDown:"Ctrl+Alt+Down",extPrevBar:"Ctrl+Shift+Left",extNextBar:"Ctrl+Shift+Right",goBar:"Ctrl+Alt+G",selAll:"Ctrl+A",
    cresc:"H",dim:"Shift+H",clef:"Q",key:"K",ts:"T",lines:"L",symbols:"Z",reh:"Ctrl+R",tempo:"Ctrl+Alt+T",addPart:"I",transpose:"Shift+T",
    endBar:"Ctrl+B",addBar:"Ctrl+Shift+B",addBars:"Alt+B",playFrom:"P",replay:"Ctrl+Space",playStart:"Ctrl+[",mixer:"M",partView:"W",scrollView:"Shift+P",zoom100:"Ctrl+1",fit:"Ctrl+0",full:"Ctrl+U",panels:"Ctrl+Alt+X Ctrl+\\",help:"F1 ?"}
};
/* Flat.io 式で、数字キーの役割を切り替えたとき（Ctrl+3〜5） */
const KEYMODES={
  modeArt:["art:stacc","art:stiss","art:tenuto","portato","art:marcato","art:accent","art:fermata","art:upbow","art:downbow"],
  modeOrn:["art:trill","art:mordent","art:prall","art:turn","art:iturn","trem","gliss"],
  modeDyn:["ppp","pp","p","mp","mf","f","ff","fff","sfz"].map(d=>"dyn:"+d)
};
/* Sibelius 式で、テンキーの役割を切り替えたとき（F8・F9。F7 で元に戻る） */
const PADMODES={modeMore:{Num4:"dur64",Num2:"dot2","Num*":"grace","Num/":"graceLong"},modeTrem:{Num1:"trem1",Num2:"trem2",Num3:"trem3",Num4:"trem4",NumEnter:"tremPair"}};
/* TAB だけの段にいるとき。数字はフレット、上下は弦。Flat.io 式では、音価は Shift を付ける（どちらも公式の一覧のとおり） */
const TABKEYS={flat:{Up:"strUp",Down:"strDown","Ctrl+Up":"moveStrUp","Ctrl+Down":"moveStrDown",...Object.fromEntries([1,2,4,8,16,32,64].map((d,i)=>["Shift+"+(i+1),"dur"+d]))},sibelius:{Up:"strUp",Down:"strDown","Ctrl+Up":"moveStrUp","Ctrl+Down":"moveStrDown"}};
const KEYSETS=[["flat","Flat.io 式"],["sibelius","Sibelius 式"]];
const keyList=(set,cmd)=>(KEYMAPS[set][cmd]||"").split(" ").filter(Boolean);
const KEYIDX={};for(const s in KEYMAPS){const m=KEYIDX[s]=new Map();for(const c in KEYMAPS[s])for(const k of keyList(s,c))if(!m.has(k))m.set(k,c)}
/* 押したキーの書き方の候補（先のものを優先）。数字は段の位置、記号は印字された文字で見る（日本語配列でも使えるように） */
const KEYNAME={ArrowUp:"Up",ArrowDown:"Down",ArrowLeft:"Left",ArrowRight:"Right"," ":"Space"},UNSHIFT={"_":"-","+":"=","~":"=","<":",",">":".","?":"/"};
function keyCands(e){
  const code=e.code||"",pre=s=>(e.ctrlKey||e.metaKey?"Ctrl+":"")+(e.altKey?"Alt+":"")+(s?"Shift+":""),sh=!!e.shiftKey;let k=e.key==="¥"?"\\":e.key;
  if(code.startsWith("Numpad")){const n=k==="Enter"||/^[\d+\-*/]$/.test(k)?k:k==="."||k===","?".":null;if(n)return[pre(sh)+"Num"+n,pre(sh)+n]}
  const d=/^Digit(\d)$/.exec(code);if(d)return[pre(sh)+d[1]];
  if(/^[a-z]$/i.test(k))return[pre(sh)+k.toUpperCase()];if(e.altKey&&/^Key[A-Z]$/.test(code))return[pre(sh)+code[3]];
  if(k.length>1||k===" ")return[pre(sh)+(KEYNAME[k]||k)];
  const out=[pre(false)+k];if(sh&&UNSHIFT[k])out.push(pre(true)+UNSHIFT[k]);if(k==="^")out.push(pre(false)+"=");return out;
}
/* 押したキー → 操作の名前。音名は "note:C"、和音に足すのは "chord:C"、フレットは "fret:3"。tab は、TAB だけの段にいるか */
function keyCmd(e,set,mode,tab){
  for(const c of keyCands(e)){if(tab){if(/^\d$/.test(c)&&(set==="flat"?mode==="modeNote":!/^Numpad/.test(e.code||"")))return"fret:"+c;const x=TABKEYS[set][c];if(x)return x}
    if(set==="sibelius"&&PADMODES[mode]&&/^Num/.test(c))return PADMODES[mode][c]||null;
    const n=/^(Shift\+)?([A-G])$/.exec(c);if(n)return(n[1]?"chord:":"note:")+n[2];
    if(set==="flat"&&KEYMODES[mode]&&/^[1-9]$/.test(c))return KEYMODES[mode][c-1]||null;const x=KEYIDX[set].get(c);if(x)return x}
  return null;
}
/* 画面に出す書き方。複数なら、同じ修飾キーと続き番号をまとめる */
const keyShow=k=>k.replace(/Num(?=.)/,"テンキー ").replace(/Left$/,"←").replace(/Right$/,"→").replace(/Up$/,m=>/PageUp$/.test(k)?m:"↑").replace(/Down$/,m=>/PageDown$/.test(k)?m:"↓").replace("Escape","Esc").replace(/([,.])$/,(m,c)=>c+(c===","?"（カンマ）":"（ピリオド）"));
function keyJoin(L){
  L=L.map(keyShow);if(L.length<2)return L[0]||"";const P=/^((?:Ctrl\+|Alt\+|Shift\+|テンキー )*)([\s\S]+)$/,q=L.map(k=>P.exec(k)),same=q.every(m=>m[1]===q[0][1]);if(!same)return L.join(" ・ ");
  const t=q.map(m=>m[2]),run=t.length>3&&t.every((x,i)=>/^\d$/.test(x)&&(!i||+x===+t[i-1]+1));return q[0][1]+(run?t[0]+"〜"+t[t.length-1]:t.join("・"));
}
/* 操作に付いたキー（先頭の 1 つ）。Flat.io 式の切り替え先にあるものは「Ctrl+3 → 1」 */
function keyFor(set,cmd){const k=keyList(set,cmd)[0];if(k)return keyShow(k);if(set==="flat")for(const m in KEYMODES){const i=KEYMODES[m].indexOf(cmd);if(i>=0)return keyShow(keyList(set,m)[0])+" → "+(i+1)}else for(const m in PADMODES)for(const k in PADMODES[m])if(PADMODES[m][k]===cmd)return keyShow(keyList(set,m)[0])+" → "+keyShow(k);return""}
/* 一覧。[見出し, [[説明, 操作の並び か 文字], …]]。その割り当てにない操作の行は出さない */
const KEYROWS=[["入力",[["入力の入り切り",["input"]],["編集モード（メロディ・和音・挿入）",["editMode"]],["音を置く ／ 和音に足す","A〜G ／ Shift+A〜G"],["音価（全・2 分・4 分・8 分・16 分・32 分）",["dur1","dur2","dur4","dur8","dur16","dur32"]],["64 分音符",["@dur64"]],["音価を長く・短く",["durUp","durDown"]],["付点",["dot"]],["休符",["rest"]],["次の音の ♯・♭・♮（選択中は変える）",["sharp","flat","natural"]],["直前の音の ♯・♭・♮",["sharpLast","flatLast","naturalLast"]],["タイ",["tie"]],["連符（2〜7・9）",["tu2","tu3","tu4","tu5","tu6","tu7","tu9"]],["上に音程を足す（2 度から）",["up2","up3","up4","up5","up6","up7","up8","up9"]],["下に音程を足す（2 度から）",["dn2","dn3","dn4","dn5","dn6","dn7","dn8","dn9"]],["声部 1〜4",["voice0","voice1","voice2","voice3"],"voice0"],["声部の切り替え ／ 声部 2",["voiceT","voice1"],"voiceT"],["TAB だけの段：フレット ／ 弦を選ぶ","0〜9 ／ ↑・↓"],["TAB だけの段：隣の弦へ移す","Ctrl+↑ ／ Ctrl+↓"],["MIDI キーボードで録音",["record"]],["録音の設定",["recordSet"]]]],
["編集",[["調に沿って上げる・下げる",["diaUp","diaDown"]],["1 オクターブ上げる・下げる",["octUp","octDown"]],["半音上げる・下げる",["semiUp","semiDown"]],["異名同音に替える",["respell"]],["移調",["transpose"]],["棒の向きを逆にする",["flip"]],["段をまたぐ：下の段へ・上の段へ",["crossDown","crossUp"]],["位置の手直しを戻す",["resetPos"]],["前後の音へ",["prev","next"]],["前後の小節へ",["prevBar","nextBar"]],["パートの最初・最後へ",["first","last"]],["小節番号へ移る",["goBar"]],["上下の段へ",["staffUp","staffDown"]],["和音の中の音を選ぶ",["headUp","headDown"]],["選択を前後に広げる",["extPrev","extNext"]],["選択を小節ごとに広げる",["extPrevBar","extNextBar"]],["選択を上下の段に広げる",["extUp","extDown"]],["今のパートを選択",["selPart"]],["すべてを選択",["selAll"]],["取り消し・やり直し",["undo","redo"]],["切り取り・コピー・貼り付け",["cut","copy","paste"]],["選んだ範囲を後ろにくり返す",["repeat"]],["選んだものを削除",["del","backDel"]]]],
["記号",[["スラー",["slur"]],["クレッシェンド・デクレッシェンド",["cresc","dim"]],["数字キーの役割：音価・奏法・装飾・強弱",["modeNote","modeArt","modeOrn","modeDyn"],"modeArt"],["テンキーの役割：音価・音価と前打音・トレモロ",["modeNote","modeMore","modeTrem"],"modeTrem"],["トリル",["art:trill"]],["転回ターン",["@art:iturn"]],["トレモロ",["@trem"]],["トレモロの線 1〜4 本",["@trem1"]],["2 つの音符のトレモロ",["@tremPair"]],["グリッサンド",["@gliss"]],["符頭：×・ひし形",["headX","headDia"]],["アクセント・スタッカート・テヌート",["art:accent","art:stacc","art:tenuto"]],["歌詞・コードネーム・文字",["ly","ch","tx"]],["和音記号（ローマ数字）・数字付き低音",["rn","fb"]],["音部記号・調号・拍子",["clef","key","ts"]],["前打音",["grace"]],["8va・8vb",["ottava","ottavb"]],["ペダル",["pedal"]],["線・記号のパレット",["lines","symbols"]],["練習番号",["reh"]],["速度のことば",["tempo"]]]],
["小節とパート",[["小節を後ろに足す",["addBar"]],["小節を末尾に足す",["endBar"]],["小節をまとめて足す",["addBars"]],["小節を削除",["delBars"]],["反復の開始・終了",["rs","re"]],["改行（小節を選んで）",["brkLine"]],["改ページ（小節を選んで）",["brkPage"]],["パートを追加",["addPart"]],["総譜とパート譜の切り替え",["partView"]],["パートと音量",["mixer"]]]],
["再生と表示",[["再生・停止",["play"]],["選んだ所から再生",["playFrom"]],["止めた所から再生",["resume"]],["もう一度再生",["replay"]],["先頭へ",["playStart"]],["くり返し再生",["loop"]],["拡大・縮小",["zoomIn","zoomOut"]],["100%",["zoom100"]],["幅に合わせる",["fit"]],["横に流す",["scrollView"]],["休みの段を隠す",["hideEmpty"]],["全画面",["full"]],["パネルを隠す",["panels"]],["やめる・閉じる",["esc"]],["ショートカット一覧",["help"]]]],
["ファイル",[["開く・保存",["open","save"]],["書き出し",["export"]],["印刷",["print"]]]]];
const keyRows=set=>KEYROWS.map(([h,L])=>[h,L.map(([a,c,need])=>{if(typeof c==="string")return[a,c];/* @ の付いたものは、数字キーやテンキーの役割を切り替えたあとのキーも出す */if(c[0][0]==="@"){const k=keyFor(set,c[0].slice(1));return k?[a,k]:null}const q=c.map(x=>keyList(set,x)[0]);return(need?KEYMAPS[set][need]:q[0])?[a,keyJoin(q.filter(Boolean))]:null}).filter(Boolean)]);
