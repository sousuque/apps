// ブラウザの中で動かす確認。起動画面で次を実行すると、window.TR に結果が並ぶ（20 秒ほど）。
//   const s = document.createElement("script"); s.src = "tests/browser.js"; document.head.append(s)
// 「確認用」で始まる作品が保存されるので、終わったら起動画面から削除する。
(async () => {
  const R = window.TR = [], M = window.Melodix, wait = ms => new Promise(r => setTimeout(r, ms));
  const key = (k, o = {}) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...o }));
  const ok = (name, v, info = "") => R.push(`${v ? "ok" : "NG"} ${name}${v ? "" : " " + JSON.stringify(info)}`);
  const step = async (name, fn) => { try { await fn() } catch (e) { R.push(`NG ${name} ${e.stack || e}`) } };
  // 書き出したファイルを、ダウンロードせずに受け取る
  const made = [], names = [], mk = URL.createObjectURL, click = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = b => { made.push(b); return mk.call(URL, b) };
  HTMLAnchorElement.prototype.click = function () { if (this.download) names.push(this.download); else click.call(this) };
  localStorage.setItem("melodix.toured", "true");
  const file = (d, n, type = "") => new File([d], n, { type });
  const tone = (sec, hz) => { const a = new Float32Array(44100 * sec); for (let i = 0; i < a.length; i++) a[i] = Math.sin(i / 44100 * hz * 2 * Math.PI) * .5; return Core.encodeWav([a, a], 44100, 16) };

  await step("音声と編集", async () => {
    await M.openProject(M.newProject({ name: "確認用 音声" }), true);
    await M.importFiles([file(tone(2, 440), "a4.wav", "audio/wav")], { at: 960 });
    const c = M.P.tracks[0].clips[0]; ok("音声をクリップに置く", c.start === 960 && Math.abs(c.dur - 2) < .01, c);
    M.player.pos = 1920; key("k", { ctrlKey: true }); const s = M.P.tracks[0].clips;
    ok("再生位置で分割", s.length === 2 && Math.abs(s[1].off - 1) < .01 && s[1].start === 1920, s);
    key("d", { ctrlKey: true }); ok("複製", M.P.tracks[0].clips.length === 3);
    key("Delete"); ok("削除", M.P.tracks[0].clips.length === 2);
    for (let i = 0; i < 3; i++) key("z", { ctrlKey: true }); ok("取り消し 3 回", M.P.tracks[0].clips.length === 1);
    key("y", { ctrlKey: true }); ok("やり直し", M.P.tracks[0].clips.length === 2);
    const b = await Engine.render(M.P, M.player.bank, { from: 0, to: 2880, tail: 0 }), d = b.getChannelData(0), rms = (a, e) => { let s = 0; for (let i = a; i < e; i++) s += d[i] * d[i]; return Math.sqrt(s / (e - a)) };
    ok("鳴る前は無音、分割の継ぎ目も続いて鳴る", rms(0, 44000) < 1e-4 && rms(50000, 80000) > .2 && rms(87700, 88700) > .2, [rms(0, 44000), rms(50000, 80000), rms(87700, 88700)]);
  });
  await step("MIDI と SoundFont", async () => {
    const src = M.newProject({ name: "x", tracks: [] }); src.tracks = [M.newTrack("midi", { name: "鍵盤", clips: [M.newClip(0, 1920, { notes: [{ id: "a", p: 60, t: 0, d: 480, v: 90 }] })] }), M.newTrack("drum", { name: "太鼓", clips: [M.newClip(0, 1920, { notes: [{ id: "b", p: 36, t: 0, d: 120, v: 90 }] })] })];
    const m = Core.writeMidi(src, 0, 1920, Engine.gmOf); await M.openProject(M.newProject({ name: "確認用 MIDI" }), true);
    await M.importFiles([file(m, "x.mid")]); ok("MIDI をトラックとして足す", M.P.tracks.map(t => t.type + t.name).join() === "midi鍵盤,drum太鼓", M.P.tracks.map(t => t.name));
    const { makeSf2 } = await import(new URL("tests/sf2.mjs", location.href).href); await M.importFiles([file(makeSf2(), "t.sf2")]);
    const id = Object.keys(M.P.assets).find(k => M.P.assets[k].kind === "sf2"); ok("SoundFont を読み込む", !!id);
    const p = M.newProject(); p.tracks = [M.newTrack("midi", { inst: { kind: "sf2", asset: id, bank: 0, prog: 5, gain: 0 }, clips: [M.newClip(0, 960, { notes: [{ id: "n", p: 81, t: 0, d: 960, v: 127 }] })] })];
    const b = await Engine.render(p, M.player.bank, { from: 0, to: 960, tail: 0 }), d = b.getChannelData(0); let z = 0; for (let i = 5000; i < 27050; i++) if (d[i - 1] < 0 && d[i] >= 0) z++;
    // 100 標本で 1 周期の波（441 Hz）。元の高さ 72 のものを 81 で鳴らすと 441 × 2^(9/12)
    ok("SoundFont が正しい高さで鳴り続ける", Math.abs(z * 2 - 441 * 2 ** .75) < 8, z * 2);
  });
  await step("作品ファイル", async () => {
    made.length = 0; const src = JSON.stringify(M.P); key("s", { ctrlKey: true }); for (let i = 0; i < 40 && !names.length; i++) await wait(100);
    ok("ファイルに保存", names[0] === "確認用 MIDI.melodix", names); const f = file(made[0], "r.melodix");
    await M.importFiles([f]); const a = JSON.parse(src), b = JSON.parse(JSON.stringify(M.P)); a.id = b.id = 0;
    const diff = (x, y, p = "") => x && y && typeof x === "object" && typeof y === "object" ? [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap(k => diff(x[k], y[k], p + "." + k)) : x === y ? [] : [[p, x, y]];
    ok("開き直すと同じ内容", !diff(a, b).length, diff(a, b).slice(0, 5));
    ok("素材も戻る", Object.keys(M.P.assets).length === 1 && Object.keys(M.P.assets).every(k => M.player.bank.sf.has(k)));
    await M.importFiles([file("壊れた", "x.melodix")]); ok("壊れたファイルは知らせる", /開けませんでした/.test(document.querySelector("#toasts").textContent));
  });
  await step("くり返し再生", async () => {
    const p = M.newProject({ name: "確認用 再生", bpm: 240 }); p.loop = { on: true, start: 0, end: 960 };
    p.tracks = [M.newTrack("drum", { clips: [M.newClip(0, 960, { notes: [0, 480].map((t, i) => ({ id: "n" + i, p: 36, t, d: 120, v: 110 })) })] })]; await M.openProject(p, true);
    const pl = M.player, at = [], em = pl.emit.bind(pl); pl.emit = (a, b, l) => { for (const e of pl.ev) if (e.t >= a && e.t < b) at.push(pl.timeAt(e.t)); em(a, b, l) };
    key(" "); await wait(2600); const pos = pl.now(); key(" "); pl.emit = em; const gap = at.slice(1).map((t, i) => t - at[i]);
    ok("継ぎ目でも間隔がそろう（1 拍 0.25 秒）", at.length >= 7 && gap.every(g => Math.abs(g - .25) < 1e-6), gap); ok("くり返しの中にいる", pos >= 0 && pos < 960, pos); ok("止まる", !pl.playing);
  });
  await step("演奏の録音", async () => {
    M.P.loop.on = false; M.player.pos = 0; M.S.track = M.P.tracks[0].id; const n0 = M.P.tracks[0].clips[0].notes.length; key("r"); await wait(1500);
    const play = async code => { key("a", { code }); await wait(120); window.dispatchEvent(new KeyboardEvent("keyup", { code })) }; await play("KeyA"); await wait(150); await play("KeyS"); await wait(100); key("r");
    const c = M.P.tracks[0].clips[0]; ok("弾いた 2 音がクリップに重なる", c.notes.length === n0 + 2 && !M.player.playing, c.notes.map(n => [n.t, n.p, n.d]));
    key("p"); ok("鍵盤入力が切れる", !document.querySelector("#sbar").textContent.includes("鍵盤入力"));
  });
  await step("自動保存", async () => {
    await wait(2500); const db = await new Promise(r => { const q = indexedDB.open("melodix", 1); q.onsuccess = () => r(q.result) });
    const r = await new Promise(r => { const q = db.transaction("projects").objectStore("projects").get(M.P.id); q.onsuccess = () => r(q.result) }); db.close();
    ok("保存された中身が今と同じ", r && JSON.stringify(r.data) === JSON.stringify(M.P)); ok("保存済みと出る", document.querySelector("#sstate").textContent === "保存済み", document.querySelector("#sstate").textContent);
    history.back(); await wait(1000); ok("起動画面に戻り、一覧に出る", !document.querySelector("#home").hidden && /確認用 再生/.test(document.querySelector("#recent").textContent));
  });
  URL.createObjectURL = mk; HTMLAnchorElement.prototype.click = click; R.push("done");
})();
