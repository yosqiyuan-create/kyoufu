/* 恐怖の町 - 本体 */
'use strict';
const VERSION = '1.4.0';
const SAVE_KEY = 'kyoufu_save_v1', DATA_KEY = 'kyoufu_data_v1';
const DATA_FILES = ['config', 'locations', 'items', 'enemies', 'events', 'endings'];
const STAT_NAMES = { hp: '体力', san: '正気度', str: '力', dex: '器用さ', int: '知識', luk: '運' };
const SLOT_NAMES = { weapon: '武器', armor: '防具', charm: 'お守り' };
let D = null, G = null, B = null;
const $app = document.getElementById('app');

/* ---------- エラー表示 ---------- */
function fmtErr(err, extra) {
  const lines = [`恐怖の町 v${VERSION} エラー`, `日時: ${new Date().toISOString()}`, `端末: ${navigator.userAgent}`];
  if (extra) lines.push(`場所: ${extra}`);
  if (err && err.stack) lines.push('', String(err.message || err), '', err.stack);
  else lines.push('', typeof err === 'object' ? JSON.stringify(err, null, 2) : String(err));
  return lines.join('\n');
}
function showError(text) {
  const box = h('div', { class: 'modal errbox' },
    h('div', { class: 'panel' },
      h('h2', {}, 'エラー'),
      h('textarea', { readonly: true, rows: 12 }, text),
      h('div', { class: 'row' },
        h('button', { onclick: e => copyText(text, e.target) }, 'コピー'),
        h('button', { 'data-back': 1, onclick: () => box.remove() }, '閉じる'))));
  document.body.appendChild(box); Pad.refresh();
}
function copyText(text, btn) {
  const done = () => { if (btn) { btn.textContent = 'コピーしました'; setTimeout(() => btn.textContent = 'コピー', 1500); } };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  function fallback() { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) { } t.remove(); }
}
window.addEventListener('error', e => showError(fmtErr(e.error || e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : '')));
window.addEventListener('unhandledrejection', e => showError(fmtErr(e.reason)));

