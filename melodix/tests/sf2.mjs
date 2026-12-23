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
