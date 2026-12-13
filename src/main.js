import { mountPaidLinks } from './paidlinks.js';
import { startMission, mission, loadProgress, MISSIONS } from './tutorial.js';
import { createScent, sampleScent, drawScent, drawScentMini, scentOn } from './scent.js';
import { MAPS, loadMap, saveMap, resolveMap, applyMap } from './maps.js';
import { HOWL, createHowl, howl, howlReady, howlLeft, stepHowl } from './howl.js';
import { startStory, storyMission, loadStory, unlocked as storyOpen, STORY, CHAPTER, starText } from './story.js';
import { createStats } from './stats.js';
import { DIFFICULTIES, applyDifficulty, stepWithDifficulty, scored, loadDifficulty, saveDifficulty } from './difficulty.js';
import { mountMatchUi } from './matchui.js';
import { screenToWorld, worldToScreen, createWorld, TILE, pickAt, selectionInfo, clampCamera, getSelected,
  selectedUnits, selectedBuilding, popCount, popCap, RES_TYPES, BUILD_MENU, BUILDING_DEFS, UNIT_DEFS, missingFor, canAgeUp, canResearch, ageStatus, techsAt, TECHS, AGE_UPS, AGE_NAMES, isLocked, requiresText,
  stepTick, applyCommand, makeCommand, stateHash, TICK_DT, OWNERS, hyp } from './sim.js';
import { render, computeFog } from './render.js';
import { BREEDS, unitLabel, breedText, queueIcon } from './inu.js';
import { startTitle } from './title.js';
import { ART_ON, mountTitleArt } from './menuart.js';
import { startMood, lineFor, MOODS, loadShared } from './mood.js';
import * as SIM from './sim.js';
import { Lockstep } from './lockstep.js';
import { NetSession, TabsBus, RelayBus, HttpBus, httpRelayBase, defaultRelayUrl, newRoomCode } from './net.js';
import { CIVS, CIV_IDS } from './civs.js';
import { setupComputers } from './ai.js';
import { initMenu } from './menu.js';
import { initKibble, equipCosmetic, openKibblePanel, renderShop, shopClick, kibbleState, kibblePay, tierNow, myLoadout, loadoutWire, loadoutFromWire } from './kibble-ui.js';
import { initRaid, openRaid } from './raid-ui.js';
import { startTicket, submitMatch, resultText } from './score.js';
import { mountCivCards } from './civcards.js';
import { CIV_LOOK } from './civs.js';
import * as SFX from './sfx.js';
import { createMinimap } from './minimap.js';
import { installTouchTips } from './touchtips.js';
import { createUi, startPlacing, cancelPlacing, updateGhost, pointerDown, pointerMove, pointerUp } from './ui-state.js';
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const UI_VARIANT = params.get('ui') === 'a' ? 'a' : 'b'; // clan cards: default b (trait-first, picked Oct 18); ?ui=a keeps the old art card for comparison
SFX.install();
try { SFX.setMuted(JSON.parse(localStorage.getItem('inu-alive') || '{}').sound === false); } catch {} // remembered mute (✨ panel)
// Alive layer (src/alive.js, docs/ALIVE.md): lazy-loaded when a match starts so the title stays light. Presentation only.
let alive = null, aliveP = null;
// Controller (src/gamepad.js): lazy-loaded on the first gamepadconnected; input only, same command path as the mouse.
let pad = null, padP = null;
let padMod = null; // lazy gamepad module (nextMilitary for RB)
const loadPad = gp => (padP ||= import('./gamepad.js').then(m => { padMod = m; pad = m.createGamepad(padApi(), { params }); window.game.pad = pad; return pad; })).then(p => { p.connected(gp); return p; });
addEventListener('gamepadconnected', e => { loadPad(e.gamepad).catch(err => console.warn('controller support unavailable', err)); });
function padApi() {
  const own = o => o && o.owner === viewer();
  return { inGame: () => !!world && !document.body.classList.contains('raid-open') && !matchUi.visible() && !briefOpen,
    move: (x, y) => { mouse = { x, y, inside: false }; pointerMove(ui, x, y); refreshGhost(); updateCursor(); },
    primaryDown, primaryUp: (x, y) => primaryUp(x, y, null), secondary,
    // A = select or command: with own units (or an own trainer) selected, a target that is not one of ours gets the context command
    smartCommand: (x, y) => { if (ui.placing || qb.amove) return false; const p = toWorld(x, y), us = selectedUnits(world), b = selectedBuilding(world);
      const u = world.units.find(o => o.state !== 'garrisoned' && hyp(o.x - p.x, o.y - p.y) < 0.6 && seen(o)), hb = SIM.buildingAt(world, p.x, p.y);
      if (us.length) return !(u && own(u)) && !(hb && own(hb) && !us.some(q => q.type === 'villager'));
      if (b && own(b) && b.trains && b.trains.length && b.complete) return !u && !hb; return false; },
    cancel: () => { if (ui.placing) { cancelPlacing(ui); return; } if (qb.amove) { qb.amove = false; syncQb(); return; } world.selection = null; world.selected = null; },
    idle: () => idleVillager(), army: () => selectArmy(), amove: () => { qb.amove = !qb.amove; syncQb(); },
    nextUnit: () => { const u = padMod?.nextMilitary(world.units, viewer(), selectedUnits(world).map(q => q.id)); if (!u) return; SIM.selectUnits(world, [u]); centerOn(u); },
    pan: (dx, dy) => { cam.x += dx / Z; cam.y += dy / Z; clampCamera(cam, canvas.width, canvas.height, world); },
    openCommands: () => { if (getComputedStyle(cmdTab).display !== 'none' && !document.body.classList.contains('cmd-open')) cmdTab.click(); },
    focusables: () => [...document.querySelectorAll('#commands button')].filter(b => !b.disabled && b.offsetParent),
    menu: () => briefOpen ? matchUi.briefNav : matchUi.visible() ? matchUi.nav : window.game.menu, el: id => $(id), homeEl: () => document.querySelector('#inu-home, [data-inu-home], .inu-home') };
}

