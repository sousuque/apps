/* 記号の表。画面・検索・X-SAMPA の変換・テストが、すべてここを見る（DOM は使わない）
   記号 1 つは { s 文字, ja 名前, en 英語の名前, xs X-SAMPA, k 種類, al ほかの呼び名 }
   k: c 子音 / v 母音 / d 補助記号 / s 超分節 / t 声調 / o その他 */

export const PLACES = [['両唇', 'bilabial'], ['唇歯', 'labiodental'], ['歯', 'dental'], ['歯茎', 'alveolar'], ['後部歯茎', 'postalveolar'], ['そり舌', 'retroflex'], ['硬口蓋', 'palatal'], ['軟口蓋', 'velar'], ['口蓋垂', 'uvular'], ['咽頭', 'pharyngeal'], ['声門', 'glottal']];
/* 1 マスは「無声 有声」。_ は記号なし、x は調音できないとされる所 */
export const MANNERS = [
  ['破裂音', 'plosive', 'p b|_ _|_ _|t d|_ _|ʈ ɖ|c ɟ|k ɡ|q ɢ|_ x|ʔ x', '閉鎖音'],
  ['鼻音', 'nasal', '_ m|_ ɱ|_ _|_ n|_ _|_ ɳ|_ ɲ|_ ŋ|_ ɴ|x x|x x'],
  ['ふるえ音', 'trill', '_ ʙ|_ _|_ _|_ r|_ _|_ _|_ _|x x|_ ʀ|_ _|x x', '顫動音 震え音'],
  ['はじき音', 'tap or flap', '_ _|_ ⱱ|_ _|_ ɾ|_ _|_ ɽ|_ _|x x|_ _|_ _|x x', '弾き音 たたき音'],
  ['摩擦音', 'fricative', 'ɸ β|f v|θ ð|s z|ʃ ʒ|ʂ ʐ|ç ʝ|x ɣ|χ ʁ|ħ ʕ|h ɦ'],
  ['側面摩擦音', 'lateral fricative', 'x x|x x|_ _|ɬ ɮ|_ _|_ _|_ _|_ _|_ _|x x|x x'],
  ['接近音', 'approximant', '_ _|_ ʋ|_ _|_ ɹ|_ _|_ ɻ|_ j|_ ɰ|_ _|_ _|x x', '半母音'],
  ['側面接近音', 'lateral approximant', 'x x|x x|_ _|_ l|_ _|_ ɭ|_ ʎ|_ ʟ|_ _|x x|x x', '側音'],
];
const XS = {
  p: 'p', b: 'b', t: 't', d: 'd', ʈ: 't`', ɖ: 'd`', c: 'c', ɟ: 'J\\', k: 'k', ɡ: 'g', q: 'q', ɢ: 'G\\', ʔ: '?', m: 'm', ɱ: 'F', n: 'n', ɳ: 'n`', ɲ: 'J', ŋ: 'N', ɴ: 'N\\', ʙ: 'B\\', r: 'r', ʀ: 'R\\', ɾ: '4', ɽ: 'r`',
  ɸ: 'p\\', β: 'B', f: 'f', v: 'v', θ: 'T', ð: 'D', s: 's', z: 'z', ʃ: 'S', ʒ: 'Z', ʂ: 's`', ʐ: 'z`', ç: 'C', ʝ: 'j\\', x: 'x', ɣ: 'G', χ: 'X', ʁ: 'R', ħ: 'X\\', ʕ: '?\\', h: 'h', ɦ: 'h\\', ɬ: 'K', ɮ: 'K\\', ʋ: 'P', ɹ: 'r\\', ɻ: 'r\\`', j: 'j', ɰ: 'M\\', l: 'l', ɭ: 'l`', ʎ: 'L', ʟ: 'L\\',
};
const X = 'x'; // 表の x（調音できない所）と、軟口蓋の x を区別する
const consonants = [];
/* 表の形のまま使う行：{ ja, en, cells: [{ off: [無声, 有声], syms: [記号か null, 記号か null] }] } */
export const TABLE = MANNERS.map(([ja, en, row, al = '']) => ({
  ja, en, cells: row.split('|').map((cell, i) => {
    const two = cell.split(' '), [pja, pen] = PLACES[i], velarFric = en === 'fricative' && pen === 'velar';
    const syms = two.map((s, voiced) => {
      if (s === '_' || s === X && !velarFric) return null;
      const o = { s, k: 'c', ja: (voiced ? '有声' : '無声') + pja + ja, en: `${voiced ? 'voiced' : 'voiceless'} ${pen} ${en}`, xs: XS[s], al: al && al.split(' ').map(a => pja + a).join(' ') };
      consonants.push(o); return o;
    });
    return { off: two.map(s => s === X && !velarFric), syms };
  }),
}));