/* ---------- 小道具 ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), ev => { if (tag === 'button') Snd.play(attrs['data-back'] ? 'back' : 'ok'); v(ev); });
    else if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const rnd = n => Math.floor(Math.random() * n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function para(text) { return h('div', { class: 'text' }, ...String(text || '').split(/\n/).map(l => h('p', {}, l || ' '))); }
function show(...nodes) { document.querySelectorAll('.modal').forEach(m => { if (!m.classList.contains('errbox')) m.remove(); }); $app.replaceChildren(...nodes); window.scrollTo(0, 0); Pad.refresh(); }
function modal(...nodes) { const m = h('div', { class: 'modal' }, h('div', { class: 'panel' }, ...nodes)); document.body.appendChild(m); Pad.refresh(); return m; }
function closeModal(m) { m.remove(); Pad.refresh(); }
function download(name, obj) { const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function pickFile() { return new Promise(res => { const i = h('input', { type: 'file', accept: '.json,application/json' }); i.style.display = 'none'; i.onchange = () => { const f = i.files[0]; i.remove(); if (!f) return res(null); const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(null); r.readAsText(f); }; document.body.appendChild(i); i.click(); }); }

/* ---------- データ ---------- */
async function loadDefaultData() {
  const out = {};
  for (const f of DATA_FILES) {
    const url = `data/${f}.json`; let res;
    try { res = await fetch(url, { cache: 'no-cache' }); } catch (e) { throw new Error(`${url} を読み込めませんでした（${e.message}）。index.html を直接開いた場合は、README の「起動のしかた」を見てください。`); }
    if (!res.ok) throw new Error(`${url} を読み込めませんでした（HTTP ${res.status}）`);
    const txt = await res.text();
    try { out[f] = JSON.parse(txt); } catch (e) { throw new Error(`${url} の書き方に誤りがあります: ${e.message}`); }
  }
  return out;
}
function checkData(d) {
  const errs = [];
  for (const f of DATA_FILES) if (!d[f]) errs.push(`「${f}」がありません`);
  if (errs.length) throw new Error('シナリオデータが不完全です\n' + errs.join('\n'));
  const ids = (arr, name) => { const m = {}; (arr || []).forEach((x, i) => { if (!x.id) errs.push(`${name} の ${i + 1} 番目に id がありません`); else if (m[x.id]) errs.push(`${name} の id「${x.id}」が重複しています`); m[x.id] = x; }); return m; };
  const I = ids(d.items, 'items'), E = ids(d.enemies, 'enemies'), V = ids(d.events, 'events'), L = ids(d.locations, 'locations'), N = ids(d.endings, 'endings');
  const chkFx = (fx, where) => {
    if (!fx) return;
    const its = [].concat(fx.item || [], fx.items || [], fx.remove || []); its.forEach(i => { if (!I[i]) errs.push(`${where}: アイテム「${i}」がありません`); });
    if (fx.battle && !E[fx.battle]) errs.push(`${where}: 敵「${fx.battle}」がありません`);
    if (fx.next && !V[fx.next]) errs.push(`${where}: 次の事件「${fx.next}」がありません`);
    if (fx.end && !N[fx.end]) errs.push(`${where}: エンディング「${fx.end}」がありません`);
  };
  (d.events || []).forEach(ev => {
    const w = `事件「${ev.id}」`;
    [].concat(ev.location || []).forEach(l => { if (l !== '*' && !L[l]) errs.push(`${w}: 場所「${l}」がありません`); });
    if (!ev.choices || !ev.choices.length) errs.push(`${w}: choices がありません`);
    (ev.choices || []).forEach((c, i) => { chkFx(c.result && c.result.effects, `${w} 選択肢${i + 1}`); chkFx(c.success && c.success.effects, `${w} 選択肢${i + 1} 成功`); chkFx(c.failure && c.failure.effects, `${w} 選択肢${i + 1} 失敗`); if (c.check && !STAT_NAMES[c.check.stat]) errs.push(`${w} 選択肢${i + 1}: 判定の能力「${c.check.stat}」が不明です`); if (c.check && (!c.success || !c.failure)) errs.push(`${w} 選択肢${i + 1}: 判定には success と failure が必要です`); });
  });
  (d.enemies || []).forEach(e => (e.drops || []).forEach(dr => { if (!I[dr.item]) errs.push(`敵「${e.id}」: 落とすアイテム「${dr.item}」がありません`); }));
  (d.locations || []).forEach(l => (l.services || []).forEach(s => chkFx(s.effects, `場所「${l.id}」の「${s.label}」`)));
  // 絵の使い回しチェック（同じ画像を別の場面に使わない）
  const artUse = {}; const addArt = (src, where) => { if (!src) return; if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(src)) errs.push(`${where}: 絵「${src}」は画像ファイルの場所ではありません`); (artUse[src] = artUse[src] || []).push(where); };
  (d.events || []).forEach(x => addArt(x.art, `事件「${x.id}」`)); (d.locations || []).forEach(x => { addArt(x.art, `場所「${x.id}」`); (x.services || []).forEach(s => addArt(s.art, `場所「${x.id}」の「${s.label}」`)); });
  (d.enemies || []).forEach(x => addArt(x.art, `敵「${x.id}」`)); (d.endings || []).forEach(x => addArt(x.art, `エンディング「${x.id}」`));
  const cf = d.config || {}; addArt(cf.titleArt, 'タイトル'); addArt(cf.townArt, '町の画面'); (cf.prologue || []).forEach((p, i) => addArt(p.art, `プロローグ${i + 1}`)); (cf.dayTexts || []).forEach((p, i) => addArt(p.art, `日の終わり${i + 1}`)); ((cf.final || {}).pages || []).forEach((p, i) => addArt(p.art, `最終決戦の前${i + 1}`));
  for (const [src, ws] of Object.entries(artUse)) if (ws.length > 1) errs.push(`絵「${src}」が複数の場面で使われています: ${ws.join('、')}`);
  // 効果音・BGMの名前チェック
  if (typeof Snd !== 'undefined') {
    const S = new Set(Snd.sfxNames), M = new Set(Snd.musicNames);
    const chkS = (v, w) => [].concat(v || []).forEach(nm => { if (!S.has(nm)) errs.push(`${w}: 効果音「${nm}」はありません`); });
    (d.events || []).forEach(ev => { chkS(ev.sfx, `事件「${ev.id}」`); (ev.choices || []).forEach((ch, i) => ['result', 'success', 'failure'].forEach(k => ch[k] && chkS(ch[k].sfx, `事件「${ev.id}」選択肢${i + 1}`))); });
    (d.enemies || []).forEach(e => { chkS(e.sfx, `敵「${e.id}」`); (e.skills || []).forEach(s => chkS(s.sfx, `敵「${e.id}」の技`)); });
    (d.endings || []).forEach(e => chkS(e.sfx, `エンディング「${e.id}」`));
    (d.locations || []).forEach(l => { if (l.bgm && !M.has(l.bgm)) errs.push(`場所「${l.id}」: 曲「${l.bgm}」はありません`); (l.services || []).forEach(s => chkS(s.sfx, `場所「${l.id}」の「${s.label}」`)); });
    const cc = d.config || {}; [...(cc.prologue || []), ...(cc.dayTexts || []), ...((cc.final || {}).pages || [])].forEach((pg, i) => chkS(pg.sfx, `config の文章${i + 1}`));
    Object.entries(cc.bgm || {}).forEach(([k, v]) => { if (!M.has(v)) errs.push(`config.bgm の「${k}」: 曲「${v}」はありません`); });
  }
  const c = d.config || {};
  if (c.final && !E[c.final.enemy]) errs.push(`config.final.enemy「${c.final.enemy}」が敵にありません`);
  ['death', 'madness'].forEach(r => { if (!(d.endings || []).some(n => n.when && n.when.result === r)) errs.push(`エンディングに result「${r}」がありません`); });
  return errs;
}
function indexData() { D.I = {}; D.E = {}; D.V = {}; D.L = {}; D.N = {}; D.items.forEach(x => D.I[x.id] = x); D.enemies.forEach(x => D.E[x.id] = x); D.events.forEach(x => D.V[x.id] = x); D.locations.forEach(x => D.L[x.id] = x); D.endings.forEach(x => D.N[x.id] = x); }
async function loadData() {
  const custom = localStorage.getItem(DATA_KEY);
  if (custom) { try { D = JSON.parse(custom); const errs = checkData(D); if (errs.length) showError('シナリオデータの注意点\n' + errs.join('\n')); indexData(); return; } catch (e) { showError(fmtErr(e, '保存済みシナリオデータ（標準データで起動します）')); } }
  D = await loadDefaultData(); const errs = checkData(D); if (errs.length) showError('シナリオデータの注意点\n' + errs.join('\n')); indexData();
}
function scenarioOnly() { const o = {}; DATA_FILES.forEach(f => o[f] = D[f]); return o; }

