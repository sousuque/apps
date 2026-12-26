// 演奏中に画面が消えないようにする（Screen Wake Lock）。画面が隠れると外れるので、戻ったときに取り直す
export class Wake {
  constructor(on) { this.want = false; this.lock = null; this.state = "off"; this.on = on; this.busy = false; document.addEventListener("visibilitychange", () => this.check()); }
  set(v) { this.want = v; if (!v) { this.lock?.release().catch(() => { }); this.lock = null; this.say("off"); } else return this.check(); }
  say(s) { if (s !== this.state) { this.state = s; this.on?.(s); } }
  /** 外れていたら取り直す。譜めくりのたびにも呼ぶ */
  async check() {
    if (!this.want || this.lock || this.busy || document.visibilityState !== "visible") return; if (!navigator.wakeLock) return this.say("none"); this.busy = true;
    try { const l = await navigator.wakeLock.request("screen"); if (!this.want) return void l.release(); this.lock = l; l.addEventListener("release", () => { if (this.lock === l) { this.lock = null; if (this.want) { this.say("lost"); this.check(); } } }); this.say("on"); } catch { this.say("fail"); } finally { this.busy = false; }
  }
}