const loadAlive = () => aliveP ||= import('./alive.js').then(m => { alive = m.createAlive({ params, sfx: SFX, onChange: syncAlivePanel }); syncAlivePanel(); return alive; }).catch(e => { console.warn('alive layer unavailable', e); });
window.BUILD_ID = document.querySelector('meta[name=build-id]')?.content || 'dev'; // stamped with the commit at deploy (scripts/ctl.mjs deploy)
const $ = id => document.getElementById(id);
let world = null, cam = { x: 0, y: 0 }, ui = createUi(), net = null, fog = null;
const scentSt = createScent(); scentSt.on = scentOn() && params.get('scent') !== '0'; // Scent trails (src/scent.js): display-only, fog-safe
let tut = null, mstats = null, diff = 'normal', briefOpen = false, howlSt = null; // howlSt: Clan Howl (single player only, src/howl.js) // Phase 1: tutorial state, post-match stats, skirmish difficulty (all outside the sim files)
// single-player step: difficulty layer (vs computer only) -> sim step -> read-only stats / tutorial objectives
const spStep = () => { stepWithDifficulty(world, diff, () => stepTick(world)); if (howlSt) stepHowl(world, howlSt); if (tut) tut.update(world); else mstats?.observe(world); };
const keys = new Set(); addEventListener('blur', () => keys.clear());
let mouse = { x: -1, y: -1, inside: false }, drag = null;
let Z = 1; // touch pinch zoom: the canvas backing store is viewport/Z and CSS-stretched to the viewport (desktop Z=1: unchanged)
// Render-only interpolation: the sim ticks at 20 Hz, so units drawn at raw sim positions hopped every 3rd frame (jitter).
// Remember each unit/animal's position before a tick and draw between it and the current one (alpha = acc / TICK_DT). Sim untouched (lockstep-safe).
const prevPos = new Map();
function snapPrev() { if (!world) return; prevPos.clear(); for (const u of world.units) prevPos.set(u, [u.x, u.y]); for (const a of world.animals || []) prevPos.set(a, [a.x, a.y]); }
function resize() { canvas.width = Math.round(innerWidth / Z); canvas.height = Math.round(innerHeight / Z); canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px'; if (world) clampCamera(cam, canvas.width, canvas.height, world); } resize(); addEventListener('resize', resize);
addEventListener('blur', () => { keys.clear(); drag = null; });   // no stuck pan keys after alt-tab
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return;
  if (world && /^Digit[1-9]$/.test(e.code)) { const n = +e.code.slice(5); if (e.ctrlKey || e.metaKey) { e.preventDefault(); saveGroup(n); } else recallGroup(n); return; }
  if (world && e.key.toLowerCase() === 'q') { qb.amove = !qb.amove; syncQb(); return; }
  if (world && e.key === '.') { idleVillager(); return; } if (world && e.key === ',') { selectArmy(); return; }
  keys.add(e.key.toLowerCase()); if (e.key === 'Escape') { cancelPlacing(ui); qb.amove = false; syncQb(); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('contextmenu', e => e.preventDefault());
const toWorld = (sx, sy) => screenToWorld(sx / Z, sy / Z, cam);
const viewer = () => (world && world.viewer) || 'player';
const isFoe = o => !!o.owner && o.owner !== viewer();
const seen = o => !fog || !fog.sees || fog.sees(o); // spectator fog stub has no sees()

// ---- commands: every gameplay action goes through here ----
// Single player applies the command at the current tick boundary (recorded for replay); multiplayer queues it in the
// lockstep scheduler, which executes it on both clients at tick + input delay.
function issue(type, args, valid = true) {
  if (!world) return null;
  if (!net) { const c = makeCommand(type, args, 0, world.tick); (world.commandLog ||= []).push(c); return applyCommand(world, c); }
  if (!valid) { world.message = { text: 'Cannot build there', until: world.time + 3 }; return null; }
  net.ls.queue(type, makeCommand(type, args).args); net.issued++; return undefined;
}

const refreshGhost = () => { if (!world) return; const p = toWorld(mouse.x, mouse.y); updateGhost(ui, world, p.x, p.y); };
canvas.addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY, inside: true }; if (!world) return;
  if (drag) { cam.x = drag.cx - (e.clientX - drag.x); cam.y = drag.cy - (e.clientY - drag.y); clampCamera(cam, canvas.width, canvas.height, world); }
  pointerMove(ui, e.clientX, e.clientY); refreshGhost(); updateCursor(); });
// Attack cursor: crosshair when own units are selected and the pointer is over a visible enemy unit/building.
function hoverEnemy() { const p = toWorld(mouse.x, mouse.y);
  return world.units.find(o => isFoe(o) && seen(o) && hyp(o.x - p.x, o.y - p.y) < 0.7) || (() => { const b = SIM.buildingAt(world, p.x, p.y); return b && isFoe(b) && seen(b) ? b : null; })(); }
const BUILD_TABS = { eco: { label: '🌾 Economy', items: ['house', 'mill', 'farm', 'lumber_camp', 'mining_camp', 'market'] },
  mil: { label: '⚔ Military', items: ['barracks', 'archery_range', 'stable', 'blacksmith', 'watch_tower', 'castle'] },
  other: { label: '⛩ Other', items: ['monastery', 'university', 'wonder'] } };
// any building not listed falls into Other so no build option is ever lost
for (const t of BUILD_MENU) if (!Object.values(BUILD_TABS).some(v => v.items.includes(t))) BUILD_TABS.other.items.push(t);
function updateCursor() { ui.cursor = !ui.placing && selectedUnits(world).length && hoverEnemy() ? 'attack' : 'default'; canvas.style.cursor = ui.cursor === 'attack' ? 'crosshair' : 'default'; }
canvas.addEventListener('mouseleave', () => { mouse.inside = false; drag = null; });
canvas.addEventListener('mousedown', e => {
  if (!world) return; const p = toWorld(e.clientX, e.clientY);
  if (e.button === 1) { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; e.preventDefault(); return; }
  if (e.button === 0) { primaryDown(e.clientX, e.clientY, { queue: e.shiftKey }); return; }
  if (e.button === 2) secondary(e.clientX, e.clientY, { queue: e.shiftKey });
});
// primary / secondary press, shared by the mouse and the controller (src/gamepad.js) so both emit the same commands
function primaryDown(sx, sy, mods = {}) { const p = toWorld(sx, sy);
  if (qb.amove && !ui.placing) { rightClick(p.x, p.y, mods); qb.skipUp = true; return; }
  pointerDown(ui, sx, sy); }
function secondary(sx, sy, mods = {}) { const p = toWorld(sx, sy); if (ui.placing) { cancelPlacing(ui); return; } rightClick(p.x, p.y, mods); }
function primaryUp(sx, sy, dbl = null) {
  if (qb.skipUp) { qb.skipUp = false; return; }
  const r = pointerUp(ui, world, toWorld, issue); if (r && r.kind === 'select') dblSelect(sx, sy, dbl);
  const s = world.selection; // fog: cannot select what you cannot see
  if (r && r.kind === 'select' && s && (s.kind === 'unit' || s.kind === 'building')) { const o = s.kind === 'unit' ? SIM.mobile(world, s.id) : world.buildings.find(q => q.id === s.id); if (o && !seen(o)) { world.selection = null; world.selected = null; } } }
function rightClick(x, y, mods = {}) {
  const amove = qb.amove || !!mods.amove, queue = !!mods.queue; if (qb.amove) { qb.amove = false; syncQb(); }
  const b = selectedBuilding(world);
  if (b) { if (!isFoe(b) && b.trains.length && b.complete) { issue('rally', { id: b.id, x, y }); } return; }
  const us = selectedUnits(world); if (!us.length) return;
  issue('order', { ids: us.map(u => u.id), x, y, ...(amove ? { amove: true } : {}), ...(queue ? { queue: true } : {}) });
  if (net) world.lastOrder = { kind: hoverEnemy() ? 'attack' : 'move', x, y, t: world.time };   // instant local feedback
}
addEventListener('mouseup', e => {
  if (e.button === 1) drag = null;
  if (e.button === 0 && qb.skipUp) { qb.skipUp = false; return; }
  if (e.button === 0 && world) primaryUp(e.clientX, e.clientY, e.detail >= 2);
});
// ---- touch: tap select, drag pan, pinch zoom, long-press / Command tap = order, Box toggle = drag-select ----
const touchUi = { box: false, command: false }; let tp = null; // touch gesture state
const tbar = $('touchbar');
const syncTbar = () => { for (const b of tbar.querySelectorAll('button')) b.classList.toggle('active', !!touchUi[b.dataset.t]); window.game && (window.game.touch = { ...touchUi }); };
tbar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t;
  if (t === 'cancel') { cancelPlacing(ui); touchUi.command = touchUi.box = false; if (world) { world.selection = null; world.selected = null; } }
  else { touchUi[t] = !touchUi[t]; if (touchUi[t]) touchUi[t === 'box' ? 'command' : 'box'] = false; }
  syncTbar(); });