/* ---------- セーブ ---------- */
function save() { if (G) localStorage.setItem(SAVE_KEY, JSON.stringify(G)); }
function loadSave() { try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function clearSave() { localStorage.removeItem(SAVE_KEY); }

/* ---------- 主人公 ---------- */
const P = () => G.p;
function itemDef(id) { const it = D.I[id]; if (!it) throw new Error(`アイテム「${id}」がデータにありません`); return it; }
function equipBonus(k) { let s = 0; for (const sl of ['weapon', 'armor', 'charm']) { const id = P()[sl]; if (id && D.I[id] && D.I[id].bonus) s += D.I[id].bonus[k] || 0; } return s; }
function stat(k) { return (P()[k] || 0) + equipBonus(k); }
function atkPower() { const w = P().weapon && D.I[P().weapon]; return (w ? w.atk || 0 : 0); }
function defPower() { let d = 0; for (const sl of ['weapon', 'armor', 'charm']) { const it = P()[sl] && D.I[P()[sl]]; if (it) d += it.def || 0; } return d; }
function holyPower() { let d = 0; for (const sl of ['weapon', 'armor', 'charm']) { const it = P()[sl] && D.I[P()[sl]]; if (it) d += it.holy || 0; } return d; }
function wardPower() { let d = 0; for (const sl of ['weapon', 'armor', 'charm']) { const it = P()[sl] && D.I[P()[sl]]; if (it) d += it.ward || 0; } return d; }
function needExp(lv) { const c = D.config.level || {}; return Math.round((c.base || 10) + (lv - 1) * (c.step || 8)); }
function addItem(id, n = 1) { itemDef(id); P().inv[id] = (P().inv[id] || 0) + n; if (P().inv[id] <= 0) delete P().inv[id]; }
function hasItem(id) { return (P().inv[id] || 0) > 0 || ['weapon', 'armor', 'charm'].some(s => P()[s] === id); }
function removeItem(id) { if ((P().inv[id] || 0) > 0) addItem(id, -1); else for (const s of ['weapon', 'armor', 'charm']) if (P()[s] === id) { P()[s] = null; return; } }
function gainExp(n, out) {
  const p = P(), c = D.config.level || {}; p.exp += n;
  while (p.exp >= needExp(p.lv)) {
    p.exp -= needExp(p.lv); p.lv++; p.pts += c.points || 2;
    p.maxhp += c.hp || 4; p.maxsan += c.san || 3; p.hp = Math.min(p.maxhp, p.hp + (c.hp || 4)); p.san = Math.min(p.maxsan, p.san + (c.san || 3));
    out && out.push(`★ レベル ${p.lv} になった（能力点 +${c.points || 2}）`); Snd.play('level');
  }
}
function amount(v, max) { if (typeof v === 'string' && v.endsWith('%')) return Math.round(max * parseFloat(v) / 100); return Number(v) || 0; }
function applyFx(fx, out) {
  if (!fx) return; const p = P();
  if (fx.hp != null) { const v = amount(fx.hp, p.maxhp); const before = p.hp; p.hp = clamp(p.hp + v, 0, p.maxhp); if (p.hp !== before || v) out.push(`体力 ${v >= 0 ? '+' : ''}${p.hp - before}`); }
  if (fx.san != null) { let v = amount(fx.san, p.maxsan); if (v < 0) v = Math.min(-1, v + wardPower()); const before = p.san; p.san = clamp(p.san + v, 0, p.maxsan); out.push(`正気度 ${p.san - before >= 0 ? '+' : ''}${p.san - before}`); }
  if (fx.maxhp) { p.maxhp += fx.maxhp; p.hp = clamp(p.hp + Math.max(0, fx.maxhp), 0, p.maxhp); out.push(`最大体力 ${fx.maxhp > 0 ? '+' : ''}${fx.maxhp}`); }
  if (fx.maxsan) { p.maxsan += fx.maxsan; p.san = clamp(p.san + Math.max(0, fx.maxsan), 0, p.maxsan); out.push(`最大正気度 ${fx.maxsan > 0 ? '+' : ''}${fx.maxsan}`); }
  if (fx.money) { p.money = Math.max(0, p.money + fx.money); out.push(`所持金 ${fx.money > 0 ? '+' : ''}${fx.money}円`); if (fx.money > 0) Snd.play('coin'); }
  if (fx.stats) for (const [k, v] of Object.entries(fx.stats)) { p[k] = Math.max(0, (p[k] || 0) + v); out.push(`${STAT_NAMES[k] || k} ${v > 0 ? '+' : ''}${v}`); }
  for (const id of [].concat(fx.item || [], fx.items || [])) { addItem(id); out.push(`「${itemDef(id).name}」を手に入れた`); }
  for (const id of [].concat(fx.remove || [])) { if (hasItem(id)) { removeItem(id); out.push(`「${itemDef(id).name}」を失った`); } }
  for (const f of [].concat(fx.flag || [], fx.flags || [])) G.flags[f] = true;
  for (const f of [].concat(fx.unflag || [])) delete G.flags[f];
  if (fx.seal) { G.seals += fx.seal; out.push(`◆ 鎮めの印を得た（${G.seals}）`); }
  if (fx.doom) { G.doom = Math.max(1, G.doom + fx.doom); out.push(fx.doom < 0 ? `目覚めが ${-fx.doom} 日早まった…` : `目覚めが ${fx.doom} 日遠のいた`); }
  if (fx.text) out.push(fx.text);
  if (fx.exp) { out.push(`経験 +${fx.exp}`); gainExp(fx.exp, out); }
}
function dead() { return P().hp <= 0 ? 'death' : P().san <= 0 ? 'madness' : null; }

/* ---------- 条件 ---------- */
function timeName() { return D.config.times[G.slot] || ''; }
function reqOK(r) {
  if (!r) return true; const p = P();
  if (r.flags && ![].concat(r.flags).every(f => G.flags[f])) return false;
  if (r.notFlags && [].concat(r.notFlags).some(f => G.flags[f])) return false;
  if (r.items && ![].concat(r.items).every(hasItem)) return false;
  if (r.notItems && [].concat(r.notItems).some(hasItem)) return false;
  if (r.minDay && G.day < r.minDay) return false;
  if (r.maxDay && G.day > r.maxDay) return false;
  if (r.minSeals && G.seals < r.minSeals) return false;
  if (r.money && p.money < r.money) return false;
  if (r.time && ![].concat(r.time).includes(timeName())) return false;
  if (r.stats) for (const [k, v] of Object.entries(r.stats)) if (stat(k) < v) return false;
  if (r.maxSan != null && p.san > amount(r.maxSan, p.maxsan)) return false;
  return true;
}
function eventFits(ev, loc) {
  if (ev.hidden) return false;
  const locs = [].concat(ev.location || '*'); if (!locs.includes('*') && !locs.includes(loc)) return false;
  if (ev.once && G.done[ev.id]) return false;
  if (ev.cooldown && G.last[ev.id] && G.day - G.last[ev.id] < ev.cooldown) return false;
  return reqOK(ev.requires);
}
function pickEvent(loc) {
  const list = D.events.filter(e => eventFits(e, loc)); if (!list.length) return null;
  const story = list.filter(e => e.story); const c = D.config;
  // 物語の事件は一定の確率で優先される
  const pool = story.length && Math.random() < (c.storyChance ?? .45) ? story : list;
  const tot = pool.reduce((s, e) => s + (e.weight ?? 1), 0); let r = Math.random() * tot;
  for (const e of pool) { r -= (e.weight ?? 1); if (r <= 0) return e; }
  return pool[pool.length - 1];
}

/* ---------- 音楽の選び方（config.json の bgm で変えられる） ---------- */
function bgm(k) { const m = D.config.bgm || {}; return m[k] || { title: 'title', battle: 'battle', boss: 'boss', goodEnd: 'good_end', badEnd: 'bad_end', dayEnd: 'night' }[k]; }
function timeBgm() { const m = D.config.bgm || {}; return m[timeName()] || { 朝: 'morning', 昼: 'noon', 夜: 'night' }[timeName()] || 'night'; }

/* ---------- 画面: タイトル ---------- */
function brand() { return h('div', { class: 'brand' }, h('span', { class: 'name' }, D ? D.config.title : '恐怖の町'), h('span', { class: 'by' }, `by Urushihara v${VERSION}`)); }
function titleScreen() {
  Snd.music(bgm('title'));
  const sv = loadSave();
  show(h('div', { class: 'screen title' },
    Art.image(D.config.titleArt),
    h('h1', {}, D.config.title),
    h('div', { class: 'by' }, `by Urushihara  v${VERSION}`),
    h('div', { class: 'menu' },
      sv && h('button', { 'data-default': 1, onclick: () => { G = sv; migrate(); townScreen(); } }, 'つづきから'),
      h('button', { onclick: () => { if (sv) confirmBox('はじめから遊ぶと、今のセーブは消えます。', newGame); else newGame(); } }, 'はじめから'),
      h('button', { onclick: settingsScreen }, '設定'),
),
  ));
}
function confirmBox(msg, yes) { const m = modal(para(msg), h('div', { class: 'row' }, h('button', { onclick: () => { closeModal(m); yes(); } }, 'はい'), h('button', { 'data-back': 1, 'data-default': 1, onclick: () => closeModal(m) }, 'いいえ'))); }
async function hardUpdate() {
  try { if (navigator.serviceWorker) { const regs = await navigator.serviceWorker.getRegistrations(); for (const r of regs) await r.unregister(); } if (window.caches) { for (const k of await caches.keys()) await caches.delete(k); } } catch (e) { }
  location.reload();
}
function migrate() { G.last = G.last || {}; G.done = G.done || {}; G.flags = G.flags || {}; }

function newGame() {
  const c = D.config, s = c.start;
  G = { v: 1, day: 1, slot: 0, doom: c.days, seals: 0, kills: 0, flags: {}, done: {}, last: {},
    p: { lv: 1, exp: 0, pts: 0, hp: s.hp, maxhp: s.hp, san: s.san, maxsan: s.san, str: s.str, dex: s.dex, int: s.int, luk: s.luk, money: s.money, weapon: s.weapon || null, armor: s.armor || null, charm: s.charm || null, inv: {} } };
  (s.items || []).forEach(id => addItem(id)); save();
  const pages = [].concat(c.prologue || []); let i = 0;
  const page = () => { if (i >= pages.length) return townScreen(); const pg = pages[i++]; show(h('div', { class: 'screen story' }, Art.image(pg.art), para(pg.text), h('div', { class: 'menu' }, h('button', { onclick: page }, '▶')))); Snd.play(pg.sfx); };
  page();
}

/* ---------- 画面: 町 ---------- */
function bar(v, max, cls) { const w = max ? clamp(v / max * 100, 0, 100) : 0; return h('div', { class: 'bar ' + cls }, h('i', { style: `width:${w}%` }), h('span', {}, `${v}/${max}`)); }
function hud() {
  const p = P();
  return h('div', { class: 'hud' },
    h('div', { class: 'hrow' }, h('b', {}, `${G.day}日目・${timeName()}`), h('b', { class: 'doom' }, `目覚めまで ${G.doom}日`)),
    h('div', { class: 'hrow' }, h('span', {}, '体力'), bar(p.hp, p.maxhp, 'hp')),
    h('div', { class: 'hrow' }, h('span', {}, '正気'), bar(p.san, p.maxsan, 'san')),
    h('div', { class: 'hrow small' }, h('span', {}, `Lv${p.lv}`), h('span', {}, `${p.money}円`), h('span', {}, `印 ${G.seals}`)));
}
function townScreen() {
  migrate(); save(); Snd.music(timeBgm(), timeName());
  const locs = D.locations.filter(l => reqOK(l.requires));
  show(h('div', { class: 'screen town' },
    brand(), hud(), Art.image(D.config.townArt),
    h('div', { class: 'grid' }, ...locs.map(l => h('button', { class: 'loc', onclick: () => locationScreen(l) }, l.name))),
    h('div', { class: 'row' },
      h('button', { onclick: statusScreen }, 'ステータス' + (P().pts ? ' ★' : '')),
      h('button', { onclick: settingsScreen }, '設定'),
      h('button', { 'data-back': 1, onclick: titleScreen }, 'タイトル'))));
}
function locationScreen(l) {
  Snd.music(l.bgm || timeBgm(), timeName());
  const services = (l.services || []).filter(s => reqOK(s.requires));
  show(h('div', { class: 'screen loc' }, hud(), Art.image(l.art), h('h2', {}, l.name), l.text && para(l.text),
    h('div', { class: 'menu' },
      !l.noEvents && h('button', { 'data-default': 1, onclick: () => explore(l) }, '調べる'),
      ...services.map(s => h('button', { disabled: s.cost && P().money < s.cost, onclick: () => useService(l, s) }, s.label + (s.cost ? `（${s.cost}円）` : ''))),
      h('button', { 'data-back': 1, onclick: townScreen }, '戻る'))));
}
function useService(l, s) {
  if (s.shop) return shopScreen(l, s);
  const out = []; if (s.cost) { P().money -= s.cost; }
  applyFx(s.effects, out); Snd.play(s.sfx || 'heal');
  resultScreen({ art: s.art, title: s.label, text: s.text || '', lines: out, after: s.free ? () => locationScreen(l) : finishAction });
}
function explore(l) {
  const ev = pickEvent(l.id);
  if (!ev) { const e = D.config.emptyEvent || { text: '何も起こらなかった。' }; return resultScreen({ art: null, title: l.name, text: e.text, lines: [], after: finishAction }); }
  eventScreen(ev, l);
}

/* ---------- 画面: 事件 ---------- */
function eventScreen(ev, l) {
  G.done[ev.id] = true; G.last[ev.id] = G.day;
  Snd.play(ev.sfx);
  const choices = (ev.choices || []).filter(c => reqOK(c.requires));
  show(h('div', { class: 'screen event' }, hud(), Art.image(ev.art),
    h('h2', {}, ev.title || ''), para(ev.text),
    h('div', { class: 'menu' }, ...choices.map(c => h('button', { onclick: () => choose(ev, c, l) }, c.label + (c.check ? `【${STAT_NAMES[c.check.stat]}】` : ''))))));
}
function choose(ev, c, l) {
  let oc, checkLine = null;
  if (c.check) {
    const roll = 1 + rnd(10), v = stat(c.check.stat), tot = roll + v; let ok = tot >= c.check.diff;
    if (roll === 10) ok = true; if (roll === 1) ok = false;
    checkLine = `${STAT_NAMES[c.check.stat]}判定：出目${roll} ＋ ${v} ＝ ${tot}（目標 ${c.check.diff}）… ${ok ? '成功' : '失敗'}`;
    oc = ok ? c.success : c.failure; Snd.play(ok ? 'good' : 'bad');
  } else oc = c.result || {};
  const fx = oc.effects || {}, out = [];
  if (c.cost) { P().money = Math.max(0, P().money - c.cost); out.push(`所持金 -${c.cost}円`); }
  applyFx(fx, out); if (fx.hp < 0 || (typeof fx.hp === 'string' && fx.hp.startsWith('-'))) Snd.play('hurt', .2);
  if (fx.item || fx.items) Snd.play('item', .3);
  if (oc.sfx) Snd.play(oc.sfx, c.check ? .5 : 0);
  let after = finishAction;
  if (fx.end) after = () => endingScreen(fx.end);
  else if (fx.battle) after = () => startBattle(fx.battle, { onWin: fx.next ? () => eventScreen(D.V[fx.next], l) : finishAction, onFlee: finishAction });
  else if (fx.next) after = () => eventScreen(D.V[fx.next], l);
  save();
  resultScreen({ art: ev.art, title: ev.title, text: oc.text, check: checkLine, lines: out, after, battle: !!fx.battle });
}
function resultScreen(o) {
  const d = dead();
  const after = d ? () => endingScreen(pickEnding(d)) : o.after;
  show(h('div', { class: 'screen event' }, hud(), Art.image(o.art), h('h2', {}, o.title || ''),
    o.check && h('div', { class: 'check' }, o.check), para(o.text),
    o.lines && o.lines.length ? h('ul', { class: 'fx' }, ...o.lines.map(t => h('li', {}, t))) : null,
    h('div', { class: 'menu' }, h('button', { 'data-default': 1, onclick: after }, o.battle && !d ? '戦う' : '▶'))));
}
function finishAction() {
  G.slot++;
  if (G.slot >= D.config.times.length) return endDay();
  save(); townScreen();
}
function endDay() {
  const c = D.config, out = [];
  G.day++; G.slot = 0; G.doom--;
  if (c.nightly) applyFx(c.nightly, out);
  const msg = (c.dayTexts || []).filter(t => G.doom <= t.doom).sort((a, b) => a.doom - b.doom)[0];
  save();
  if (G.doom <= 0) return finalScreen();
  Snd.music(bgm('dayEnd')); Snd.play(msg && msg.sfx);
  const d = dead();
  show(h('div', { class: 'screen story' }, Art.image(msg && msg.art), h('h2', {}, `目覚めまで あと ${G.doom} 日`), msg && para(msg.text), out.length ? h('ul', { class: 'fx' }, ...out.map(t => h('li', {}, t))) : null,
    h('div', { class: 'menu' }, h('button', { 'data-default': 1, onclick: d ? () => endingScreen(pickEnding(d)) : townScreen }, '▶'))));
}
function finalScreen() {
  const f = D.config.final; Snd.music(bgm('boss'));
  const pages = [].concat(f.pages || []); let i = 0;
  const page = () => {
    if (i >= pages.length) return startBattle(f.enemy, { boss: true, onWin: () => endingScreen(pickEnding('win')), onFlee: null });
    const pg = pages[i++]; show(h('div', { class: 'screen story' }, Art.image(pg.art), para(pg.text), h('div', { class: 'menu' }, h('button', { 'data-default': 1, onclick: page }, '▶')))); Snd.play(pg.sfx);
  };
  page();
}

/* ---------- 戦闘 ---------- */
function startBattle(id, o = {}) {
  const def = D.E[id]; if (!def) throw new Error(`敵「${id}」がデータにありません`);
  const c = D.config; let mul = 1 + (G.day - 1) * (c.enemyGrowth ?? .03);
  if (o.boss) mul = Math.max(c.final.minScale ?? .35, 1 - G.seals * (c.final.sealScale ?? .07));
  const e = { ...def, maxhp: Math.round(def.hp * mul), atk: Math.round(def.atk * (o.boss ? 1 : mul)), fear: def.fear || 0 };
  e.hp = e.maxhp;
  B = { e, o, log: [def.intro || `${def.name}が現れた！`], busy: false };
  Snd.music(bgm(o.boss ? 'boss' : 'battle')); Snd.play(def.sfx || 'sting'); battleScreen();
}
function battleScreen(sub) {
  const e = B.e, p = P();
  const logBox = h('div', { class: 'blog' }, ...B.log.slice(-5).map(t => h('p', {}, t)));
  let cmds;
  if (sub === 'item') {
    const its = Object.keys(p.inv).filter(id => D.I[id] && D.I[id].type === 'use' && (D.I[id].battle !== false));
    cmds = h('div', { class: 'menu' }, ...its.map(id => h('button', { disabled: B.busy, onclick: () => act('item', id) }, `${D.I[id].name} ×${p.inv[id]}`)), h('button', { 'data-back': 1, onclick: () => battleScreen() }, '戻る'));
  } else {
    cmds = h('div', { class: 'grid cmd' },
      h('button', { 'data-default': 1, disabled: B.busy, onclick: () => act('attack') }, '攻撃'),
      h('button', { disabled: B.busy || p.san <= (D.config.exorciseCost ?? 2), onclick: () => act('exorcise') }, '祓う'),
      h('button', { disabled: B.busy, onclick: () => battleScreen('item') }, 'アイテム'),
      h('button', { disabled: B.busy || B.o.boss, onclick: () => act('flee') }, '逃げる'));
  }
  show(h('div', { class: 'screen battle' }, hud(),
    h('div', { class: 'foe' }, Art.image(e.art, { enemy: true }), h('h2', {}, e.name), bar(e.hp, e.maxhp, 'ehp')),
    logBox, cmds));
}
function act(kind, arg) {
  if (B.busy) return; const e = B.e, p = P(), log = B.log; B.busy = true;
  if (kind === 'attack') {
    const hit = clamp(.8 + (stat('dex') - (e.dex || 0)) * .04, .4, .97);
    if (Math.random() < hit) {
      let dmg = atkPower() + stat('str') + rnd(3) - (e.def || 0);
      if (e.spirit) dmg = Math.floor(dmg * .6) + holyPower(); else dmg += Math.floor(holyPower() / 2);
      let crit = Math.random() < stat('luk') * .02 + .03; if (crit) dmg = Math.floor(dmg * 1.8);
      dmg = Math.max(1, dmg); e.hp -= dmg; log.push(`${crit ? '会心！ ' : ''}${e.name}に ${dmg} の傷を与えた`); Snd.play('hit');
    } else { log.push('攻撃は外れた'); Snd.play('miss'); }
  } else if (kind === 'exorcise') {
    const cost = D.config.exorciseCost ?? 2; p.san -= cost;
    let dmg = Math.floor(stat('int') * 1.6) + 2 + rnd(4) + holyPower() * 2;
    if (!e.spirit) dmg = Math.floor(dmg * .5);
    dmg = Math.max(1, dmg); e.hp -= dmg; log.push(`祓いの言葉を唱えた（正気度 -${cost}）。${e.name}に ${dmg} の傷`); Snd.play('exorcise');
  } else if (kind === 'item') {
    const it = D.I[arg]; addItem(arg, -1); const out = [];
    if (it.damage) { let dmg = it.damage + rnd(3); if (it.spiritOnly && !e.spirit) dmg = Math.floor(dmg / 3); e.hp -= dmg; log.push(`${it.name}を使った。${e.name}に ${dmg} の傷`); Snd.play('hit'); }
    else { applyFx(it.effects, out); log.push(`${it.name}を使った。${out.join('、')}`); Snd.play('heal'); }
    if (it.escape && !B.o.boss) { log.push('隙を突いて逃げ出した'); return endBattle('flee'); }
  } else if (kind === 'flee') {
    const ch = clamp(.45 + (stat('dex') - (e.dex || 0)) * .06 + stat('luk') * .01, .15, .9);
    if (Math.random() < ch) { log.push('なんとか逃げ切った'); Snd.play('flee'); return endBattle('flee'); }
    log.push('逃げられない！');
  }
  if (e.hp <= 0) { e.hp = 0; return endBattle('win'); }
  battleScreen(); setTimeout(enemyTurn, 450);
}
function enemyTurn() {
  const e = B.e, p = P(), log = B.log;
  const sk = (e.skills || []).find(s => Math.random() < (s.rate || .2));
  if (sk) {
    log.push(sk.text || `${e.name}の${sk.name}！`);
    if (sk.hp) { const d = Math.max(1, Math.round(sk.hp * (e.atk / (D.E[e.id].atk || 1))) - defPower()); p.hp -= d; log.push(`体力 -${d}`); Snd.play('hurt'); }
    if (sk.san) { const d = Math.max(1, sk.san - Math.floor(stat('int') / 4) - wardPower()); p.san -= d; log.push(`正気度 -${d}`); Snd.play(sk.sfx || 'whisper'); }
    if (sk.heal) { e.hp = Math.min(e.maxhp, e.hp + sk.heal); log.push(`${e.name}の傷がふさがっていく`); }
  } else {
    const hit = clamp(.62 + ((e.dex || 0) - stat('dex')) * .04, .25, .9);
    if (Math.random() < hit) { const d = Math.max(1, e.atk + rnd(3) - defPower()); p.hp -= d; log.push(`${e.name}の攻撃！ 体力 -${d}`); Snd.play('hurt'); document.body.classList.add('shake'); setTimeout(() => document.body.classList.remove('shake'), 300); }
    else { log.push(`${e.name}の攻撃をかわした`); Snd.play('miss'); }
    if (e.fear && Math.random() < .35) { const d = Math.max(1, e.fear - Math.floor(stat('int') / 4) - wardPower()); p.san -= d; log.push(`おぞましい姿に心が軋む。正気度 -${d}`); }
  }
  p.hp = Math.max(0, p.hp); p.san = Math.max(0, p.san);
  B.busy = false;
  if (dead()) { save(); return endBattle('lose'); }
  battleScreen();
}
function endBattle(r) {
  const e = B.e, o = B.o;
  if (r === 'lose') { const d = dead(); B = null; return endingScreen(pickEnding(o.boss ? 'lose' : d)); }
  if (r === 'flee') { B = null; save(); return resultScreen({ art: null, title: '逃走', text: `${e.name}から逃げ延びた。`, lines: [], after: o.onFlee || finishAction }); }
  const out = []; G.kills++;
  if (o.boss) { B = null; save(); return o.onWin(); }
  const money = Math.round((e.money || 0) * (0.8 + Math.random() * .4)); if (money) { P().money += money; out.push(`${money}円を拾った`); }
  for (const dr of e.drops || []) if (Math.random() < (dr.rate ?? 1)) { addItem(dr.item); out.push(`「${D.I[dr.item].name}」を手に入れた`); }
  const exp = e.exp || 0; out.unshift(`経験 +${exp}`); gainExp(exp, out);
  B = null; save(); Snd.play('good');
  resultScreen({ art: null, title: '勝利', text: e.defeat || `${e.name}は崩れ落ちた。`, lines: out, after: o.onWin || finishAction });
}

/* ---------- ステータス・持ち物 ---------- */
function statusScreen() {
  const p = P();
  const statRow = k => h('div', { class: 'srow' }, h('span', {}, STAT_NAMES[k]), h('b', {}, `${stat(k)}`), equipBonus(k) ? h('small', {}, `(${p[k]}+${equipBonus(k)})`) : '',
    p.pts > 0 ? h('button', { class: 'mini', onclick: () => { p.pts--; p[k]++; save(); statusScreen(); Snd.play('level'); } }, '＋') : '');
  const maxRow = (k, label, add) => p.pts > 0 ? h('button', { class: 'mini wide', onclick: () => { p.pts--; p['max' + k] += add; p[k] += add; save(); statusScreen(); } }, `${label}＋${add}`) : '';
  const slots = ['weapon', 'armor', 'charm'].map(s => h('div', { class: 'srow' }, h('span', {}, SLOT_NAMES[s]), p[s] ? h('button', { class: 'link', onclick: () => itemBox(p[s], true) }, D.I[p[s]] ? D.I[p[s]].name : p[s]) : h('i', {}, 'なし')));
  const inv = Object.keys(p.inv).filter(id => D.I[id]).sort((a, b) => (D.I[a].type || '').localeCompare(D.I[b].type || ''));
  show(h('div', { class: 'screen status' }, hud(),
    h('h2', {}, `レベル ${p.lv}`), h('div', { class: 'small' }, `次のレベルまで 経験 ${needExp(p.lv) - p.exp}　撃破 ${G.kills}`),
    p.pts > 0 && h('div', { class: 'pts' }, `能力点 ${p.pts}`),
    h('div', { class: 'stats' }, ...['str', 'dex', 'int', 'luk'].map(statRow)),
    p.pts > 0 && h('div', { class: 'row' }, maxRow('hp', '最大体力', 5), maxRow('san', '最大正気度', 4)),
    h('div', { class: 'srow' }, h('span', {}, '攻撃力'), h('b', {}, atkPower() + stat('str')), h('span', {}, '守り'), h('b', {}, defPower())),
    h('h3', {}, '装備'), ...slots,
    h('h3', {}, '持ち物'), h('div', { class: 'grid inv' }, ...inv.map(id => h('button', { onclick: () => itemBox(id) }, `${D.I[id].name} ×${p.inv[id]}`))),
    h('div', { class: 'menu' }, h('button', { 'data-back': 1, onclick: townScreen }, '戻る'))));
}
function itemDesc(it) {
  const s = []; if (it.atk) s.push(`攻撃+${it.atk}`); if (it.def) s.push(`守り+${it.def}`); if (it.holy) s.push(`霊力+${it.holy}`); if (it.ward) s.push(`心の守り+${it.ward}`);
  if (it.bonus) for (const [k, v] of Object.entries(it.bonus)) s.push(`${STAT_NAMES[k]}${v > 0 ? '+' : ''}${v}`);
  if (it.damage) s.push(`投げて ${it.damage} の傷${it.spiritOnly ? '（霊に有効）' : ''}`);
  if (it.effects) { const sg = v => (v > 0 ? '+' : '') + v; if (it.effects.hp) s.push(`体力${sg(it.effects.hp)}`); if (it.effects.san) s.push(`正気度${sg(it.effects.san)}`); }
  return s.join('　');
}
function itemBox(id, equipped) {
  const it = D.I[id], p = P(); const slot = it.type;
  const btns = [];
  if (it.type === 'use' && it.effects && it.field !== false) btns.push(h('button', { onclick: () => { addItem(id, -1); const out = []; applyFx(it.effects, out); save(); closeModal(m); Snd.play('heal'); statusScreen(); toast(out.join('　')); } }, '使う'));
  if (SLOT_NAMES[slot]) {
    if (equipped) btns.push(h('button', { onclick: () => { p[slot] = null; addItem(id); save(); closeModal(m); statusScreen(); } }, '外す'));
    else btns.push(h('button', { onclick: () => { if (p[slot]) addItem(p[slot]); p[slot] = id; addItem(id, -1); save(); closeModal(m); statusScreen(); } }, '装備する'));
  }
  btns.push(h('button', { 'data-back': 1, onclick: () => closeModal(m) }, '戻る'));
  const m = modal(h('h2', {}, it.name), h('div', { class: 'small' }, itemDesc(it)), para(it.text || ''), h('div', { class: 'menu' }, ...btns));
}
function toast(t) { if (!t) return; const el = h('div', { class: 'toast' }, t); document.body.appendChild(el); setTimeout(() => el.remove(), 2200); }

/* ---------- 店 ---------- */
function shopScreen(l, s, tab = 'buy') {
  const p = P();
  const goods = D.items.filter(it => it.price && reqOK(it.shopRequires) && (!s.stock || s.stock.includes(it.id)) && !it.noShop && G.day >= (it.shopDay || 1));
  const list = tab === 'buy'
    ? goods.map(it => h('button', { class: 'shopitem', disabled: p.money < it.price, onclick: () => { p.money -= it.price; addItem(it.id); save(); Snd.play('coin'); shopScreen(l, s, tab); toast(`「${it.name}」を買った`); } }, h('span', {}, it.name), h('small', {}, itemDesc(it)), h('b', {}, `${it.price}円`)))
    : Object.keys(p.inv).filter(id => D.I[id] && D.I[id].type !== 'key').map(id => { const it = D.I[id]; const pr = Math.floor((it.price || it.value || 10) / 2); return h('button', { class: 'shopitem', onclick: () => { p.money += pr; addItem(id, -1); save(); Snd.play('coin'); shopScreen(l, s, tab); } }, h('span', {}, `${it.name} ×${p.inv[id]}`), h('small', {}, itemDesc(it)), h('b', {}, `${pr}円`)); });
  show(h('div', { class: 'screen shop' }, hud(), Art.image(s.art), h('h2', {}, s.title || s.label),
    h('div', { class: 'row' }, h('button', { class: tab === 'buy' ? 'on' : '', onclick: () => shopScreen(l, s, 'buy') }, '買う'), h('button', { class: tab === 'sell' ? 'on' : '', onclick: () => shopScreen(l, s, 'sell') }, '売る')),
    h('div', { class: 'list' }, ...list),
    h('div', { class: 'menu' }, h('button', { 'data-back': 1, onclick: () => locationScreen(l) }, '戻る'))));
}

/* ---------- 設定 ---------- */
function settingsScreen() {
  const back = G ? townScreen : titleScreen;
  const custom = !!localStorage.getItem(DATA_KEY);
  show(h('div', { class: 'screen settings' }, brand(), h('h2', {}, '設定'),
    h('div', { class: 'menu' },
      h('button', { onclick: () => { Snd.setOn(!Snd.on); settingsScreen(); } }, `音：${Snd.on ? 'オン' : 'オフ'}`),
      h('h3', {}, 'シナリオデータ'),
      h('button', { onclick: () => download('kyoufu-scenario.json', scenarioOnly()) }, '書き出し'),
      h('button', { onclick: importScenario }, '読み込み'),
      custom && h('button', { onclick: () => confirmBox('標準のシナリオデータに戻します。', async () => { localStorage.removeItem(DATA_KEY); await loadData(); settingsScreen(); toast('標準データに戻しました'); }) }, '標準データに戻す'),
      h('h3', {}, 'セーブデータ'),
      h('button', { disabled: !loadSave(), onclick: () => download(`kyoufu-save-day${(loadSave() || {}).day || 0}.json`, { kyoufuSave: 1, version: VERSION, save: loadSave() }) }, '書き出し'),
      h('button', { onclick: importSave }, '読み込み'),
      h('button', { 'data-back': 1, onclick: back }, '戻る'))));
}
async function importScenario() {
  const txt = await pickFile(); if (txt == null) return;
  let d; try { d = JSON.parse(txt); } catch (e) { return showError('シナリオデータの書き方に誤りがあります\n' + e.message); }
  let errs; try { errs = checkData(d); } catch (e) { return showError(e.message); }
  const prev = D; D = d; indexData();
  localStorage.setItem(DATA_KEY, JSON.stringify(scenarioOnly()));
  if (errs.length) showError('読み込みました。ただし次の点を確認してください\n' + errs.join('\n'));
  else toast('シナリオデータを読み込みました');
  void prev; settingsScreen();
}
async function importSave() {
  const txt = await pickFile(); if (txt == null) return;
  let o; try { o = JSON.parse(txt); } catch (e) { return showError('セーブデータの書き方に誤りがあります\n' + e.message); }
  const s = o.save || o; if (!s || !s.p || !s.day) return showError('セーブデータではないようです');
  G = s; migrate(); save(); toast('セーブデータを読み込みました'); settingsScreen();
}

/* ---------- エンディング ---------- */
function pickEnding(result) {
  const p = P(), r = p.san / p.maxsan;
  for (const n of D.endings) {
    const w = n.when || {}; if (w.result && w.result !== result) continue;
    if (w.minSeals != null && G.seals < w.minSeals) continue; if (w.maxSeals != null && G.seals > w.maxSeals) continue;
    if (w.minSanRatio != null && r < w.minSanRatio) continue; if (w.maxSanRatio != null && r > w.maxSanRatio) continue;
    if (w.flags && ![].concat(w.flags).every(f => G.flags[f])) continue;
    return n.id;
  }
  return D.endings[0].id;
}
function endingScreen(id) {
  const n = D.N[id] || D.endings[0]; const p = P(); clearSave(); Snd.music(bgm(n.good ? 'goodEnd' : 'badEnd')); Snd.play(n.sfx);
  show(h('div', { class: 'screen ending' }, Art.image(n.art), h('h1', {}, n.title), para(n.text),
    h('div', { class: 'summary' }, `${G.day}日目　レベル${p.lv}　鎮めの印 ${G.seals}　撃破 ${G.kills}`),
    h('div', { class: 'menu' }, h('button', { 'data-default': 1, onclick: () => { G = null; titleScreen(); } }, 'タイトルへ'))));
}

/* ---------- 起動 ---------- */
(async function boot() {
  document.body.appendChild(h('button', { id: 'upd', 'aria-label': '更新', onclick: hardUpdate }, '更新'));
  Pad.start();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
  try { await loadData(); titleScreen(); }
  catch (e) { show(h('div', { class: 'screen title' }, brand(), h('div', { class: 'menu' }, h('button', { onclick: () => location.reload() }, '再読み込み'), h('button', { onclick: hardUpdate }, '更新')))); showError(fmtErr(e, '起動')); }
})();
