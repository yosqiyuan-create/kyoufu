/* 恐怖の町 - コントローラー操作 */
'use strict';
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