const pts = e => [...e.touches].map(t => ({ x: t.clientX, y: t.clientY }));
function touchCommand(x, y) { const p = toWorld(x, y); mouse = { x, y, inside: false }; rightClick(p.x, p.y); }
function setZoom(nz, fx, fy) { nz = Math.max(0.5, Math.min(2, nz)); const w = toWorld(fx, fy); Z = nz; resize(); cam.x = w.x * TILE - fx / Z; cam.y = w.y * TILE - fy / Z; clampCamera(cam, canvas.width, canvas.height, world); }
canvas.addEventListener('touchstart', e => { e.preventDefault(); if (!world) return; const p = pts(e);
  if (p.length >= 2) { clearTimeout(tp?.lp); ui.press = null; ui.box = null; const [a, b] = p;
    tp = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), z: Z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; return; }
  if (tp?.pinch) return;
  const [a] = p; tp = { x: a.x, y: a.y, cx: cam.x, cy: cam.y, moved: false, done: false, t0: performance.now() };
  if (touchUi.box) pointerDown(ui, a.x, a.y);
  else if (!ui.placing) tp.lp = setTimeout(() => { if (tp && !tp.moved && !tp.pinch) { tp.done = true; touchCommand(tp.x, tp.y); navigator.vibrate?.(20); } }, 450);
}, { passive: false });
canvas.addEventListener('touchmove', e => { e.preventDefault(); if (!world || !tp) return; const p = pts(e);
  if (tp.pinch) { if (p.length < 2) return; const [a, b] = p, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    setZoom(tp.z * Math.hypot(a.x - b.x, a.y - b.y) / tp.d, mx, my); cam.x -= (mx - tp.mx) / Z; cam.y -= (my - tp.my) / Z; tp.mx = mx; tp.my = my; clampCamera(cam, canvas.width, canvas.height, world); return; }
  const [a] = p; if (Math.hypot(a.x - tp.x, a.y - tp.y) > 10) { tp.moved = true; clearTimeout(tp.lp); }
  if (touchUi.box) { pointerMove(ui, a.x, a.y); return; }
  if (ui.placing) { mouse = { x: a.x, y: a.y, inside: false }; refreshGhost(); }
  if (tp.moved && !ui.placing) { cam.x = tp.cx - (a.x - tp.x) / Z; cam.y = tp.cy - (a.y - tp.y) / Z; clampCamera(cam, canvas.width, canvas.height, world); }
}, { passive: false });
const touchEnd = e => { e.preventDefault(); if (!world || !tp) return;
  if (tp.pinch) { if (e.touches.length === 0) tp = null; return; }
  clearTimeout(tp.lp); const g = tp; tp = null; const t = e.changedTouches[0], x = t ? t.clientX : g.x, y = t ? t.clientY : g.y;
  if (touchUi.box) { pointerMove(ui, x, y); pointerUp(ui, world, toWorld, issue); return; }
  if (g.done) return;
  if (ui.placing) { if (g.moved && Math.hypot(x - g.x, y - g.y) > 10) { mouse = { x, y, inside: false }; refreshGhost(); } pointerDown(ui, x, y); pointerUp(ui, world, toWorld, issue); return; }
  if (g.moved) return;
 
  if (touchUi.command || qb.amove) { touchCommand(x, y); return; }
  pointerDown(ui, x, y); const r = pointerUp(ui, world, toWorld, issue); if (r && r.kind === "select") dblSelect(x, y); const s = world.selection;
  if (r && r.kind === 'select' && s && (s.kind === 'unit' || s.kind === 'building')) { const o = s.kind === 'unit' ? SIM.mobile(world, s.id) : world.buildings.find(q => q.id === s.id); if (o && !seen(o)) { world.selection = null; world.selected = null; } }
};
canvas.addEventListener('touchend', touchEnd, { passive: false }); canvas.addEventListener('touchcancel', e => { clearTimeout(tp?.lp); tp = null; ui.press = null; ui.box = null; e.preventDefault(); }, { passive: false });
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
const orient = () => { document.documentElement.dataset.orient = innerWidth >= innerHeight ? 'landscape' : 'portrait'; scrollTo(0, 0); };
addEventListener('resize', orient); addEventListener('orientationchange', () => setTimeout(() => { resize(); orient(); }, 100)); orient();
// ---- quick selection: double-click/tap same type on screen, idle villager cycle, all army, control groups, attack-move ----
const qb = { amove: false, skipUp: false, groups: {}, idleIdx: 0 }; let lastSel = { t: 0, type: null, id: null };
const qbEl = $('quickbar');
// in-game messages sit just below the quick bar on every screen size (it can wrap or collapse)
const placeMsg = () => { const q = qbEl.getBoundingClientRect(), m = $('msg'); m.style.top = q.height ? Math.round(q.bottom + 6) + 'px' : ''; };
if (typeof ResizeObserver === 'function') new ResizeObserver(placeMsg).observe(qbEl); addEventListener('resize', placeMsg);
const onScreen = u => { const q = worldToScreen(u.x, u.y, cam); return q.x >= 0 && q.y >= 0 && q.x <= canvas.width && q.y <= canvas.height; };
const mineU = () => world.units.filter(u => u.owner === viewer());
function dblSelect(x, y, mouseDbl = null) { const s = world.selection, now = performance.now();
  if (!s || s.kind !== 'unit') { lastSel = { t: 0 }; return; } const u = SIM.mobile(world, s.id); if (!u || u.owner !== viewer()) return;
  if (mouseDbl === true || (mouseDbl === null && now - lastSel.t < 450 && lastSel.id === u.id)) { SIM.selectUnits(world, mineU().filter(o => o.type === u.type && onScreen(o))); lastSel = { t: 0 }; }
  else lastSel = { t: now, type: u.type, id: u.id }; }
const centerOn = u => { cam.x = u.x * TILE - canvas.width / 2; cam.y = u.y * TILE - canvas.height / 2; clampCamera(cam, canvas.width, canvas.height, world); };
function idleVillager() { const idle = mineU().filter(u => u.type === 'villager' && u.state === 'idle'); if (!idle.length) return;
  const u = idle[qb.idleIdx++ % idle.length]; SIM.selectUnits(world, [u]); centerOn(u); }
function selectArmy() { SIM.selectUnits(world, mineU().filter(u => u.type !== 'villager')); }
function saveGroup(n) { const ids = selectedUnits(world).filter(u => u.owner === viewer()).map(u => u.id); qb.groups[n] = ids; world.message = { text: ids.length ? `Group ${n}: ${ids.length} units` : `Group ${n} cleared`, until: world.time + 1.5 }; syncQb(); }
function recallGroup(n) { const ids = qb.groups[n] || []; const us = mineU().filter(u => ids.includes(u.id)); if (!us.length) return; qb.groups[n] = us.map(u => u.id);
  const again = world.selection && world.selection.kind === 'units' && JSON.stringify(world.selection.ids) === JSON.stringify(qb.groups[n]);
  SIM.selectUnits(world, us); if (again || us.length === 1 && world.selection.id === us[0].id && lastSel.grp === n) centerOn(us[0]); lastSel.grp = n; }
function syncQb() { if (!world) return; const idle = mineU().filter(u => u.type === 'villager' && u.state === 'idle').length;
  qbEl.querySelector('[data-q=idle]').innerHTML = `Idle 🐕 <b>${idle}</b>`; qbEl.querySelector('[data-q=idle]').classList.toggle('hot', idle > 0);
  qbEl.querySelector('[data-q=amove]').classList.toggle('active', qb.amove);
  for (const b of qbEl.querySelectorAll('[data-g]')) { const n = +b.dataset.g, c = (qb.groups[n] || []).length; b.innerHTML = c ? `${n}<small>${c}</small>` : `${n}`; b.classList.toggle('set', c > 0); }
  if (window.game) window.game.qb = { amove: qb.amove, groups: { ...qb.groups } }; }
let gPress = null;
qbEl.addEventListener('pointerdown', e => { const b = e.target.closest('[data-g]'); if (!b) return; e.preventDefault();
  gPress = { n: +b.dataset.g, long: false, t: setTimeout(() => { gPress.long = true; saveGroup(+b.dataset.g); navigator.vibrate?.(20); }, 500) }; });
qbEl.addEventListener('pointerup', e => { if (!gPress) return; clearTimeout(gPress.t); if (!gPress.long) recallGroup(gPress.n); gPress = null; });
qbEl.addEventListener('pointercancel', () => { if (gPress) clearTimeout(gPress.t); gPress = null; });
let qbDown = null; qbEl.addEventListener('pointerdown', e => { qbDown = e.target.closest('[data-q]'); }, true);
qbEl.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b || !world || b !== qbDown) return; qbDown = null; /* ignore ghost clicks not started on this button */ const q = b.dataset.q;
  if (q === 'idle') idleVillager(); else if (q === 'army') selectArmy(); else if (q === 'amove') { qb.amove = !qb.amove; } syncQb(); });
