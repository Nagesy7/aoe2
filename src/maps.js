// Map presets for single-player Campaign scenarios (Practice Camp, Raid Defence, Head Start).
// The sim builds its normal map first; a preset then reshapes it with the sim's own helpers (addPond, resource nodes) before the
// first tick. Outside the five sim files, so the sim id does not change. Multiplayer, vs-computer and watch mode always use Den Valley.
// The choice is remembered in localStorage 'inu-empires-map' (new key).
import { addPond, isWater, buildGrid, ENEMY_CAMP } from './sim.js';
export const MAP_KEY = 'inu-empires-map';
export const MAPS = {
  valley: { name: 'Den Valley', desc: 'The classic map: open meadow, woods to the north-west.' },
  forest: { name: 'Pawpine Forest', desc: 'Thick pine woods with cleared trails between the dens.' },
  lakes: { name: 'Lily Lakes', desc: 'Fish ponds split the meadow; armies go around them.' },
  highlands: { name: 'Ridge Highlands', desc: 'Rocky hills rich in gold and stone, fewer trees.' },
  random: { name: 'Random', desc: 'One of the four, picked when the match starts.' } };
export const PRESETS = ['valley', 'forest', 'lakes', 'highlands'];
export function loadMap(store = globalThis.localStorage) { try { const v = store?.getItem(MAP_KEY); return MAPS[v] ? v : 'valley'; } catch { return 'valley'; } }
export function saveMap(v, store = globalThis.localStorage) { try { if (MAPS[v]) store?.setItem(MAP_KEY, v); } catch {} }
export const resolveMap = (v, rand = Math.random) => v === 'random' ? PRESETS[Math.floor(rand() * PRESETS.length)] : MAPS[v] ? v : 'valley';
const KIND = { food: 'berries', wood: 'tree', gold: 'gold_mine', stone: 'stone_mine' }, AMOUNT = { food: 125, wood: 100, gold: 800, stone: 350 };
const HOME = { x: 34, y: 34 }, CAMP = { x: ENEMY_CAMP.x + 3, y: ENEMY_CAMP.y + 3 };
const segDist = (px, py, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - a.x - t * dx, py - a.y - t * dy); };
// tiles a preset must never touch: around the Den Hall and the starting army, the enemy camp, the trail between them, every building (+1), unit and animal
function guard(w) { const W = w.width, g = new Uint8Array(W * w.height), mark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < w.height) g[y * W + x] = 1; };
  for (let y = 0; y < w.height; y++) for (let x = 0; x < W; x++) { const cx = x + 0.5, cy = y + 0.5;
    if (Math.hypot(cx - HOME.x, cy - HOME.y) < 13 || Math.hypot(cx - CAMP.x, cy - CAMP.y) < 9 || segDist(cx, cy, HOME, CAMP) < 3.5 || x < 1 || y < 1 || x >= W - 1 || y >= w.height - 1) mark(x, y); }
  for (const b of w.buildings) for (let y = b.y - 1; y <= b.y + b.size; y++) for (let x = b.x - 1; x <= b.x + b.size; x++) mark(x, y);
  for (const u of [...w.units, ...w.animals]) mark(Math.floor(u.x), Math.floor(u.y));
  return g; }
const lcg = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
function addNode(w, g, used, res, x, y) { const k = y * w.width + x; if (g[k] || used.has(k) || isWater(w, x, y)) return false; used.add(k);
  w.resources.push({ id: w.nextId++, res, kind: KIND[res], x: x + 0.5, y: y + 0.5, amount: AMOUNT[res] }); return true; }
