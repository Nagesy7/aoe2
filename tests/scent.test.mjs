// Scent trails (src/scent.js): display-only, fog-safe, cheap, never touches the world or the sim.
import { createWorld, stateHash, stepTick, spawnEnemy } from '../src/sim.js';
import { computeFog } from '../src/render.js';
import { SCENT, SCENT_KEY, createScent, sampleScent, drawScent, drawScentMini, scentOn } from '../src/scent.js';
import { readFileSync } from 'node:fs';
import { SIM_ID } from '../src/sim-id.js';
import { simId } from '../scripts/sim-id.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${m}`); c ? pass++ : fail++; };
const calls = []; const ctx = new Proxy({}, { get: (_, k) => (...a) => { calls.push(k); }, set: () => true });
const mk = () => { const w = createWorld({ enemy: true, seed: 5 }); return w; };
// 1. a moving, visible enemy leaves a trail; the first sighting only starts it
{ const w = mk(), S = createScent(), e = spawnEnemy(w, 'militia', 20.5, 20.5); let t = 0;
  for (let i = 0; i < 12; i++) { e.x += 0.8; e.y += 0.8; w.time = i * 0.5; w.tick = i * 10; sampleScent(S, w, 'player', null); }
  ok(S.pts.length >= 9 && S.pts.length <= 11 && S.pts.every(p => p.id === e.id), 'a visible enemy leaves one paw print per half second (' + S.pts.length + ' points)');
  ok(S.pts.every(p => Math.abs(p.a - Math.PI / 4) < 1e-6), 'prints point along the direction of travel'); }
// 2. fog: only units the viewer can see right now are sampled
{ const w = mk(), S = createScent(), far = spawnEnemy(w, 'militia', 5.5, 55.5), near = spawnEnemy(w, 'militia', 36.5, 30.5); let fog = computeFog(w, 'player', null);
  ok(fog.sees(near) && !fog.sees(far), 'setup: one enemy in sight, one hidden in the fog');
  for (let i = 0; i < 10; i++) { far.x += 0.9; near.y += 0.9; w.time = i * 0.5; sampleScent(S, w, 'player', fog = computeFog(w, 'player', fog)); }
  ok(S.pts.length > 0 && S.pts.every(p => p.id === near.id), 'hidden enemies leave no trail (only the visible one was sampled)');
  const before = S.pts.length; far.x = 36.5; far.y = 30.5; for (let i = 10; i < 20; i++) { w.time = i * 0.5; sampleScent(S, w, 'player', fog = computeFog(w, 'player', fog)); }
  ok(S.pts.filter(p => p.id === far.id).length === 0, 'an enemy that walks into view starts a fresh trail: nothing is drawn for where it was before'); }
// 3. display only: the world is byte-identical with and without trails; sampling and drawing never write it
{ const a = createWorld({ enemy: true, raids: true, seed: 5 }), b = createWorld({ enemy: true, raids: true, seed: 5 }), S = createScent(); a.ai.nextRaid = 5; b.ai.nextRaid = 5;
  for (let i = 0; i < 20 * 40; i++) { stepTick(a); stepTick(b); if (i % 5 === 0) { sampleScent(S, b, 'player', null); drawScent(S, ctx, b, 0, 0, 32, 800, 400, null); drawScentMini(S, ctx, b, 200, 200); } }
  ok(stateHash(a) === stateHash(b) && S.pts.length > 0, 'sampling and drawing leave the game state identical (' + S.pts.length + ' points, hash equal)'); }
// 4. fades, caps, off switch
{ const w = mk(), S = createScent(), e = spawnEnemy(w, 'militia', 10.5, 10.5);
  for (let i = 0; i < 100; i++) { e.x += 0.8; w.time = i * 0.5; sampleScent(S, w, 'player', null); }
  ok(S.pts.length <= SCENT.max && S.pts.every(p => w.time - p.t <= SCENT.life + 0.5), 'old prints vanish after ' + SCENT.life + ' s and the total stays under ' + SCENT.max);
  const fresh = S.pts[S.pts.length - 1]; calls.length = 0; const n = drawScent(S, ctx, w, 0, 0, 32, 5000, 5000, null); ok(n > 0 && calls.length > 0, 'drawScent draws the live prints (' + n + ')');
  calls.length = 0; ok(drawScent(S, ctx, w, 9000, 9000, 32, 100, 100, null) === 0 && !calls.some(c => c === 'ellipse'), 'prints off screen are skipped (no drawing cost)');
  S.on = false; ok(drawScent(S, ctx, w, 0, 0, 32, 5000, 5000, null) === 0 && drawScentMini(S, ctx, w, 100, 100) === 0, 'switched off: nothing drawn');
  const st = { v: null, getItem() { return this.v; } }; ok(scentOn(st) && (st.v = '0', !scentOn(st)) && SCENT_KEY === 'inu-empires-scent', 'off switch: localStorage inu-empires-scent = 0 (default on)'); }
// 5. fog also gates drawing: prints on unexplored tiles are not drawn
{ const w = mk(), S = createScent(), e = spawnEnemy(w, 'militia', 30.5, 30.5); for (let i = 0; i < 6; i++) { e.x += 0.8; w.time = i * 0.5; sampleScent(S, w, 'player', null); }
  const fog = { explored: new Uint8Array(w.width * w.height), visible: new Uint8Array(w.width * w.height) }; ok(drawScent(S, ctx, w, 0, 0, 32, 3000, 3000, fog) === 0, 'prints on unexplored (black) tiles are never drawn'); }
// 6. cheap: 200 enemy units over 5 minutes of frames
{ const w = mk(), S = createScent(), us = Array.from({ length: 200 }, (_, i) => spawnEnemy(w, 'militia', 10 + (i % 40), 10 + Math.floor(i / 40) * 3)); const t0 = performance.now(); let frames = 0;
  for (let f = 0; f < 18000; f++) { w.time = f / 60; for (const u of us) { u.x += 0.01; } sampleScent(S, w, 'player', null); frames++; if (f % 60 === 0) drawScent(S, ctx, w, 0, 0, 32, 1200, 800, null); }
  const ms = performance.now() - t0; ok(S.pts.length <= SCENT.max && ms / frames < 0.5, `cost stays tiny: 200 units, ${frames} frames in ${Math.round(ms)} ms (${(ms / frames).toFixed(3)} ms/frame)`); }
const simSrc = ['sim.js', 'ai.js', 'combat.js', 'techtree.js', 'civs.js'].map(f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
ok(!/scent/i.test(simSrc), 'the sim files never mention scent trails');
ok(!/\b(w|world)\.[a-zA-Z_.]+\s*(=[^=]|\+=|-=|\+\+)/.test(readFileSync(new URL('../src/scent.js', import.meta.url), 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l) && !/S\.|ctx\./.test(l)).join('\n')), 'scent.js has no assignment to the world');
ok(SIM_ID === '051a5632e1c996fb' && simId(new URL('../src/', import.meta.url)) === SIM_ID, 'sim id unchanged: 051a5632e1c996fb');
console.log(fail ? `RESULT: ${fail} FAILED, ${pass} PASSED` : `RESULT: ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