setInterval(syncQb, 250);
// collapsible quick bar (remembered): collapsed keeps only the toggle and the Idle button
const qbToggle = $('qb-toggle'); const setQbCollapsed = c => { qbEl.classList.toggle('collapsed', c); qbToggle.textContent = c ? '›' : '‹'; qbToggle.setAttribute('aria-expanded', String(!c)); try { localStorage.setItem('inu-qb-collapsed', c ? '1' : '0'); } catch {} };
qbToggle.addEventListener('click', () => setQbCollapsed(!qbEl.classList.contains('collapsed'))); try { setQbCollapsed(localStorage.getItem('inu-qb-collapsed') === '1'); } catch {}
const touchTips = installTouchTips();
// ✨ panel: Sound / Life & effects / Weather & day-night (remembered; works before the alive module has loaded)
const fxBtn = $('fx-open'), fxPanel = $('alive-panel');
const aliveSettings = () => alive ? alive.settings : (() => { try { const o = JSON.parse(localStorage.getItem('inu-alive') || '{}'); return { fx: o.fx !== false, weather: o.weather !== false, sound: o.sound !== false }; } catch { return { fx: true, weather: true, sound: true }; } })();
function syncAlivePanel() { const o = aliveSettings(); $('opt-sound').checked = o.sound; $('opt-fx').checked = o.fx; $('opt-weather').checked = o.weather; }
fxBtn.addEventListener('click', () => { const open = fxPanel.hidden; fxPanel.hidden = !open; fxBtn.setAttribute('aria-expanded', String(open)); fxBtn.classList.toggle('active', open); syncAlivePanel(); });
function setAliveOpt(k, v) { if (alive) alive.set({ [k]: v }); else { const o = { ...aliveSettings(), [k]: v }; try { localStorage.setItem('inu-alive', JSON.stringify(o)); } catch {} if (k === 'sound') SFX.setMuted(!v); } }
for (const k of ['sound', 'fx', 'weather']) $('opt-' + k).addEventListener('change', e => setAliveOpt(k, e.target.checked));
canvas.addEventListener('pointerdown', () => { if (!fxPanel.hidden) { fxPanel.hidden = true; fxBtn.setAttribute('aria-expanded', 'false'); fxBtn.classList.remove('active'); } });
// ---- HUD / panels ----
const shopNudge = mountPaidLinks();
const matchUi = mountMatchUi();
// results buttons reload into a fresh match (one game loop per page); ?art is kept
const reloadTo = q => { const a = params.get('art'), qs = [q, a != null ? 'art=' + a : ''].filter(Boolean).join('&'); location.href = location.pathname + (qs ? '?' + qs : ''); };
const resultNote = () => tut ? (tut.status === 'won' ? (tut.kind === 'story' ? (tut.stars ? starText(tut.stars.n) + ' (' + tut.stars.n + '/3 stars) ' : '') + tut.m.outro + (storyMission(tut.id + 1) ? ' Mission ' + (tut.id + 1) + ' unlocked.' : '') : 'Tutorial ' + tut.id + ' saved as complete.') : 'Tip: ' + (tut.reason || '') + ' Try again.') : window.game.aiMode && !world?.spectate ? 'Difficulty: ' + DIFFICULTIES[diff].name + (scored(diff) ? '' : ' (practice, not scored)') : '';
const bannerEl = $('banner'), hud = $('hud'), infoEl = $('info'), cmdEl = $('commands'), msgEl = $('msg'), netEl = $('net'), stallEl = $('stall'), desyncEl = $('desync');
let lastCmd = '';
const cmdTab = $('cmdtab'); cmdTab.addEventListener('click', () => { const o = document.body.classList.toggle('cmd-open'); cmdTab.setAttribute('aria-expanded', o); });
cmdEl.addEventListener('click', e => { const btn = e.target.closest('button'); if (!btn || btn.disabled) return; if (btn.dataset.action?.startsWith('btab-')) { ui.buildTab = btn.dataset.action.slice(5); lastCmd = null; updateHud(); return; } if (BUILDING_DEFS[btn.dataset.action]) document.body.classList.remove('cmd-open'); // collapse so the placement ghost is visible
 const a = btn.dataset.action, b = selectedBuilding(world);
  if (a === 'train') issue('train', { id: b.id, unit: 'villager' });
  else if (a === 'age-up') issue('ageup', { id: b.id });
  else if (a === 'cancel') issue('cancel', { id: b.id });
  else if (a === 'ungarrison') issue('ungarrison', { id: b.id });
  else if (a.startsWith('stance-')) issue('stance', { ids: selectedUnits(world).map(u => u.id), stance: a.slice(7) });
  else if (a.startsWith('tech-')) issue('research', { id: b.id, tech: a.slice(5) });
  else if (UNIT_DEFS[a]) issue('train', { id: b.id, unit: a });
  else if (BUILDING_DEFS[a]) { startPlacing(ui, a); refreshGhost(); } });
