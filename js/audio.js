/* 恐怖の町 - 音（すべてブラウザの中で合成。音のファイルは使わない）
   BGM：ピアノ風・オルゴール風・琴風の音色で、旋律と不協和な和音をループ演奏し、低い持続音を下に敷く
   効果音：悲鳴・ドアのきしみ・足音・水・鐘・風など。事件データの "sfx" で名前を指定する */
'use strict';
const Snd = (() => {
  const KEY = 'kyoufu_sound';
  let on = localStorage.getItem(KEY) !== '0';
  let ctx = null, G = null, noiseBuf = null;
  let want = null, seq = null; const hist = []; let played = 0;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- 音の通り道 ---------- */
  function impulse(c, sec = 3.4, decay = 2.8) {
    const len = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function graph(c) {
    const g = {};
    g.master = c.createGain(); g.master.gain.value = .9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = .01; comp.release.value = .3;
    g.master.connect(comp).connect(c.destination);
    g.verb = c.createConvolver(); g.verb.buffer = impulse(c); const vg = c.createGain(); vg.gain.value = .5; g.verb.connect(vg).connect(g.master);
    g.music = c.createGain(); g.music.gain.value = .3; g.music.connect(g.master);
    const ms = c.createGain(); ms.gain.value = .7; g.music.connect(ms).connect(g.verb);
    g.sfx = c.createGain(); g.sfx.gain.value = .8; g.sfx.connect(g.master);
    const ss = c.createGain(); ss.gain.value = .3; g.sfx.connect(ss).connect(g.verb);
    return g;
  }
  function noise(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate && noiseBuf._c === c) return noiseBuf;
    const len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; b._c = c; noiseBuf = b; return b;
  }

  /* ---------- 楽器 ---------- */
  function env(c, t, vol, a, d, sus, rel, len) {
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(.0001, vol * sus), t + a + d); g.gain.setValueAtTime(Math.max(.0001, vol * sus), t + Math.max(a + d, len));
    g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(a + d, len) + rel); return g;
  }
  function partials(c, dest, t, f, list, stop) { for (const [r, type, amp, det] of list) { const o = c.createOscillator(); o.type = type; o.frequency.value = f * r; if (det) o.detune.value = det; const og = c.createGain(); og.gain.value = amp; o.connect(og).connect(dest); o.start(t); o.stop(t + stop); } }
  const INST = {
    piano(c, dest, t, m, dur, vol) {
      const f = mtof(m), lp = c.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(8000, f * 7), t); lp.frequency.exponentialRampToValueAtTime(Math.max(220, f * 1.6), t + dur + 1.2);
      const g = env(c, t, vol, .005, .4, .3, 1.4, dur); lp.connect(g).connect(dest);
      partials(c, lp, t, f, [[1, 'triangle', 1], [1, 'triangle', .5, 4], [2, 'sine', .3, -3], [3, 'sine', .1], [4.02, 'sine', .05]], dur + 1.6);
    },
    box(c, dest, t, m, dur, vol) {
      const f = mtof(m + 12), g = env(c, t, vol * .8, .002, .25, .2, 1.1, .1); g.connect(dest);
      partials(c, g, t, f, [[1, 'sine', 1], [4.1, 'sine', .25], [6.3, 'sine', .08]], 1.6);
    },
    koto(c, dest, t, m, dur, vol) {
      const f = mtof(m), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
      lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.2, t + .6);
      const g = env(c, t, vol, .003, .5, .15, 1, dur * .6); lp.connect(g).connect(dest);
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.012, t); o.frequency.exponentialRampToValueAtTime(f, t + .08); o.connect(lp); o.start(t); o.stop(t + dur + 1.2);
    },
  };
  function drone(c, dest, m, deep) {
    const g = c.createGain(); g.gain.value = .0001; g.gain.setTargetAtTime(deep ? .05 : .045, c.currentTime, 2); g.connect(dest);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(g);
    const nodes = [];
    const add = (type, f, amp) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const og = c.createGain(); og.gain.value = amp; o.connect(og).connect(lp); o.start(); nodes.push(o); };
    add('sine', mtof(m), 1); add('sawtooth', mtof(m) * 1.003, .25); add('sine', mtof(m + 6) * .5, .18); // 増4度でうなる
    if (deep) add('sine', mtof(m - 12), .8);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .09; lg.gain.value = 120; lfo.connect(lg).connect(lp.frequency); lfo.start(); nodes.push(lfo);
    return { stop(at) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(.0001, at, .5); nodes.forEach(n => { try { n.stop(at + 3); } catch (e) { } }); } };
  }

  /* ---------- 曲（拍の長さ付きの旋律と和音） ---------- */
  const T = {
    title: { bpm: 50, inst: 'piano', drone: 38,
      lead: [[74, 2], [75, 1], [74, 1], [73, 2], [0, 1], [69, 1], [70, 1.5], [69, .5], [68, 2], [0, 2], [62, 2], [74, 2], [77, 1], [76, 1], [75, 3], [70, 1], [69, 1], [68, 1], [67, 1], [66, 1], [62, 4]],
      chords: [[[50, 57, 63], 4], [[46, 53, 64], 4], [[43, 50, 61], 4], [[45, 52, 58], 4], [[50, 57, 63], 4], [[46, 53, 63, 68], 4], [[44, 51, 57], 4], [[38, 50, 56, 63], 4]] },
    morning: { bpm: 62, inst: 'box', drone: 45,
      lead: [[81, 1], [76, 1], [77, 1], [76, 1], [75, 2], [76, 1], [72, 1], [74, 1], [72, 1], [71, 1], [70, 1], [69, 4], [81, 1], [82, 1], [81, 1], [76, 1], [77, 2], [75, 2], [74, 1], [73, 1], [72, 1], [71, 1], [69, 2], [0, 2]],
      chords: [[[57, 64, 72], 4], [[53, 60, 63], 4], [[52, 58, 62], 4], [[57, 60, 64], 4], [[57, 64, 70], 4], [[50, 57, 63], 4], [[52, 56, 62], 4], [[45, 57, 58], 4]], cinst: 'piano' },
    noon: { bpm: 58, inst: 'piano', drone: 40,
      lead: [[64, 1], [65, 1], [64, 1], [71, 1], [70, 2], [69, 2], [67, 1], [68, 1], [67, 1], [65, 1], [64, 4], [76, 1.5], [77, .5], [76, 1], [75, 1], [74, 2], [70, 2], [69, 1], [68, 1], [65, 1], [64, 1], [63, 2], [64, 2]],
      chords: [[[52, 59, 65], 4], [[46, 53, 58], 4], [[48, 55, 61], 4], [[40, 52, 58], 4], [[52, 59, 64], 4], [[50, 58, 61], 4], [[45, 53, 56], 4], [[40, 47, 53], 4]] },
    night: { bpm: 46, inst: 'piano', drone: 38, deep: true,
      lead: [[62, 3], [63, 1], [0, 2], [56, 2], [57, 3], [0, 1], [0, 4], [74, 2], [73, 2], [68, 3], [0, 1], [62, 1], [63, 1], [62, 1], [61, 1], [62, 4]],
      chords: [[[38, 45, 51], 8], [[37, 44, 50], 8], [[38, 44, 51], 8], [[34, 41, 47], 8]] },
    home: { bpm: 52, inst: 'box', drone: 43,
      lead: [[67, 1], [70, 1], [74, 2], [73, 1], [70, 1], [67, 2], [66, 1], [67, 1], [70, 1], [69, 1], [67, 4], [67, 1], [70, 1], [75, 2], [74, 1], [70, 1], [67, 1], [66, 1], [67, 2], [61, 2], [62, 4]],
      chords: [[[43, 50, 58], 4], [[43, 49, 58], 4], [[42, 50, 57], 4], [[43, 50, 55], 4], [[44, 51, 58], 4], [[43, 49, 55], 4], [[43, 49, 56], 4], [[38, 45, 51], 4]], cinst: 'piano' },
    school: { bpm: 70, inst: 'box', drone: null,
      lead: [[72, 1], [72, 1], [79, 1], [79, 1], [81, 1], [80, 1], [79, 2], [77, 1], [77, 1], [76, 1], [75, 1], [74, 1], [74, 1], [72, 2], [79, 1], [79, 1], [78, 1], [77, 1], [76, 1], [76, 1], [74, 2], [73, 1], [72, 1], [71, 1], [70, 1], [72, 4]],
      chords: [[[48, 55, 63], 8], [[53, 60, 66], 8], [[52, 58, 63], 8], [[48, 54, 60], 8]], cinst: 'piano' },
    hospital: { bpm: 44, inst: 'piano', drone: 33,
      lead: [[81, 4], [80, 4], [0, 2], [76, 2], [75, 4], [0, 4], [69, 2], [70, 2], [69, 4], [0, 4]],
      chords: [[[45, 51], 8], [[44, 51], 8], [[45, 52, 58], 8], [[39, 45], 8]] },
    shrine: { bpm: 56, inst: 'koto', drone: 38,
      lead: [[74, 1], [75, 1], [74, 1], [70, 1], [69, 2], [67, 2], [69, 1], [70, 1], [69, .5], [67, .5], [63, 1], [62, 4], [0, 2], [62, 1], [63, 1], [67, 2], [69, 1], [70, 1], [74, 1], [75, 1], [70, 1], [69, 1], [67, 1], [63, 1], [62, 2]],
      chords: [[[38, 50, 57], 8], [[39, 46, 55], 8], [[43, 50, 57], 8], [[38, 45, 51], 8]], cinst: 'piano' },
    water: { bpm: 48, inst: 'piano', drone: 41,
      lead: [[77, 2], [76, 2], [75, 2], [74, 2], [73, 2], [0, 2], [72, 4], [65, 1], [66, 1], [65, 1], [64, 1], [63, 4], [0, 4], [60, 4]],
      chords: [[[41, 48, 54], 8], [[40, 47, 53], 8], [[39, 46, 52], 8], [[41, 47, 54], 8]] },
    battle: { bpm: 112, inst: 'piano', drone: 38, lvol: .05,
      lead: [[38, .5], [39, .5], [38, .5], [50, .5], [38, .5], [39, .5], [44, .5], [45, .5], [38, .5], [39, .5], [38, .5], [50, .5], [38, .5], [39, .5], [44, .5], [45, .5], [38, .5], [39, .5], [38, .5], [51, .5], [38, .5], [39, .5], [46, .5], [44, .5], [38, .5], [39, .5], [38, .5], [51, .5], [38, .5], [39, .5], [46, .5], [44, .5]],
      chords: [[[74, 75, 80], 1], [[0], 3], [[0], 4], [[73, 74, 79], 1], [[0], 3], [[0], 4]] },
    boss: { bpm: 84, inst: 'piano', drone: 26, deep: true, lvol: .05,
      lead: [[50, 1], [51, 1], [50, 1], [56, 1], [50, 1], [51, 1], [49, 1], [44, 1], [50, 1], [51, 1], [50, 1], [56, 1], [50, 1], [51, 1], [49, 1], [44, 1]],
      chords: [[[38, 44, 50, 51], 4], [[86, 87], 2], [[0], 2], [[37, 43, 49, 50], 4], [[85, 92], 2], [[0], 2]] },
    good_end: { bpm: 54, inst: 'piano', drone: 38,
      lead: [[69, 2], [74, 2], [73, 2], [69, 2], [71, 2], [69, 2], [66, 4], [69, 2], [74, 2], [76, 2], [78, 2], [74, 8]],
      chords: [[[50, 57, 62], 8], [[47, 54, 59], 8], [[43, 50, 55], 8], [[50, 54, 57], 8]] },
    bad_end: { bpm: 40, inst: 'piano', drone: 26, deep: true,
      lead: [[62, 4], [61, 4], [60, 4], [59, 4], [58, 4], [57, 4], [56, 4], [50, 4]],
      chords: [[[38, 44], 8], [[37, 43], 8], [[36, 42], 8], [[38, 44, 51], 8]] },
  };
  function compile(th) {
    const list = []; let at = 0;
    for (const [m, b] of th.lead) { if (m) list.push({ at, m, dur: b, vol: th.lvol || .06, inst: th.inst }); at += b; }
    const lenL = at; at = 0;
    for (const [ms, b] of th.chords) { ms.forEach((m, i) => { if (m) list.push({ at: at + i * .06, m, dur: b, vol: .028, inst: th.cinst || th.inst }); }); at += b; }
    list.sort((a, b) => a.at - b.at); return { list, len: Math.max(lenL, at) };
  }

  /* ---------- 再生の進行 ---------- */
  function startSeq(c, dest, id, mood, t0) {
    const th = T[id]; if (!th) return null;
    const tg = c.createGain(); tg.gain.setValueAtTime(.0001, t0); tg.gain.exponentialRampToValueAtTime(1, t0 + 2); tg.connect(dest);
    const tempo = mood === '夜' ? .86 : mood === '朝' ? 1.08 : 1;
    const ev = compile(th), spb = 60 / (th.bpm * tempo);
    return { id, mood, tg, ev, spb, loopLen: ev.len * spb, start: t0 + .15, k: 0, loop: 0, dr: th.drone != null ? drone(c, tg, th.drone, th.deep || mood === '夜') : null };
  }
  function pump(c, s, until) {
    if (!s.ev.list.length) return;
    for (let guard = 0; guard < 500; guard++) {
      const e = s.ev.list[s.k], t = s.start + s.loop * s.loopLen + e.at * s.spb; if (t > until) break;
      if (t >= c.currentTime - .02) INST[e.inst](c, s.tg, t, e.m, e.dur * s.spb, e.vol);
      if (++s.k >= s.ev.list.length) { s.k = 0; s.loop++; }
    }
  }
  function stopSeq(c, s) { if (!s) return; const t = c.currentTime; s.tg.gain.cancelScheduledValues(t); s.tg.gain.setValueAtTime(Math.max(.0001, s.tg.gain.value), t); s.tg.gain.exponentialRampToValueAtTime(.0001, t + 1.4); if (s.dr) s.dr.stop(t); setTimeout(() => { try { s.tg.disconnect(); } catch (e) { } }, 4000); }
  setInterval(() => { if (ctx && seq && ctx.state === 'running') pump(ctx, seq, ctx.currentTime + .5); }, 120);
  function applyMusic() {
    if (!ctx || !on) return;
    const key = want ? want.id + '|' + (want.mood || '') : '';
    if (seq && seq.id + '|' + (seq.mood || '') === key) return;
    stopSeq(ctx, seq); seq = null;
    if (want && T[want.id]) seq = startSeq(ctx, G.music, want.id, want.mood, ctx.currentTime + .05);
  }
  function music(id, mood) { want = id ? { id, mood: mood || '' } : null; applyMusic(); }

  /* ---------- 効果音 ---------- */
  function o(c, d, t, type, f, len, vol, opt = {}) {
    const osc = c.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(f, t);
    if (opt.to) osc.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.toAt || len));
    if (opt.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = opt.vib[0]; lg.gain.value = opt.vib[1]; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + len + .1); }
    const g = env(c, t, vol, opt.a || .005, opt.d || len * .3, opt.s ?? .6, opt.r || len * .6, len * .5);
    let out = g; if (opt.filter) { const f2 = c.createBiquadFilter(); f2.type = opt.filter[0]; f2.frequency.value = opt.filter[1]; f2.Q.value = opt.filter[2] || 1; osc.connect(f2).connect(g); } else osc.connect(g);
    out.connect(d); osc.start(t); osc.stop(t + len * 1.6 + .2); return osc;
  }
  function n(c, d, t, len, vol, type, f, q = 1, opt = {}) {
    const s = c.createBufferSource(); s.buffer = noise(c); s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (opt.to) fl.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.toAt || len));
    if (opt.curve) fl.frequency.setValueCurveAtTime(opt.curve, t, len);
    const g = env(c, t, vol, opt.a || .005, opt.d || len * .3, opt.s ?? .6, opt.r || len * .5, len * .5);
    s.connect(fl).connect(g).connect(d); s.start(t, Math.random() * 2); s.stop(t + len * 1.6 + .2);
  }
  const FX = {
    // 行動の音
    move: (c, d, t) => o(c, d, t, 'square', 660, .03, .015),
    ok: (c, d, t) => { o(c, d, t, 'triangle', 520, .06, .03); o(c, d, t + .05, 'triangle', 780, .08, .025); },
    back: (c, d, t) => o(c, d, t, 'triangle', 330, .09, .03, { to: 220 }),
    hit: (c, d, t) => { n(c, d, t, .12, .14, 'lowpass', 1800); o(c, d, t, 'sine', 140, .18, .12, { to: 50 }); },
    hurt: (c, d, t) => { n(c, d, t, .22, .12, 'lowpass', 600); o(c, d, t, 'sawtooth', 110, .3, .05, { to: 55, filter: ['lowpass', 500] }); },
    miss: (c, d, t) => n(c, d, t, .25, .06, 'bandpass', 900, 2, { to: 2500 }),
    coin: (c, d, t) => { o(c, d, t, 'square', 988, .05, .02); o(c, d, t + .06, 'square', 1319, .14, .02); },
    item: (c, d, t) => [784, 988, 1175].forEach((f, i) => o(c, d, t + i * .07, 'triangle', f, .18, .035)),
    heal: (c, d, t) => [523, 659, 784, 1047].forEach((f, i) => o(c, d, t + i * .09, 'sine', f, .5, .04)),
    good: (c, d, t) => [523, 622, 784].forEach((f, i) => o(c, d, t + i * .08, 'triangle', f, .16, .035)),
    bad: (c, d, t) => [330, 311, 233].forEach((f, i) => o(c, d, t + i * .12, 'triangle', f, .22, .04)),
    level: (c, d, t) => [392, 523, 659, 784, 1046].forEach((f, i) => o(c, d, t + i * .08, 'triangle', f, .2, .04)),
    flee: (c, d, t) => { for (let i = 0; i < 6; i++) { n(c, d, t + i * .11, .05, .1, 'lowpass', 500); } },
    exorcise: (c, d, t) => { FX.suzu(c, d, t); [1568, 2093, 2637].forEach((f, i) => o(c, d, t + .1 + i * .05, 'sine', f, .9, .02)); },
    // 場面の音
    scream: (c, d, t) => {
      for (const [f, v] of [[880, .07], [1320, .05], [1760, .028]]) o(c, d, t, 'sawtooth', f * .8, 1.5, v, { to: f * 1.45, toAt: .3, vib: [7, f * .04], a: .04, d: .4, s: .7, r: 1, filter: ['bandpass', 2600, 1.5] });
      n(c, d, t, 1.2, .04, 'bandpass', 3000, 1.5, { a: .03 });
    },
    creak: (c, d, t) => { const len = 1.4, cur = new Float32Array(32).map(() => 55 + Math.random() * 90); const s = o(c, d, t, 'sawtooth', 80, len, .14, { a: .1, s: .8, filter: ['bandpass', 1100, 9] }); s.frequency.setValueCurveAtTime(cur, t + .01, len); },
    steps: (c, d, t) => { for (let i = 0; i < 5; i++) { const tt = t + i * .52 + Math.random() * .05; o(c, d, tt, 'sine', 90, .12, .12 * (1 - i * .12), { to: 45 }); n(c, d, tt, .08, .05 * (1 - i * .12), 'lowpass', 450); } },
    water: (c, d, t) => { n(c, d, t, 2.2, .03, 'lowpass', 500, 1, { a: .4 }); for (let i = 0; i < 7; i++) { const tt = t + .2 + Math.random() * 1.8, f = 700 + Math.random() * 600; o(c, d, tt, 'sine', f, .07, .05, { to: f * 2.2, toAt: .05 }); } },
    bell: (c, d, t) => { const f = 110; for (const [r, a] of [[1, .045], [2, .03], [2.42, .035], [3.01, .02], [4.2, .015], [5.43, .01]]) o(c, d, t, 'sine', f * r, 3.5, a, { a: .003, d: .2, s: .5, r: 3.5 }); },
    wind: (c, d, t) => n(c, d, t, 3.2, .1, 'bandpass', 400, 4, { curve: new Float32Array([300, 700, 1100, 600, 900, 400, 300]), a: .8, s: .8, r: 1.2 }),
    drop: (c, d, t) => { o(c, d, t, 'sine', 160, .25, .14, { to: 60 }); n(c, d, t, .1, .08, 'lowpass', 900); [2400, 3100, 2700].forEach((f, i) => o(c, d, t + .12 + i * .09, 'triangle', f, .04, .02)); },
    phone: (c, d, t) => { for (let k = 0; k < 2; k++) { const tt = t + k * 1.2, g = c.createGain(); g.gain.value = 0; const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = 'square'; lfo.frequency.value = 18; lg.gain.value = .02; lfo.connect(lg).connect(g.gain); const eg = env(c, tt, 1, .01, .1, .9, .05, .8); g.connect(eg).connect(d); for (const f of [400, 450]) { const s = c.createOscillator(); s.type = 'square'; s.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; s.connect(lp).connect(g); s.start(tt); s.stop(tt + 1); } lfo.start(tt); lfo.stop(tt + 1); } },
    knock: (c, d, t) => { for (let i = 0; i < 3; i++) { const tt = t + i * .22; n(c, d, tt, .06, .15, 'lowpass', 320); o(c, d, tt, 'sine', 120, .08, .12, { to: 70 }); } },
    heartbeat: (c, d, t) => { for (let i = 0; i < 4; i++) { const tt = t + i * .85; o(c, d, tt, 'sine', 60, .14, .1, { to: 40 }); o(c, d, tt + .22, 'sine', 55, .16, .08, { to: 38 }); } },
    whisper: (c, d, t) => { for (let i = 0; i < 6; i++) n(c, d, t + i * .28 + Math.random() * .1, .3, .06, 'bandpass', 2500 + Math.random() * 2500, 3, { a: .05 }); },
    glass: (c, d, t) => { n(c, d, t, .3, .08, 'highpass', 3000); for (let i = 0; i < 8; i++) o(c, d, t + Math.random() * .4, 'sine', 3000 + Math.random() * 3500, .12, .02); },
    laugh: (c, d, t) => { for (let i = 0; i < 6; i++) o(c, d, t + i * .19, 'sawtooth', 330 - i * 18, .14, .08, { to: 280 - i * 18, filter: ['bandpass', 900, 3], a: .01 }); },
    rain: (c, d, t) => { n(c, d, t, 3, .045, 'lowpass', 2200, .7, { a: .5, s: .9, r: 1 }); for (let i = 0; i < 12; i++) n(c, d, t + Math.random() * 2.8, .03, .03, 'highpass', 3500); },
    train: (c, d, t) => { for (let i = 0; i < 6; i++) { n(c, d, t + i * .3, .07, .09, 'lowpass', 700); n(c, d, t + i * .3 + .12, .07, .07, 'lowpass', 700); } o(c, d, t + 1.9, 'sawtooth', 311, 1.1, .03, { filter: ['lowpass', 1400] }); o(c, d, t + 1.9, 'sawtooth', 370, 1.1, .03, { filter: ['lowpass', 1400] }); },
    crow: (c, d, t) => { for (let i = 0; i < 2; i++) o(c, d, t + i * .5, 'sawtooth', 620, .32, .08, { to: 430, filter: ['bandpass', 1300, 2], vib: [30, 40] }); },
    dog: (c, d, t) => { o(c, d, t, 'sawtooth', 85, 1.1, .07, { vib: [24, 18], filter: ['lowpass', 500], a: .15 }); n(c, d, t, 1.1, .03, 'lowpass', 400, 1, { a: .2 }); },
    buzz: (c, d, t) => { for (const f of [180, 197, 223]) o(c, d, t, 'sawtooth', f, 2, .03, { vib: [11, 12], filter: ['bandpass', 1200, 2], a: .4, s: .9 }); },
    rustle: (c, d, t) => { for (let i = 0; i < 9; i++) n(c, d, t + i * .12 + Math.random() * .06, .09, .05, 'highpass', 2500 + Math.random() * 2000); },
    hammer: (c, d, t) => { for (let i = 0; i < 4; i++) { const tt = t + i * .45; n(c, d, tt, .05, .12, 'bandpass', 2500, 4); o(c, d, tt, 'triangle', 1800, .3, .04, { a: .002 }); } },
    musicbox: (c, d, t) => [84, 83, 79, 78, 79, 75, 74].forEach((m, i) => INST.box(c, d, t + i * .32 * (1 + i * .06), m - 12, .3, .07)),
    choir: (c, d, t) => { for (const m of [62, 63, 69, 74]) for (const det of [-8, 7]) { const s = o(c, d, t, 'sawtooth', mtof(m), 2.6, .02, { a: .7, d: .5, s: .9, r: 1.4, vib: [5, 3], filter: ['bandpass', 800, 2] }); s.detune.value = det; } },
    bikebell: (c, d, t) => { for (let i = 0; i < 2; i++) for (const r of [1, 2.76]) o(c, d, t + i * .25, 'sine', 2100 * r, .5, .03 / r, { a: .002 }); },
    dingdong: (c, d, t) => { o(c, d, t, 'sine', 784, 1, .06, { a: .002, s: .4 }); o(c, d, t + .6, 'sine', 622, 1.3, .06, { a: .002, s: .4 }); },
    suzu: (c, d, t) => { for (let i = 0; i < 10; i++) o(c, d, t + Math.random() * .5, 'sine', 3200 + Math.random() * 1500, .25, .02, { a: .002 }); },
    rattle: (c, d, t) => { for (let i = 0; i < 14; i++) n(c, d, t + i * .07, .04, .07, 'bandpass', 1500 + Math.random() * 800, 3); o(c, d, t + 1.1, 'triangle', 1000, .3, .03); },
    cry: (c, d, t) => { for (let i = 0; i < 3; i++) o(c, d, t + i * .9, 'sawtooth', 480, .7, .07, { to: 380, filter: ['bandpass', 1500, 4], vib: [6, 25], a: .06 }); },
    scratch: (c, d, t) => { for (let i = 0; i < 7; i++) n(c, d, t + i * .24 + Math.random() * .08, .16, .08, 'bandpass', 1800 + Math.random() * 1200, 5, { to: 900 }); },
    roar: (c, d, t) => { o(c, d, t, 'sawtooth', 55, 3, .09, { to: 38, vib: [9, 6], filter: ['lowpass', 380], a: .8, s: .9, r: 1.5 }); n(c, d, t, 3, .06, 'lowpass', 250, 1, { a: 1 }); },
    sting: (c, d, t) => { for (const m of [38, 39, 50, 56, 63, 75]) INST.piano(c, d, t, m, 1.5, .025); },
    seal: (c, d, t) => { [74, 81, 86, 93].forEach((m, i) => INST.box(c, d, t + i * .15, m - 12, 1, .06)); FX.suzu(c, d, t + .2); },
    bounce: (c, d, t) => { let tt = t; for (let i = 0; i < 6; i++) { o(c, d, tt, 'sine', 120, .12, .12 * (1 - i * .13), { to: 70 }); tt += .55 * Math.pow(.72, i); } },
  };
  function fire(c, d, name, t) { const f = FX[name]; if (f) f(c, d, t); }
  function play(names, delay = 0) {
    if (!on) return; try { resume(); } catch (e) { }
    if (!ctx) return;
    const list = [].concat(names || []); let t = ctx.currentTime + .02 + delay;
    for (const nm of list) { hist.push(nm); played++; if (hist.length > 50) hist.shift(); }
    for (const nm of list) { try { fire(ctx, G.sfx, nm, t); } catch (e) { /* 音の失敗はゲームを止めない */ } t += .45; }
  }

  /* ---------- 起動・切り替え ---------- */
  function resume() {
    if (!on) return;
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); G = graph(ctx); } catch (e) { ctx = null; return; } }
    if (ctx.state === 'suspended') ctx.resume();
    applyMusic();
  }
  // iPhone では画面に触れた瞬間でないと音を出せないため、触れるたびに起こす
  ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (on && (!ctx || ctx.state !== 'running')) resume(); }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  function setOn(v) {
    on = v; localStorage.setItem(KEY, v ? '1' : '0');
    if (!v) { if (ctx) { stopSeq(ctx, seq); seq = null; } } else resume();
  }
  // 音量の確認用：曲や効果音を一定時間ぶん、画面に出さずに合成して返す
  async function renderOffline(kind, name, sec = 8, mood = '') {
    const c = new OfflineAudioContext(2, 44100 * sec, 44100); const g = graph(c);
    if (kind === 'music') { const s = startSeq(c, g.music, name, mood, 0); pump(c, s, sec); }
    else fire(c, g.sfx, name, .05);
    return c.startRendering();
  }
  return { play, music, resume, setOn, renderOffline, get on() { return on; }, get now() { return seq ? seq.id + (seq.mood ? '・' + seq.mood : '') : null; }, history: hist, get played() { return played; }, sfxNames: Object.keys(FX), musicNames: Object.keys(T) };
})();
