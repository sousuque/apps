// Scandia のテスト用に、机の上の書類や板書を斜めから撮った写真を作る（ブラウザの中で動かす）

/** ページの中で動く関数。{ b64, quad } を返す。quad は本当の四隅（0〜1） */
async function render(o) {
  let seed = o.seed || 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const { homography } = { homography: (q) => { const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, a = x1 - x2, b = x3 - x2, c = x0 - x1 + x2 - x3, d = y1 - y2, e = y3 - y2, f = y0 - y1 + y2 - y3, t = a * e - b * d, g = (c * e - b * f) / t, h = (a * f - c * d) / t, m = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]; const [A, B, C, D, E, F, G, H, I] = m; return [E * I - F * H, C * H - B * I, B * F - C * E, F * G - D * I, A * I - C * G, C * D - A * F, D * H - E * G, B * G - A * H, A * E - B * D]; } };
  const W = o.w || 3000, H = o.h || 4000, PW = o.wide ? 1700 : 1200, PH = o.wide ? 1200 : 1700;
  // 紙の面
  const pc = document.createElement("canvas"); pc.width = PW; pc.height = PH; const p = pc.getContext("2d"), ink = o.ink || "#1c1c22"; p.fillStyle = o.paper || "#f6f4ee"; p.fillRect(0, 0, PW, PH); p.fillStyle = ink; p.textBaseline = "top";
  if (o.board) {
    p.lineCap = "round"; p.font = "64px sans-serif"; const C = o.board === "black" ? ["#f4f4f0", "#f2e46c", "#f08c8c"] : ["#222", "#c22", "#24c"]; for (let i = 0; i < 9; i++) { p.fillStyle = C[i % 3]; p.fillText(["二次方程式の解き方", "x² − 5x + 6 = 0", "(x − 2)(x − 3) = 0", "よって x = 2, 3", "判別式 D = b² − 4ac"][i % 5], 90, 90 + i * 118); }
  } else {
    p.font = "bold 64px sans-serif"; p.fillText("見積書 ESTIMATE", 110, 110); p.font = "26px sans-serif"; const t = "本書は EasyEdit PDF の試験に使う書類です。影と傾きを直します。The quick brown fox jumps over 0123456789.";
    for (let i = 0; i < (o.lines ?? 24); i++) p.fillText(t.slice(i % 9) + t.slice(0, i % 9), 110, 230 + i * 44, PW - 220);
    if (o.lines !== 0) { p.lineWidth = 2; p.strokeStyle = ink; for (let i = 0; i < 6; i++) p.strokeRect(110, 1310 + i * 44, (PW - 220) * .55, 44); p.fillStyle = "#c8202c"; p.beginPath(); p.arc(PW - 230, 1420, 62, 0, 7); p.lineWidth = 7; p.strokeStyle = "#c8202c"; p.stroke(); p.font = "bold 44px sans-serif"; p.fillText("検印", PW - 275, 1398); p.fillStyle = "#2a2f38"; p.fillRect(110, PH - 110, PW - 220, 50); p.fillStyle = "#888"; p.font = "24px sans-serif"; p.fillText("鉛筆の薄い字 faint pencil", PW - 460, 1530); }
  }
  const P = p.getImageData(0, 0, PW, PH).data, quad = (o.quad || [[.2, .16], [.78, .12], [.9, .86], [.08, .82]]).map(([x, y]) => [x * W, y * H]), m = homography(quad), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), im = x.createImageData(W, H), d = im.data;
  const desk = { wood: [150, 104, 66], dark: [52, 54, 60], white: [206, 205, 202], gray: [128, 130, 134], wall: [196, 200, 190] }[o.desk || "wood"], sh = o.shadow || 0, grain = new Float32Array(W); for (let i = 0; i < W; i++) grain[i] = Math.sin(i * .021) * .06 + Math.sin(i * .13 + 2) * .04 + Math.sin(i * .37) * .03;
  for (let yy = 0, i = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++, i += 4) {
    const z = m[6] * xx + m[7] * yy + m[8], u = (m[0] * xx + m[1] * yy + m[2]) / z, v = (m[3] * xx + m[4] * yy + m[5]) / z; let r, g, b;
    if (u >= 0 && v >= 0 && u < 1 && v < 1) { const fx = Math.min(PW - 1.001, u * PW), fy = Math.min(PH - 1.001, v * PH), a = fx | 0, e = fy | 0, s = fx - a, t = fy - e, j = (e * PW + a) * 4, k = j + PW * 4, q = n => (P[j + n] * (1 - s) + P[j + 4 + n] * s) * (1 - t) + (P[k + n] * (1 - s) + P[k + 4 + n] * s) * t; r = q(0); g = q(1); b = q(2); }
    else { const w = (o.desk || "wood") === "wood" ? 1 + grain[(xx + (Math.sin(yy * .002) * 40 | 0) + W) % W] * 2.2 : 1; [r, g, b] = desk; r *= w; g *= w; b *= w; if (z > 0 && u > -.02 && v > -.02 && u < 1.025 && v < 1.02) { r *= .8; g *= .8; b *= .8; } } // 紙のふちの影
    // 明かりのむらと、手やスマホの影
    let L = 1.02 - .32 * Math.hypot(xx / W - .35, yy / H - .3); if (sh) { const e = (xx / W * .8 + yy / H * .6 - .72) / .05; L *= 1 - sh / (1 + Math.exp(-e)); } const nz = (o.noise ?? 4) * gauss();
    d[i] = r * L * (sh ? 1 : 1.02) + nz; d[i + 1] = g * L + nz; d[i + 2] = b * L * .96 + nz; d[i + 3] = 255;
  }
  x.putImageData(im, 0, 0); if (o.blur) { x.filter = `blur(${o.blur}px)`; x.drawImage(c, 0, 0); }
  return { b64: c.toDataURL(o.type || "image/jpeg", .9).split(",")[1], quad: quad.map(([a, b]) => [a / W, b / H]) };
}
/** 写真を作って { buf, quad } を返す */
export async function photo(p, o = {}) { const r = await p.evaluate(render, o); return { buf: Buffer.from(r.b64, "base64"), quad: r.quad }; }
/** JPEG に EXIF の向きを付ける。撮影場所の代わりの文字も入れて、外れることを確かめる */
export function withExif(jpg, ori, secret = "GPS-SECRET") {
  const t = Buffer.concat([Buffer.from("MM\0*\0\0\0\x08", "latin1"), Buffer.from([0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, ori, 0, 0, 0, 0, 0, 0]), Buffer.from(secret)]), body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t]), head = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]);
  return Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)]);
}
/** 2 つの四隅の、いちばん離れた角の距離（長い辺に対する割合） */
export const gap = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
