// Phase 1 in a real browser: Campaign copy + tutorials 1-3 (objectives panel on screen), Skirmish difficulty, post-match stats.
// Usage: ctl run phase1 [--url U] [--shots DIR] [--prefix phase1-after-]
import { writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { ROOT, base, newPage, openTitle, menuTo, checker, closeAll, argOf, SHOTS } from '../ctl.mjs';
export default async function (argv) {
  const srv = await base(argv), c = checker(), out = argOf('shots', join(SHOTS, 'phase1-local'), argv), pre = argOf('prefix', 'phase1-after-', argv); mkdirSync(out, { recursive: true });
  const SIZES = [['844x390', { phone: true }], ['750x342', { phone: true, ctxOpts: { viewport: { width: 750, height: 342 } } }], ['1366x768', {}]];
  const box = (p, sel) => p.S(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, sel);
  const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const on = (p, b) => { const v = p.viewportSize(); return b && b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height; };
  const shoot = async (p, n, name) => { if (n !== '750x342') await p.screenshot({ path: join(out, `${pre}${name}-${n}.png`) }); };
  for (const [n, o] of SIZES) {
    const p = await newPage(o); await openTitle(p, srv.url); await p.waitForTimeout(1500);
    await menuTo(p, 'campaign'); await p.waitForTimeout(300);
    const soon = await p.S(() => document.querySelector('#pg-setup .mode[data-mode=campaign] .soon').textContent);
    c(/The Pack Road/.test(soon) && /Chapter 1 has 6 missions/.test(soon) && !/no missions yet/.test(soon), `${n}: campaign copy is honest (${soon})`);
    for (const id of ['btn-tutone', 'btn-tuttwo', 'btn-tutthree']) { await p.locator('#' + id).scrollIntoViewIfNeeded(); c(on(p, await box(p, '#' + id)), `${n}: #${id} on screen`); }
    await p.S(() => { document.getElementById('menu').scrollTop = 0; document.querySelector('#pg-setup .mplay')?.scrollTo?.(0, 0); }); await shoot(p, n, 'campaign');
    for (const [k, id] of [[1, 'btn-tutone'], [2, 'btn-tuttwo'], [3, 'btn-tutthree']]) {
      if (k > 1) { await openTitle(p, srv.url); await menuTo(p, 'campaign'); }
      await p.locator('#' + id).scrollIntoViewIfNeeded(); await p.press('#' + id); await p.waitForFunction(() => window.game.world && window.game.tutorial); await p.S(() => window.game.tick(12)); await p.waitForTimeout(500);
      const tp = await box(p, '#tut-panel'), objs = await p.S(() => document.querySelectorAll('#tut-panel li').length);
      const clash = []; for (const s of ['#quickbar', '#touchbar', '#minimap', '#hud', '#cmdtab']) { const b = await box(p, s); if (s === '#hud' ? tp && b && tp[1] < b[3] : hit(tp, b)) clash.push(s); }
      c(on(p, tp) && objs >= 2 && !clash.length, `${n}: tutorial ${k} objectives panel on screen (${objs} objectives, ${tp}) clear of ${clash.join(',') || 'quick bar, touch bar, minimap, HUD, menu tab'}`);
      await shoot(p, n, 'tutorial' + k);
    }
    // tutorial 3: hold the den for 3:00 -> Victory + stats + saved progress
    await p.S(() => window.game.tick(175)); await p.waitForTimeout(1200);
    const st = await p.S(() => ({ win: window.game.world.winner, status: window.game.tutorial.status, rows: document.querySelectorAll('#match-stats tr').length, txt: document.getElementById('match-stats').innerText, saved: JSON.parse(localStorage.getItem('inu-empires-tutorials') || '{}') }));
    c(st.win === 'player' && st.status === 'won' && st.rows === 7 && /Time/.test(st.txt) && /Units trained/.test(st.txt) && /Units lost/.test(st.txt) && /Resources gathered/.test(st.txt) && /Enemy units defeated/.test(st.txt) && /Buildings built/.test(st.txt) && st.saved.done && st.saved.done[3] > 0,
      `${n}: tutorial 3 won -> stats screen (7 rows) + progress saved`);
    const ms = await box(p, '#match-stats'), clash = []; for (const s of ['#banner', '#msg', '#shop-nudge']) if (hit(ms, await box(p, s))) clash.push(s);
    c(on(p, ms) && !clash.length, `${n}: stats panel on screen, clear of banner / Not scored line / shop nudge (${ms}) ${clash.join(',')}`);
    c(!!(await box(p, '#shop-nudge')), `${n}: shop nudge still shows on the result screen`);
    c(await p.S(() => !!document.querySelector('#match-stats [data-ms=menu]') && !document.querySelector('#match-stats [data-ms=next]')), `${n}: last tutorial: Main menu button, no Next`);
    await shoot(p, n, 'stats-tutorial3');
    // progress check on the title
    await openTitle(p, srv.url); await menuTo(p, 'campaign'); c(/Done/.test(await p.S(() => document.querySelector('#btn-tutthree .tdone').textContent)), `${n}: Campaign marks tutorial 3 done`);
    // skirmish difficulty
    await openTitle(p, srv.url); await menuTo(p, 'skirmish'); await p.waitForTimeout(300);
    const d = await p.S(() => ({ opts: [...document.querySelectorAll('#ai-diff option')].map(o => o.value), v: document.getElementById('ai-diff').value }));
    c(d.opts.join() === 'easy,normal,hard' && d.v === 'normal', `${n}: difficulty selector easy/normal/hard, default normal`);
    await p.locator('#btn-ai').scrollIntoViewIfNeeded(); c(on(p, await box(p, '#ai-diff')) && on(p, await box(p, '#btn-ai')), `${n}: difficulty + Start on screen`);
    await p.S(() => { document.getElementById('menu').scrollTop = 0; }); await shoot(p, n, 'skirmish-difficulty');
    await p.selectOption('#ai-diff', 'hard'); await p.locator('#btn-ai').scrollIntoViewIfNeeded(); await p.press('#btn-ai'); await p.waitForFunction(() => window.game.world); await p.waitForTimeout(400);
    const h = await p.S(() => ({ d: window.game.difficulty, saved: localStorage.getItem('inu-empires-difficulty') }));
    c(h.d === 'hard' && h.saved === 'hard', `${n}: Hard skirmish starts, choice remembered`);
    await p.S(() => window.game.tick(90)); await p.S(() => { window.game.world.winner = 'enemy'; window.game.world.winTime = window.game.world.time; window.game.world.banner = { text: 'Defeat! Your Den Hall has fallen.', until: 1e9 }; window.game.tick(0.05); }); await p.waitForTimeout(800);
    const sk = await p.S(() => document.getElementById('match-stats').innerText);
    c(/Hard \(practice, not scored\)/.test(sk) && /Time/.test(sk), `${n}: skirmish result shows stats + "Hard (practice, not scored)"`);
    { const ms2 = await box(p, '#match-stats'), cl = []; for (const s of ['#banner', '#msg', '#shop-nudge']) if (hit(ms2, await box(p, s))) cl.push(s); c(on(p, ms2) && !cl.length, `${n}: skirmish defeat: stats panel clear of banner / Not scored / nudge ${cl.join(',')}`); }
    if (n === '1366x768') await p.screenshot({ path: join(out, `${pre}stats-skirmish-${n}.png`) });
    c(!p.errors.length, `${n}: no page errors ${p.errors.join(' | ')}`);
    await p.context().close();
  }
  writeFileSync(join(ROOT, 'proof/phase1.log'), c.lines.join('\n') + '\n'); await closeAll(); srv.close(); return c.fails ? 1 : 0;
}
