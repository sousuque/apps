/* 文字の組と、文字ごとの決まり（仕様書の 3・4 章）。60 より前のファイルは DOM を使わない */
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i),cpsOf=s=>[...s].map(c=>c.codePointAt(0)),chr=cp=>String.fromCodePoint(cp);
const SYM='、。・ー〜…「」『』（）【】？！：；／＆％＋−×÷＝￥々※○→←';
const JINMEI_OLD=cpsOf(JINMEI2).filter((_,i)=>i%2===0),JINMEI_NOW=cpsOf(JINMEI2).filter((_,i)=>i%2); // 異体字と、そのもとの常用漢字
/* no は、記入用紙の番号のはじめ（20-sheet.js）。印刷した用紙が読めなくなるので、組の順番・no・字の並びは変えない。
   組は後ろに足し、no は前の組から 16 以上あける。kanji が真の組の字は、組を入れなくても 1 字ずつ足せる */
const GROUPS=[
  {id:'latin',no:0,name:'英数字',en:'Latin',cps:span(0x21,0x7e)},
  {id:'hira',no:1,name:'ひらがな',en:'Hiragana',cps:span(0x3041,0x3093)},
  {id:'kata',no:2,name:'カタカナ',en:'Katakana',cps:span(0x30a1,0x30f6)},
  {id:'sym',no:3,name:'日本語の記号',en:'Symbols',cps:cpsOf(SYM)},
  {id:'joyo',no:16,name:'常用漢字',en:'Joyo Kanji',cps:cpsOf(JOYO),kanji:true},
  {id:'jinmei',no:32,name:'人名用漢字',en:'Jinmeiyo Kanji',cps:[...cpsOf(JINMEI1),...JINMEI_OLD],kanji:true},
];
const KANJI=new Set(GROUPS.filter(g=>g.kanji).map(g=>g.id));
const GROUP_OF=new Map(GROUPS.flatMap(g=>g.cps.map(c=>[c,g.id])));
/* Windows と Mac で入力される文字コードが違うもの。1 つの形を両方に入れる */
const ALIAS=new Map([[0x301c,0xff5e],[0x2212,0xff0d]]);
/* 常用漢字表の「𠮟塡剝頰」と、変換でよく出る「叱填剥頬」。左の形を、右の字にも入れる。右の字は自分で足して書くこともでき、そのときは書いた形を使う */
const TWIN=new Map([[0x20b9f,0x53f1],[0x5861,0x586b],[0x525d,0x5265],[0x9830,0x982c]]);
/* 形を借りる字 → 元の字 */
const MAIN=new Map([...ALIAS,...TWIN].map(([a,b])=>[b,a]));
/* 1 つの形を入れる文字コード。has(c) は、c が自分の形でフォントに入るか */
const codesOf=(cp,has)=>{const a=ALIAS.get(cp)??TWIN.get(cp);return a&&!has(a)?[cp,a]:[cp]};
const MAX_CHARS=4000;
const hex=cp=>cp.toString(16).toUpperCase().padStart(4,'0'),cpOf=k=>parseInt(k,16);
/* 字幅を形に合わせる字（英数字など）。ほかは全角 */
const isProp=cp=>cp<0x590&&cp!==0xd7&&cp!==0xf7;
/* 書く枠。英数字は g や y の下が収まるように、下に 250 取る */
const cellOf=cp=>isProp(cp)?{x0:0,y0:-250,x1:1000,y1:750}:{x0:0,y0:-120,x1:1000,y1:880};
const EM={asc:880,desc:-120,cap:700,xh:480,low:-220,top:1000,bottom:-300};

/* 見分けにくい字に添える名前 */
const HINT=new Map(Object.entries({'0':'数字','O':'大文字','o':'小文字','1':'数字','l':'小文字エル','I':'大文字アイ','|':'縦棒','\\':'逆斜線','-':'ハイフン','_':'下線','ー':'長音','−':'マイナス',"'":'引用符','"':'二重引用符','`':'逆引用符',',':'コンマ','.':'ピリオド','、':'読点','。':'句点','・':'中黒','へ':'ひらがな','べ':'ひらがな','ぺ':'ひらがな','ヘ':'カタカナ','ベ':'カタカナ','ペ':'カタカナ','〜':'波線','○':'まる','〇':'漢数字のゼロ','゛':'濁点','゜':'半濁点'}).map(([c,n])=>[c.codePointAt(0),n]));
for(const c of cpsOf('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ'))HINT.set(c,'小さい');
/* 人名用漢字には、常用漢字とほとんど同じ形の異体字がある。どの字の異体かを添える */
JINMEI_OLD.forEach((c,i)=>HINT.set(c,chr(JINMEI_NOW[i])+'の異体'));for(const[c,b]of[[0xfa46,'渚'],[0xfa16,'猪'],[0xfa4a,'琢'],[0xfa4f,'祐'],[0xfa53,'禎']])HINT.set(c,b+'の異体');TWIN.forEach((b,a)=>HINT.set(b,chr(a)+'の異体'));

/* 文章から、範囲に足せる字だけを拾う。空白・制御文字・結合文字・異体字セレクタ・絵文字は拾わない */
const canAdd=cp=>!/[\p{C}\p{Z}\p{M}\p{Emoji_Presentation}]/u.test(chr(cp))&&![...ALIAS.values()].includes(cp);
/* 1 字ずつ足せる字か。かな・英数字・記号は、組から外したものを戻す形で足す */
const isLoose=cp=>!GROUP_OF.has(cp)||KANJI.has(GROUP_OF.get(cp));
/* 足した字。入れてある組の字は、組のほうに出す */
const addedOf=set=>set.add.filter(c=>!set.groups.includes(GROUP_OF.get(c))).sort((a,b)=>a-b);
/* 範囲の字を、組ごとに返す。範囲 set は中身を書き換えないので、答えを覚えておける */
const RANGE=new WeakMap();
function rangeInfo(set){
  let r=RANGE.get(set);if(r)return r;const off=new Set(set.off),add=addedOf(set),L=GROUPS.filter(g=>set.groups.includes(g.id)).map(g=>({...g,cps:off.size?g.cps.filter(c=>!off.has(c)):g.cps}));
  if(add.length)L.push({id:'add',name:'足した字',en:'Added',cps:add});const list=L.filter(g=>g.cps.length),all=list.flatMap(g=>g.cps);RANGE.set(set,r={list,all,has:new Set(all)});return r;
}
const rangeOf=set=>rangeInfo(set).list,charsOf=set=>rangeInfo(set).all,inRange=(set,cp)=>rangeInfo(set).has.has(cp);

/* カーニングがブラウザで効く組か。文章は文字種ごとに区切られるので、種類の違う字の間では効かない */
const KINDS=[/\p{scx=Hira}|\p{scx=Kana}/u,/\p{scx=Hani}/u,/\p{scx=Latn}/u,/\p{scx=Grek}/u,/\p{scx=Cyrl}/u],FREE=/\p{scx=Zyyy}|\p{scx=Zinh}/u;
const kindsOf=cp=>{const c=chr(cp);return FREE.test(c)?null:KINDS.map(r=>r.test(c))};
function kernWorks(a,b){const x=kindsOf(a),y=kindsOf(b);return!x||!y||x.some((v,i)=>v&&y[i])}
