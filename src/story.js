// Story campaign, Chapter 1 "The Pack Road" (6 missions). Same runner as the tutorials (src/tutorial.js): set up on the existing
// scenarios in sim.js, then only READ the world each step. Outside the five sim files, so the sim id does not change. Single player, never scored.
// Unlocks: mission 1 is open; each win opens the next. Saved in localStorage 'inu-empires-story' (new key; nothing else touched).
// Stars (cosmetic only, no rewards): 1 for the win, 1 for the mission's quick / skill goal, 1 for its bonus goal; best kept per mission in the same key.
import { createWorld, addBuilding, spawnEnemy, addEnemyCamp } from './sim.js';
import { runMission, alive, hall, clear } from './tutorial.js';
export const STORY_KEY = 'inu-empires-story';
export const CHAPTER = { id: 1, title: 'The Pack Road' };
const near = (w, ids, x, y, r) => w.units.filter(u => ids.includes(u.id) && !u.dead && Math.hypot(u.x - x, u.y - y) <= r).length;
export const STORY = [
  { id: 1, short: 'Lost Pups', title: 'Lost in the Storm', blurb: 'Bring three lost pups home and stock the Granary.',
    intro: 'A thunderstorm rolled over the Pack Road last night. Three young Worker Pups bolted into the woods and the berry stores washed away. Find the lost pups, bring them back to the Den Hall and get food stored before the next storm.',
    outro: 'Every pup is home and the Granary is full. While you counted noses, someone spotted fresh paw prints by the river ford. They are not ours.',
    setup() { const w = createWorld({ enemy: false, seed: 11 });
      const lost = [[10.5, 30.5], [52.5, 14.5], [50.5, 54.5]].map(([x, y]) => { clear(w, x - 1, y - 1, 3); w.units.push({ id: w.nextId++, type: 'villager', owner: 'player', stance: 'aggressive', x, y, speed: 2.5, hp: 25, maxHp: 25, state: 'idle', target: null, build: null, path: [], goal: null, carry: { res: null, amount: 0 }, gatherTimer: 0, note: null }); return w.nextId - 1; });
      return { world: w, data: { lost } }; },
    objectives: (w, st) => { const home = near(w, st.data.lost, 34, 34, 7), g = st.stats.summary(w).gathered, gran = w.buildings.some(b => b.owner === 'player' && b.type === 'mill' && b.complete);
      return [{ text: `Bring the lost pups home (${home}/3)`, done: home >= 3, hint: 'Three pups are out at the map edges (west, north-east, south-east: look on the minimap). Select each one and send it next to the Den Hall.' },
        { text: `Build a Granary (${gran ? 1 : 0}/1)`, done: gran, hint: 'Select a Worker Pup, open 🔨 Build and place a Granary (100 wood) near the berry bushes east of the Den Hall.' },
        { text: `Gather 150 food (${Math.min(150, g.food)}/150)`, done: g.food >= 150, hint: 'Put pups on the berries or sheep. Loads count when they reach the Granary or the Den Hall.' }]; },
    fail: (w, st) => !hall(w) ? 'Your Den Hall fell.' : alive(w, st.data.lost) < 3 ? 'A lost pup did not make it home.' : null, failText: 'Fail: a lost pup is lost for good, or the Den Hall falls.' },
  { id: 2, short: 'Ford', title: 'Fangs at the Ford', blurb: 'The Rust Fang pack raids from the north-west. Beat back two waves.',
    intro: 'The paw prints belong to the Rust Fang pack, a band of raiders camped across the ford. They want our stores. The Den has a Dojo, a Bow Yard and a small guard. Hold them off: break two raiding waves and keep the Den Hall standing.',
    outro: 'The Rust Fangs limp back over the ford, but their camp is still there and they will be back. Time to take the fight to them.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 12 }); w.ai.nextRaid = 30; // waves at 0:30 and 2:30 (the camp's existing raid rule)
      return { world: w, data: { start: w.ai.raidsSent } }; },
    objectives: (w, st) => { const k = st.stats.summary(w).kills, waves = w.ai.raidsSent;
      return [{ text: `Defeat 6 raiders (${Math.min(6, k)}/6)`, done: k >= 6, hint: 'Raiders hit the nearest building first, usually the Dojo north-west of the Den Hall. Select your army (Army button) and A-move onto them.' },
        { text: `Survive both waves (${Math.min(2, waves)}/2 arrived)`, done: waves >= 2, hint: 'A second wave comes about two minutes after the first. Train more Footpaws or Bow Pups between waves.' }]; },
    fail: (w, st) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
  { id: 3, short: 'Camp', title: 'The Rust Fang Camp', blurb: 'Cross the ford and topple the raider camp.',
    intro: 'The raiders regroup in their camp in the north-west corner: a Dojo and two huts. Raise a war band, cross the ford and bring the whole camp down so the Pack Road is safe for every clan.',
    outro: 'The Rust Fang camp is gone, but the scouts found something worse in the rubble: a map of the whole Pack Road, marked with every den. The raiders were only the front paw. The pack has to dig in.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 13 }); w.ai.nextRaid = 90; return { world: w, data: {} }; },
    objectives: (w) => { const left = w.buildings.filter(b => b.owner === 'enemy').length;
      return [{ text: `Destroy the Rust Fang camp (${3 - Math.min(3, left)}/3 buildings)`, done: left === 0, hint: 'Train a war band of 10 or more at the Dojo and Bow Yard, then A-move to the top-left corner. Beat the guards first, then the buildings.' }]; },
    fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
  { id: 4, short: 'Tower', title: 'Stones for the Watch', blurb: 'Dig stone and gold, then raise a Lookout Tower over the road.',
    intro: 'The raiders map shows a pass where they cross into our valley. Before they come back, the pack needs eyes on it. Open a Dig Site at the hills, bring home stone and gold, and raise a Lookout Tower facing the north-west.',
    outro: 'The Lookout Tower stands over the pass, and its keeper already sees torches. A merchant caravan is trapped on the far side of the ford and the Rust Fangs are closing in.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 14 }); w.ai.nextRaid = 150; return { world: w, data: {} }; },
    objectives: (w, st) => { const g = st.stats.summary(w).gathered, dig = w.buildings.some(b => b.owner === 'player' && b.type === 'mining_camp' && b.complete), tw = w.buildings.some(b => b.owner === 'player' && b.type === 'watch_tower' && b.complete);
      return [{ text: `Build a Dig Site (${dig ? 1 : 0}/1)`, done: dig, hint: 'Select a Worker Pup, open 🔨 Build and place a Dig Site next to the gold or stone rocks.' },
        { text: `Gather 100 stone (${Math.min(100, g.stone)}/100)`, done: g.stone >= 100, hint: 'Send pups to the grey stone rocks; loads count when they reach the Dig Site or the Den Hall.' },
        { text: `Gather 100 gold (${Math.min(100, g.gold)}/100)`, done: g.gold >= 100, hint: 'Send pups to the yellow gold rocks next to your Dig Site.' },
        { text: `Raise a Lookout Tower (${tw ? 1 : 0}/1)`, done: tw, hint: 'Build a Lookout Tower (Pack Age) between the Den Hall and the north-west corner.' }]; },
    fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
  { id: 5, short: 'Bazaar', title: 'Hold the Bazaar', blurb: 'Keep the merchants\' Bazaar standing for four minutes of raids.',
    intro: 'The merchants made it across and set up their Bazaar on our side of the ford. The Rust Fangs want it burned. Keep the Bazaar and the Den Hall standing until the merchants finish packing: four minutes, raid after raid.',
    outro: 'The merchants roll out safely and leave a gift: the location of the Rust Fang Chief\'s own den, deep in the north-west woods. It is time to end this.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 15 }); clear(w, 23, 25, 5); const bz = addBuilding(w, 'market', 24, 26, true, 'player'); w.ai.nextRaid = 20;
      return { world: w, data: { bazaar: bz.id } }; },
    objectives: (w, st) => { const t = Math.min(240, Math.floor(w.time)), m = Math.floor((240 - t) / 60), sec = String((240 - t) % 60).padStart(2, '0');
      return [{ text: `Keep the Bazaar standing (${t >= 240 ? 'safe' : m + ':' + sec + ' left'})`, done: t >= 240 && !!w.buildings.find(b => b.id === st.data.bazaar), hint: 'Raiders go for the closest building, which is the Bazaar. Keep your army next to it and train Pike Pups and Bow Pups between waves.' }]; },
    fail: (w, st) => !hall(w) ? 'Your Den Hall fell.' : !w.buildings.find(b => b.id === st.data.bazaar) ? 'The Bazaar burned down.' : null, failText: 'Fail: the Bazaar or the Den Hall is destroyed.' },
  { id: 6, short: 'Chief', title: 'The Rust Fang Chief', blurb: 'Defeat the Rust Fang Chief and pull down the last den.',
    intro: 'The Rust Fang Chief waits in the last den with a hand-picked guard. Gather every paw you can, beat the Chief in open battle and pull down the den so no pack is ever raided on this road again.',
    outro: 'The Chief yields, the last den falls, and the Rust Fangs scatter for good. Clans from all over the valley walk the Pack Road again, paws muddy and tails high. Chapter 1 of The Pack Road is complete. Thank you for playing!',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 16 }); w.ai.nextRaid = 100;
      const chief = spawnEnemy(w, 'red_fang', 10.5, 10.5); chief.maxHp = chief.hp = 180;
      for (const [x, y] of [[9.5, 11.5], [11.5, 9.5]]) spawnEnemy(w, 'militia', x, y);
      return { world: w, data: { chief: chief.id } }; },
    objectives: (w, st) => { const left = w.buildings.filter(b => b.owner === 'enemy').length, chief = alive(w, [st.data.chief]) === 0;
      return [{ text: `Defeat the Rust Fang Chief (${chief ? 1 : 0}/1)`, done: chief, hint: 'The Chief is a tough Red Fang that stays near its den in the top-left corner. Bring 12 or more fighters and attack together.' },
        { text: `Pull down the last den (${3 - Math.min(3, left)}/3 buildings)`, done: left === 0, hint: 'After the Chief falls, A-move onto the Dojo and the huts in the corner.' }]; },
    fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
];
// star goals per mission, read at the moment of victory (s = the stats summary)
const STARS = {
  1: [{ text: 'Win within 5:00', ok: (w, st, s) => s.time <= 300 }, { text: 'Bonus: no Worker Pup lost', ok: (w, st, s) => s.lost === 0 }],
  2: [{ text: 'Win within 4:00', ok: (w, st, s) => s.time <= 240 }, { text: 'Bonus: lose 4 units or fewer', ok: (w, st, s) => s.lost <= 4 }],
  3: [{ text: 'Win within 7:00', ok: (w, st, s) => s.time <= 420 }, { text: 'Bonus: lose no buildings', ok: (w, st, s) => s.buildingsLost === 0 }],
  4: [{ text: 'Win within 8:00', ok: (w, st, s) => s.time <= 480 }, { text: 'Bonus: lose no buildings', ok: (w, st, s) => s.buildingsLost === 0 }],
  5: [{ text: 'Defeat 10 raiders', ok: (w, st, s) => s.kills >= 10 }, { text: 'Bonus: Bazaar above half health', ok: (w, st) => { const b = w.buildings.find(b => b.id === st.data.bazaar); return !!b && b.hp >= b.maxHp / 2; } }],
  6: [{ text: 'Win within 9:00', ok: (w, st, s) => s.time <= 540 }, { text: 'Bonus: lose 10 units or fewer', ok: (w, st, s) => s.lost <= 10 }] };
