/* 恐怖の町 - 白黒ペン画風イラストの生成（すべてプログラムで描画するオリジナル絵） */
'use strict';
const Art = (() => {
  const INK = [12, 10, 10], PAPER = [232, 226, 210];

  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // 描画バッファ：論理座標（128×80 など）で描き、内部では K 倍の解像度で濃淡を持つ
  const K = 6;
  class Buf {
    constructor(w, h, r) { this.w = w; this.h = h; this.W = w * K; this.H = h * K; this.d = new Float32Array(this.W * this.H); this.r = r; }
    px(X, Y, v) { X |= 0; Y |= 0; if (X < 0 || Y < 0 || X >= this.W || Y >= this.H) return; this.d[Y * this.W + X] = v; }
    pxa(X, Y, v) { X |= 0; Y |= 0; if (X < 0 || Y < 0 || X >= this.W || Y >= this.H) return; const i = Y * this.W + X; this.d[i] = Math.min(1, Math.max(0, this.d[i] + v)); }
    dot(X, Y, rad, v) { const r2 = rad * rad, R = Math.ceil(rad); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= r2) this.px(X + i, Y + j, v); }
    set(x, y, v) { this.dot(x * K + K / 2, y * K + K / 2, K * .45, v); }
    add(x, y, v) { for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) this.pxa(x * K + i, y * K + j, v); }
    fill(v) { this.d.fill(v); return this; }
    rect(x, y, w, h, v) { const X0 = Math.round(x * K), Y0 = Math.round(y * K), X1 = Math.round((x + w) * K), Y1 = Math.round((y + h) * K); for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) this.px(X, Y, v); }
    frame(x, y, w, h, v = 1) { this.line(x, y, x + w - .2, y, v); this.line(x, y + h - .2, x + w - .2, y + h - .2, v); this.line(x, y, x, y + h - .2, v); this.line(x + w - .2, y, x + w - .2, y + h - .2, v); }
    ellipse(cx, cy, rx, ry, v) { const CX = (cx + .5) * K, CY = (cy + .5) * K, RX = (rx + .5) * K, RY = (ry + .5) * K; for (let Y = Math.floor(CY - RY); Y <= CY + RY; Y++) for (let X = Math.floor(CX - RX); X <= CX + RX; X++) { const a = (X - CX) / RX, b = (Y - CY) / RY; if (a * a + b * b <= 1) this.px(X, Y, v); } }
    ring(cx, cy, rx, ry, v) { const n = Math.max(48, (rx + ry) * 10); let px = null; for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; if (px) this.line(px[0], px[1], x, y, v); px = [x, y]; } }
    line(x0, y0, x1, y1, v, th = 1) { const rad = th <= 1 ? .8 + this.r() * .3 : th * K * .42; const X0 = (x0 + .5) * K, Y0 = (y0 + .5) * K, X1 = (x1 + .5) * K, Y1 = (y1 + .5) * K; const n = Math.max(Math.abs(X1 - X0), Math.abs(Y1 - Y0), 1); for (let k = 0; k <= n; k++) { const t = k / n, X = X0 + (X1 - X0) * t, Y = Y0 + (Y1 - Y0) * t; const taper = th <= 1 ? rad * (.55 + .45 * Math.sin(Math.PI * t)) : rad; this.dot(X, Y, Math.max(.6, taper), v); } }
    poly(pts, v) { const P = pts.map(p => [(p[0] + .5) * K, (p[1] + .5) * K]); let minY = 1e9, maxY = -1e9; for (const p of P) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); } for (let y = Math.floor(minY); y <= maxY; y++) { const xs = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i]); x <= xs[i + 1]; x++) this.px(x, y, v); } }
    grad(x, y, w, h, v0, v1, horiz) { const X0 = Math.round(x * K), Y0 = Math.round(y * K), WW = Math.round(w * K), HH = Math.round(h * K); for (let j = 0; j < HH; j++) for (let i = 0; i < WW; i++) { const t = horiz ? i / Math.max(1, WW - 1) : j / Math.max(1, HH - 1); this.px(X0 + i, Y0 + j, v0 + (v1 - v0) * t); } }
    noise(x, y, w, h, amt) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.add(i, j, (this.r() - .5) * amt); }
    hatch(x, y, w, h, gap, v, slope = 1) { for (let k = -h * Math.abs(slope) - gap; k < w + h * Math.abs(slope); k += gap * .8) { let sx = x + k, sy = y, ex = x + k + h * slope, ey = y + h; if (this.r() < .12) continue; const c = this.clip(sx, sy, ex, ey, x, y, x + w, y + h); if (c) this.line(c[0], c[1], c[2], c[3], v); } }
    clip(x0, y0, x1, y1, a, b, c, d) { let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0; const p = [-dx, dx, -dy, dy], q = [x0 - a, c - x0, y0 - b, d - y0]; for (let i = 0; i < 4; i++) { if (p[i] === 0) { if (q[i] < 0) return null; } else { const t = q[i] / p[i]; if (p[i] < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } } if (t0 > t1) return null; return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1]; }
    scratch(n, x, y, w, h, len, v = 1) { for (let k = 0; k < n; k++) { const sx = x + this.r() * w, sy = y + this.r() * h, a = this.r() * Math.PI * 2, l = len * (.5 + this.r()); this.line(sx, sy, sx + Math.cos(a) * l, sy + Math.sin(a) * l, v); } }
    vignette(s = .7) { const cx = this.W / 2, cy = this.H / 2, m = Math.hypot(cx, cy); for (let Y = 0; Y < this.H; Y++) for (let X = 0; X < this.W; X++) { const d = Math.hypot(X - cx, Y - cy) / m; if (d > .6) this.pxa(X, Y, (d - .6) * s * 1.4); } }
    speed(cx, cy, n, inner, v = 1) { for (let k = 0; k < n; k++) { const a = this.r() * Math.PI * 2, r0 = inner + this.r() * 8; this.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * 200, cy + Math.sin(a) * 200, v); } }
  }

  // ---- 部品 ----
  function eye(b, cx, cy, rx, ry, look = 0, blood = true) {
    b.ellipse(cx, cy, rx + 1, ry + 1, 1); b.ellipse(cx, cy, rx, ry, 0);
    if (blood) for (let k = 0; k < rx; k++) { const a = b.r() * Math.PI * 2; b.line(cx + Math.cos(a) * rx * .9, cy + Math.sin(a) * ry * .9, cx + Math.cos(a) * rx * .45, cy + Math.sin(a) * ry * .45, .6); }
    const ir = Math.max(1, Math.round(Math.min(rx, ry) * .6)); b.ellipse(cx + look, cy, ir, ir, 1); b.set(cx + look - Math.ceil(ir / 2), cy - Math.ceil(ir / 2), 0);
  }
  function person(b, x, y, s, v = 1, opt = {}) {
    if (!opt.headless) b.ellipse(x, y, Math.round(3 * s), Math.round(3.5 * s), v);
    b.poly([[x - 4 * s, y + 4 * s], [x + 4 * s, y + 4 * s], [x + 5 * s, y + 18 * s], [x - 5 * s, y + 18 * s]], v);
    b.rect(Math.round(x - 3 * s), Math.round(y + 18 * s), Math.max(1, Math.round(2 * s)), Math.round(8 * s), v); b.rect(Math.round(x + 1 * s), Math.round(y + 18 * s), Math.max(1, Math.round(2 * s)), Math.round(8 * s), v);
    if (opt.hair) for (let k = -3; k <= 3; k++) b.line(x + k * s, y - 2 * s, x + k * 1.4 * s, y + 12 * s, v);
  }
  function moon(b, x, y, r) { b.ellipse(x, y, r, r, 0); b.ring(x, y, r, r, .5); b.ellipse(x + r * .4, y - r * .2, r * .25, r * .25, .25); }
  function rain(b, n) { for (let k = 0; k < n; k++) { const x = b.r() * b.w, y = b.r() * b.h; b.line(x, y, x - 2, y + 6, b.r() > .5 ? 1 : 0); } }
  function ground(b, y, v = .85) { b.rect(0, y, b.w, b.h - y, v); b.hatch(0, y, b.w, b.h - y, 3, 1, .4); }
  function sky(b, h, top = .9, bot = .45) { b.grad(0, 0, b.w, h, top, bot); }
  function trees(b, n, y0, h, v = 1) { for (let k = 0; k < n; k++) { const x = b.r() * b.w, w = 2 + b.r() * 4; b.rect(Math.round(x), y0 - Math.round(h * (.6 + b.r() * .5)), Math.round(w), b.h, v); for (let j = 0; j < 5; j++) { const yy = y0 - h * b.r(); b.line(x, yy, x + (b.r() - .5) * 20, yy - 6 - b.r() * 8, v); } } }

  // ---- 背景（場所） ----
  const S = {};
  S.title = b => { b.fill(1); b.speed(b.w / 2, b.h / 2, 160, 14, 0.15); eye(b, b.w / 2, b.h / 2, 30, 16, 0); b.ring(b.w / 2, b.h / 2, 34, 20, 1); for (let k = 0; k < 9; k++) b.line(b.w / 2 - 30 + k * 7.5, b.h / 2 - 17, b.w / 2 - 33 + k * 8, b.h / 2 - 26 - b.r() * 6, 0); b.scratch(30, 0, 0, b.w, b.h, 4, 0); };
  S.town = b => { sky(b, 62, .55, .12); moon(b, 100, 14, 7); for (let k = 0; k < 14; k++) { const x = k * 10 - 2, h = 10 + b.r() * 22; b.rect(x, 62 - h, 10, h + 2, 1); if (b.r() > .6) b.rect(x + 3, 62 - h + 4, 2, 2, 0); } b.poly([[0, 62], [30, 40], [60, 50], [90, 36], [128, 46], [128, 62]], .95); ground(b, 62, .9); b.vignette(.6); };
  S.home = b => { b.fill(.3); b.grad(0, 0, b.w, 60, .45, .2); b.rect(0, 60, b.w, 20, .7); b.hatch(0, 60, b.w, 20, 4, 1, 2); b.rect(80, 12, 34, 28, 1); b.rect(82, 14, 30, 24, .85); moon(b, 102, 22, 5); b.line(97, 14, 97, 38, 1); b.rect(16, 14, 20, 46, 1); b.rect(18, 16, 16, 44, .95); person(b, 26, 26, .9, .3); b.rect(40, 52, 30, 8, .1); b.frame(40, 52, 30, 8); b.vignette(.8); };
  S.school = b => { sky(b, 50, .85, .35); moon(b, 18, 12, 6); b.rect(12, 24, 108, 38, .15); b.frame(12, 24, 108, 38); b.rect(56, 12, 20, 14, .15); b.frame(56, 12, 20, 14); b.ring(66, 18, 4, 4, 1); b.line(66, 18, 66, 15, 1); b.line(66, 18, 68, 18, 1); for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) { const x = 17 + c * 11, y = 28 + r * 11; b.rect(x, y, 7, 7, (r === 1 && c === 6) ? .05 : 1); } person(b, 86.5, 40, .3, 1); ground(b, 62, .8); b.vignette(.7); };
  S.hospital = b => { b.fill(.1); const cx = 64, cy = 36; for (let k = 0; k < 6; k++) { const t = k / 6, x0 = cx - 60 * (1 - t * .8), x1 = cx + 60 * (1 - t * .8), y0 = cy - 34 * (1 - t * .8), y1 = cy + 40 * (1 - t * .8); b.frame(Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0), 1); } b.line(4, 2, cx - 10, cy - 7, 1); b.line(124, 2, cx + 10, cy - 7, 1); b.line(4, 78, cx - 10, cy + 8, 1); b.line(124, 78, cx + 10, cy + 8, 1); b.rect(cx - 10, cy - 7, 20, 15, 1); b.ellipse(cx, cy - 8, 6, 1, 0); for (let k = 0; k < 4; k++) { b.rect(18 + k * 6, 20 + k * 3, 3, 32 - k * 5, .6); b.rect(108 - k * 6, 20 + k * 3, 3, 32 - k * 5, .6); } person(b, cx, cy - 5, .5, 0, { hair: true }); b.vignette(.9); };
  S.shrine = b => { sky(b, 80, .9, .55); trees(b, 14, 60, 40, 1); b.rect(26, 18, 76, 5, 1); b.rect(22, 15, 84, 4, 1); b.rect(30, 28, 68, 3, 1); b.rect(36, 18, 6, 62, 1); b.rect(86, 18, 6, 62, 1); for (let k = 0; k < 7; k++) b.rect(42 - k * 3, 60 + k * 3, 44 + k * 6, 2, .2 + k * .05); b.rect(60, 20, 8, 7, .2); b.vignette(.7); };
  S.shotengai = b => { b.fill(.5); b.poly([[0, 0], [128, 0], [100, 20], [28, 20]], 1); for (let k = 0; k < 6; k++) { b.line(0, k * 4, 28 + k * 2, 20, .2); b.line(128, k * 4, 100 - k * 2, 20, .2); } for (let k = 0; k < 4; k++) { const x0 = k * 7, w = 7; b.rect(x0, 20 + k * 2, w, 50 - k * 4, k % 2 ? .4 : .55); b.hatch(x0, 20 + k * 2, w, 50 - k * 4, 2, 1, 0); b.rect(121 - k * 7, 20 + k * 2, w, 50 - k * 4, k % 2 ? .4 : .55); b.hatch(121 - k * 7, 20 + k * 2, w, 50 - k * 4, 2, 1, 0); } b.rect(28, 20, 72, 38, .95); b.ellipse(40, 26, 3, 4, .05); b.ellipse(88, 26, 3, 4, .05); b.line(40, 21, 40, 22, 1); b.line(88, 21, 88, 22, 1); person(b, 64, 32, .55, 1); ground(b, 58, .55); b.vignette(.6); };
  S.station = b => { sky(b, 44, .95, .6); b.rect(0, 44, b.w, 36, .5); for (let k = 0; k < 2; k++) { b.line(40 + k * 10, 79, 62 + k * 2, 44, 1); b.line(76 + k * 10, 79, 64 + k * 2, 44, 1); } for (let k = 0; k < 8; k++) b.line(62 - k * 4, 46 + k * k * .6, 66 + k * 4, 46 + k * k * .6, 1); b.rect(0, 40, 40, 40, .85); b.hatch(0, 40, 40, 40, 3, 1, .2); b.rect(4, 14, 3, 26, 1); b.rect(0, 12, 30, 8, .05); b.frame(0, 12, 30, 8); b.rect(5, 15, 18, 2, 1); b.rect(110, 18, 3, 30, 1); b.ellipse(111, 16, 4, 4, .05); b.ring(111, 16, 4, 4, 1); person(b, 20, 22, .55, 1, { headless: true }); b.vignette(.7); };
  S.danchi = b => { sky(b, 80, .95, .55); for (let k = 0; k < 2; k++) { const x = 8 + k * 64, w = 54; b.rect(x, 8 + k * 6, w, 72, .2); b.frame(x, 8 + k * 6, w, 72); for (let r = 0; r < 7; r++) { b.line(x, 16 + k * 6 + r * 9, x + w, 16 + k * 6 + r * 9, 1); for (let c = 0; c < 5; c++) b.rect(x + 3 + c * 10, 10 + k * 6 + r * 9, 6, 5, (k === 1 && r === 3 && c === 3) ? 0 : (b.r() > .8 ? .3 : 1)); } } person(b, 108, 47, .2, 1); b.vignette(.6); };
  S.library = b => { b.fill(.4); for (let s = 0; s < 3; s++) { const x0 = s * 44; b.rect(x0, 4, 40, 72, .15); b.frame(x0, 4, 40, 72); for (let r = 0; r < 6; r++) { b.line(x0, 4 + r * 12, x0 + 40, 4 + r * 12, 1); let x = x0 + 2; while (x < x0 + 38) { const w = 2 + Math.floor(b.r() * 3), hh = 7 + Math.floor(b.r() * 4); b.rect(x, 4 + r * 12 + 12 - hh, w, hh, b.r() > .5 ? 1 : .6); x += w + 1; } } } b.rect(46, 30, 36, 50, .97); for (let k = 0; k < 7; k++) b.rect(60, 40 + k * 2, 8, 1, 0); person(b, 64, 40, .7, 1, { hair: true }); b.vignette(.8); };
  S.forest = b => { b.fill(.2); b.grad(0, 0, b.w, 80, .1, .45); for (let l = 0; l < 3; l++) { b.r(); for (let k = 0; k < 7; k++) { const x = b.r() * 128, w = 2 + l * 2 + b.r() * 3; b.rect(Math.round(x), 0, Math.round(w), 80, .5 + l * .25); for (let j = 0; j < 4; j++) { const yy = b.r() * 50; b.line(x, yy, x + (b.r() - .5) * 30, yy - 10, .5 + l * .25); } } } b.rect(0, 60, 128, 20, .4); b.noise(0, 40, 128, 40, .3); person(b, 80, 34, .5, 1, { hair: true }); b.line(80, 34, 80, 6, 1); b.vignette(.9); };
  S.dam = b => { sky(b, 40, 1, .6); moon(b, 64, 14, 9); b.rect(0, 40, 128, 40, .55); for (let k = 0; k < 40; k++) { const y = 42 + k; b.line(64 - k * 1.5, y, 64 + k * 1.5, y, k % 3 ? .45 : .7); } b.rect(0, 30, 22, 50, .9); b.hatch(0, 30, 22, 50, 3, 0, 0); b.rect(56, 34, 3, 12, 1); b.rect(69, 34, 3, 12, 1); b.rect(52, 33, 24, 2, 1); eye(b, 64, 62, 12, 5, 2); b.vignette(.8); };
  // 事件用の絵
  S.phone = b => { b.fill(.85); b.rect(44, 6, 40, 70, .15); b.frame(44, 6, 40, 70); b.rect(50, 14, 28, 36, .05); b.frame(50, 14, 28, 36); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) b.rect(54 + c * 8, 18 + r * 8, 5, 5, 1); b.rect(48, 52, 6, 20, 1); b.line(51, 72, 30, 78, 1, 2); b.scratch(20, 0, 0, 128, 80, 6, 1); b.speed(64, 40, 40, 40, 1); };
  S.mirror = b => { b.fill(.25); b.ellipse(64, 40, 28, 36, .95); b.ring(64, 40, 28, 36, 1); b.ring(64, 40, 30, 38, 1); person(b, 64, 22, 1, 1, { hair: true }); b.ellipse(60, 21, 1, 1, 0); b.ellipse(68, 21, 1, 1, 0); b.line(60, 26, 68, 27, 0); for (let k = 0; k < 6; k++) b.line(64, 40, 64 + (b.r() - .5) * 60, 40 + (b.r() - .5) * 70, .6); b.vignette(.8); };
  S.letter = b => { b.fill(.6); b.hatch(0, 0, 128, 80, 3, 1, 1); b.rect(30, 8, 68, 64, .05); b.frame(30, 8, 68, 64); for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (b.r() > .25) b.rect(90 - c * 6, 14 + r * 6, 2 + Math.floor(b.r() * 2), 4, b.r() > .9 ? .6 : 1); b.ellipse(80, 62, 5, 3, 1); b.line(80, 62, 84, 72, 1, 2); };
  S.eye = b => { b.fill(1); eye(b, 64, 40, 44, 22, -6); b.speed(64, 40, 80, 48, 0); b.scratch(20, 0, 0, 128, 80, 5, 0); };
  S.well = b => { sky(b, 50, .95, .6); trees(b, 8, 50, 30, 1); ground(b, 56, .7); b.ellipse(64, 50, 26, 8, 1); b.ellipse(64, 50, 22, 6, 1); b.rect(38, 50, 52, 20, .3); b.frame(38, 50, 52, 20); b.hatch(38, 50, 52, 20, 4, 1, 0); for (let k = 0; k < 5; k++) b.line(56 + k * 3, 50, 54 + k * 4, 38 - b.r() * 6, 0, 2); b.vignette(.7); };
  S.door = b => { b.fill(.35); b.hatch(0, 0, 128, 80, 4, .8, 0); b.rect(44, 6, 40, 74, .1); b.frame(44, 6, 40, 74); b.rect(52, 6, 32, 74, 1); b.rect(48, 42, 3, 3, 1); for (let k = 0; k < 4; k++) b.rect(54 + k * 6, 40 + (k % 2) * 3, 4, 2, 0); b.ellipse(66, 28, 2, 2, 0); b.vignette(.6); };
  S.hand = b => { b.fill(.15); b.rect(0, 50, 128, 30, .5); for (let k = 0; k < 6; k++) b.line(0, 52 + k * 5, 128, 52 + k * 5 + (b.r() - .5) * 4, .8); for (let f = 0; f < 5; f++) { const x = 46 + f * 9, top = 10 + Math.abs(f - 2) * 6; b.rect(x, top, 6, 50 - top, .05); b.frame(x, top, 6, 50 - top); b.rect(x + 1, top, 4, 3, .4); } b.rect(44, 40, 48, 20, .05); b.frame(44, 40, 48, 20); b.scratch(12, 44, 30, 48, 30, 4, 1); };
  S.doll = b => { b.fill(.9); b.hatch(0, 0, 128, 80, 3, .6, .5); b.ellipse(64, 30, 18, 20, .05); b.ring(64, 30, 18, 20, 1); for (let k = -16; k <= 16; k += 2) b.line(64 + k, 12, 64 + k * 1.3, 50, 1); b.rect(48, 16, 32, 10, 1); b.ellipse(57, 30, 3, 4, 1); b.ellipse(71, 30, 3, 4, 1); b.set(56, 29, 0); b.set(70, 29, 0); b.line(60, 40, 68, 40, 1); b.line(57, 33, 56, 40, .6); b.poly([[46, 50], [82, 50], [92, 80], [36, 80]], .3); b.hatch(36, 50, 56, 30, 4, 1, -.5); b.vignette(.6); };
  S.dawn = b => { b.grad(0, 0, 128, 45, .55, 0); b.ellipse(64, 46, 16, 16, 0); b.ring(64, 46, 17, 17, .4); for (let k = 0; k < 18; k++) { const a = Math.PI + k / 17 * Math.PI; b.line(64 + Math.cos(a) * 20, 46 + Math.sin(a) * 20, 64 + Math.cos(a) * 60, 46 + Math.sin(a) * 60, .35); } b.rect(0, 46, 128, 34, .45); for (let k = 0; k < 12; k++) b.line(64 - 3 - k * 2, 48 + k * 2.5, 64 + 3 + k * 2, 48 + k * 2.5, .05); person(b, 30, 50, .9, 1); };
  S.abyss = b => { b.fill(1); for (let k = 0; k < 40; k++) b.ring(64, 40, 4 + k * 3, 2 + k * 1.6, k % 2 ? .9 : .7); eye(b, 64, 40, 10, 6, 0); for (let k = 0; k < 7; k++) eye(b, 10 + b.r() * 108, 6 + b.r() * 68, 3 + b.r() * 4, 2 + b.r() * 2, 0, false); };
  S.madness = b => { b.fill(.95); b.scratch(160, 0, 0, 128, 80, 14, .1); for (let k = 0; k < 6; k++) { const x = 15 + k * 20, y = 20 + b.r() * 40; b.ellipse(x, y, 7, 9, .05); b.ellipse(x - 3, y - 2, 1, 2, 1); b.ellipse(x + 3, y - 2, 1, 2, 1); b.ellipse(x, y + 4, 4, 1 + b.r() * 3, 1); } };
  S.death = b => { b.fill(.95); b.grad(0, 40, 128, 40, .9, 1); for (let k = 0; k < 30; k++) b.line(b.r() * 128, 0, b.r() * 128, 80, .8); S.hand ? null : 0; b.rect(56, 22, 16, 58, .1); b.frame(56, 22, 16, 58); for (let f = 0; f < 4; f++) { b.rect(54 + f * 5, 8 + f % 2 * 3, 4, 16, .1); b.frame(54 + f * 5, 8 + f % 2 * 3, 4, 16); } };

  // ---- 敵 ----
  // ---- 描き込み用の部品 ----
  function sphere(b, cx, cy, rx, ry, base, amp, lx = -.45, ly = -.55) {
    const CX = (cx + .5) * K, CY = (cy + .5) * K, RX = rx * K, RY = ry * K;
    for (let Y = Math.floor(CY - RY); Y <= CY + RY; Y++) for (let X = Math.floor(CX - RX); X <= CX + RX; X++) {
      const nx = (X - CX) / RX, ny = (Y - CY) / RY, r2 = nx * nx + ny * ny; if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2), lit = Math.max(0, nx * lx + ny * ly + nz * .7);
      b.px(X, Y, Math.min(1, Math.max(0, base + amp * (1 - lit))));
    }
  }
  function cyl(b, x0, y0, x1, y1, base, amp) { const X0 = Math.round(x0 * K), X1 = Math.round(x1 * K), Y0 = Math.round(y0 * K), Y1 = Math.round(y1 * K); for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) { if (b.d[Y * b.W + X] < 0) continue; const u = (X - X0) / Math.max(1, X1 - X0) * 2 - 1; b.px(X, Y, Math.min(1, base + amp * (Math.abs(u + .35) ** 1.6))); } }
  function glow(b, cx, cy, r, v0, v1) { const CX = cx * K, CY = cy * K, R = r * K; for (let Y = 0; Y < b.H; Y++) for (let X = 0; X < b.W; X++) { const d = Math.min(1, Math.hypot(X - CX, Y - CY) / R); b.px(X, Y, v0 + (v1 - v0) * d * d); } }
  function curve(b, x0, y0, cx, cy, x1, y1, v, th = 1) { const n = 14; let p = [x0, y0]; for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; const q = [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]; b.line(p[0], p[1], q[0], q[1], v, th); p = q; } }
  function strands(b, cx, top, w, n, len, v, sway = 6) { for (let k = 0; k < n; k++) { const t = k / (n - 1) - .5, x0 = cx + t * w * .6, x1 = cx + t * w * 1.3 + (b.r() - .5) * sway, l = len * (.75 + b.r() * .35); curve(b, x0, top, x0 + t * w * .9 + (b.r() - .5) * sway, top + l * .5, x1, top + l, v); } }
  function fur(b, cx, cy, rx, ry, n, len, v) { for (let k = 0; k < n; k++) { const a = b.r() * Math.PI * 2, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, l = len * (.4 + b.r()); b.line(x, y, x + Math.cos(a + (b.r() - .5)) * l, y + Math.sin(a + (b.r() - .5)) * l, v); } }
  function folds(b, x0, y0, x1, y1, n, v) { for (let k = 0; k < n; k++) { const x = x0 + b.r() * (x1 - x0), y = y0 + b.r() * (y1 - y0) * .5, l = (y1 - y0) * (.3 + b.r() * .5); curve(b, x, y, x + (b.r() - .5) * 8, y + l / 2, x + (b.r() - .5) * 6, Math.min(y1, y + l), v); } }
  function socket(b, x, y, rx, ry, pupil = true) { sphere(b, x, y, rx + 1, ry + 1, .55, .45); b.ellipse(x, y, rx, ry, .97); if (pupil) { b.ellipse(x, y, Math.max(.6, rx * .3), Math.max(.6, ry * .4), .05); } }
  function teeth(b, x, y, w, h, n) { b.ellipse(x, y, w, h, 1); for (let k = 0; k < n; k++) { const tx = x - w + (k + .5) * (2 * w / n); b.poly([[tx - w / n * .8, y - h], [tx + w / n * .8, y - h], [tx, y - h * .1]], .08); b.poly([[tx - w / n * .7, y + h], [tx + w / n * .7, y + h], [tx + .3, y + h * .2]], .12); } }
  function rainLines(b, n, v = .9) { for (let k = 0; k < n; k++) { const x = b.r() * b.w * 1.2, y = b.r() * b.h; b.line(x, y, x - 3, y + 9, v); } }

  // ---- 敵 ----
  const E = {};
  E.ghost = (b, o) => {
    glow(b, 40, 30, 70, .35, .92); rainLines(b, 90, .75);
    if (o.umbrella) { sphere(b, 40, 14, 36, 13, .55, .4); b.rect(0, 14, 80, 14, 0); b.rect(0, 14, 80, 14, .55); for (let k = 0; k < 9; k++) curve(b, 40, 2, 40 + (k - 4) * 5, 6, 40 + (k - 4) * 9, 14, 1); b.line(40, 2, 40, 44, 1, 1.5); for (let k = 0; k < 9; k++) b.line(40 + (k - 4) * 9, 14, 40 + (k - 4) * 9 + 1, 17, 1); b.rect(0, 15, 80, 10, .3); }
    b.poly([[25, 36], [55, 36], [66, 80], [14, 80]], .55); { const sv = b.d.slice(); cyl(b, 14, 36, 66, 80, .45, .55); for (let i = 0; i < sv.length; i++) if (Math.abs(sv[i] - .55) > .001) b.d[i] = sv[i]; } folds(b, 18, 40, 62, 80, 14, 1); curve(b, 30, 38, 40, 52, 50, 38, .05); b.line(40, 52, 40, 80, 1);
    strands(b, 40, 9, 24, 42, 64, 1, 8);
    sphere(b, 40, 25, 7.5, 10, .02, .45, -.2, -.6);
    strands(b, 40, 9, 16, 22, 14, 1, 2);
    if (!o.faceless) { socket(b, 36.5, 25, 2, 1.4); socket(b, 43.5, 25, 2, 1.4); b.ellipse(40, 32, 1.6, 2.2, .95); b.line(36, 27, 35.5, 33, .7); b.line(44, 27, 44.5, 31, .7); }
    else { for (let k = 0; k < 5; k++) b.line(35, 22 + k * 2.5, 45, 22.5 + k * 2.5, .6); }
    b.vignette(.6);
  };
  E.dog = (b, o) => {
    glow(b, 40, 46, 60, .12, .7); b.hatch(0, 62, 80, 18, 2, .9, .2);
    for (let k = 0; k < 4; k++) { const x = 18 + k * 11 + (k > 1 ? 4 : 0); b.line(x, 52, x - 1, 70, .9, 2.4); b.line(x - 1, 70, x + 2, 73, .9, 1.5); }
    sphere(b, 36, 46, 24, 11, .55, .45, -.2, -.8); fur(b, 36, 46, 24, 11, 220, 3.5, 1);
    for (let k = 0; k < 6; k++) curve(b, 26 + k * 4, 40, 27 + k * 4, 46, 25 + k * 4, 54, .95);
    sphere(b, 62, 36, 10, 8, .5, .45); fur(b, 62, 36, 10, 8, 90, 2.5, 1);
    b.poly([[54, 30], [55, 18], [61, 28]], .9); b.poly([[63, 28], [67, 17], [70, 29]], .9);
    b.poly([[64, 38], [79, 37], [78, 44], [64, 44]], .7); teeth(b, 71, 41, 7, 2, 7);
    socket(b, 64, 33, 2.4, 1.6); for (let k = 0; k < 4; k++) b.line(70 + k * 2, 44, 70 + k * 2 + (b.r() - .5), 50 + b.r() * 6, .8);
    curve(b, 13, 44, 4, 36, 6, 24, .9, 2); b.vignette(.7);
  };
  E.swarm = (b, o) => {
    glow(b, 40, 40, 55, .08, .6);
    for (let k = 0; k < 170; k++) { const a = b.r() * Math.PI * 2, r = Math.pow(b.r(), .7) * 36; const x = 40 + Math.cos(a) * r, y = 40 + Math.sin(a) * r * .8, d = b.r() * Math.PI;
      sphere(b, x, y, 1.6, 1.1, .6, .4); for (let l = -1; l <= 1; l++) { b.line(x, y, x + Math.cos(d + l * .5) * 3, y + Math.sin(d + l * .5) * 3, 1); b.line(x, y, x - Math.cos(d + l * .5) * 3, y - Math.sin(d + l * .5) * 3, 1); } }
    socket(b, 40, 40, 6, 4); b.vignette(.5);
  };
  E.human = (b, o) => {
    const dk = !!o.dark; glow(b, 40, 22, 70, dk ? .55 : .05, dk ? .98 : .6);
    for (let k = 0; k < 7; k++) b.line(k * 13, 0, k * 13 - 4, 80, dk ? .9 : .35);
    b.poly([[23, 30], [57, 30], [65, 80], [15, 80]], .55); { const sv = b.d.slice(); cyl(b, 15, 30, 65, 80, .35, .6); for (let i = 0; i < sv.length; i++) if (Math.abs(sv[i] - .55) > .001) b.d[i] = sv[i]; }
    folds(b, 18, 34, 62, 80, 18, 1); b.line(40, 31, 40, 80, 1); for (let k = 0; k < 4; k++) b.ellipse(41.5, 40 + k * 9, .8, .8, 1);
    curve(b, 23, 32, 13, 48, 11, 64, .7, 4); curve(b, 57, 32, 67, 48, 69, 64, .7, 4);
    for (const hx of [11, 69]) for (let f = 0; f < 4; f++) b.line(hx - 1.5 + f, 64, hx - 2 + f * 1.3, 70 + (f % 2) * 2, 1, 1.2);
    if (o.stitched) { for (let k = 0; k < 6; k++) { curve(b, 26, 36 + k * 7, 40, 34 + k * 7 + (b.r() - .5) * 4, 54, 36 + k * 7, 1); for (let j = 0; j < 9; j++) b.line(27.5 + j * 3, 34.5 + k * 7, 28.5 + j * 3, 38 + k * 7, .05); } }
    if (o.headless) { sphere(b, 40, 28, 7, 3, .3, .5); b.ellipse(40, 27, 4, 1.6, 1); for (let k = 0; k < 5; k++) b.line(37 + k * 1.5, 27, 37 + k * 1.5 + (b.r() - .5), 33 + b.r() * 8, .9); }
    else {
      b.rect(37, 24, 6, 7, .5); sphere(b, 40, 17, 9.5, 11.5, .05, .5);
      if (o.cap) { sphere(b, 40, 8, 10, 4, .55, .4); b.rect(29, 9, 25, 2.2, .95); }
      else strands(b, 40, 5, 20, 26, 9, 1, 2);
      if (o.grin) { teeth(b, 40, 22, 8, 2.6, 9); curve(b, 31, 20, 28, 16, 30, 13, 1); curve(b, 49, 20, 52, 16, 50, 13, 1); socket(b, 35.5, 14, 2.2, 1.6); socket(b, 44.5, 14, 2.2, 1.6); }
      else if (o.faceless) { for (let k = 0; k < 4; k++) curve(b, 33, 12 + k * 3, 40, 13 + k * 3 + (b.r() - .5) * 2, 47, 12 + k * 3, .5); }
      else { socket(b, 36, 15, 2, 1); socket(b, 44, 15, 2, 1); b.line(40, 16, 39, 20, .8); b.line(37, 23, 43, 23, 1); b.line(31, 10, 33, 18, .5); }
    }
    b.vignette(.6);
  };
  E.dolls = (b, o) => {
    b.fill(.9); for (let k = 0; k < 3; k++) { b.rect(0, 26 + k * 27, 80, 2, .4); b.hatch(0, 28 + k * 27, 80, 3, 1.5, .98, 0); }
    for (let k = 0; k < 6; k++) { const x = 13 + (k % 3) * 27, y = 12 + Math.floor(k / 3) * 34, tilt = (b.r() - .5) * 3;
      b.poly([[x - 8, y + 9], [x + 8, y + 9], [x + 11, y + 26], [x - 11, y + 26]], .55); folds(b, x - 9, y + 10, x + 9, y + 26, 5, 1); for (let j = 0; j < 4; j++) b.ellipse(x - 5 + j * 3.5, y + 16 + (j % 2) * 4, .9, .9, .05);
      sphere(b, x + tilt, y, 7, 8, .02, .35); b.rect(x - 7 + tilt, y - 8, 14, 4, .97); strands(b, x + tilt, y - 7, 15, 14, 13, 1, 1);
      socket(b, x - 2.6 + tilt, y + 1, 1.3, 1.7); socket(b, x + 2.6 + tilt, y + 1, 1.3, 1.7); b.ellipse(x + tilt, y + 5, .8, .5, .9); if (k % 2) b.line(x - 2 + tilt, y + 3, x - 2.5 + tilt, y + 8, .8); }
    b.vignette(.7);
  };
  E.tree = (b, o) => {
    glow(b, 40, 40, 60, o.dark ? .5 : .12, .85); for (let k = 0; k < 40; k++) { const x = b.r() * 80; b.line(x, 80, x + (b.r() - .5) * 3, 72 - b.r() * 6, .9); }
    for (let k = 0; k < 9; k++) { const y = 6 + k * 7, s = k % 2 ? 1 : -1, ex = 40 + s * (26 + b.r() * 16); curve(b, 40, y + 4, 40 + s * 14, y - 2, ex, y - 10 - b.r() * 6, .9, 2.2); curve(b, (40 + ex) / 2, y - 2, (40 + ex) / 2 + s * 4, y - 8, (40 + ex) / 2 + s * 8, y - 14, .9, 1); }
    sphere(b, 40, 50, 9, 40, .5, .45); for (let k = 0; k < 18; k++) { const x = 32 + k; curve(b, x, 0, x + (b.r() - .5) * 4, 40, x + (b.r() - .5) * 3, 80, 1); }
    sphere(b, 40, 30, 6.5, 8.5, .1, .5); socket(b, 37.4, 28.5, 1.5, 2); socket(b, 42.6, 28.5, 1.5, 2); b.ellipse(40, 34.5, 1.8, 2.8, .98);
    strands(b, 40, 21, 14, 18, 30, 1, 4); if (o.dark) for (let k = 0; k < 6; k++) { const x = 8 + k * 13; b.line(x, 0, x, 30 + b.r() * 10, 1); b.ring(x, 34 + b.r() * 6, 2.5, 3, 1); }
    b.vignette(.6);
  };
  E.face = (b, o) => {
    glow(b, 40, 40, 60, .4, .95); sphere(b, 40, 40, 31, 35, .02, .62);
    for (let k = 0; k < 6; k++) curve(b, 20, 16 + k * 3, 40, 12 + k * 3, 60, 16 + k * 3, .55);
    for (const ex of [27, 53]) { curve(b, ex - 10, 24, ex, 19, ex + 10, 24, 1); socket(b, ex, 30, 8, 5); eye(b, ex, 30, 7, 4, ex < 40 ? 2 : -2); for (let k = 0; k < 4; k++) curve(b, ex - 8, 37 + k * 1.5, ex, 39 + k * 1.5, ex + 8, 37 + k * 1.5, .6); }
    b.line(40, 34, 37, 46, .7); b.line(37, 46, 43, 47, .8); teeth(b, 40, 59, 16, 7, 11); for (let k = 0; k < 6; k++) b.line(26 + k * 6, 66, 26 + k * 6, 72 + b.r() * 6, .9);
    if (o.bars) for (let k = 0; k < 8; k++) { sphere(b, 5 + k * 10, 40, 1.8, 45, .55, .45); }
    b.vignette(.5);
  };
  E.page = (b, o) => {
    glow(b, 40, 40, 60, .3, .85);
    for (let k = 0; k < 16; k++) { const x = 6 + b.r() * 56, y = 4 + b.r() * 60, a = (b.r() - .5) * .8, c = Math.cos(a), s = Math.sin(a), P = [[0, 0], [16, 0], [16, 20], [0, 20]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
      b.poly(P, .06); for (let i = 0; i < 4; i++) b.line(P[i][0], P[i][1], P[(i + 1) % 4][0], P[(i + 1) % 4][1], 1); for (let j = 0; j < 7; j++) { const t = (j + 1) / 8; b.line(P[0][0] + (P[3][0] - P[0][0]) * t + 2 * c, P[0][1] + (P[3][1] - P[0][1]) * t + 2 * s, P[1][0] + (P[2][0] - P[1][0]) * t - 3 * c, P[1][1] + (P[2][1] - P[1][1]) * t - 3 * s, .9); } }
    sphere(b, 40, 46, 16, 12, .6, .4); teeth(b, 40, 47, 12, 6, 10); socket(b, 40, 22, 7, 4.5); eye(b, 40, 22, 6, 3.5, 0);
    b.vignette(.6);
  };
  E.fish = (b, o) => {
    glow(b, 40, 30, 60, .2, .8); for (let k = 0; k < 12; k++) curve(b, 0, 60 + k * 1.8, 40, 58 + k * 1.8 + (b.r() - .5) * 3, 80, 61 + k * 1.8, k % 3 ? .8 : .1);
    sphere(b, 40, 44, 17, 30, .25, .55); for (let r = 0; r < 12; r++) for (let c = 0; c < 8; c++) { const x = 27 + c * 3.6 + (r % 2) * 1.8, y = 30 + r * 3.6; curve(b, x - 1.8, y, x, y + 2.2, x + 1.8, y, .95); }
    sphere(b, 40, 22, 12, 9, .15, .5); for (let k = 0; k < 4; k++) curve(b, 30 + k, 26, 32 + k, 29, 30 + k, 32, 1);
    socket(b, 33, 21, 3.8, 3.8); socket(b, 47, 21, 3.8, 3.8); b.ellipse(33, 21, 1.4, 1.4, 1); b.ellipse(47, 21, 1.4, 1.4, 1); teeth(b, 40, 28, 7, 1.6, 9);
    curve(b, 24, 38, 12, 46, 4, 58, .6, 3); curve(b, 56, 38, 68, 46, 76, 58, .6, 3); for (const hx of [4, 76]) for (let f = 0; f < 4; f++) b.line(hx, 58, hx - 3 + f * 2, 64, 1);
    b.vignette(.6);
  };
  E.meat = (b, o) => {
    b.fill(.7); b.rect(5, 3, 70, 74, .25); b.hatch(5, 3, 70, 74, 2.5, .55, 0); b.frame(5, 3, 70, 74); b.frame(7, 5, 66, 70);
    for (let k = 0; k < 3; k++) { const x = 17 + k * 23; b.line(x, 5, x, 16, 1, 1.2); b.ring(x, 17, 1.5, 1.5, 1); sphere(b, x, 34, 9, 16, .3, .55); for (let j = 0; j < 7; j++) curve(b, x - 7, 25 + j * 3.2, x, 27 + j * 3.2, x + 7, 25 + j * 3.2, 1); }
    sphere(b, 40, 61, 19, 11, .35, .55); fur(b, 40, 61, 19, 11, 60, 2, 1); socket(b, 33, 58, 3, 2.2); socket(b, 47, 58, 3, 2.2); teeth(b, 40, 66, 8, 2, 8);
    b.vignette(.5);
  };
  E.boss = (b, o) => {
    glow(b, 40, 44, 60, .3, 1); b.speed(40, 44, 70, 34, .15);
    sphere(b, 40, 48, 36, 32, .35, .55); fur(b, 40, 48, 36, 32, 260, 4, 1);
    for (let k = 0; k < 20; k++) { const x = 6 + k * 3.6; curve(b, x, 70, x + (b.r() - .5) * 14, 76, x + (b.r() - .5) * 18, 80, 1, 1.8); }
    const pts = [[40, 40, 12, 7], [22, 28, 5, 3], [58, 28, 5, 3], [16, 50, 4, 3], [64, 50, 4, 3], [40, 20, 4, 2.4], [29, 62, 3.5, 2.2], [51, 62, 3.5, 2.2], [30, 20, 2.5, 1.6], [50, 20, 2.5, 1.6], [12, 38, 2.5, 1.6], [68, 38, 2.5, 1.6]];
    for (const p of pts) { socket(b, p[0], p[1], p[2] + 1, p[3] + 1, false); eye(b, p[0], p[1], p[2], p[3], 0); for (let k = 0; k < 3; k++) curve(b, p[0] - p[2] - 1, p[1] + p[3] + 1 + k * 1.2, p[0], p[1] + p[3] + 2.5 + k * 1.2, p[0] + p[2] + 1, p[1] + p[3] + 1 + k * 1.2, .6); }
    b.vignette(.4);
  };

  function draw(canvas, id, opt = {}) {
    const [kind, ...mods] = String(id || 'unknown').split(':');
    const isEnemy = opt.enemy || !!E[kind];
    const w = isEnemy ? 80 : 128, h = 80;
    const b = new Buf(w, h, rng(hash(id + (opt.seed || ''))));
    const o = {}; mods.forEach(m => o[m] = true);
    if (isEnemy && E[kind]) E[kind](b, o);
    else if (S[kind]) S[kind](b, o);
    else abstract(b);
    if (o.dark && !isEnemy) b.vignette(1.4);
    render(canvas, b);
  }
  function abstract(b) { b.fill(.9); b.scratch(80, 0, 0, b.w, b.h, 10, .2); for (let k = 0; k < 5; k++) b.ring(b.w / 2, b.h / 2, 6 + k * 7, 4 + k * 5, 1); eye(b, b.w / 2, b.h / 2, 10, 6, 0); b.vignette(.8); }
  // 濃淡をペン画に変換：濃さに応じて線を重ね（ハッチング→クロスハッチング→ベタ）、形の境目に輪郭線を引く
  function blur(src, W, H, r) {
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
    for (let y = 0; y < H; y++) { let s = 0; for (let i = -r; i <= r; i++) s += src[y * W + Math.min(W - 1, Math.max(0, i))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = s / n; const a = Math.min(W - 1, x + r + 1), b = Math.max(0, x - r); s += src[y * W + a] - src[y * W + b]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[Math.min(H - 1, Math.max(0, i)) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = s / n; const a = Math.min(H - 1, y + r + 1), b = Math.max(0, y - r); s += tmp[a * W + x] - tmp[b * W + x]; } }
    return out;
  }
  const LAYERS = [
    { a: Math.PI * .28, sp: 3.6, th: .08, len: 26 },
    { a: -Math.PI * .22, sp: 3.9, th: .3, len: 22 },
    { a: Math.PI * .04, sp: 3.3, th: .5, len: 18 },
    { a: Math.PI * .56, sp: 3.0, th: .68, len: 14 },
  ].map(L => ({ ...L, c: Math.cos(L.a), s: Math.sin(L.a) }));
  const fract = v => v - Math.floor(v);
  const h1 = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
  function render(canvas, b) {
    const W = b.W, H = b.H; canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d'); const img = ctx.createImageData(W, H); const D = img.data;
    const tone = blur(blur(b.d, W, H, 2), W, H, 2);
    const edgeSrc = blur(b.d, W, H, 1);
    const seed = b.r() * 1000;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; const t = Math.pow(tone[i], 1.7) * .97;
      // 手描きらしい線のゆらぎ（ゆるやかな曲がり＋細かな震え）
      const wob = Math.sin(x * .011 + y * .007 + seed) * 4 + Math.sin(x * .043 + Math.sin(y * .021 + seed) * 2.1) * 1.1 + Math.sin(y * .09 + x * .05) * .35;
      let ink = 0;
      for (let li = 0; li < LAYERS.length; li++) {
        const L = LAYERS[li]; if (t <= L.th) continue;
        const k = Math.min(1, (t - L.th) / .3);
        const p = x * L.c + y * L.s + wob; const idx = Math.floor(p / L.sp); let d = p - idx * L.sp; d = Math.min(d, L.sp - d);
        const w = k * L.sp * .28 + .15;
        // 一本ごとに長さの違う筆致に切る（濃いところほど途切れが少ない）
        const q = -x * L.s + y * L.c; const ph = fract(q / (L.len * (.6 + h1(idx + li * 97)) ) + h1(idx * 3.7 + li));
        const gap = .22 * (1 - k * .8); if (ph < gap) continue;
        const taper = Math.min(1, (ph - gap) * 6, (1 - ph) * 6);
        ink = Math.max(ink, Math.min(1, Math.max(0, w * (.5 + .5 * taper) - d + .55)));
      }
      if (t > .86) ink = Math.max(ink, Math.min(1, (t - .86) * 9));
      // 輪郭線
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1) {
        const gx = edgeSrc[i + 1] - edgeSrc[i - 1], gy = edgeSrc[i + W] - edgeSrc[i - W];
        const g = Math.hypot(gx, gy); if (g > .12) ink = Math.max(ink, Math.min(1, (g - .12) * 5));
      }
      // 紙の質感
      const paper = 1 - ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 * .06;
      const pr = 236 * paper, pg = 230 * paper, pb = 214 * paper;
      D[i * 4] = pr + (14 - pr) * ink; D[i * 4 + 1] = pg + (12 - pg) * ink; D[i * 4 + 2] = pb + (12 - pb) * ink; D[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const cache = new Map();
  function canvas(id, opt = {}) {
    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(String(id))) { const im = document.createElement('img'); im.className = 'art' + (opt.enemy ? ' enemy' : ''); im.src = id; im.alt = ''; return im; }
    const c = document.createElement('canvas'); c.className = 'art' + (opt.enemy || E[String(id).split(':')[0]] ? ' enemy' : '');
    const key = id + '|' + (opt.enemy ? 1 : 0);
    let src = cache.get(key);
    if (!src) { src = document.createElement('canvas'); draw(src, id, opt); cache.set(key, src); if (cache.size > 40) cache.delete(cache.keys().next().value); }
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c;
  }
  return { draw, canvas, scenes: Object.keys(S), enemies: Object.keys(E) };
})();
