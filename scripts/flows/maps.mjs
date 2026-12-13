// Map presets in a real browser: the Campaign Map picker fits phones, remembers the choice, each preset starts a fair
// Practice Camp (checked in the page with checkMap), Random resolves to one of the four, and vs computer stays on Den Valley.
// Usage: ctl run maps [--url U] [--shots DIR] [--prefix b4-after-]
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { base, newPage, openTitle, menuTo, startSkirmish, checker, closeAll, argOf, SHOTS } from '../ctl.mjs';
export default async function (argv) {
  const srv = await base(argv), c = checker(), out = argOf('shots', join(SHOTS, 'maps-local'), argv), pre = argOf('prefix', 'maps-local-', argv); mkdirSync(out, { recursive: true });
  const SIZES = [['844x390', { phone: true }], ['750x342', { phone: true, ctxOpts: { viewport: { width: 750, height: 342 } } }], ['568x320', { phone: true, ctxOpts: { viewport: { width: 568, height: 320 } } }], ['1366x768', {}]];
  const box = (p, sel) => p.S(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, sel);
  const on = (p, b) => { const v = p.viewportSize(); return b && b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height; };
  const shoot = async (p, n, name) => { if (n === '844x390' || n === '1366x768') await p.screenshot({ path: join(out, pre + name + '-' + n + '.png') }); };
  for (const [n, o] of SIZES) {
    const p = await newPage(o); await openTitle(p, srv.url); await p.waitForTimeout(2000); await menuTo(p, 'campaign'); await p.waitForTimeout(300);
    await p.locator('#map-preset').scrollIntoViewIfNeeded(); const mb = await box(p, '#map-preset');
    const top = await p.S(() => { const e = document.getElementById('map-preset'), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return h === e || e.contains(h); });
    c(on(p, mb) && top, n + ': Map picker on screen and not covered (' + mb + ')');
    c((await p.S(() => document.getElementById('map-preset').value)) === 'valley' && (await p.S(() => [...document.getElementById('map-preset').options].map(o => o.textContent).join())) === 'Den Valley,Pawpine Forest,Lily Lakes,Ridge Highlands,Random', n + ': default Den Valley; 5 choices');
    await p.S(() => document.getElementById('menu').scrollTo(0, 0));
    if (n === '750x342' || n === '568x320') { c(!p.errors.length, n + ': no page errors ' + p.errors.join(' | ')); await p.context().close(); continue; }
    for (const k of ['valley', 'forest', 'lakes', 'highlands', 'random']) {
      if (k !== 'valley') { await openTitle(p, srv.url); await menuTo(p, 'campaign'); }
      await p.selectOption('#map-preset', k); const saved = await p.S(() => localStorage.getItem('inu-empires-map'));
      await p.locator('#btn-sp').scrollIntoViewIfNeeded(); await p.press('#btn-sp'); await p.waitForFunction(() => window.game.world); await p.S(() => window.game.tick(1)); await p.waitForTimeout(600);
      const r = await p.evaluate(async () => { const M = await import(new URL('src/maps.js', location.href)); const w = window.game.world; const c = M.checkMap(w); return { map: window.game.map, ok: c.ok, problems: c.problems.slice(0, 3), trees: w.resources.filter(x => x.kind === 'tree').length, water: w.water ? w.water.reduce((s, v) => s + v, 0) : 0 }; });
      const want = k === 'random' ? ['valley', 'forest', 'lakes', 'highlands'].includes(r.map) : r.map === k;
      c(saved === k && want && r.ok, n + ': ' + k + ' -> Practice Camp on ' + r.map + ' (saved ' + saved + '), fair: ' + (r.ok ? 'yes' : r.problems.join('; ')) + ' (trees ' + r.trees + ', water ' + r.water + ')');
      await p.S(m => { const f = { valley: [26, 26], forest: [48, 48], lakes: [18, 36], highlands: [46, 34] }[m] || [34, 34], cam = window.game.cam; cam.x = f[0] * 32 - innerWidth / 2; cam.y = f[1] * 32 - innerHeight / 2; window.game.tick(0.05); }, r.map); await p.waitForTimeout(400); // show a stretch of the preset
      await shoot(p, n, k === 'random' ? 'random-' + r.map : k);
    }
    await openTitle(p, srv.url); await menuTo(p, 'campaign'); c((await p.S(() => document.getElementById('map-preset').value)) === 'random', n + ': the picker remembers the last choice after a reload');
    await menuTo(p, 'skirmish'); c(!(await box(p, '#map-preset')), n + ': no Map picker on the Skirmish page');
    await openTitle(p, srv.url); await startSkirmish(p); c((await p.S(() => window.game.map)) === 'valley', n + ': vs computer always plays Den Valley (saved choice ignored)');
    c(!p.errors.length, n + ': no page errors ' + p.errors.join(' | ')); await p.context().close();
  }
  await closeAll(); srv.close(); console.log(c.fails ? 'MAPS: ' + c.fails + ' FAILED' : 'MAPS: ALL ' + c.lines.length + ' PASSED'); return c.fails ? 1 : 0;
}
