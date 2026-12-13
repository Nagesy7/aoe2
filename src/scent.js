// Scent trails: display-only scouting aid (Full-Game Plans: "Scent trails, scouting that marks enemy routes").
// Fading paw prints follow the enemy units you can SEE right now, so you can read where a raid came from and where it is heading.
// - Never writes the world (reads unit positions only) and lives outside the five sim files: the sim id and multiplayer sync are untouched.
// - Fog of war: a unit is sampled only while the viewer can see it (fog.sees), so nothing hidden is ever revealed. A trail point is stored
//   only from such a sighting, and only drawn on tiles the viewer has explored.
// - Cheap: one sample per unit every 0.5 s of game time (at most a few hundred points in total), drawn as tiny shapes only for points on screen.
export const SCENT = { every: 0.5, minStep: 0.7, life: 20, max: 360, perUnit: 40 };
export const SCENT_KEY = 'inu-empires-scent'; // '0' turns the trails off
export const scentOn = (store = globalThis.localStorage) => { try { return store?.getItem(SCENT_KEY) !== '0'; } catch { return true; } };
export function createScent() { return { pts: [], last: new Map(), nextAt: 0, world: null, on: true }; }
// call once per frame with the current world; viewer = the viewing owner; fog = null when nothing is hidden (single player without fog)
export function sampleScent(S, w, viewer, fog) {
  if (S.world !== w) { S.pts.length = 0; S.last.clear(); S.nextAt = 0; S.world = w; }
  if (!S.on || w.spectate || w.time < S.nextAt) { if (w.time < S.nextAt - SCENT.every) S.nextAt = 0; return; } S.nextAt = w.time + SCENT.every;
  const seen = new Set();
  for (const u of w.units) { if (!u.owner || u.owner === viewer || u.dead || u.state === 'garrisoned') continue; if (fog && fog.sees && !fog.sees(u)) continue; seen.add(u.id);
    const p = S.last.get(u.id); if (p && Math.hypot(u.x - p.x, u.y - p.y) < SCENT.minStep) continue;
    const a = p ? Math.atan2(u.y - p.y, u.x - p.x) : 0; S.last.set(u.id, { x: u.x, y: u.y }); if (!p) continue; // first sighting only starts a trail
    S.pts.push({ id: u.id, x: u.x, y: u.y, a, t: w.time, side: S.pts.length & 1 }); }
  for (const id of [...S.last.keys()]) if (!seen.has(id)) S.last.delete(id); // out of sight: the trail restarts at the next sighting, no line is drawn across the fog
  const cut = w.time - SCENT.life; let i = 0; while (i < S.pts.length && S.pts[i].t < cut) i++; if (i) S.pts.splice(0, i);
  if (S.pts.length > SCENT.max) S.pts.splice(0, S.pts.length - SCENT.max);
}
const fade = (S, w, p) => 1 - (w.time - p.t) / SCENT.life;
// draw on the game canvas, after render(): px/py = the camera's pixel origin (world pixels of the top-left corner), tile = pixels per tile
export function drawScent(S, ctx, w, px, py, tile, vw, vh, fog) {
  if (!S.on || !S.pts.length) return 0; let n = 0; ctx.save(); ctx.translate(-px, -py);
  for (const p of S.pts) { const x = p.x * tile, y = p.y * tile; if (x < px - 12 || y < py - 12 || x > px + vw + 12 || y > py + vh + 12) continue;
    if (fog && fog.explored && !fog.explored[Math.floor(p.y) * w.width + Math.floor(p.x)]) continue;
    const k = Math.max(0, fade(S, w, p)); if (k <= 0) continue; n++;
    const ox = Math.cos(p.a + Math.PI / 2) * (p.side ? 5 : -5), oy = Math.sin(p.a + Math.PI / 2) * (p.side ? 5 : -5);
    ctx.fillStyle = 'rgba(255,214,120,' + (0.85 * k).toFixed(2) + ')'; ctx.strokeStyle = 'rgba(60,30,10,' + (0.7 * k).toFixed(2) + ')'; ctx.lineWidth = 1.2;
    const cx = x + ox, cy = y + oy; ctx.beginPath(); ctx.ellipse(cx, cy, 4.8, 4, p.a, 0, 7); ctx.fill(); ctx.stroke();
    for (const d of [-0.9, 0, 0.9]) { ctx.beginPath(); ctx.arc(cx + Math.cos(p.a + d) * 7, cy + Math.sin(p.a + d) * 7, 1.9, 0, 7); ctx.fill(); } }
  ctx.restore(); return n;
}
// red fading dots on the minimap (call right after minimap.draw() returned true; el = the minimap canvas)
export function drawScentMini(S, ctx, w, cw, ch) {
  if (!S.on) return 0; const sx = cw / w.width, sy = ch / w.height; let n = 0;
  for (const p of S.pts) { const k = Math.max(0, fade(S, w, p)); if (k <= 0) continue; n++; ctx.fillStyle = 'rgba(255,120,60,' + (0.7 * k).toFixed(2) + ')'; ctx.fillRect(p.x * sx - 1, p.y * sy - 1, 2, 2); }
  return n;
}
