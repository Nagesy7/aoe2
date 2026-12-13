// Tutorial missions 1-3 (Campaign). Built on the existing scenario setup in sim.js (createWorld / addEnemyCamp / setupSkirmish)
// without changing the five sim files: this module only sets a mission up and then READS the world each step to tick objectives.
// The one thing it writes is the result (world.winner / banner) and, in mission 3, the time of the camp's first raid.
// Single player only, never scored. Progress is saved in localStorage 'inu-empires-tutorials' (a new key; nothing else is touched).
import { createWorld, addBuilding, spawnEnemy } from './sim.js';
import { createStats } from './stats.js';
export const TUT_KEY = 'inu-empires-tutorials';
export const alive = (w, ids) => w.units.filter(u => ids.includes(u.id) && !u.dead && u.hp > 0).length;
export const hall = w => w.buildings.some(b => b.owner === 'player' && b.type === 'town_center' && b.hp > 0);
export const clear = (w, x, y, n) => { w.resources = w.resources.filter(r => !(r.x >= x - 0.5 && r.x < x + n + 0.5 && r.y >= y - 0.5 && r.y < y + n + 0.5)); };
export const MISSIONS = [
  { id: 1, title: 'Gather & Build', blurb: 'Collect food and wood, build a Kennel Hut, train Worker Pups.',
    setup() { return { world: createWorld({ enemy: false }), data: {} }; },
    objectives: (w, st) => { const p = st.stats.summary(w), g = p.gathered;
      return [{ text: `Gather 100 food (${Math.min(100, g.food)}/100)`, done: g.food >= 100, hint: 'Select a Worker Pup, then tap the berry bushes east of the Den Hall (desktop: right-click). Sheep work too.' },
        { text: `Gather 100 wood (${Math.min(100, g.wood)}/100)`, done: g.wood >= 100, hint: 'Send a Worker Pup to the trees north-west of the Den Hall. Pups carry loads back by themselves.' },
        { text: `Build a Kennel Hut (${Math.min(1, st.huts(w))}/1)`, done: st.huts(w) >= 1, hint: 'Select a Worker Pup, open 🔨 Build, pick Kennel Hut (25 wood) and tap open ground.' },
        { text: `Train 2 Worker Pups (${Math.min(2, p.trained)}/2)`, done: p.trained >= 2, hint: 'Select the Den Hall, open 🏛 Train and press Train Worker Pup twice (50 food each).' }]; },
    fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall (no enemies here: take your time).' },
  { id: 2, title: 'Train & Fight', blurb: 'Train Footpaws at the Dojo and beat a rival scouting party.',
    setup() { const w = createWorld({ enemy: false }); clear(w, 27, 26, 3); addBuilding(w, 'barracks', 27, 26, true); clear(w, 28, 36, 2); addBuilding(w, 'house', 28, 36, true); // a Kennel Hut: room for 5 more pups
      w.players.player.stockpile = { food: 400, wood: 200, gold: 150, stone: 100 };
      const foes = [[50.5, 46.5, 'militia'], [51.5, 46.5, 'militia']].map(([x, y, t]) => { clear(w, x - 1, y - 1, 3); return spawnEnemy(w, t, x, y).id; });
      return { world: w, data: { foes } }; },
    objectives: (w, st) => { const p = st.stats.summary(w), left = alive(w, st.data.foes);
      return [{ text: `Train 3 Footpaws (${Math.min(3, st.trainedOf(w, 'militia'))}/3)`, done: st.trainedOf(w, 'militia') >= 3, hint: 'Select the Dojo (north-west of the Den Hall), open 🏛 Train and train 3 Footpaws (60 food, 20 gold each).' },
        { text: `Defeat the rival scouts (${st.data.foes.length - left}/${st.data.foes.length})`, done: left === 0, hint: 'Select your Footpaws (Army button), then order them onto the red scouts south-east of your base. A-move attacks on the way.' }]; },
    fail: (w, st) => !hall(w) ? 'Your Den Hall fell.' : st.stats.summary(w).lost >= 6 ? 'Too many pups lost (6).' : null, failText: 'Fail: lose 6 pups or the Den Hall.' },
  { id: 3, title: 'Hold the Den', blurb: 'Survive the raids for 3 minutes, or raid the rival camp and topple its battered Dojo.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish' }); w.ai.nextRaid = 40; // first raid at 0:40, then every 2:00 (the camp's existing raid rule)
      const rax = w.buildings.find(b => b.owner === 'enemy' && b.type === 'barracks'); rax.hp = Math.round(rax.maxHp * 0.4); // a battered Dojo: a raid can win inside 3:00
      { let m = 0; w.units = w.units.filter(u => !(u.owner === 'enemy' && (u.type === 'archer' || (u.type === 'militia' && m++ === 0)))); } // a thin guard (2 pups): the raid path is a fair fight
      return { world: w, data: {} }; },
    objectives: (w, st) => { const rax = w.buildings.some(b => b.owner === 'enemy' && b.type === 'barracks'), t = Math.min(180, Math.floor(w.time));
      return [{ text: `Defend: keep the Den Hall standing for 3:00 (${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')})`, done: t >= 180, either: true, hint: 'Raiders come from the north-west camp. Keep your army near the Den Hall: it fights back with arrows.' },
        { text: 'OR Raid: destroy the rival Dojo in the north-west camp', done: !rax, either: true, hint: 'Select your army, A-move to the camp in the top-left corner and attack the Dojo.' }]; },
    win: objs => objs.some(o => o.done), fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
];
export const mission = id => MISSIONS.find(m => m.id === +id) || null;
// start a mission: returns { world, state }; call state.update(world) after every step
export function startMission(id) { const m = mission(id); return m ? runMission(m, { kind: 'tutorial', label: 'Tutorial ' + m.id + ' complete', save: secs => saveProgress(m.id, secs) }) : null; }
// shared mission runner (tutorials and story missions): objectives, win / fail, banner, save on a win
export function runMission(m, { kind = 'tutorial', label, save = () => {} } = {}) {
  const { world, data } = m.setup(); world.tutorial = m.id;
  const stats = createStats(world), startIds = new Set(world.units.map(u => u.id)), startB = new Set(world.buildings.map(b => b.id));
  const st = { id: m.id, kind, m, data, stats, status: 'playing', reason: null, objectives: [],
    huts: w => w.buildings.filter(b => b.owner === 'player' && b.type === 'house' && b.complete && !startB.has(b.id)).length,
    trainedOf: (w, t) => w.units.filter(u => u.owner === 'player' && !startIds.has(u.id) && (u.type === t || (t === 'militia' && u.type === 'blade_paw'))).length + (w.deaths || []).filter(d => d.owner === 'player' && !startIds.has(d.id) && d.type === t).length,
    hint() { const o = st.objectives.find(o => !o.done); return o ? o.hint : ''; },
    update(w) { if (st.status !== 'playing') return st.status; stats.observe(w); st.objectives = m.objectives(w, st);
      const won = m.win ? m.win(st.objectives) : st.objectives.every(o => o.done), why = !won && m.fail(w, st);
      if (won) { st.status = 'won'; w.winner = 'player'; w.winTime = w.time; w.banner = { text: 'Victory! ' + label, until: w.time + 9999 }; save(w.time); }
      else if (why) { st.status = 'lost'; st.reason = why; w.winner = 'enemy'; w.winTime = w.time; w.banner = { text: `Defeat! ${why}`, until: w.time + 9999 }; }
      return st.status; } };
  st.objectives = m.objectives(world, st); return { world, state: st };
}
// progress: { done: { '1': bestSeconds, ... } } (migrates nothing: a new key)
export function loadProgress(store = globalThis.localStorage) { try { const o = JSON.parse(store?.getItem(TUT_KEY) || '{}'); return { done: o && typeof o.done === 'object' && o.done ? o.done : {} }; } catch { return { done: {} }; } }
export function saveProgress(id, secs, store = globalThis.localStorage) { try { const p = loadProgress(store); const prev = p.done[id]; p.done[id] = prev == null ? Math.round(secs) : Math.min(prev, Math.round(secs)); store?.setItem(TUT_KEY, JSON.stringify(p)); return p; } catch { return null; } }
