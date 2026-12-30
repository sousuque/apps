/* 文字の組と、文字ごとの決まり（仕様書の 3・4 章）。60 より前のファイルは DOM を使わない */
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i),cpsOf=s=>[...s].map(c=>c.codePointAt(0)),chr=cp=>String.fromCodePoint(cp);
const SYM='、。・ー〜…「」『』（）【】？！：；／＆％＋−×÷＝￥々※○→←';
const GROUPS=[
  {id:'latin',name:'英数字',en:'Latin',cps:span(0x21,0x7e)},
  {id:'hira',name:'ひらがな',en:'Hiragana',cps:span(0x3041,0x3093)},
  {id:'kata',name:'カタカナ',en:'Katakana',cps:span(0x30a1,0x30f6)},
  {id:'sym',name:'日本語の記号',en:'Symbols',cps:cpsOf(SYM)},
];
const GROUP_OF=new Map(GROUPS.flatMap(g=>g.cps.map(c=>[c,g.id])));
/* Windows と Mac で入力される文字コードが違うもの。1 つの形を両方に入れる */
const ALIAS=new Map([[0x301c,0xff5e],[0x2212,0xff0d]]);
const MAX_CHARS=2000;
const hex=cp=>cp.toString(16).toUpperCase().padStart(4,'0'),cpOf=k=>parseInt(k,16);
/* 字幅を形に合わせる字（英数字など）。ほかは全角 */
const isProp=cp=>cp<0x590&&cp!==0xd7&&cp!==0xf7;
/* 書く枠。英数字は g や y の下が収まるように、下に 250 取る */
const cellOf=cp=>isProp(cp)?{x0:0,y0:-250,x1:1000,y1:750}:{x0:0,y0:-120,x1:1000,y1:880};
const EM={asc:880,desc:-120,cap:700,xh:480,low:-220,top:1000,bottom:-300};

/* 見分けにくい字に添える名前 */
const HINT=new Map(Object.entries({'0':'数字','O':'大文字','o':'小文字','1':'数字','l':'小文字エル','I':'大文字アイ','|':'縦棒','\\':'逆斜線','-':'ハイフン','_':'下線','ー':'長音','−':'マイナス',"'":'引用符','"':'二重引用符','`':'逆引用符',',':'コンマ','.':'ピリオド','、':'読点','。':'句点','・':'中黒','へ':'ひらがな','べ':'ひらがな','ぺ':'ひらがな','ヘ':'カタカナ','ベ':'カタカナ','ペ':'カタカナ','〜':'波線','○':'まる','〇':'漢数字のゼロ','゛':'濁点','゜':'半濁点'}).map(([c,n])=>[c.codePointAt(0),n]));
for(const c of cpsOf('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ'))HINT.set(c,'小さい');

/* 文章から、範囲に足せる字だけを拾う。空白・制御文字・結合文字・異体字セレクタ・絵文字は拾わない */
const canAdd=cp=>!/[\p{C}\p{Z}\p{M}\p{Emoji_Presentation}]/u.test(chr(cp))&&![...ALIAS.values()].includes(cp);
/* 範囲の字を、組ごとに返す */
function rangeOf(set){const off=new Set(set.off);
  const L=GROUPS.filter(g=>set.groups.includes(g.id)).map(g=>({...g,cps:g.cps.filter(c=>!off.has(c))}));
  if(set.add.length)L.push({id:'add',name:'足した字',en:'Added',cps:[...set.add].sort((a,b)=>a-b)});
  return L.filter(g=>g.cps.length)}
const charsOf=set=>rangeOf(set).flatMap(g=>g.cps);

/* カーニングがブラウザで効く組か。文章は文字種ごとに区切られるので、種類の違う字の間では効かない */
const KINDS=[/\p{scx=Hira}|\p{scx=Kana}/u,/\p{scx=Hani}/u,/\p{scx=Latn}/u,/\p{scx=Grek}/u,/\p{scx=Cyrl}/u],FREE=/\p{scx=Zyyy}|\p{scx=Zinh}/u;
const kindsOf=cp=>{const c=chr(cp);return FREE.test(c)?null:KINDS.map(r=>r.test(c))};
function kernWorks(a,b){const x=kindsOf(a),y=kindsOf(b);return!x||!y||x.some((v,i)=>v&&y[i])}
