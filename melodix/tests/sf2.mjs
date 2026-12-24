// 確認用の小さな SoundFont を作る（正弦波 1 つ、鍵盤とドラムの音色 1 つずつ）。Node とブラウザの両方で使う
export function makeSf2() {
  const te = new TextEncoder(), cat = a => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o };
  const u16 = (...v) => new Uint8Array(new Uint16Array(v).buffer), u32 = (...v) => new Uint8Array(new Uint32Array(v).buffer);
  const str = (s, n) => { const o = new Uint8Array(n); o.set(te.encode(s)); return o };
  const ck = (id, d) => cat([te.encode(id), u32(d.length), d, new Uint8Array(d.length & 1)]), list = (id, d) => ck("LIST", cat([te.encode(id), d]));
  const N = 1000, pcm = new Int16Array(N + 46); for (let i = 0; i < N; i++) pcm[i] = Math.round(Math.sin(i / 100 * 2 * Math.PI) * 20000);
  const ph = (n, prog, bank, bag) => cat([str(n, 20), u16(prog, bank, bag), new Uint8Array(12)]), gen = (o, v) => u16(o, v & 0xffff), range = (o, a, b) => u16(o, a | b << 8);
  const body = cat([te.encode("sfbk"), list("INFO", ck("ifil", u16(2, 1))), list("sdta", ck("smpl", new Uint8Array(pcm.buffer))), list("pdta", cat([
    ck("phdr", cat([ph("Sine", 5, 0, 0), ph("Kit", 0, 128, 1), ph("EOP", 0, 0, 2)])),
    ck("pbag", u16(0, 0, 2, 0, 3, 0)), ck("pmod", new Uint8Array(10)),
    ck("pgen", cat([gen(48, 100), gen(41, 0), gen(41, 0), gen(0, 0)])),
    ck("inst", cat([str("Sine", 20), u16(0), str("EOI", 20), u16(3)])),
    // 1 つ目は全体の設定、2 つ目は低い鍵域、3 つ目は高い鍵域
    ck("ibag", u16(0, 0, 2, 0, 5, 0, 9, 0)), ck("imod", new Uint8Array(10)),
    ck("igen", cat([gen(48, 50), gen(38, 0), range(43, 0, 59), gen(54, 1), gen(53, 0), range(43, 60, 127), gen(58, 72), gen(54, 1), gen(53, 0), gen(0, 0)])),
    ck("shdr", cat([str("sine", 20), u32(0, N, 100, 900, 44100), new Uint8Array([69, 0]), u16(0, 1), str("EOS", 20), new Uint8Array(26)])),
  ]))]);
  return cat([te.encode("RIFF"), u32(body.length), body]);
}
// 中身を選べる SoundFont を作る。samples = [{ name, pcm: Int16Array か zip: 圧縮した音, lo?: 24bit の下の桁, sr, ls, le, root }]、insts = [{ name, zones }]、presets = [{ name, prog, bank, zones }]、
// zones = [{ g: [[項目, 値か [下, 上]]…], m?: [[元, 行き先, 量, 量の元, 変え方]…] }]。zones の最後の項目には、音源の番号（41）かサンプルの番号（53）を入れる
export function makeFont({ samples, insts, presets }) {
  const te = new TextEncoder(), cat = a => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; }, bytes = (T, v) => new Uint8Array(new T(v).buffer), u16 = (...v) => bytes(Uint16Array, v), u32 = (...v) => bytes(Uint32Array, v);
  const str = (s, n) => { const o = new Uint8Array(n); o.set(te.encode(s)); return o; }, ck = (id, d) => cat([te.encode(id), u32(d.length), d, new Uint8Array(d.length & 1)]), list = (id, d) => ck('LIST', cat([te.encode(id), d]));
  const body = [], low = []; let at = 0; const shdr = samples.map(s => { let a = at, b; if (s.zip) { body.push(s.zip, new Uint8Array(s.zip.length & 1)); at += s.zip.length + (s.zip.length & 1); b = a + s.zip.length; } else { const n = s.pcm.length; body.push(new Uint8Array(s.pcm.buffer), new Uint8Array(92)); low.push(s.lo || new Uint8Array(n), new Uint8Array(46)); at += n + 46; b = a + n; } const z = s.zip ? 0 : a; return cat([str(s.name, 20), u32(a, b, z + s.ls, z + s.le, s.sr), new Uint8Array([s.root, 0]), u16(0, s.zip ? 0x11 : 1)]); });
  const zones = L => { const bag = [], gen = [], mod = []; let g = 0, m = 0; const from = []; for (const x of L) { from.push(bag.length); for (const z of x.zones) { bag.push(u16(g, m)); for (const [op, v] of z.g) { gen.push(Array.isArray(v) ? u16(op, v[0] | v[1] << 8) : u16(op, v & 0xffff)); g++; } for (const [a, b, c, d, e] of z.m || []) { mod.push(u16(a, b, c & 0xffff, d || 0, e || 0)); m++; } } } from.push(bag.length); bag.push(u16(g, m)); gen.push(u16(0, 0)); mod.push(new Uint8Array(10)); return { from, bag: cat(bag), gen: cat(gen), mod: cat(mod) }; };
  const P = zones(presets), I = zones(insts), out = cat([te.encode('sfbk'), list('INFO', ck('ifil', u16(samples.some(s => s.zip) ? 3 : 2, 4))), list('sdta', cat([ck('smpl', cat(body)), ...(samples.some(s => s.lo) ? [ck('sm24', cat(low))] : [])])), list('pdta', cat([
    ck('phdr', cat([...presets, { name: 'EOP', prog: 0, bank: 0 }].map((p, i) => cat([str(p.name, 20), u16(p.prog, p.bank, P.from[i]), new Uint8Array(12)])))), ck('pbag', P.bag), ck('pmod', P.mod), ck('pgen', P.gen),
    ck('inst', cat([...insts, { name: 'EOI' }].map((x, i) => cat([str(x.name, 20), u16(I.from[i])])))), ck('ibag', I.bag), ck('imod', I.mod), ck('igen', I.gen), ck('shdr', cat([...shdr, str('EOS', 20), new Uint8Array(26)]))]))]);
  return cat([te.encode('RIFF'), u32(out.length), out]);
}