const list = (k, rows) => rows.map(([s, ja, en, xs = '', al = '']) => ({ s, k, ja, en, xs, al }));
export const NONPULMONIC = list('c', [
  ['ʘ', '両唇吸着音', 'bilabial click', 'O\\', '舌打ち音 クリック'], ['ǀ', '歯吸着音', 'dental click', '|\\', '舌打ち音 クリック'], ['ǃ', '（後部）歯茎吸着音', '(post)alveolar click', '!\\', '舌打ち音 クリック'], ['ǂ', '硬口蓋歯茎吸着音', 'palatoalveolar click', '=\\', '舌打ち音 クリック'], ['ǁ', '歯茎側面吸着音', 'alveolar lateral click', '|\\|\\', '舌打ち音 クリック'],
  ['ɓ', '有声両唇入破音', 'voiced bilabial implosive', 'b_<', '内破音'], ['ɗ', '有声歯（茎）入破音', 'voiced dental/alveolar implosive', 'd_<', '内破音'], ['ʄ', '有声硬口蓋入破音', 'voiced palatal implosive', 'J\\_<', '内破音'], ['ɠ', '有声軟口蓋入破音', 'voiced velar implosive', 'g_<', '内破音'], ['ʛ', '有声口蓋垂入破音', 'voiced uvular implosive', 'G\\_<', '内破音'],
  ['ʼ', '放出音の印', 'ejective', '_>', '放出'],
]);
export const OTHERS = list('c', [
  ['ʍ', '無声両唇軟口蓋摩擦音', 'voiceless labial-velar fricative', 'W'], ['w', '有声両唇軟口蓋接近音', 'voiced labial-velar approximant', 'w', '半母音'], ['ɥ', '有声両唇硬口蓋接近音', 'voiced labial-palatal approximant', 'H', '半母音'],
  ['ʜ', '無声喉頭蓋摩擦音', 'voiceless epiglottal fricative', 'H\\'], ['ʢ', '有声喉頭蓋摩擦音', 'voiced epiglottal fricative', '<\\'], ['ʡ', '喉頭蓋破裂音', 'epiglottal plosive', '>\\'],
  ['ɕ', '無声歯茎硬口蓋摩擦音', 'voiceless alveolo-palatal fricative', 's\\'], ['ʑ', '有声歯茎硬口蓋摩擦音', 'voiced alveolo-palatal fricative', 'z\\'], ['ɺ', '有声歯茎側面はじき音', 'voiced alveolar lateral flap', 'l\\'], ['ɧ', 'ʃ と x の二重調音', 'simultaneous ʃ and x', 'x\\'], ['ɫ', '軟口蓋化した有声歯茎側面接近音', 'velarized alveolar lateral approximant', '5', '暗い L dark l'],
]);
export const AFFRICATES = list('c', [
  ['t͡s', '無声歯茎破擦音', 'voiceless alveolar affricate', 'ts)'], ['d͡z', '有声歯茎破擦音', 'voiced alveolar affricate', 'dz)'], ['t͡ʃ', '無声後部歯茎破擦音', 'voiceless postalveolar affricate', 'tS)'], ['d͡ʒ', '有声後部歯茎破擦音', 'voiced postalveolar affricate', 'dZ)'], ['t͡ɕ', '無声歯茎硬口蓋破擦音', 'voiceless alveolo-palatal affricate', 'ts\\)'], ['d͡ʑ', '有声歯茎硬口蓋破擦音', 'voiced alveolo-palatal affricate', 'dz\\)'], ['ʈ͡ʂ', '無声そり舌破擦音', 'voiceless retroflex affricate', 't`s`)'], ['ɖ͡ʐ', '有声そり舌破擦音', 'voiced retroflex affricate', 'd`z`)'], ['k͡p', '無声両唇軟口蓋破裂音', 'voiceless labial-velar plosive', 'kp)'], ['ɡ͡b', '有声両唇軟口蓋破裂音', 'voiced labial-velar plosive', 'gb)'],
  ['͡', '上で結ぶ線（破擦音・二重調音）', 'tie bar above', '', 'タイ 連結線'], ['͜', '下で結ぶ線（破擦音・二重調音）', 'tie bar below', '', 'タイ 連結線'],
]);

