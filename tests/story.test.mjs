// Story Chapter 1 "The Pack Road": every mission is beatable by a scripted player using normal commands, fails when it should,
// and wins unlock the next mission (saved under 'inu-empires-story'). Run: node tests/story.test.mjs
import { stepTick, applyCommand, makeCommand } from '../src/sim.js';
import { findSpot } from '../src/ai.js';
import { STORY, startStory, loadStory, unlocked, STORY_KEY, CHAPTER } from '../src/story.js';
import { loadProgress, TUT_KEY } from '../src/tutorial.js';
import { SIM_ID } from '../src/sim-id.js';
import { simId } from '../scripts/sim-id.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${m}`); c ? pass++ : fail++; };
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m }; };
const store = mem(); globalThis.localStorage = store;
const cmd = (w, type, args) => applyCommand(w, makeCommand(type, args, 0, w.tick));
const army = w => w.units.filter(u => u.owner === 'player' && u.type !== 'villager' && !u.dead);
function run(id, plan, maxSec = 900) { const s = startStory(id, store); if (!s) return null; const { world: w, state } = s; let t = 0;
  while (state.status === 'playing' && w.time < maxSec) { if (t++ % 20 === 0) plan(w, state); stepTick(w); state.update(w); } return { w, state }; }
ok(STORY.length === 3 && STORY.every(m => m.intro && m.outro && m.title && m.failText) && CHAPTER.title === 'The Pack Road', 'chapter 1: 3 missions, each with intro, outro and a fail rule');
ok(unlocked(1, store) && !unlocked(2, store) && !unlocked(3, store) && startStory(2, store) === null, 'only mission 1 is open at the start (locked missions cannot start)');
// 1: lost pups home, a Granary, 150 food
{ const r = run(1, (w, st) => { const tc = { x: 34, y: 34 }, lost = w.units.filter(u => st.data.lost.includes(u.id)), base = w.units.filter(u => u.owner === 'player' && u.type === 'villager' && !st.data.lost.includes(u.id));
    if (w.time < 1) { cmd(w, 'order', { ids: lost.map(u => u.id), x: 37.5, y: 37.5 }); const s = findSpot(w, 'player', 'mill', { x: 41, y: 33 }, 2, 8); cmd(w, 'build', { type: 'mill', tx: s[0], ty: s[1], ids: [base[0].id] }); }
    const food = w.resources.filter(n => n.res === 'food' && n.amount > 0).sort((a, b) => Math.hypot(a.x - 40, a.y - 31) - Math.hypot(b.x - 40, b.y - 31))[0];
    for (const u of base) if (u.state === 'idle') cmd(w, 'order', { ids: [u.id], x: food.x, y: food.y });
    if (w.time > 1) for (const u of lost) if (u.state === 'idle' && Math.hypot(u.x - 34, u.y - 34) > 7) cmd(w, 'order', { ids: [u.id], x: 37.5, y: 37.5 }); });
  ok(r.state.status === 'won', `mission 1 completable (${r.state.status} at ${Math.round(r.w.time)} s; ${r.state.objectives.map(o => o.text).join(' | ')})`);
  ok(unlocked(2, store) && !unlocked(3, store) && loadStory(store).done[1] > 0, 'winning mission 1 unlocks mission 2 (saved under ' + STORY_KEY + ')'); }
{ const s = startStory(1, store); s.world.units = s.world.units.filter(u => u.id !== s.state.data.lost[0]); stepTick(s.world); s.state.update(s.world);
  ok(s.state.status === 'lost' && s.world.winner === 'enemy', 'mission 1 fails if a lost pup is gone'); }
// 2: fight the raiders as they come
{ const r = run(2, (w) => { const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead && Math.hypot(u.x - 30, u.y - 30) < 16)[0]; const go = army(w).filter(u => u.state === 'idle');
    if (foe && go.length) cmd(w, 'order', { ids: go.map(u => u.id), x: foe.x, y: foe.y, amove: true });
    const rax = w.buildings.find(b => b.owner === 'player' && b.type === 'barracks'); if (rax && rax.queue.length < 2) cmd(w, 'train', { id: rax.id, unit: 'militia' }); });
  ok(r.state.status === 'won', `mission 2 completable (${r.state.status} at ${Math.round(r.w.time)} s; ${r.state.objectives.map(o => o.text).join(' | ')})`);
  ok(unlocked(3, store), 'winning mission 2 unlocks mission 3'); }
// 3: build up, then raze the camp
{ const r = run(3, (w) => { const rax = w.buildings.find(b => b.owner === 'player' && b.type === 'barracks'), br = w.buildings.find(b => b.owner === 'player' && b.type === 'archery_range');
    if (rax && rax.queue.length < 2) cmd(w, 'train', { id: rax.id, unit: 'spearman' }); if (br && br.queue.length < 2) cmd(w, 'train', { id: br.id, unit: 'archer' });
    const a = army(w); if (a.length < 14 && w.time < 240) return;
    const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead).sort((p, q) => Math.hypot(p.x - 20, p.y - 20) - Math.hypot(q.x - 20, q.y - 20))[0] || w.buildings.find(b => b.owner === 'enemy');
    const go = a.filter(u => u.state === 'idle'); if (foe && go.length) cmd(w, 'order', { ids: go.map(u => u.id), x: foe.x + (foe.size ? foe.size / 2 : 0), y: foe.y + (foe.size ? foe.size / 2 : 0), amove: true }); }, 1200);
  ok(r.state.status === 'won', `mission 3 completable (${r.state.status} at ${Math.round(r.w.time)} s; ${r.state.objectives.map(o => o.text).join(' | ')})`);
  ok(Object.keys(loadStory(store).done).length === 3, 'all three missions saved as done'); }
{ const s = startStory(3, store); s.world.buildings = s.world.buildings.filter(b => !(b.owner === 'player' && b.type === 'town_center')); stepTick(s.world); s.state.update(s.world);
  ok(s.state.status === 'lost' && /Defeat/.test(s.world.banner.text), 'mission 3 fails when the Den Hall falls'); }
ok(store.getItem(TUT_KEY) === null && JSON.stringify(loadProgress(store)) === '{"done":{}}', 'story progress never touches the tutorial save key');
{ const s = mem(); s.setItem(STORY_KEY, '{bad'); ok(JSON.stringify(loadStory(s)) === '{"done":{}}' && unlocked(1, s) && !unlocked(2, s), 'corrupt story save reads as empty: mission 1 open, never throws'); }
ok(SIM_ID === '051a5632e1c996fb' && simId(new URL('../src/', import.meta.url)) === SIM_ID, 'sim id unchanged: 051a5632e1c996fb');
console.log(fail ? `RESULT: ${fail} FAILED, ${pass} PASSED` : `RESULT: ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
