/* 恐怖の町 - 音（WebAudioで合成）とコントローラー操作 */
'use strict';
const Snd = (() => {
  let ctx = null, drone = null;
  const KEY = 'kyoufu_sound';
  let on = localStorage.getItem(KEY) !== '0';
  function init() { if (ctx || !on) return; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
  function resume() { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  function tone(f, d, type = 'square', vol = .05, slide = 0, delay = 0) {
    if (!on || !ctx) return; const t = ctx.currentTime + delay; const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d + .02);
  }
  function noise(d, vol = .08, freq = 800, delay = 0) {
    if (!on || !ctx) return; const t = ctx.currentTime + delay; const len = Math.floor(ctx.sampleRate * d); const buf = ctx.createBuffer(1, len, ctx.sampleRate); const a = buf.getChannelData(0); for (let i = 0; i < len; i++) a[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = buf; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(ctx.destination); s.start(t);
  }
  const fx = {
    move: () => tone(660, .03, 'square', .02),
    ok: () => { tone(440, .06, 'square', .04); tone(880, .08, 'square', .03, 0, .05); },
    back: () => tone(300, .08, 'square', .03, -120),
    hit: () => { noise(.15, .12, 1500); tone(120, .15, 'sawtooth', .05, -60); },
    hurt: () => { noise(.25, .1, 500); tone(90, .3, 'square', .06, -40); },
    scare: () => { tone(55, 1.2, 'sawtooth', .06, 30); tone(58, 1.2, 'sawtooth', .05, -10); noise(1, .05, 300); },
    good: () => { [523, 659, 784].forEach((f, i) => tone(f, .12, 'triangle', .05, 0, i * .08)); },
    bad: () => { [330, 311, 220].forEach((f, i) => tone(f, .18, 'square', .04, 0, i * .12)); },
    level: () => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, .14, 'square', .04, 0, i * .07)); },
    miss: () => tone(200, .1, 'triangle', .03, 100),
    coin: () => { tone(988, .05, 'square', .03); tone(1319, .12, 'square', .03, 0, .05); },
  };
  function play(n) { try { resume(); fx[n] && fx[n](); } catch (e) { /* 音の失敗は無視 */ } }
  function ambient(start) {
    if (!ctx || !on) { start = false; }
    if (drone) { try { drone.forEach(n => n.stop()); } catch (e) { } drone = null; }
    if (!start) return;
    const g = ctx.createGain(); g.gain.value = .018; g.connect(ctx.destination);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o1.type = 'sine'; o1.frequency.value = 49; o2.type = 'triangle'; o2.frequency.value = 73.6; lfo.frequency.value = .13; lg.gain.value = .012;
    lfo.connect(lg).connect(g.gain); o1.connect(g); o2.connect(g); o1.start(); o2.start(); lfo.start(); drone = [o1, o2, lfo];
  }
  function setOn(v) { on = v; localStorage.setItem(KEY, v ? '1' : '0'); if (!v) ambient(false); else resume(); }
  return { play, resume, ambient, setOn, get on() { return on; } };
})();

const Pad = (() => {
  let active = false, prev = [], lastMove = 0, held = '', heldSince = 0;
  function setActive(v) { if (active === v) return; active = v; document.body.classList.toggle('pad', v); if (v) focusFirst(); }
  function root() { const ms = document.querySelectorAll('.modal'); return ms.length ? ms[ms.length - 1] : document.getElementById('app'); }
  function items() { const r = root(); const list = [...r.querySelectorAll('button:not([disabled])')].filter(e => e.offsetParent !== null); const u = document.getElementById('upd'); if (u && r.id === 'app') list.push(u); return list; }
  function focusFirst() { const list = items(); if (!list.length) return; const def = list.find(e => e.dataset.default) || list[0]; def.focus({ preventScroll: true }); def.scrollIntoView({ block: 'nearest' }); }
  function move(dir) {
    const list = items(); if (!list.length) return; const cur = document.activeElement;
    if (!list.includes(cur)) { focusFirst(); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9;
    for (const e of list) { if (e === cur) continue; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - ax, dy = y - ay;
      let main, side; if (dir === 'up') { main = -dy; side = dx; } else if (dir === 'down') { main = dy; side = dx; } else if (dir === 'left') { main = -dx; side = dy; } else { main = dx; side = dy; }
      if (main <= 2) continue; const s = main + Math.abs(side) * 2.5; if (s < bs) { bs = s; best = e; } }
    if (!best) { const i = list.indexOf(cur); if (dir === 'down' || dir === 'right') best = list[(i + 1) % list.length]; else best = list[(i - 1 + list.length) % list.length]; }
    best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); Snd.play('move');
  }
  function confirm() { const e = document.activeElement; if (e && items().includes(e)) e.click(); else focusFirst(); }
  function cancel() { const b = root().querySelector('[data-back]'); if (b && !b.disabled) b.click(); }
  function loop(t) {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; const gp = pads.find(p => p && p.connected);
    if (gp) {
      const pr = gp.buttons.map(b => b.pressed || b.value > .5);
      const edge = i => pr[i] && !prev[i];
      if (pr.some(Boolean) || gp.axes.some(a => Math.abs(a) > .6)) { if (!active) { setActive(true); prev = pr; requestAnimationFrame(loop); return; } }
      if (active) {
        if (edge(0)) { Snd.resume(); confirm(); }
        if (edge(1)) cancel();
        let dir = '';
        if (pr[12] || gp.axes[1] < -.6) dir = 'up'; else if (pr[13] || gp.axes[1] > .6) dir = 'down'; else if (pr[14] || gp.axes[0] < -.6) dir = 'left'; else if (pr[15] || gp.axes[0] > .6) dir = 'right';
        if (dir) { if (dir !== held) { held = dir; heldSince = t; lastMove = t; move(dir); } else if (t - heldSince > 380 && t - lastMove > 110) { lastMove = t; move(dir); } } else held = '';
      }
      prev = pr;
    }
    requestAnimationFrame(loop);
  }
  function start() {
    window.addEventListener('gamepadconnected', () => setActive(true));
    window.addEventListener('gamepaddisconnected', () => { const any = [...(navigator.getGamepads ? navigator.getGamepads() : [])].some(p => p && p.connected); if (!any) setActive(false); });
    const off = () => setActive(false);
    window.addEventListener('pointerdown', e => { if (e.pointerType) off(); Snd.resume(); }, true);
    window.addEventListener('keydown', e => {
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (map[e.key] && !(e.target.tagName === 'TEXTAREA')) { e.preventDefault(); if (!active) setActive(true); else move(map[e.key]); }
      else if (e.key === 'Escape' || e.key === 'Backspace' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); cancel(); }
    });
    requestAnimationFrame(loop);
  }
  function refresh() { if (active) setTimeout(focusFirst, 0); }
  return { start, refresh, get active() { return active; } };
})();