/* 母音：x は前（0）から後（1）、y は狭（0）から広（1）。IPA の図の並び */
const VH = { 狭: 'close', 準狭: 'near-close', 半狭: 'close-mid', 中央: 'mid', 半広: 'open-mid', 準広: 'near-open', 広: 'open' }, VB = { 前舌: 'front', 準前舌: 'near-front', 中舌: 'central', 準後舌: 'near-back', 後舌: 'back' };
export const VOWELS = [
  ['i', 0, '前舌', '狭', 0, 0, 'i'], ['y', 1, '前舌', '狭', 0, 0, 'y'], ['ɨ', 0, '中舌', '狭', .5, 0, '1'], ['ʉ', 1, '中舌', '狭', .5, 0, '}'], ['ɯ', 0, '後舌', '狭', 1, 0, 'M'], ['u', 1, '後舌', '狭', 1, 0, 'u'],
  ['ɪ', 0, '準前舌', '準狭', .24, 1 / 6, 'I', '広めの狭母音'], ['ʏ', 1, '準前舌', '準狭', .24, 1 / 6, 'Y', '広めの狭母音'], ['ʊ', 1, '準後舌', '準狭', .84, 1 / 6, 'U', '広めの狭母音'],
  ['e', 0, '前舌', '半狭', .143, 1 / 3, 'e'], ['ø', 1, '前舌', '半狭', .143, 1 / 3, '2'], ['ɘ', 0, '中舌', '半狭', .571, 1 / 3, '@\\'], ['ɵ', 1, '中舌', '半狭', .571, 1 / 3, '8'], ['ɤ', 0, '後舌', '半狭', 1, 1 / 3, '7'], ['o', 1, '後舌', '半狭', 1, 1 / 3, 'o'],
  ['ə', null, '中舌', '中央', .607, .5, '@', 'シュワ シュワー あいまい母音 schwa'],
  ['ɛ', 0, '前舌', '半広', .286, 2 / 3, 'E'], ['œ', 1, '前舌', '半広', .286, 2 / 3, '9'], ['ɜ', 0, '中舌', '半広', .643, 2 / 3, '3'], ['ɞ', 1, '中舌', '半広', .643, 2 / 3, '3\\'], ['ʌ', 0, '後舌', '半広', 1, 2 / 3, 'V'], ['ɔ', 1, '後舌', '半広', 1, 2 / 3, 'O'],
  ['æ', 0, '前舌', '準広', .357, 5 / 6, '{', '狭めの広母音 アッシュ'], ['ɐ', null, '中舌', '準広', .679, 5 / 6, '6', '狭めの広母音'],
  ['a', 0, '前舌', '広', .429, 1, 'a'], ['ɶ', 1, '前舌', '広', .429, 1, '&'], ['ɑ', 0, '後舌', '広', 1, 1, 'A'], ['ɒ', 1, '後舌', '広', 1, 1, 'Q'],
].map(([s, round, back, height, x, y, xs, al = '']) => ({ s, k: 'v', round, x, y, xs, al, ja: (round == null ? '' : round ? '円唇' : '非円唇') + back + height + '母音', en: `${VH[height]} ${VB[back]} ${round == null ? '' : round ? 'rounded ' : 'unrounded '}vowel` }));
export const VOWEL_EXTRA = list('v', [['ɚ', 'R音化した中舌中央母音', 'r-colored mid central vowel', '@`', 'シュワ schwa'], ['ɝ', 'R音化した非円唇中舌半広母音', 'r-colored open-mid central vowel', '3`']]);

