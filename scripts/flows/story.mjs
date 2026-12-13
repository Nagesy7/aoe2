// Story Chapter 1 "The Pack Road" (6 missions) in a real browser: Campaign header clears the Connect Wallet pill, unlock order, briefing pauses the
// mission, each mission played through to a win with normal commands (same scripted player as tests/story.test.mjs), and each one failed.
// Usage: ctl run story [--url U] [--shots DIR] [--prefix campaign-after-]
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { base, newPage, openTitle, menuTo, checker, closeAll, argOf, SHOTS } from '../ctl.mjs';
// runs in the page: imports the page's own sim module (same instance) and issues commands, stepping with window.game.tick
async function playToWin(id) {
  const sim = await import(new URL('src/sim.js', location.href)), ai = await import(new URL('src/ai.js', location.href));
  const g = window.game, w = g.world, st = g.tutorial, cmd = (type, args) => sim.applyCommand(w, sim.makeCommand(type, args, 0, w.tick));
  const army = () => w.units.filter(u => u.owner === 'player' && u.type !== 'villager' && !u.dead);
  const plan = {
    1() { const lost = w.units.filter(u => st.data.lost.includes(u.id)), base = w.units.filter(u => u.owner === 'player' && u.type === 'villager' && !st.data.lost.includes(u.id));
      if (!plan.started) { plan.started = 1; cmd('order', { ids: lost.map(u => u.id), x: 37.5, y: 37.5 }); const s = ai.findSpot(w, 'player', 'mill', { x: 41, y: 33 }, 2, 8); cmd('build', { type: 'mill', tx: s[0], ty: s[1], ids: [base[0].id] }); }
      const food = w.resources.filter(n => n.res === 'food' && n.amount > 0).sort((a, b) => Math.hypot(a.x - 40, a.y - 31) - Math.hypot(b.x - 40, b.y - 31))[0];
      for (const u of base) if (u.state === 'idle') cmd('order', { ids: [u.id], x: food.x, y: food.y });
      for (const u of lost) if (u.state === 'idle' && Math.hypot(u.x - 34, u.y - 34) > 7) cmd('order', { ids: [u.id], x: 37.5, y: 37.5 }); },
    2() { const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead && Math.hypot(u.x - 30, u.y - 30) < 16)[0], go = army().filter(u => u.state === 'idle');
      if (foe && go.length) cmd('order', { ids: go.map(u => u.id), x: foe.x, y: foe.y, amove: true });
      const rax = w.buildings.find(b => b.owner === 'player' && b.type === 'barracks'); if (rax && rax.queue.length < 2) cmd('train', { id: rax.id, unit: 'militia' }); },
    3() { const rax = w.buildings.find(b => b.owner === 'player' && b.type === 'barracks'), br = w.buildings.find(b => b.owner === 'player' && b.type === 'archery_range');
      if (rax && rax.queue.length < 2) cmd('train', { id: rax.id, unit: 'spearman' }); if (br && br.queue.length < 2) cmd('train', { id: br.id, unit: 'archer' });
      const a = army(); if (a.length < 14 && w.time < 240) return;
      const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead).sort((p, q) => Math.hypot(p.x - 20, p.y - 20) - Math.hypot(q.x - 20, q.y - 20))[0] || w.buildings.find(b => b.owner === 'enemy');
      const go = a.filter(u => u.state === 'idle'); if (foe && go.length) cmd('order', { ids: go.map(u => u.id), x: foe.x + (foe.size ? foe.size / 2 : 0), y: foe.y + (foe.size ? foe.size / 2 : 0), amove: true }); },
    4() { const vil = w.units.filter(u => u.owner === 'player' && u.type === 'villager' && !u.dead);
      const node = res => w.resources.filter(n => n.res === res && n.amount > 0).sort((a, b) => Math.hypot(a.x - 34, a.y - 34) - Math.hypot(b.x - 34, b.y - 34))[0];
      if (!plan.started) { plan.started = 1; const g = node('gold'), s = ai.findSpot(w, 'player', 'mining_camp', { x: Math.round(g.x), y: Math.round(g.y) }, 2, 6); cmd('build', { type: 'mining_camp', tx: s[0], ty: s[1], ids: [vil[0].id] });
        const t = ai.findSpot(w, 'player', 'watch_tower', { x: 29, y: 29 }, 1, 6); cmd('build', { type: 'watch_tower', tx: t[0], ty: t[1], ids: [vil[1].id] }); }
      vil.forEach((u, i) => { if (u.state === 'idle') { const n = node(i % 2 ? 'stone' : 'gold'); cmd('order', { ids: [u.id], x: n.x, y: n.y }); } });
      trainArmy(); defend(32, 32, 18); },
    5() { trainArmy(); const foe = defend(26, 28, 18); if (!foe) { const go = army().filter(u => u.state === 'idle' && Math.hypot(u.x - 27, u.y - 30) > 5); if (go.length) cmd('order', { ids: go.map(u => u.id), x: 27.5, y: 31.5 }); } },
    6() { trainArmy(); const a = army(); if (a.length < 16 && w.time < 300) { defend(32, 32, 14); return; }
      const chief = w.units.find(u => u.id === st.data.chief && !u.dead), foe = chief || w.units.filter(u => u.owner === 'enemy' && !u.dead).sort((p, q) => Math.hypot(p.x - 20, p.y - 20) - Math.hypot(q.x - 20, q.y - 20))[0] || w.buildings.find(b => b.owner === 'enemy');
      const go = a.filter(u => u.state === 'idle'); if (foe && go.length) cmd('order', { ids: go.map(u => u.id), x: foe.x + (foe.size ? foe.size / 2 : 0), y: foe.y + (foe.size ? foe.size / 2 : 0), amove: true }); } };
  function defend(cx, cy, r) { const foe = w.units.filter(u => u.owner === 'enemy' && !u.dead && Math.hypot(u.x - cx, u.y - cy) < r).sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))[0]; const go = army().filter(u => u.state === 'idle');
    if (foe && go.length) cmd('order', { ids: go.map(u => u.id), x: foe.x, y: foe.y, amove: true }); return foe; }
  function trainArmy() { const rax = w.buildings.find(b => b.owner === 'player' && b.type === 'barracks'), br = w.buildings.find(b => b.owner === 'player' && b.type === 'archery_range');
    if (rax && rax.queue.length < 2) cmd('train', { id: rax.id, unit: 'spearman' }); if (br && br.queue.length < 2) cmd('train', { id: br.id, unit: 'archer' }); }
  while (st.status === 'playing' && w.time < 1500) { plan[id](); g.tick(2); }
  return { status: st.status, time: Math.round(w.time) };
}
export default async function (argv) {
  const srv = await base(argv), c = checker(), out = argOf('shots', join(SHOTS, 'story-local'), argv), pre = argOf('prefix', 'campaign-local-', argv); mkdirSync(out, { recursive: true });
  const SIZES = [['844x390', { phone: true }], ['750x342', { phone: true, ctxOpts: { viewport: { width: 750, height: 342 } } }], ['568x320', { phone: true, ctxOpts: { viewport: { width: 568, height: 320 } } }], ['1366x768', {}]];
  const box = (p, sel) => p.S(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, sel);
  const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const on = (p, b) => { const v = p.viewportSize(); return b && b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height; };
  const shoot = async (p, n, name) => { if (n === '844x390' || n === '1366x768') await p.screenshot({ path: join(out, pre + name + '-' + n + '.png') }); };
  const pill = p => p.S(() => { const e = [...document.querySelectorAll('button,a')].find(e => /Connect Wallet/.test(e.textContent) && e.getBoundingClientRect().width); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); });
  const home = p => p.S(() => { const e = document.querySelector('#inu-home, [data-inu-home], .inu-home'); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; });
  for (const [n, o] of SIZES) {
    const p = await newPage(o); await openTitle(p, srv.url); await p.waitForTimeout(2500);
    await menuTo(p, 'campaign'); await p.waitForTimeout(400);
    const hd = await box(p, '#pg-setup .mode[data-mode=campaign] .chap'), wp = await pill(p), hb = await home(p);
    c(on(p, hd) && !hit(hd, wp) && !hit(hd, hb), n + ': "Story: The Pack Road" header clear of the Connect Wallet pill and home button (header ' + hd + ', pill ' + wp + ', home ' + hb + ')');
    const stp = await box(p, '#setup-step'); c(on(p, stp) && !hit(stp, wp) && !hit(stp, hb), n + ': campaign subtitle clear of the Connect Wallet pill and home button (' + stp + ')');
    const copy = await p.S(() => document.querySelector('#pg-setup .chap').textContent);
    c(/The Pack Road/.test(copy) && !/coming|no missions yet/i.test(copy), n + ': campaign copy is honest (' + copy + ')');
    const lk = await p.S(() => ['btn-storyone', 'btn-storytwo', 'btn-storythree', 'btn-storyfour', 'btn-storyfive', 'btn-storysix'].map(id => document.getElementById(id).classList.contains('locked')));
    c(lk.join() === 'false,true,true,true,true,true', n + ': fresh save: mission 1 open, 2-6 locked (' + lk + ')');
    for (const id of ['btn-storyone', 'btn-storytwo', 'btn-storythree', 'btn-storyfour', 'btn-storyfive', 'btn-storysix']) { await p.locator('#' + id).scrollIntoViewIfNeeded(); c(on(p, await box(p, '#' + id)), n + ': #' + id + ' on screen'); }
    await p.S(() => { document.getElementById('menu').scrollTop = 0; }); await shoot(p, n, 'campaign');
    await p.press('#btn-storytwo'); await p.waitForTimeout(400); c(await p.S(() => !window.game.tutorial), n + ': a locked mission does not start');
    for (const k of [1, 2, 3, 4, 5, 6]) {
      if (k === 1) await p.press('#btn-storyone'); // later missions arrive via the Next mission button (page reload to ?story=k)
      await p.waitForFunction(() => window.game.world && window.game.tutorial && document.getElementById('story-brief') && !document.getElementById('story-brief').hidden, null, { timeout: 15000 });
      await p.waitForTimeout(1200);
      const bf = await p.S(() => ({ t: window.game.world.time, txt: document.getElementById('story-brief').innerText, kind: window.game.tutorial.kind }));
      const card = await box(p, '#story-brief .sb-card'), go = await box(p, '#brief-start');
      c(bf.kind === 'story' && bf.t === 0 && new RegExp('Mission ' + k).test(bf.txt) && on(p, card) && on(p, go), n + ': mission ' + k + ' briefing on screen, map paused while it is open (time ' + bf.t + ')');
      const art = await p.waitForFunction(k => { const i = document.querySelector('#story-brief .sb-art'); return i && i.complete && i.naturalWidth > 0 && new RegExp('story-' + k + '-(480x270|960x540)\\.webp').test(i.currentSrc || i.src) ? { w: i.naturalWidth, src: (i.currentSrc || i.src).split('/').pop(), box: [i.getBoundingClientRect().width, i.getBoundingClientRect().height].map(Math.round) } : null; }, k, { timeout: 10000 }).then(h => h.jsonValue()).catch(() => null);
      const go2 = await box(p, '#brief-start'), img = await box(p, '#story-brief .sb-art');
      c(!!art && on(p, img) && on(p, go2) && !hit(img, go2), n + ': mission ' + k + ' briefing art loaded (' + (art ? art.src + ' ' + art.box.join('x') : 'missing') + ') and the Start button stays visible');
      await shoot(p, n, 'intro' + k);
      await p.press('#brief-start'); await p.waitForTimeout(1500);
      const run = await p.S(() => ({ t: window.game.world.time, title: document.querySelector('#tut-panel h3')?.textContent || '' }));
      c(run.t > 0 && /Star goals/.test(await p.S(() => document.getElementById('tut-panel').innerText)) && new RegExp('Mission ' + k).test(run.title), n + ': mission ' + k + ' running after Start, objectives panel "' + run.title.slice(0, 40) + '"');
      if (n === '750x342' || n === '568x320') { const tp = await box(p, '#tut-panel'); c(on(p, tp), n + ': mission ' + k + ' objectives panel on screen'); if (k === 1) break; }
      await p.S(() => window.game.tick(8)); await p.waitForTimeout(400); await shoot(p, n, 'play' + k);
      const r = await p.evaluate(playToWin, k); await p.waitForTimeout(1200);
      const res = await p.S(() => ({ win: window.game.world.winner, note: document.querySelector('#match-stats .note')?.textContent || '', next: !!document.querySelector('#match-stats [data-ms=next]'), saved: JSON.parse(localStorage.getItem('inu-empires-story') || '{}') }));
      c(r.status === 'won' && res.win === 'player' && res.saved.done && res.saved.done[k] > 0 && res.note.length > 40 && /★/.test(res.note) && res.saved.stars && res.saved.stars[k] >= 1 && res.next === (k < 6), n + ': mission ' + k + ' played to a win in ' + r.time + ' s; outro shown, saved, ' + (k < 6 ? 'Next mission button' : 'no Next (chapter end)'));
      await shoot(p, n, 'win' + k);
      if (k < 6) { await p.press('#match-stats [data-ms=next]'); }
    }
    if (n !== '750x342' && n !== '568x320') {
      await openTitle(p, srv.url); await menuTo(p, 'campaign');
      const after = await p.S(() => ['btn-storyone', 'btn-storytwo', 'btn-storythree', 'btn-storyfour', 'btn-storyfive', 'btn-storysix'].map(id => document.getElementById(id).classList.contains('done') && !document.getElementById(id).classList.contains('locked')));
      c(after.every(Boolean), n + ': Campaign marks all six missions done and unlocked');
      const stars = await p.S(() => ['btn-storyone', 'btn-storysix'].map(id => document.getElementById(id).querySelector('.tdone').textContent + '|' + document.getElementById(id).querySelector('.sn').dataset.stars));
      c(stars.every(t => /★/.test(t)), n + ': Campaign shows each won mission\'s stars (' + stars.join(', ') + ')');
      // fail states: each mission can be lost
      for (const k of [1, 2, 3, 4, 5, 6]) {
        await p.goto(srv.url + (srv.url.includes('?') ? '&' : '?') + 'story=' + k); await p.waitForFunction(() => window.game.world && window.game.tutorial, null, { timeout: 15000 }); await p.press('#brief-start');
        await p.S(k => { const w = window.game.world, st = window.game.tutorial; if (k === 1) { const u = w.units.find(u => u.id === st.data.lost[0]); w.units = w.units.filter(x => x !== u); } else if (k === 5) w.buildings = w.buildings.filter(b => b.id !== st.data.bazaar); else w.buildings = w.buildings.filter(b => !(b.owner === 'player' && b.type === 'town_center')); window.game.tick(1); }, k);
        await p.waitForTimeout(800);
        const f = await p.S(() => ({ st: window.game.tutorial.status, retry: !!document.querySelector('#match-stats [data-ms=retry]'), note: document.querySelector('#match-stats .note')?.textContent || '' }));
        c(f.st === 'lost' && f.retry && /Try again/.test(f.note), n + ': mission ' + k + ' fail state: defeat screen with Retry (' + f.note + ')');
      }
    }
    c(!p.errors.length, n + ': no page errors ' + p.errors.join(' | ')); await p.context().close();
  }
  await closeAll(); srv.close(); console.log(c.fails ? 'STORY: ' + c.fails + ' FAILED' : 'STORY: ALL ' + c.lines.length + ' PASSED'); return c.fails ? 1 : 0;
}
