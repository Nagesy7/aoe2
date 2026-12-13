// Tutorials 1-3: each one is completable by a scripted player using only normal commands, fails when it should, and saves progress.
// Also: post-match stats and the Skirmish difficulty layer (sim id unchanged). Run: node tests/tutorial.test.mjs
import { stepTick, applyCommand, makeCommand } from '../src/sim.js';
import { findSpot, setupComputers } from '../src/ai.js';
import { startMission, MISSIONS, loadProgress, TUT_KEY } from '../src/tutorial.js';
import { createStats } from '../src/stats.js';
import { applyDifficulty, stepWithDifficulty, scored, loadDifficulty, saveDifficulty, DIFF_KEY } from '../src/difficulty.js';
import { createWorld } from '../src/sim.js';
import { SIM_ID } from '../src/sim-id.js';
import { simId } from '../scripts/sim-id.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${m}`); c ? pass++ : fail++; };
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; };
globalThis.localStorage = mem();
const cmd = (w, type, args) => applyCommand(w, makeCommand(type, args, 0, w.tick));
const mine = (w, t) => w.units.filter(u => u.owner === 'player' && u.type === t && !u.dead);
function run(id, plan, maxSec = 600) { const { world: w, state } = startMission(id); let t = 0;
  while (state.status === 'playing' && w.time < maxSec) { if (t++ % 20 === 0) plan(w, state); stepTick(w); state.update(w); }
  return { w, state }; }
// 1: berries + wood, a hut, two pups
{ const r = run(1, (w) => { const v = mine(w, 'villager'); const tc = w.buildings.find(b => b.type === 'town_center' && b.owner === 'player');
    const food = w.resources.filter(n => n.res === 'food' && n.amount > 0).sort((a, b) => Math.hypot(a.x - 36, a.y - 34) - Math.hypot(b.x - 36, b.y - 34))[0], wood = w.resources.filter(n => n.res === 'wood' && n.amount > 0).sort((a, b) => Math.hypot(a.x - 32, a.y - 32) - Math.hypot(b.x - 32, b.y - 32))[0];
    if (w.time < 1) { cmd(w, 'order', { ids: [v[0].id], x: food.x, y: food.y }); cmd(w, 'order', { ids: [v[1].id], x: wood.x, y: wood.y }); cmd(w, 'order', { ids: [v[2].id], x: wood.x, y: wood.y }); cmd(w, 'train', { id: tc.id, unit: 'villager' }); cmd(w, 'train', { id: tc.id, unit: 'villager' }); }
    if (Math.floor(w.time) === 5) { const s = findSpot(w, 'player', 'house', { x: 34, y: 34 }, 3, 10); cmd(w, 'build', { type: 'house', tx: s[0], ty: s[1], ids: [v[2].id] }); }
    for (const u of v) if (u.state === 'idle') cmd(w, 'order', { ids: [u.id], x: food.x, y: food.y }); });
  ok(r.state.status === 'won' && r.w.winner === 'player', `tutorial 1 completable (${r.state.status} at ${Math.round(r.w.time)} s; ${r.state.objectives.map(o => o.text).join(' | ')})`);
  ok(loadProgress().done[1] > 0, 'tutorial 1 progress saved under ' + TUT_KEY); }
// 2: three Footpaws, then attack the scouts
{ const r = run(2, (w, st) => { const rax = w.buildings.find(b => b.type === 'barracks' && b.owner === 'player');
    if (w.time < 1) for (let i = 0; i < 3; i++) cmd(w, 'train', { id: rax.id, unit: 'militia' });
    const army = mine(w, 'militia'); if (army.length >= 3) { const f = w.units.find(u => st.data.foes.includes(u.id) && !u.dead); if (f) cmd(w, 'order', { ids: army.map(u => u.id), x: f.x, y: f.y, amove: true }); } });
  ok(r.state.status === 'won', `tutorial 2 completable (${r.state.status} at ${Math.round(r.w.time)} s; ${r.state.objectives.map(o => o.text).join(' | ')})`); }