export const DIACRITICS = list('d', [
  ['̥', '無声化', 'voiceless', '_0'], ['̊', '無声化（下に出る字の上に）', 'voiceless (above)', ''], ['̬', '有声化', 'voiced', '_v'], ['ʰ', '帯気音化', 'aspirated', '_h', '有気音'], ['̹', '強めの円唇化', 'more rounded', '_O'], ['̜', '弱めの円唇化', 'less rounded', '_c'], ['̟', '前寄り', 'advanced', '_+', '前進'], ['̠', '後寄り', 'retracted', '_-', '後退'], ['̈', '中舌寄り', 'centralized', '_"'], ['̽', '中央寄り', 'mid-centralized', '_x'],
  ['̩', '音節主音', 'syllabic', '=', '成節'], ['̯', '音節副音', 'non-syllabic', '_^', '非成節'], ['˞', 'R音化', 'rhoticity', '`', 'r音性'], ['̤', '息もれ声', 'breathy voiced', '_t'], ['̰', 'きしみ声', 'creaky voiced', '_k'], ['̼', '舌唇音', 'linguolabial', '_N'], ['ʷ', '唇音化', 'labialized', '_w', '円唇化'], ['ʲ', '硬口蓋化', 'palatalized', "'", '口蓋化'], ['ˠ', '軟口蓋化', 'velarized', '_G'], ['ˤ', '咽頭化', 'pharyngealized', '_?\\'], ['̴', '軟口蓋化または咽頭化', 'velarized or pharyngealized', '_e'],
  ['̝', '上寄り（狭め）', 'raised', '_r'], ['̞', '下寄り（広め）', 'lowered', '_o'], ['̘', '舌根前進', 'advanced tongue root', '_A', 'ATR'], ['̙', '舌根後退', 'retracted tongue root', '_q', 'RTR'], ['̪', '歯音化', 'dental', '_d'], ['̺', '舌尖音', 'apical', '_a'], ['̻', '舌端音', 'laminal', '_m'], ['̃', '鼻音化', 'nasalized', '~', '鼻母音'], ['ⁿ', '鼻腔開放', 'nasal release', '_n'], ['ˡ', '側面開放', 'lateral release', '_l'], ['̚', '内破（開放なし）', 'no audible release', '_}', '無開放'],
]);
export const SUPRA = list('s', [
  ['ˈ', '第一強勢', 'primary stress', '"', 'アクセント'], ['ˌ', '第二強勢', 'secondary stress', '%', 'アクセント'], ['ː', '長い', 'long', ':', '長音'], ['ˑ', '半長', 'half-long', ':\\'], ['̆', '超短', 'extra-short', '_X'], ['|', '小さな切れ目（脚）', 'minor (foot) group', '|'], ['‖', '大きな切れ目（イントネーション）', 'major (intonation) group', '||'], ['.', '音節の切れ目', 'syllable break', '.'], ['‿', '連結（切れ目なし）', 'linking', '-\\', 'リエゾン'],
]);
export const TONES = [
  ['平らな声調', list('t', [['̋', '超高（補助記号）', 'extra high', '_T'], ['́', '高（補助記号）', 'high', '_H'], ['̄', '中（補助記号）', 'mid', '_M'], ['̀', '低（補助記号）', 'low', '_L'], ['̏', '超低（補助記号）', 'extra low', '_B'], ['˥', '超高（声調の文字）', 'extra high tone letter'], ['˦', '高（声調の文字）', 'high tone letter'], ['˧', '中（声調の文字）', 'mid tone letter'], ['˨', '低（声調の文字）', 'low tone letter'], ['˩', '超低（声調の文字）', 'extra low tone letter']])],
  ['動く声調', list('t', [['̌', '上昇（補助記号）', 'rising', '_R'], ['̂', '下降（補助記号）', 'falling', '_F'], ['᷄', '高上昇（補助記号）', 'high rising', '_H_T'], ['᷅', '低上昇（補助記号）', 'low rising', '_B_L'], ['᷈', '昇降（補助記号）', 'rising-falling', '_R_F'], ['˩˥', '上昇（声調の文字）', 'rising tone letters'], ['˥˩', '下降（声調の文字）', 'falling tone letters'], ['˦˥', '高上昇（声調の文字）', 'high rising tone letters'], ['˩˨', '低上昇（声調の文字）', 'low rising tone letters'], ['˧˦˧', '昇降（声調の文字）', 'rising-falling tone letters']])],
  ['段の上げ下げと全体の動き', list('t', [['ꜜ', 'ダウンステップ', 'downstep', '!'], ['ꜛ', 'アップステップ', 'upstep', '^'], ['↗', '全体の上昇', 'global rise', '<R>'], ['↘', '全体の下降', 'global fall', '<F>']])],
];
export const ALL = [...consonants, ...NONPULMONIC, ...OTHERS, ...AFFRICATES, ...VOWELS, ...VOWEL_EXTRA, ...DIACRITICS, ...SUPRA, ...TONES.flatMap(t => t[1])];
export const CONSONANTS = consonants;
const BY = new Map(ALL.map(o => [o.s, o]));
/* 言語別の文字や組み合わせも含めて、分かるものは名前を返す */
export const find = s => BY.get(s) || null;
export const isMark = c => /^\p{M}/u.test(c);
/* 単独では見えない結合文字は、点線の丸に付けて見せる */
export const show = s => isMark(s) ? '◌' + s : s;
export const codes = s => [...s].map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ');