export const starGoals = id => STARS[+id] || [];
export function starsFor(id, w, st) { const s = st.stats.summary(w), got = [true, ...starGoals(id).map(g => !!g.ok(w, st, s))]; return { n: got.filter(Boolean).length, got }; }
export const starText = n => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
export const storyMission = id => STORY.find(m => m.id === +id) || null;
export function loadStory(store = globalThis.localStorage) { try { const o = JSON.parse(store?.getItem(STORY_KEY) || '{}'); const ok = v => v && typeof v === 'object' ? v : {}; return { ...ok(o), done: ok(o && o.done), stars: ok(o && o.stars) }; } catch { return { done: {}, stars: {} }; } }
export function saveStory(id, secs, store = globalThis.localStorage, stars = 0) { try { const p = loadStory(store); const prev = p.done[id]; p.done[id] = prev == null ? Math.round(secs) : Math.min(prev, Math.round(secs)); if (stars) p.stars[id] = Math.max(p.stars[id] || 0, stars); store?.setItem(STORY_KEY, JSON.stringify(p)); return p; } catch { return null; } }
export const unlocked = (id, store) => +id === 1 || loadStory(store).done[+id - 1] != null;
export function startStory(id, store) { const m = storyMission(id); if (!m || !unlocked(id, store)) return null;
  let r = null; r = runMission(m, { kind: 'story', label: `Chapter ${CHAPTER.id}, mission ${m.id} complete`, save: secs => { const s = starsFor(m.id, r.world, r.state); r.state.stars = s; saveStory(m.id, secs, store, s.n); } });
  r.state.starGoals = starGoals(m.id); return r; }
