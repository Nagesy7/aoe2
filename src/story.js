// Story campaign, Chapter 1 "The Pack Road" (3 missions). Same runner as the tutorials (src/tutorial.js): set up on the existing
// scenarios in sim.js, then only READ the world each step. Outside the five sim files, so the sim id does not change. Single player, never scored.
// Unlocks: mission 1 is open; each win opens the next. Saved in localStorage 'inu-empires-story' (new key; nothing else touched).
import { createWorld, addBuilding, spawnEnemy } from './sim.js';
import { runMission, alive, hall, clear } from './tutorial.js';
export const STORY_KEY = 'inu-empires-story';
export const CHAPTER = { id: 1, title: 'The Pack Road' };
const near = (w, ids, x, y, r) => w.units.filter(u => ids.includes(u.id) && !u.dead && Math.hypot(u.x - x, u.y - y) <= r).length;
export const STORY = [
  { id: 1, title: 'Lost in the Storm', blurb: 'Bring three lost pups home and stock the Granary.',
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
  { id: 2, title: 'Fangs at the Ford', blurb: 'The Rust Fang pack raids from the north-west. Beat back two waves.',
    intro: 'The paw prints belong to the Rust Fang pack, a band of raiders camped across the ford. They want our stores. The Den has a Dojo, a Bow Yard and a small guard. Hold them off: break two raiding waves and keep the Den Hall standing.',
    outro: 'The Rust Fangs limp back over the ford, but their camp is still there and they will be back. Time to take the fight to them.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 12 }); w.ai.nextRaid = 30; // waves at 0:30 and 2:30 (the camp's existing raid rule)
      return { world: w, data: { start: w.ai.raidsSent } }; },
    objectives: (w, st) => { const k = st.stats.summary(w).kills, waves = w.ai.raidsSent;
      return [{ text: `Defeat 6 raiders (${Math.min(6, k)}/6)`, done: k >= 6, hint: 'Raiders hit the nearest building first, usually the Dojo north-west of the Den Hall. Select your army (Army button) and A-move onto them.' },
        { text: `Survive both waves (${Math.min(2, waves)}/2 arrived)`, done: waves >= 2, hint: 'A second wave comes about two minutes after the first. Train more Footpaws or Bow Pups between waves.' }]; },
    fail: (w, st) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
  { id: 3, title: 'The Rust Fang Camp', blurb: 'Cross the ford and topple the raider camp.',
    intro: 'The raiders regroup in their camp in the north-west corner: a Dojo and two huts. Raise a war band, cross the ford and bring the whole camp down so the Pack Road is safe for every clan.',
    outro: 'The Rust Fang camp is gone and the Pack Road is open again. Chapter 1 complete. The next chapter of The Pack Road is still being written.',
    setup() { const w = createWorld({ enemy: true, raids: true, scenario: 'skirmish', seed: 13 }); w.ai.nextRaid = 90; return { world: w, data: {} }; },
    objectives: (w) => { const left = w.buildings.filter(b => b.owner === 'enemy').length;
      return [{ text: `Destroy the Rust Fang camp (${3 - Math.min(3, left)}/3 buildings)`, done: left === 0, hint: 'Train a war band of 10 or more at the Dojo and Bow Yard, then A-move to the top-left corner. Beat the guards first, then the buildings.' }]; },
    fail: (w) => !hall(w) ? 'Your Den Hall fell.' : null, failText: 'Fail: lose the Den Hall.' },
];
export const storyMission = id => STORY.find(m => m.id === +id) || null;
export function loadStory(store = globalThis.localStorage) { try { const o = JSON.parse(store?.getItem(STORY_KEY) || '{}'); return { done: o && typeof o.done === 'object' && o.done ? o.done : {} }; } catch { return { done: {} }; } }
export function saveStory(id, secs, store = globalThis.localStorage) { try { const p = loadStory(store); const prev = p.done[id]; p.done[id] = prev == null ? Math.round(secs) : Math.min(prev, Math.round(secs)); store?.setItem(STORY_KEY, JSON.stringify(p)); return p; } catch { return null; } }
export const unlocked = (id, store) => +id === 1 || loadStory(store).done[+id - 1] != null;
export function startStory(id, store) { const m = storyMission(id); if (!m || !unlocked(id, store)) return null;
  return runMission(m, { kind: 'story', label: `Chapter ${CHAPTER.id}, mission ${m.id} complete`, save: secs => saveStory(m.id, secs, store) }); }
