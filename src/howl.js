// Clan Howl: the first Inu-only mechanic (Full-Game Plans: "a clan Howl, cooldown rally buff").
// Press 🐺 Howl: every one of your fighters heals 25% of its max HP and runs 30% faster for 12 s; then a 90 s cooldown.
// Single player only (campaign, tutorials, story, practice scenarios). Not in multiplayer, vs-computer lockstep games or watch mode.
// It lives outside the five sim files, so the sim id does not change: it only edits unit hp / speed between ticks, like the scenario setups do.
import { UNIT_DEFS } from './sim.js';
export const HOWL = { cooldown: 90, duration: 12, speedPct: 30, healPct: 25 };
const fighter = (u, owner) => u.owner === owner && !u.dead && u.type !== 'villager' && (UNIT_DEFS[u.type]?.attack || 0) > 0;
export function createHowl() { return { readyAt: 0, until: 0, ids: [], uses: 0 }; }
export const howlReady = (w, h) => !!h && w.time >= h.readyAt;
export const howlLeft = (w, h) => Math.max(0, Math.ceil(h.readyAt - w.time));
export function howl(w, h, owner = 'player') {
  if (!howlReady(w, h)) return 0; const us = w.units.filter(u => fighter(u, owner)); if (!us.length) return 0;
  for (const u of us) { if (u.howlBase == null) u.howlBase = u.speed; u.speed = u.howlBase * (1 + HOWL.speedPct / 100); u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * HOWL.healPct / 100)); }
  h.ids = us.map(u => u.id); h.until = w.time + HOWL.duration; h.readyAt = w.time + HOWL.cooldown; h.uses++;
  w.message = { text: `🐺 Clan Howl! ${us.length} fighters heal and run faster for ${HOWL.duration} s`, until: w.time + 3 };
  return us.length;
}
// call after each single-player tick: ends the speed boost when it runs out
export function stepHowl(w, h) { if (!h || !h.until || w.time < h.until) return;
  for (const u of w.units) if (h.ids.includes(u.id) && u.howlBase != null) { u.speed = u.howlBase; delete u.howlBase; }
  h.until = 0; h.ids = []; }
