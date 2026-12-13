// Skirmish difficulty (vs the computer only). A local layer around the step, OUTSIDE the five sim files, so the sim id is unchanged.
// ai.js has no difficulty setting, so the knobs are: how often the computer thinks, and its resource handicap.
//   easy   : the computer thinks every 2 s instead of every 1 s and starts with half the resources
//   normal : exactly the original game (the only level the One Inu Score accepts; the server replays the original rules)
//   hard   : the computer starts with +50% resources and gets a small income every 30 s
// Easy and Hard change the match away from what the server replays, so they are honest practice: never scored.
export const DIFFICULTIES = { easy: { name: 'Easy', desc: 'Slower computer, smaller start' }, normal: { name: 'Normal', desc: 'The standard computer (scored)' }, hard: { name: 'Hard', desc: 'Computer gets bonus resources' } };
export const DIFF_KEY = 'inu-empires-difficulty';
export const scored = level => level === 'normal';
export function loadDifficulty(store = globalThis.localStorage) { try { const v = store?.getItem(DIFF_KEY); return DIFFICULTIES[v] ? v : 'normal'; } catch { return 'normal'; } }
export function saveDifficulty(level, store = globalThis.localStorage) { try { if (DIFFICULTIES[level]) store?.setItem(DIFF_KEY, level); } catch {} }
const RES = ['food', 'wood', 'gold', 'stone'];
// call once after setupComputers
export function applyDifficulty(world, level, owner = 'enemy') {
  world.difficulty = level; const sp = world.players[owner].stockpile;
  if (level === 'easy') for (const r of RES) sp[r] = Math.floor(sp[r] / 2);
  if (level === 'hard') for (const r of RES) sp[r] = Math.floor(sp[r] * 1.5);
}
export const HARD_INCOME = { food: 30, wood: 30, gold: 15, stone: 0 }, HARD_EVERY = 600; // ticks (30 s at 20 Hz)
// wrap one step: step() runs stepTick. Easy skips every other think tick of the computer (ai.js thinks when tick % 20 === 10 for 'enemy').
export function stepWithDifficulty(world, level, step, owner = 'enemy') {
  if (!world.computers || !world.computers[owner] || level === 'normal' || !level) return step();
  let hidden = null;
  if (level === 'easy' && (world.tick || 0) % 40 === 10) { hidden = world.computers[owner]; delete world.computers[owner]; }
  try { step(); } finally { if (hidden) world.computers[owner] = hidden; }
  if (level === 'hard' && world.tick % HARD_EVERY === 0 && !world.winner) { const sp = world.players[owner].stockpile; for (const r of RES) sp[r] += HARD_INCOME[r]; }
}
