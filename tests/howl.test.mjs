// Clan Howl (src/howl.js): heal + speed boost for your fighters, timed, with a cooldown; single player only; sim untouched.
import { createWorld, stepTick } from '../src/sim.js';
import { HOWL, createHowl, howl, howlReady, howlLeft, stepHowl } from '../src/howl.js';
import { readFileSync } from 'node:fs';
import { SIM_ID } from '../src/sim-id.js';
import { simId } from '../scripts/sim-id.mjs';
let pass = 0, fail = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${m}`); c ? pass++ : fail++; };
const w = createWorld({ enemy: true, scenario: 'skirmish', seed: 3 }), h = createHowl();
const mine = w.units.filter(u => u.owner === 'player' && u.type !== 'villager'), vil = w.units.find(u => u.owner === 'player' && u.type === 'villager'), foe = w.units.find(u => u.owner === 'enemy');
const sp0 = new Map(w.units.map(u => [u.id, u.speed])); for (const u of mine) u.hp = Math.round(u.maxHp / 2); const hp0 = new Map(mine.map(u => [u.id, u.hp]));
ok(mine.length > 0 && howlReady(w, h), 'ready at the start of a match');
const n = howl(w, h);
ok(n === mine.length && mine.every(u => Math.abs(u.speed - sp0.get(u.id) * 1.3) < 1e-9), `all ${n} fighters run ${HOWL.speedPct}% faster`);
ok(mine.every(u => u.hp === Math.min(u.maxHp, hp0.get(u.id) + Math.round(u.maxHp * 0.25))), 'each fighter heals 25% of its max HP');
ok(vil.speed === sp0.get(vil.id) && (!foe || foe.speed === sp0.get(foe.id)), 'Worker Pups and enemy units are not affected');
ok(!howlReady(w, h) && howl(w, h) === 0 && howlLeft(w, h) === HOWL.cooldown, 'cooldown: a second Howl right away does nothing (' + howlLeft(w, h) + ' s left)');
for (let i = 0; i < (HOWL.duration + 1) * 20; i++) { stepTick(w); stepHowl(w, h); }
ok(mine.filter(u => !u.dead).every(u => u.speed === sp0.get(u.id) && u.howlBase == null), 'speed returns to normal after ' + HOWL.duration + ' s');
while (w.time < HOWL.cooldown) { stepTick(w); stepHowl(w, h); }
ok(howlReady(w, h), 'ready again after the ' + HOWL.cooldown + ' s cooldown');
{ const w2 = createWorld({ enemy: false }), h2 = createHowl(); ok(howl(w2, h2) === 0 && howlReady(w2, h2), 'no fighters: nothing happens and the cooldown is not spent'); }
const simSrc = ['sim.js', 'ai.js', 'combat.js', 'techtree.js', 'civs.js'].map(f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')).join('\n');
ok(!/howl/i.test(simSrc), 'the sim files never import or mention the Howl');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok(/howlSt = !mp && !ai/.test(main), 'main.js only creates the Howl for single-player games (not multiplayer or vs computer)');
ok(SIM_ID === '051a5632e1c996fb' && simId(new URL('../src/', import.meta.url)) === SIM_ID, 'sim id unchanged: 051a5632e1c996fb');
console.log(fail ? `RESULT: ${fail} FAILED, ${pass} PASSED` : `RESULT: ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
