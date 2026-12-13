// Map presets (src/maps.js): every preset is fair and playable on every Campaign scenario and several seeds; Den Valley is the
// unchanged default; presets really differ; the choice is saved under a new key; single player only; sim untouched.
import { createWorld, stateHash, stepTick } from '../src/sim.js';
import { MAPS, PRESETS, MAP_KEY, loadMap, saveMap, resolveMap, applyMap, checkMap } from '../src/maps.js';
import { readFileSync } from 'node:fs';
import { SIM_ID } from '../src/sim-id.js';
import { simId } from '../scripts/sim-id.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${m}`); c ? pass++ : fail++; };
const SCEN = { 'Practice Camp': { enemy: true }, 'Raid Defence': { enemy: true, raids: true }, 'Head Start': { enemy: true, scenario: 'skirmish' } };
ok(PRESETS.join() === 'valley,forest,lakes,highlands' && MAPS.random && Object.values(MAPS).every(m => m.name && m.desc), 'presets: Den Valley, Pawpine Forest, Lily Lakes, Ridge Highlands + Random');
for (const p of PRESETS) for (const [sn, o] of Object.entries(SCEN)) { const bad = [];
  for (const seed of [1, 2, 3, 5, 8, 13]) { const w = createWorld({ ...o, seed }); applyMap(w, p, seed); const c = checkMap(w); if (!c.ok) bad.push(seed + ': ' + c.problems.slice(0, 2).join('; ')); }
  ok(!bad.length, `${MAPS[p].name} / ${sn}: fair on 6 seeds (both dens reach food, wood, gold, stone; path to the enemy camp; nothing in water or on a resource) ${bad.join(' | ')}`); }
{ const a = createWorld({ enemy: true, seed: 4 }), b = createWorld({ enemy: true, seed: 4 }); applyMap(b, 'valley'); ok(stateHash(a) === stateHash(b), 'Den Valley leaves the map exactly as before (same state hash)'); }
const stat = p => { const w = createWorld({ enemy: true, seed: 1 }); applyMap(w, p, 1); const k = t => w.resources.filter(n => n.kind === t).length; return { trees: k('tree'), mines: k('gold_mine') + k('stone_mine'), water: w.water ? w.water.reduce((s, v) => s + v, 0) : 0 }; };
{ const v = stat('valley'), f = stat('forest'), l = stat('lakes'), h = stat('highlands');
  ok(f.trees > v.trees * 2, `Pawpine Forest has far more trees (${f.trees} vs ${v.trees})`); ok(l.water > v.water * 3, `Lily Lakes has more water (${l.water} vs ${v.water} tiles)`);
  ok(h.mines > v.mines * 3 && h.trees < v.trees, `Ridge Highlands has more gold/stone (${h.mines} vs ${v.mines}) and fewer trees (${h.trees} vs ${v.trees})`); }
{ const w = createWorld({ enemy: true, raids: true, seed: 2 }); applyMap(w, 'lakes', 2); w.ai.nextRaid = 20; for (let i = 0; i < 20 * 120; i++) stepTick(w);
  ok(w.ai.raidsSent >= 1 && !w.winner || w.winner, 'a raid still finds its way on Lily Lakes (raids sent: ' + w.ai.raidsSent + ')'); }
ok([0, 0.3, 0.6, 0.99].map(r => resolveMap('random', () => r)).join() === 'valley,forest,lakes,highlands' && resolveMap('nonsense') === 'valley', 'Random picks one of the four; unknown values fall back to Den Valley');
{ const m = new Map(), st = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; ok(loadMap(st) === 'valley', 'default is Den Valley'); saveMap('lakes', st); ok(loadMap(st) === 'lakes' && m.size === 1 && m.has(MAP_KEY) && MAP_KEY === 'inu-empires-map', 'choice saved under the new key inu-empires-map only'); st.setItem(MAP_KEY, 'junk'); ok(loadMap(st) === 'valley', 'a bad saved value reads as Den Valley'); }
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok(/if \(sp && !t0 && !mp && !ai && !session\) \{ mapKey = resolveMap/.test(main), 'main.js applies a preset only to Campaign scenarios (not tutorials, story, multiplayer, vs computer or watch)');
const simSrc = ['sim.js', 'ai.js', 'combat.js', 'techtree.js', 'civs.js'].map(f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
ok(!/maps\.js|applyMap/.test(simSrc), 'the sim files never import the map presets');
ok(SIM_ID === '051a5632e1c996fb' && simId(new URL('../src/', import.meta.url)) === SIM_ID, 'sim id unchanged: 051a5632e1c996fb');
console.log(fail ? `RESULT: ${fail} FAILED, ${pass} PASSED` : `RESULT: ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