// 3a: defend (do nothing, the starting army + Den Hall hold) ; 3b: raid the camp's Dojo
{ const r = run(3, () => {}); ok(r.state.status === 'won' && r.state.objectives[0].done, `tutorial 3 defend path completable (${r.state.status} at ${Math.round(r.w.time)} s, raids ${r.w.ai.raidsSent})`);
}
{ const r = run(3, (w) => { const rax = w.buildings.find(b => b.owner === 'enemy' && b.type === 'barracks'); const army = w.units.filter(u => u.owner === 'player' && u.type !== 'villager' && !u.dead);
    const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead).sort((a, b) => Math.hypot(a.x - 20, a.y - 20) - Math.hypot(b.x - 20, b.y - 20))[0]; // fight the guards first, then the Dojo
    const go = army.filter(u => u.state === 'idle' || w.time < 1); if (go.length && (foe || rax)) { const t = foe || { x: rax.x + 1.5, y: rax.y + 1.5 }; cmd(w, 'order', { ids: go.map(u => u.id), x: t.x, y: t.y, amove: true }); } });
  ok(r.state.status === 'won' && r.state.objectives[1].done, `tutorial 3 raid path completable (${r.state.status} at ${Math.round(r.w.time)} s)`);
  ok(r.state.stats.summary(r.w).kills > 0 && r.state.stats.summary(r.w).razed > 0, `tutorial 3 raid: kills and razed buildings show in stats (${JSON.stringify(r.state.stats.summary(r.w))})`); }
// fail conditions
{ const { world: w, state } = startMission(3); w.buildings = w.buildings.filter(b => !(b.owner === 'player' && b.type === 'town_center')); stepTick(w); state.update(w);
  ok(state.status === 'lost' && w.winner === 'enemy' && /Defeat/.test(w.banner.text), 'tutorial 3 fails when the Den Hall falls'); }
ok(MISSIONS.length === 3 && MISSIONS.every(m => m.failText && m.blurb), 'three missions, each with a fail rule and blurb');
{ const s = mem(); s.setItem(TUT_KEY, 'garbage{'); ok(JSON.stringify(loadProgress(s)) === '{"done":{}}', 'corrupt progress reads as empty, never throws'); }
// stats: a vs-computer match, trained / gathered / built counted
{ const w = createWorld({ mp: true, seed: 7 }); setupComputers(w, { enemy: 'akita' }); const s = createStats(w);
  for (let i = 0; i < 20 * 240; i++) { stepTick(w); s.observe(w); } const e = s.summary(w, 'enemy');
  ok(e.trained > 3 && e.gathered.total > 300 && e.built > 0 && e.time > 239, `stats: computer side trained ${e.trained}, gathered ${e.gathered.total}, built ${e.built} in 4 min`);
  ok(Object.keys(s.summary(w, 'player')).join() === 'time,trained,lost,kills,built,razed,buildingsLost,gathered', 'stats summary fields'); }
// difficulty: normal is untouched; easy / hard differ and are unscored
{ const play = lvl => { const w = createWorld({ mp: true, seed: 7 }); setupComputers(w, { enemy: 'akita' }); applyDifficulty(w, lvl); for (let i = 0; i < 20 * 300; i++) stepWithDifficulty(w, lvl, () => stepTick(w)); return w; };
  const base = createWorld({ mp: true, seed: 7 }); setupComputers(base, { enemy: 'akita' }); for (let i = 0; i < 20 * 300; i++) stepTick(base);
  const n = play('normal'), e = play('easy'), h = play('hard'), pop = w => w.units.filter(u => u.owner === 'enemy').length;
  const { stateHash } = await import('../src/sim.js');
  ok(stateHash(n) === stateHash(base), 'difficulty normal = the original game, bit for bit (scored replays still match)');
  ok(pop(e) < pop(n) && pop(h) >= pop(n), `easy computer weaker, hard not weaker after 5 min (units easy ${pop(e)} / normal ${pop(n)} / hard ${pop(h)})`);
  ok(scored('normal') && !scored('easy') && !scored('hard'), 'only Normal is scored');
  const s = mem(); ok(loadDifficulty(s) === 'normal', 'default difficulty Normal'); saveDifficulty('hard', s); ok(loadDifficulty(s) === 'hard' && s.getItem(DIFF_KEY) === 'hard', 'difficulty remembered'); }
ok(SIM_ID === '051a5632e1c996fb' && simId(new URL('../src/', import.meta.url)) === SIM_ID, 'sim id unchanged: 051a5632e1c996fb');
console.log(fail ? `RESULT: ${fail} FAILED, ${pass} PASSED` : `RESULT: ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
