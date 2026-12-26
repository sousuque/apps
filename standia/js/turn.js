// 譜めくりの受付。画面・なぞり・キーボード・ホイールのどれから来ても、必ずここを通る。
// 後からペダルを足すときも、request("next", "pedal") を呼ぶだけでよい。画面に触れない

export class Turner {
  /** gap() は、続けて届いた操作を無視する時間（ミリ秒）。go(向き, 出どころ) が、実際にめくる */
  constructor({ go, gap = () => 400, now = () => performance.now() }) { Object.assign(this, { go, gap, now, last: -Infinity, ignored: 0 }); }
  /** dir は "next" か "prev"。受け付けたら true。
      無視した操作からも数え直すので、連打している間は進まない */
  request(dir, from) {
    const t = this.now(), soon = t - this.last < this.gap(); this.last = t;
    if (soon) { this.ignored++; return false; }
    this.go(dir, from); return true;
  }
  /** 印での移動など、めくる以外で画面が変わったときに呼ぶ。直後の触れすぎを受け付けない */
  touch() { this.last = this.now(); }
}

/** 書いている間の手のひらを見分ける。allow() が false の指は、離すまで相手にしない */
export class PenGuard {
  constructor({ rest = 700, now = () => performance.now() } = {}) { Object.assign(this, { rest, now, down: false, last: -Infinity, seen: false }); }
  penDown() { this.down = true; this.seen = true; this.last = this.now(); }
  penMove() { this.last = this.now(); }
  penUp() { this.down = false; this.last = this.now(); }
  /** size は、触れている所の大きさ（画素）。広いものは手のひらとみなす */
  allow(size = 0) { return !this.down && this.now() - this.last > this.rest && size < 70; }
}

const KEYS = { ArrowRight: "next", ArrowDown: "next", PageDown: "next", " ": "next", ArrowLeft: "prev", ArrowUp: "prev", PageUp: "prev" };
export const keyDir = e => e.key === " " && e.shiftKey ? "prev" : KEYS[e.key];
/** 押した場所：左 3 割は前、右 3 割は次、中央は操作の欄 */
export const zoneOf = (x, W) => x < W * .3 ? "prev" : x > W * .7 ? "next" : "mid";
/** なぞった向き。左へなぞると次 */
export const swipeOf = (dx, dy, W) => Math.abs(dx) > Math.max(36, W * .05) && Math.abs(dx) > Math.abs(dy) * 1.3 ? dx < 0 ? "next" : "prev" : null;