export function applyMap(w, preset, seed = w.seed || 1) {
  if (!preset || preset === 'valley' || !MAPS[preset]) return w;
  const g = guard(w), rand = lcg(seed + preset.length * 97), used = new Set(w.resources.map(n => Math.floor(n.y) * w.width + Math.floor(n.x)));
  if (preset === 'forest') { // pine groves everywhere outside the guarded trails
    for (let i = 0; i < 55; i++) { const cx = Math.floor(rand() * w.width), cy = Math.floor(rand() * w.height), r = 1 + Math.floor(rand() * 2);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (rand() < 0.8) addNode(w, g, used, 'wood', x, y); } }
  if (preset === 'lakes') { // ponds only where the whole oval is clear of guarded tiles; each gets fish
    for (const [cx, cy, rx, ry] of [[52, 15, 4.2, 3], [53, 50, 4, 3.4], [14, 33, 3.4, 4.2], [31, 55, 4.6, 2.6], [47, 27, 2.6, 2.2], [24, 46, 2.4, 2]]) {
      let ok = true; for (let y = Math.floor(cy - ry) - 1; y <= Math.ceil(cy + ry) + 1 && ok; y++) for (let x = Math.floor(cx - rx) - 1; x <= Math.ceil(cx + rx) + 1; x++) { if (x < 0 || y < 0 || x >= w.width || y >= w.height || g[y * w.width + x]) { ok = false; break; } }
      if (!ok) continue; addPond(w, cx, cy, rx, ry, [[Math.floor(cx), Math.floor(cy)], [Math.floor(cx) + 1, Math.floor(cy)], [Math.floor(cx), Math.floor(cy) + 1]]); } }
  if (preset === 'highlands') { // thin the loose trees, add gold and stone hills near both dens and in the middle
    w.resources = w.resources.filter(n => !(n.kind === 'tree' && Math.hypot(n.x - HOME.x, n.y - HOME.y) > 15 && !(n.x >= 20 && n.x <= 28 && n.y >= 18 && n.y <= 23) && rand() < 0.5));
    for (const [res, cx, cy] of [['gold', 49, 30], ['stone', 30, 49], ['gold', 22, 6], ['stone', 6, 22], ['gold', 52, 52], ['stone', 46, 12], ['gold', 12, 46], ['stone', 56, 40]])
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2]]) addNode(w, g, used, res, cx + dx, cy + dy); }
  w.mapPreset = preset; return w;
}
// fairness / playability check used by the tests and the flow: nothing stands in water or on a resource, both dens reach
// every resource type, and the player can walk to the enemy camp
export function checkMap(w) {
  const W = w.width, H = w.height, grid = buildGrid(w), problems = [], res = new Set(), blockedByNode = new Set();
  for (const n of w.resources) if (n.amount > 0 && !n.walkable) blockedByNode.add(Math.floor(n.y) * W + Math.floor(n.x));
  for (const u of [...w.units, ...w.animals]) { const k = Math.floor(u.y) * W + Math.floor(u.x); if (isWater(w, Math.floor(u.x), Math.floor(u.y)) || blockedByNode.has(k)) problems.push(`${u.type} ${u.id} stands in water or on a resource`); }
  for (const b of w.buildings) for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) if (isWater(w, x, y) || blockedByNode.has(y * W + x)) problems.push(`${b.type} ${b.id} overlaps water or a resource`);
  const flood = b => { const seen = new Uint8Array(W * H), q = []; for (let y = b.y - 1; y <= b.y + b.size; y++) for (let x = b.x - 1; x <= b.x + b.size; x++) if (x >= 0 && y >= 0 && x < W && y < H && !grid[y * W + x] && !seen[y * W + x]) { seen[y * W + x] = 1; q.push(y * W + x); }
    while (q.length) { const k = q.pop(), x = k % W, y = (k - x) / W; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, nk = ny * W + nx; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[nk] && !grid[nk]) { seen[nk] = 1; q.push(nk); } } } return seen; };
  const touches = (seen, n) => { const x = Math.floor(n.x), y = Math.floor(n.y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && seen[ny * W + nx]) return true; } return false; };
  const tc = w.buildings.find(b => b.owner === 'player' && b.type === 'town_center'), camp = w.buildings.filter(b => b.owner === 'enemy');
  const sides = [['player', tc], ...(camp.length ? [['enemy', camp[0]]] : [])];
  for (const [who, b] of sides) { if (!b) continue; const seen = flood(b); const got = new Set(w.resources.filter(n => n.amount > 0 && touches(seen, n)).map(n => n.res));
    for (const r of ['food', 'wood', 'gold', 'stone']) if (!got.has(r)) problems.push(`${who} cannot reach any ${r}`);
    if (who === 'player') for (const e of camp) { let reach = false; for (let y = e.y - 1; y <= e.y + e.size && !reach; y++) for (let x = e.x - 1; x <= e.x + e.size; x++) if (x >= 0 && y >= 0 && x < W && y < H && seen[y * W + x]) { reach = true; break; } if (!reach) problems.push(`no path from the Den Hall to enemy ${e.type}`); } }
  return { ok: !problems.length, problems };
}
