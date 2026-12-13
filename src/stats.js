// Post-match stats (presentation only: reads the world after each step, never changes it; not one of the five sim files).
// trained = own units that appeared after the match started (sheep excluded); lost / kills / razed come from world.deaths
// (combat.js kill() logs every death); built = own buildings finished after the start; gathered = resources carried to a drop site.
export function createStats(world) {
  const s = { start: new Set(world.units.map(u => u.id)), startB: new Set(world.buildings.map(b => b.id)), seen: new Set(), done: new Set(), deathIdx: (world.deaths || []).length,
    carry: new Map(), by: {} };
  const P = o => (s.by[o] ||= { trained: 0, lost: 0, kills: 0, built: 0, razed: 0, buildingsLost: 0, gathered: { food: 0, wood: 0, gold: 0, stone: 0 } });
  for (const u of world.units) s.seen.add(u.id);
  s.observe = w => {
    for (const u of w.units) {
      if (!s.seen.has(u.id)) { s.seen.add(u.id); if (u.owner && u.type !== 'sheep' && !s.start.has(u.id)) P(u.owner).trained++; }
      const prev = s.carry.get(u.id), amt = u.carry ? u.carry.amount : 0;
      if (prev && prev.amount > 0 && amt === 0 && prev.state === 'to_drop' && prev.res && u.owner) P(u.owner).gathered[prev.res] += prev.amount;
      s.carry.set(u.id, { amount: amt, res: u.carry && u.carry.res, state: u.state });
    }
    for (const b of w.buildings) if (b.complete && !s.done.has(b.id)) { s.done.add(b.id); if (!s.startB.has(b.id) && b.owner) P(b.owner).built++; }
    const d = w.deaths || [];
    for (; s.deathIdx < d.length; s.deathIdx++) { const e = d[s.deathIdx]; if (!e.owner || e.type === 'sheep') continue;
      for (const o of Object.keys(w.players || {})) { if (o === e.owner) { if (e.building) P(o).buildingsLost++; else P(o).lost++; } else { if (e.building) P(o).razed++; else P(o).kills++; } } }
  };
  s.summary = (w, owner = 'player') => { const p = P(owner), g = p.gathered;
    return { time: w.winTime ?? w.time, trained: p.trained, lost: p.lost, kills: p.kills, built: p.built, razed: p.razed, buildingsLost: p.buildingsLost,
      gathered: { ...g, total: g.food + g.wood + g.gold + g.stone } }; };
  return s;
}
export const fmtTime = t => { const s = Math.max(0, Math.floor(t || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