/* 名前・英語・X-SAMPA・文字・番号で探す。空白で区切った語をすべて含むもの */
const flat = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const INDEX = ALL.map(o => [o, flat(`${o.ja} ${o.en} ${o.al} ${codes(o.s)}`)]);
export function search(q) {
  const raw = q.trim(); if (!raw) return [];
  const words = flat(raw).split(/\s+/), exact = ALL.filter(o => o.s === raw || o.xs === raw || show(o.s) === raw);
  return [...new Set([...exact, ...INDEX.filter(([, t]) => words.every(w => t.includes(w))).map(x => x[0])])];
}

/* 言語別の文字。大文字は「大文字」を押したときに使う（トルコ語の i と ı は、言語ごとの決まりで変える） */
const VT = [...'aăâeêioôơuưy'], VTONE = ['', '\u0300', '\u0301', '\u0309', '\u0303', '\u0323'];
export const LANGS = [
  { id: 'de', ja: 'ドイツ語', rows: [['', 'ä ö ü ß'], ['引用符', '„ “ ‚ ‘']] },
  { id: 'fr', ja: 'フランス語', rows: [['', 'à â æ ç é è ê ë î ï ô œ ù û ü ÿ'], ['引用符', '« » ’']] },
  { id: 'es', ja: 'スペイン語', rows: [['', 'á é í ó ú ü ñ'], ['記号', '¿ ¡ ª º « »']] },
  { id: 'pl', ja: 'ポーランド語', rows: [['', 'ą ć ę ł ń ó ś ź ż'], ['引用符', '„ ”']] },
  { id: 'tr', ja: 'トルコ語', rows: [['', 'ç ğ ı i ö ş ü â î û']] },
  { id: 'vi', ja: 'ベトナム語', rows: [['文字', 'ă â đ ê ô ơ ư'], ...VT.map(v => [v, VTONE.slice(1).map(t => (v + t).normalize('NFC')).join(' ')])] },
  { id: 'zh', ja: 'ピンイン', rows: ['a', 'e', 'i', 'o', 'u', 'ü'].map(v => [v, ['\u0304', '\u0301', '\u030c', '\u0300'].map(t => (v + t).normalize('NFC')).join(' ')]).concat([['', 'ü ê']]) },
].map(l => ({ ...l, rows: l.rows.map(([t, s]) => [t, s.split(' ')]) }));
export const upper = (s, lang) => s === 'ß' ? 'ẞ' : /\p{Ll}/u.test(s) ? s.toLocaleUpperCase(lang).normalize('NFC') : s;
export const TONE_NAMES = { vi: ['下がる（huyền）', '上がる（sắc）', '尋ねる（hỏi）', '倒れる（ngã）', '重い（nặng）'], zh: ['第1声', '第2声', '第3声', '第4声'] };