const costText = c => Object.entries(c).map(([r, v]) => `${v} ${r}`).join(', ');
const RES_ICON = { food: '🍖', wood: '🪵', gold: '🪙', stone: '🪨' };
// Clan Howl button: single-player matches only; shows the cooldown
const howlBtn = document.createElement('button'); howlBtn.id = 'howl-btn'; howlBtn.type = 'button'; howlBtn.hidden = true; howlBtn.title = 'Clan Howl: your fighters heal ' + HOWL.healPct + '% and run ' + HOWL.speedPct + '% faster for ' + HOWL.duration + ' s (' + HOWL.cooldown + ' s cooldown)'; document.body.append(howlBtn);
howlBtn.onclick = () => { if (howlSt && world && !world.winner) { howl(world, howlSt); updateHud(); } };
function updateHowl() { const on = !!(howlSt && world && !world.winner && document.body.classList.contains("ingame") && !briefOpen); howlBtn.hidden = !on; if (!on) return; const r = howlReady(world, howlSt), t = howlLeft(world, howlSt);
  const txt = r ? '🐺 Howl' : '🐺 ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); if (howlBtn.textContent !== txt) howlBtn.textContent = txt; howlBtn.classList.toggle('cool', !r); howlBtn.classList.toggle('live', !!howlSt.until); }
function updateHud() { updateHowl();
  const pop = popCount(world), cap = popCap(world);
  hud.innerHTML = '<span id="brand">Inu Empires</span>' + RES_TYPES.map(r => `<span id="res-${r}" class="res" title="${r[0].toUpperCase() + r.slice(1)}"><i aria-hidden="true">${RES_ICON[r]}</i><span class="lbl">${r[0].toUpperCase() + r.slice(1)}: </span>${world.stockpile[r]}</span>`).join('') +
    `<span id="pop" class="res ${pop >= cap ? 'capped' : ''}" title="Population"><i aria-hidden="true">🐾</i><span class="lbl">Pop </span>${pop}/${cap}</span>` + (net ? `<span id="side" class="${net.me ? 'p2' : 'p1'}">Player ${net.me + 1} (${net.me ? 'Red' : 'Blue'})</span>` : '') + `<span id="age">${AGE_NAMES[world.age]}</span>` + (world.players?.[viewer()]?.civ ? `<span id="civ">${CIVS[world.players[viewer()].civ].name}</span>` : '');
  bannerEl.textContent = world.banner ? world.banner.text : ''; bannerEl.style.display = world.banner ? 'block' : 'none';
  const inLobby = ($('lobby').style.display !== 'none' && $('lobby').style.display !== '') || $('menu').style.display === 'flex';
  shopNudge.tick(world, { lobby: inLobby });
  matchUi.tut(tut); matchUi.results(world, { lobby: inLobby, summary: () => mstats.summary(world, viewer()), note: resultNote(),
    tutorial: tut ? { id: tut.id, kind: tut.kind, won: tut.status === 'won', next: (tut.kind === 'story' ? storyMission(tut.id + 1) : mission(tut.id + 1)) ? tut.id + 1 : null } : null,
    onMenu: () => reloadTo(''), onRetry: () => reloadTo((tut.kind === 'story' ? 'story=' : 'tutorial=') + tut.id), onNext: () => reloadTo((tut.kind === 'story' ? 'story=' : 'tutorial=') + (tut.id + 1)) });
  msgEl.textContent = world.message ? breedText(world.message.text) : ''; msgEl.style.display = world.message ? 'block' : 'none';
  const info = selectionInfo(world);
  infoEl.style.display = info ? 'block' : 'none';
  if (info) { infoEl.dataset.kind = info.kind; const title = info.kind === 'unit' && BREEDS[info.type] ? info.title.replace(UNIT_DEFS[info.type].name, unitLabel(info.type)) : info.title;
    infoEl.innerHTML = `<b>${title}</b>` + info.lines.map(l => info.kind === 'units' ? l.replace(/^(\d+) × (\w+)$/, (m, n, t) => `${n} × ${unitLabel(t, t)}`) : breedText(l)).map(l => `<div>${l}</div>`).join('') +
    (info.hp != null ? `<div class="bar hp${info.enemy ? ' enemy' : ''}"><div style="width:${Math.round(Math.max(0, info.hp) * 100)}%"></div></div>` : '') +
    (info.progress != null ? `<div class="bar"><div style="width:${Math.round(info.progress * 100)}%"></div></div>` : '') +
    (info.queue ? `<div class="queue">${info.queueTypes.map(t => `<span class="qi" title="${breedText(SIM.itemName(t))}">${queueIcon(t)}</span>`).join('')}</div>` : ''); }
  const b = SIM.selectedOwnBuilding(world), us = selectedUnits(world);
  let cmd = '';
  const button = (action, label, sub, { disabled = false, grey = false, title = '' } = {}) =>
    `<button data-action="${action}" ${disabled ? 'disabled' : ''} class="${grey ? 'unaffordable' : ''}${ui.placing === action ? ' active' : ''}" title="${title}">${label}<br><small>${sub}</small></button>`;
  if (b && b.complete && (b.trains.length || techsAt(b.type).length || b.garrisonCap)) {
    const parts = b.trains.map(t => { const d = UNIT_DEFS[t], up = Object.keys(world.researched).map(k => TECHS[k].effect.upgrade?.[t]).find(Boolean), shown = up ? UNIT_DEFS[up] : d;
      if (isLocked(world, d.age)) return button(t === 'villager' ? 'train' : t, `Train ${unitLabel(t, d.name)}`, requiresText(d.age), { disabled: true, title: `${unitLabel(t, d.name)}: ${costText(d.cost)}, ${d.time}s` });
      const cost = SIM.unitCost(world, up || t, b), miss = missingFor(world, cost);
      return button(t === 'villager' ? 'train' : t, `Train ${unitLabel(up || t, shown.name)}`, miss || `${costText(cost)}, ${Math.round(SIM.itemTime(up || t, world, b))}s`, { grey: !!miss, title: `${unitLabel(up || t, shown.name)}: HP ${shown.hp}, attack ${shown.attack}, armor ${shown.armor}` }); });
    for (const id of techsAt(b.type)) { const t = TECHS[id]; if (id in world.researched) continue;
      const c = canResearch(world, b, id); const queued = c.reason === 'queued';
      const sub = c.ok ? `${costText(t.cost)}, ${t.time}s` : c.reason === 'age' ? requiresText(t.age) : queued ? 'researching…' : c.reason === 'cost' ? c.text : c.text;
      parts.push(button('tech-' + id, t.name, sub, { disabled: !c.ok && c.reason !== 'cost', grey: c.reason === 'cost', title: `${t.desc}. ${costText(t.cost)}, ${t.time}s` })); }
    if (b.type === 'town_center') { const st = ageStatus(world);
      if (st.next) { const c = canAgeUp(world, b), up = AGE_UPS[st.next];
        const sub = `${costText(up.cost)}, ${up.time}s` + (c.ok ? '' : ` | ${c.reason === 'queued' ? 'researching…' : c.text}`);
        parts.push(button('age-up', `Advance to ${AGE_NAMES[st.next]}`, sub, { disabled: !c.ok && c.reason !== 'cost', grey: c.reason === 'cost', title: `${AGE_NAMES[st.next]}: ${costText(up.cost)}, ${up.time}s; ${st.missing || 'requirements met'}` })); } }
    if (b.garrisonCap) parts.push(button('ungarrison', `Ungarrison (${b.garrison.length}/${b.garrisonCap})`, b.garrison.length ? 'release units' : 'right-click with units to garrison', { disabled: !b.garrison.length, title: 'Garrisoned units are protected, heal, and add arrows' }));
    if (b.queue.length) parts.push(button('cancel', 'Cancel last', `refund ${breedText(SIM.itemName(b.queue[b.queue.length - 1]))}`, { title: 'Remove the last queued item and refund its cost' }));
    cmd = parts.join('');
  } else if (us.some(u => u.type === 'villager')) { // compact build control: 3 tabs + a small grid of the open tab (all build options kept)
    const tab = BUILD_TABS[ui.buildTab] ? ui.buildTab : 'eco';
    const tabs = Object.entries(BUILD_TABS).map(([k, v]) => `<button data-action="btab-${k}" class="btab${k === tab ? ' on' : ''}" role="tab" aria-selected="${k === tab}">${v.label}</button>`).join('');
    const grid = BUILD_TABS[tab].items.filter(t => BUILD_MENU.includes(t)).map(t => { const d = BUILDING_DEFS[t], nm = t === 'house' ? 'Kennel Hut' : d.name;
      if (isLocked(world, d.age)) return button(t, nm, requiresText(d.age).replace('Requires ', '🔒 '), { disabled: true, title: `${d.name}: ${costText(d.cost)}` });
      const miss = missingFor(world, d.cost);
      return button(t, nm, miss || costText(d.cost), { grey: !!miss, disabled: !!miss, title: `${d.name} (${d.size}x${d.size}): ${miss || costText(d.cost)}${t === 'farm' ? ', must touch a Granary or Den Hall' : ''}` }); }).join('');
    cmd = `<div class="btabs" role="tablist">${tabs}</div><div class="bgrid">${grid}</div>`; }
  else if (us.length && us.every(u => u.type !== 'villager' && u.type !== 'sheep')) { const cur = us[0].stance || 'aggressive';
    cmd = SIM.STANCES.map(st => button('stance-' + st, { aggressive: 'Aggressive', defensive: 'Defensive', stand: 'Stand Ground', passive: 'No Attack' }[st], st === cur ? '● current' : 'stance',
      { title: { aggressive: 'Chase enemies in sight', defensive: 'Chase only a short distance', stand: 'Attack only what is in range, never move', passive: 'Never attack, never retaliate' }[st] })).join(''); }
  if (cmd !== lastCmd) { cmdEl.innerHTML = cmd; lastCmd = cmd; } cmdEl.style.display = cmd ? 'flex' : 'none';
  document.body.classList.toggle('has-cmd', !!cmd); if (!cmd) document.body.classList.remove('cmd-open'); cmdTab.textContent = document.body.classList.contains('cmd-open') ? '✕ Close menu' : (b ? '🏛 Train ▴' : '🔨 Build ▴');
  if (net) {
    const ping = net.session.rtt == null ? '…' : Math.round(net.session.rtt);
    netEl.style.display = 'block';
    netEl.innerHTML = `<span id="net-ping">Ping ${ping} ms</span> · <span id="net-delay">Delay ${net.ls.delay} ticks (${net.ls.delay * 50} ms)</span> · <span id="net-tick">Tick ${world.tick}</span> · <span id="net-sync">${net.ls.desync ? 'DESYNC' : `sync ✓ ${net.ls.checked}`}</span> · ${net.session.bus.kind === 'tabs' ? 'same-browser tabs' : 'relay'} · room ${net.session.code}`;
    const waiting = net.session.peerLost ? 'Opponent disconnected — waiting for them to return…' : net.stallMs > 250 ? `Waiting for opponent… (${(net.stallMs / 1000).toFixed(1)} s)` : '';
    stallEl.textContent = waiting; stallEl.style.display = waiting ? 'block' : 'none';
    if (net.ls.desync) { desyncEl.style.display = 'block'; desyncEl.textContent = `DESYNC detected at tick ${net.ls.desync.tick} (local ${net.ls.desync.local} ≠ remote ${net.ls.desync.remote})`; }
  }
}

// ---- game start ----
function startGame({ mp = false, seed = 1, me = 0, cfg = {}, session = null, ai = null, sp = null, tutorial = null, story = null } = {}) {
  // sp: a Campaign scenario picked on the title menu ({ raids, scenario, civ }); without it the URL params decide (legacy ?enemy= / ?raids= / ?scenario=)
  tut = null; diff = 'normal'; let tutWorld = null; briefOpen = false;
  const t0 = tutorial && mission(tutorial) ? startMission(tutorial) : story && storyMission(story) ? startStory(story) : null; // story: null while still locked
  if (t0) { tut = t0.state; tutWorld = t0.world; sp = { civ: sp?.civ || $('civ').value }; }
  world = tut ? tutWorld : mp || ai ? createWorld({ mp: true, seed }) : sp ? createWorld({ enemy: true, raids: !!sp.raids, scenario: sp.scenario || null }) : createWorld({ enemy: params.get('enemy') !== '0', raids: params.get('raids') === '1', scenario: params.get('scenario') });
  if (sp && CIVS[sp.civ]) world.players.player.civ = sp.civ;
  // map preset: Campaign scenarios only (never tutorials / story / multiplayer / vs computer / watch); src/maps.js reshapes before the first tick
  let mapKey = 'valley'; if (sp && !t0 && !mp && !ai && !session) { mapKey = resolveMap(sp.map || 'valley'); applyMap(world, mapKey); if (mapKey !== 'valley') world.message = { text: '🗺 Map: ' + MAPS[mapKey].name, until: 8 }; }
  if (mp && cfg.civs) OWNERS.forEach((o, i) => { if (CIVS[cfg.civs[i]]) world.players[o].civ = cfg.civs[i]; });
  if (mp) world.victory = true; // online 1v1 ends by conquest too (Den Halls + Fortresses destroyed), same rule as vs computer; kibble-pay's replay sets it the same way
  if (ai) { setupComputers(world, ai.spectate ? { player: ai.civ, enemy: ai.enemy } : { enemy: ai.enemy }); world.players.player.civ = ai.civ; world.viewer = 'player'; window.game.aiMode = true;
    world.spectate = !!ai.spectate; fog = { explored: new Uint8Array(world.width * world.height), seenBuildings: new Set() };
    if (!ai.spectate) { diff = DIFFICULTIES[ai.difficulty] ? ai.difficulty : 'normal'; applyDifficulty(world, diff); } }
  mstats = tut ? tut.stats : createStats(world);
  howlSt = !mp && !ai && !session && !world.spectate ? createHowl() : null; window.game.howl = howlSt;
  ui = createUi();
  // Kibble Kennel cosmetics: render-only loadouts per owner. Never passed to the sim; opponents get ids + name via the lobby.
  const meO = mp ? OWNERS[me] : 'player', themO = OWNERS.find(o => o !== meO);
  ui.cosmetics = { [meO]: world.spectate ? null : myLoadout(), [themO]: mp ? loadoutFromWire(session?.peer?.cos) : null };
  if (mp) {
    world.viewer = OWNERS[me]; world.cur = world.viewer;
    const ls = new Lockstep({ me, delay: cfg.delay || 3, hashEvery: cfg.hashEvery || 20, send: m => session.send(m),
      onDesync: d => { console.error(`DESYNC at tick ${d.tick}: local ${d.local} remote ${d.remote}`); net.log.push(`desync tick ${d.tick} ${d.local} ${d.remote}`); } });
    net = { me, ls, session, speed: cfg.speed || 1, stallMs: 0, stalledTotalMs: 0, lastNeed: 0, issued: 0, log: [], hashes: [] };
    session.onGame = m => ls.receive(m);
    fog = { explored: new Uint8Array(world.width * world.height), seenBuildings: new Set() };
    window.game.net = net;
  }
  const tc = world.buildings.find(b => b.type === 'town_center' && b.owner === viewer());
  const c = mp || ai ? { x: tc.x + 2, y: tc.y + 2 } : { x: 34, y: 34 };
  cam.x = c.x * TILE - canvas.width / 2; cam.y = c.y * TILE - canvas.height / 2; clampCamera(cam, canvas.width, canvas.height, world);
  Object.assign(window.game, { world, cam, ui, mode: mp ? 'mp' : ai ? 'ai' : 'sp', tutorial: tut, stats: () => mstats && mstats.summary(world, viewer()), difficulty: diff });
  window.game.map = mapKey;
  if (tut && tut.kind === 'story') { briefOpen = true; window.game.briefOpen = true; matchUi.briefing(tut.m, CHAPTER, () => { briefOpen = false; window.game.briefOpen = false; }); } else window.game.briefOpen = false;
  document.body.classList.add('ingame'); requestAnimationFrame(placeMsg);
  for (const id of ['menu', 'lobby', 'title-bg', 'title-art']) $(id).style.display = 'none';
  last = performance.now(); matchRep = { t0: performance.now(), done: false, mode: mp ? 'mp' : ai && !ai.spectate ? 'ai' : 'sp', win: null, lockstep: mp ? [] : null, spectate: !!world.spectate };
  // One Inu Score: a signed start ticket now (signed-in players only), the recorded inputs at the end; kibble-pay replays them.
  // Easy / Hard change the match away from the rules the server replays: honest practice, never scored (no ticket asked for)
  if (matchRep.mode === 'ai') matchRep.ticketP = scored(diff) ? startTicket(kibblePay(), { mode: 'ai', seed, civ: ai.civ, enemy: ai.enemy }) : Promise.resolve({ ok: false, reason: DIFFICULTIES[diff].name + ' difficulty is practice; only Normal is scored' });
  else if (mp) matchRep.ticketP = startTicket(kibblePay(), { mode: 'mp', seed, civs: cfg.civs || [null, null], me });
  loadAlive();
  requestAnimationFrame(frame);
}
const minimap = createMinimap($('minimap'), { getWorld: () => world, getFog: () => (net || (world && world.computers && !world.spectate) ? fog : null),
  getView: () => { const a = toWorld(0, 0), b = toWorld(innerWidth, innerHeight); return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; },
  jump: (x, y) => { cam.x = x * TILE - canvas.width / 2; cam.y = y * TILE - canvas.height / 2; clampCamera(cam, canvas.width, canvas.height, world); } });
// One Inu Score: capture the winning step (tick + state hash, read-only), then send the inputs once. See src/score.js.
let matchRep = null;
// guest prompt is shown 700 ms after the win, once the 'Not scored' line (#msg) is up, so inu-profile.js places it clear (#msg is in InuProfileConfig.avoid)
const inuPrompted = new WeakSet(); // guest end-of-match prompt (kibble-pay /inu-profile.js), once per match
const noteWin = () => { if (world.winner && !inuPrompted.has(world)) { inuPrompted.add(world); setTimeout(() => { try { globalThis.InuProfile?.gameOver?.(); } catch {} }, 700); } if (world.winner && matchRep && !matchRep.win) matchRep.win = { tick: world.tick, hash: stateHash(world), winner: world.winner, winTime: world.winTime }; };
function maybeReport() { if (!world || !matchRep?.win || matchRep.done) return; matchRep.done = true;
  const rep = { ...matchRep, commands: world.commandLog || [], desync: !!net?.ls?.desync };
  submitMatch(kibblePay(), rep).then(r => { window.game.lastScore = r; const t = resultText(r); if (t && world) world.message = { text: t, until: world.time + 10 }; }); }
const PAN = 600, EDGE = 12; let last = performance.now(), acc = 0, running = false;
// Phase 5: the render loop stops while the tab is hidden (single player / vs computer) and restarts on return without
// a catch-up burst. Online games keep ticking (rAF is throttled by the browser anyway) so lockstep peers never stall on us.
const loop = { frames: 0, paused: false, pauses: 0 };
document.addEventListener('visibilitychange', () => { if (!document.hidden && loop.paused && world) { loop.paused = false; last = performance.now(); acc = 0; requestAnimationFrame(frame); } });
function frame(now) {
  maybeReport();
  if (!world) return;
  if (document.hidden && !net) { loop.paused = true; loop.pauses++; return; }
  loop.frames++;
  const real = Math.min(0.25, (now - last) / 1000); last = now; const dt = Math.min(0.1, real);
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx--; if (keys.has('d') || keys.has('arrowright')) dx++;
  if (keys.has('w') || keys.has('arrowup')) dy--; if (keys.has('s') || keys.has('arrowdown')) dy++;
  if (mouse.inside && !drag && !ui.press) { if (mouse.x < EDGE) dx--; if (mouse.x > innerWidth - EDGE) dx++; if (mouse.y < EDGE) dy--; if (mouse.y > innerHeight - EDGE) dy++; }
  if (dx || dy) { cam.x += dx * PAN * dt; cam.y += dy * PAN * dt; clampCamera(cam, canvas.width, canvas.height, world); }
  // fixed 20 Hz simulation ticks
  if (!net && briefOpen) acc = 0; // story briefing open: the mission waits
  else if (!net) { acc += dt; let n = 0; while (acc >= TICK_DT && n++ < 8) { snapPrev(); spStep(); acc -= TICK_DT; noteWin(); } if (world.computers && !world.spectate) { fog = computeFog(world, viewer(), fog); window.game.fog = fog; } }
  else {
    acc += real * net.speed; let n = 0, stalled = false;
    while (acc >= TICK_DT && n < 12) {
      const cmds = net.ls.next(); if (!cmds) { stalled = true; break; }
      if (matchRep?.lockstep && !matchRep.win) for (const c of cmds) matchRep.lockstep.push([world.tick, c.player, c.seq ?? 0, c.type, c.args]);
      snapPrev(); stepTick(world, cmds); mstats?.observe(world); acc -= TICK_DT; n++; noteWin();
      const h = stateHash(world); if (world.tick % net.ls.hashEvery === 0) net.hashes.push([world.tick, h]); net.ls.hash(world.tick, h);
    }
    if (stalled) { acc = Math.min(acc, TICK_DT); net.stallMs += real * 1000; net.stalledTotalMs += real * 1000;
      if (net.stallMs > 1000 && now - net.lastNeed > 1000) { net.ls.requestMissing(); net.lastNeed = now; } }
    else if (n) net.stallMs = 0;
    fog = computeFog(world, viewer(), fog); window.game.fog = fog;
  }
  if (ui.placing) refreshGhost(); if (mouse.inside) updateCursor(); ui.lerp = { prev: prevPos, a: Math.max(0, Math.min(1, acc / TICK_DT)) }; const vfog = net || (world.computers && !world.spectate) ? fog : null; if (alive) { ui.alive = alive; alive.update(world, cam, canvas, vfog, real); } render(ctx, world, cam, ui, vfog); if (scentSt.on) { sampleScent(scentSt, world, viewer(), vfog); scentSt.drawn = drawScent(scentSt, ctx, world, Math.round(cam.x), Math.round(cam.y), TILE, canvas.width, canvas.height, vfog); } updateHud(); SFX.watch(world, viewer()); if (minimap.draw(now) && scentSt.on) drawScentMini(scentSt, $('minimap').getContext('2d'), world, $('minimap').width, $('minimap').height); requestAnimationFrame(frame);
}
// Automation hook: read-only state access + time advance in single player (proof scripts must not use it to issue orders).
window.game = { scent: scentSt, sim: SIM, world: null, cam, ui, selectionInfo, pickAt, toScreen: (x, y) => { const q = worldToScreen(x, y, cam); return { x: q.x * Z, y: q.y * Z }; }, zoom: () => Z, toWorld,
  tick: (s) => { if (net) throw new Error('no fast-forward in multiplayer'); const n = Math.round(s / TICK_DT); for (let i = 0; i < n; i++) { spStep(); noteWin(); } render(ctx, world, cam, ui); updateHud(); },
  matchRep: () => matchRep,
  stateHash: () => world && stateHash(world),
  getSelected: () => getSelected(world), sfx: SFX, get alive() { return alive; }, loadAlive, minimap, touchTips, loop, touch: { ...touchUi }, buildTabOf: t => Object.keys(BUILD_TABS).find(k => BUILD_TABS[k].items.includes(t)) || null };

// ---- main menu / lobby ----
let session = null;
function showLobby() {
  const s = session; if (!s) return;
  $('menu').style.display = 'none'; $('lobby').style.display = 'flex';
  $('lobby-code').textContent = s.code;
  $('lobby-link').textContent = s.bus.kind === 'tabs' ? 'Open this site in a second tab of this browser, choose Join and enter the code.' : `Share the code; the other player picks Join with relay ${s.bus.url}`;
  const status = s.state === 'connecting' ? 'Connecting…' : s.state === 'error' ? `Error: ${s.error}` : s.error ? s.error : !s.peer ? 'Waiting for the other player to join…' : s.peerLost ? 'Other player disconnected' : 'Both players connected';
  $('lobby-status').textContent = status;
  const row = (n, you, ready, here) => `<div class="pl p${n}">Player ${n} (${n === 1 ? 'Blue, top-left' : 'Red, bottom-right'})${you ? ' — you' : ''}: ${here ? (ready ? '<b>Ready</b>' : 'not ready') : '<i>empty</i>'}</div>`;
  const peerHere = !!s.peer && !s.peerLost;
  $('lobby-players').innerHTML = s.role === 'host' ? row(1, true, s.ready, true) + row(2, false, s.peer?.ready, peerHere) : row(1, false, s.peer?.ready, peerHere) + row(2, true, s.ready, true);
  $('lobby-ping').textContent = s.rtt == null ? '' : `Ping ${Math.round(s.rtt)} ms`;
  $('btn-ready').disabled = !peerHere || s.state !== 'lobby'; $('btn-ready').textContent = s.ready ? 'Not ready' : 'Ready';
}
function openSession(role, code) {
  const transport = $('transport').value, relayUrl = $('relay-url').value.trim();
  const bus = transport === 'tabs' ? new TabsBus(code) : transport === 'http' ? new HttpBus(httpRelayBase(), code) : new RelayBus(relayUrl, code);
  session = new NetSession({ bus, role, code, onChange: () => { if (session.state !== 'playing') showLobby(); },
    onStart: cfg => startGame({ mp: true, seed: cfg.seed, me: session.me, cfg, session }) });
  session.civ = $('civ').value;
  session.startCfg = { speed: +(params.get('speed') || 1), delay: +(params.get('delay') || (transport === 'http' ? 8 : 3)) };
  window.game.session = session; showLobby();
}
// Campaign ▸ scenarios (existing single-player modes; the story campaign itself is 'Coming soon' on the menu)
$('btn-sp').onclick = () => startGame({ sp: { civ: $('civ').value, map: $('map-preset').value } });
$('btn-raids').onclick = () => startGame({ sp: { civ: $('civ').value, raids: true, map: $('map-preset').value } });
$('btn-headstart').onclick = () => startGame({ sp: { civ: $('civ').value, scenario: 'skirmish', map: $('map-preset').value } });
// Campaign map preset picker (remembered in 'inu-empires-map'; Den Valley is the default, unchanged map)
$('map-preset').innerHTML = Object.entries(MAPS).map(([k, m]) => '<option value="' + k + '" title="' + m.desc + '">' + m.name + '</option>').join('');
$('map-preset').value = MAPS[params.get('map')] ? params.get('map') : loadMap(); const mapDesc = () => { $('map-preset').title = MAPS[$('map-preset').value].desc; }; mapDesc();
$('map-preset').onchange = () => { saveMap($('map-preset').value); mapDesc(); };
// Campaign > tutorial missions 1-3 (src/tutorial.js); a check marks the ones finished on this device
const TUT_BTN = { 1: 'btn-tutone', 2: 'btn-tuttwo', 3: 'btn-tutthree' };
const markTutorials = () => { const done = loadProgress().done; for (const m of MISSIONS) { const b = $(TUT_BTN[m.id]); if (!b) continue; b.onclick = () => startGame({ tutorial: m.id, sp: { civ: $('civ').value } });
  const k = b.querySelector('.tdone'); if (k) k.textContent = done[m.id] != null ? '✓ Done' : ''; b.classList.toggle('done', done[m.id] != null); } };
markTutorials();
// Campaign > story chapter 1 "The Pack Road" (src/story.js): mission 1 open, each win unlocks the next; a briefing shows before play
const STORY_BTN = { 1: 'btn-storyone', 2: 'btn-storytwo', 3: 'btn-storythree', 4: 'btn-storyfour', 5: 'btn-storyfive', 6: 'btn-storysix' };
const markStory = () => { const sv = loadStory(), done = sv.done; for (const m of STORY) { const b = $(STORY_BTN[m.id]); if (!b) continue; const open = storyOpen(m.id);
  b.onclick = () => { if (storyOpen(m.id)) startGame({ story: m.id, sp: { civ: $('civ').value } }); };
  b.classList.toggle('locked', !open); b.setAttribute('aria-disabled', open ? 'false' : 'true'); b.classList.toggle('done', done[m.id] != null);
  const k = b.querySelector('.tdone'); if (k) k.textContent = done[m.id] != null ? '✓ Done' : open ? 'Open' : '🔒 Win mission ' + (m.id - 1) + ' first'; b.title = m.title + (open ? '' : ' (win mission ' + (m.id - 1) + ' first)'); const n = sv.stars[m.id] || (done[m.id] != null ? 1 : 0), sn = b.querySelector('.sn'); if (sn) sn.dataset.stars = done[m.id] != null ? starText(n) : ''; if (k && done[m.id] != null) k.textContent = '✓ Done ' + starText(n); } };
markStory();
// Skirmish difficulty (remembered; Normal is the scored default)
$('ai-diff').innerHTML = Object.entries(DIFFICULTIES).map(([k, d]) => '<option value="' + k + '" title="' + d.desc + '">' + d.name + '</option>').join('');
$('ai-diff').value = DIFFICULTIES[params.get('difficulty')] ? params.get('difficulty') : loadDifficulty(); $('ai-diff').onchange = () => saveDifficulty($('ai-diff').value);
// Clan picker (free for everyone; Kibble only buys cosmetics) + skirmish vs the computer.
$('civ').innerHTML = CIV_IDS.map(id => `<option value="${id}">${CIVS[id].name} — ${CIVS[id].style}</option>`).join('');
$('ai-civ').innerHTML = CIV_IDS.map(id => `<option value="${id}">${CIVS[id].name}</option>`).join('');
$('civ').value = params.get('civ') && CIVS[params.get('civ')] ? params.get('civ') : 'shiba'; $('ai-civ').value = params.get('aiciv') && CIVS[params.get('aiciv')] ? params.get('aiciv') : 'akita';
const showCiv = () => { $('civ-info').textContent = CIVS[$('civ').value].traits.join(' · '); $('civ-info').dataset.civ = $('civ').value; }; $('civ').onchange = showCiv; showCiv();
window.game.civCards = mountCivCards($('civ-cards'), { owned: kibbleState().owned || [], selected: $('civ').value, variant: UI_VARIANT, onPick: id => { $('civ').value = id; showCiv(); } });
addEventListener('empires:kennel', () => { if (ui && ui.cosmetics && world && !world.spectate) { const o = net ? world.viewer : 'player'; ui.cosmetics[o] = myLoadout(); } });
addEventListener('empires:wallet', () => { $('civ-cards').innerHTML = ''; window.game.civCards = mountCivCards($('civ-cards'), { owned: kibbleState().owned || [], selected: $('civ').value, variant: UI_VARIANT, onPick: id => { $('civ').value = id; showCiv(); } }); });
$('btn-ai').onclick = () => startGame({ ai: { civ: $('civ').value, enemy: $('ai-civ').value, difficulty: $('ai-diff').value }, seed: +(params.get('seed') || 7) });
$('btn-host').onclick = () => openSession('host', newRoomCode());
$('btn-join').onclick = () => { const code = $('join-code').value.trim().toUpperCase(); if (!/^[A-Z0-9]{3,8}$/.test(code)) { $('menu-err').textContent = 'Enter the room code shown to the host'; return; } openSession('guest', code); };
$('btn-ready').onclick = () => { session.cos = loadoutWire(); session.setReady(!session.ready); };
$('btn-leave').onclick = () => { session.leave(); session = null; $('lobby').style.display = 'none'; $('menu').style.display = 'flex'; };
$('relay-url').value = defaultRelayUrl();
$('transport').value = params.get('net') || (params.get('relay') ? 'relay' : /vercel\.app$/.test(location.hostname) ? 'tabs' : 'relay');
const syncTransport = () => { $('relay-row').style.display = $('transport').value === 'relay' ? 'block' : 'none'; }; $('transport').onchange = syncTransport; syncTransport();
if (params.get('join')) $('join-code').value = params.get('join');
// Light Kibble Mood: title, lobby and between-match screens only. Never polled, painted or changed while a match runs.
const moodState = { mood: 'chill', seed: Math.floor(Math.random() * 3), screen: null };
const inMatch = () => !!world && !world.winner;
const moodScreen = () => inMatch() ? null : world && world.winner ? 'between' : $('lobby').style.display !== 'none' && $('lobby').style.display !== '' ? 'lobby' : 'title';
function paintMood() { const el = $('mood-line'), scr = moodScreen(), ln = scr && lineFor(moodState.mood, scr, moodState.seed);
  moodState.screen = scr; el.style.display = ln ? 'block' : 'none'; if (!ln) return;
  el.textContent = '🐕 ' + ln; el.dataset.mood = moodState.mood; el.dataset.screen = scr; el.style.borderColor = MOODS[moodState.mood].color; }
const moodClient = startMood({ inMatch, onMood: m => { if (inMatch()) return; moodState.mood = m.mood; moodState.data = m; paintMood(); } });
setInterval(() => { const scr = moodScreen(); if (scr !== moodState.screen) { if (!inMatch() && moodState.screen === null) moodClient.resume(); paintMood(); } }, 500);
loadShared().then(fn => { if (fn) { moodClient.useShared(fn); moodState.shared = true; } });
window.game.mood = { get: () => moodState.mood, state: moodState, client: moodClient, screen: moodScreen };
// Title menu: Campaign · Skirmish · Multiplayer · Store · Settings (src/menu.js; UI only)
const padStore = () => { try { const o = JSON.parse(localStorage.getItem('inu-pad') || '{}'); return { deadzone: Number.isFinite(+o.deadzone) && o.deadzone != null ? +o.deadzone : 0.18 }; } catch { return { deadzone: 0.18 }; } };
window.game.menu = initMenu({ kibble: () => kibbleState(), equip: id => equipCosmetic(id), renderShop, shopClick, tier: () => tierNow(), openKibble: tab => openKibblePanel(tab), alive: () => aliveSettings(), setAlive: setAliveOpt,
  pad: () => pad, padSettings: () => pad ? pad.settings : padStore(), setDeadzone: v => { if (pad) pad.set({ deadzone: v }); else try { localStorage.setItem('inu-pad', JSON.stringify({ ...padStore(), deadzone: v })); } catch {} } });
// Legacy / direct single-player URLs (?enemy=, ?scenario=, ?raids=, ?play=sp) skip the menu.
if (params.get('play') === 'ai' || params.get('play') === 'watch') startGame({ ai: { civ: $('civ').value, enemy: $('ai-civ').value, spectate: params.get('play') === 'watch', difficulty: $('ai-diff').value }, seed: +(params.get('seed') || 7) });
else if (params.get('tutorial') && mission(params.get('tutorial'))) startGame({ tutorial: +params.get('tutorial'), sp: { civ: $('civ').value } });
else if (params.get('story') && storyMission(params.get('story')) && storyOpen(params.get('story'))) startGame({ story: +params.get('story'), sp: { civ: $('civ').value } });
else if (['enemy', 'scenario', 'raids'].some(k => params.has(k)) || params.get('play') === 'sp') startGame();
else { $('menu').style.display = 'flex'; $('title-bg').style.display = 'block';
  if (ART_ON) { document.body.classList.add('menu-art'); $('title-art').style.display = 'block'; window.game.titleArt = mountTitleArt($('title-art')); }
  startTitle($('title-bg'), () => moodState.mood, () => ART_ON && (window.game.titleArt || true)); }


initKibble();
initRaid({ kp: () => kibblePay(), kennelTier: () => tierNow(), hasCosmetic: () => (kibbleState().owned || []).length > 0, onClose: () => { $('menu').style.display = 'flex'; } });
$('btn-raid').onclick = () => { $('menu').style.display = 'none'; openRaid(); };
if (params.get('raid')) { $('menu').style.display = 'none'; openRaid(); }
// 🏠 Back to Inu Verse hooks (kibble-pay mountHome): confirm mid-match, save first.
globalThis.__inuHome = { busy: () => world && !world.winner ? 'Leave this match and go back to Inu Verse? The match is abandoned.' : false };
