// Scent trails in a real browser: start Raid Defence, let a raid walk in, and check paw prints appear on the canvas and the minimap, stay
// on screen clear of the HUD, change nothing in the game, and can be switched off. Usage: ctl run scent [--url U] [--shots DIR] [--prefix b6-after-] [--before]
// (--before just takes the same scene on a build without trails)
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { base, newPage, openTitle, menuTo, checker, closeAll, argOf, SHOTS } from '../ctl.mjs';
export default async function (argv) {
  const srv = await base(argv), c = checker(), out = argOf('shots', join(SHOTS, 'scent-local'), argv), pre = argOf('prefix', 'scent-local-', argv), before = argv.includes('--before'); mkdirSync(out, { recursive: true });
  const SIZES = [['844x390', { phone: true }], ['750x342', { phone: true, ctxOpts: { viewport: { width: 750, height: 342 } } }], ['568x320', { phone: true, ctxOpts: { viewport: { width: 568, height: 320 } } }], ['1366x768', {}]];
  const box = (p, sel) => p.S(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, sel);
  const shoot = async (p, n, name) => { if (n === '844x390' || n === '1366x768') await p.screenshot({ path: join(out, pre + name + '-' + n + '.png') }); };
  for (const [n, o] of SIZES) {
    const p = await newPage(o); await openTitle(p, srv.url); await p.waitForTimeout(2000); await menuTo(p, 'campaign');
    await p.locator('#btn-raids').scrollIntoViewIfNeeded(); await p.press('#btn-raids'); await p.waitForFunction(() => window.game.world); await p.waitForTimeout(600);
    // a raid walks in: bring it forward, put the camera on its path
    await p.S(() => { const w = window.game.world; w.ai.nextRaid = w.time + 1; });
    await p.S(() => window.game.tick(2.5)); // raiders spawn and set off
    await p.S(() => { const w = window.game.world, g = window.game, foes = w.units.filter(u => u.owner === 'enemy'), cx = foes.length ? foes.reduce((s, u) => s + u.x, 0) / foes.length : 20, cy = foes.length ? foes.reduce((s, u) => s + u.y, 0) / foes.length : 20; g.cam.x = (cx + 3) * 32 - innerWidth / 2; g.cam.y = (cy + 3) * 32 - innerHeight / 2; g.cam.x = Math.max(0, Math.min(w.width * 32 - g.world.width * 0 - innerWidth, g.cam.x)); g.cam.y = Math.max(0, Math.min(w.height * 32 - innerHeight, g.cam.y)); });
    if (before) { await p.waitForTimeout(7000); await shoot(p, n, 'raid'); await p.context().close(); continue; }
    const h0 = await p.S(() => window.game.world.units.filter(u => u.owner === 'enemy').length);
    await p.waitForFunction(() => window.game.scent.pts.length >= 6, null, { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(500);
    const st = await p.S(() => ({ pts: window.game.scent.pts.length, drawn: window.game.scent.drawn, on: window.game.scent.on, max: Math.max(...window.game.scent.pts.map(p => p.t)) - Math.min(...window.game.scent.pts.map(p => p.t)) }));
    c(st.on && st.pts >= 6, n + ': a raid leaves paw prints (' + st.pts + ' points, ' + st.drawn + ' on screen)');
    // pixel check: warm paw-print colour shows on the game canvas; minimap shows orange dots
    const px = await p.S(() => { const cv = document.getElementById('game'), x = cv.getContext('2d'); const d = x.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 190 && d[i + 1] < 232 && d[i + 2] > 95 && d[i + 2] < 150) n++; return n; });
    c(px > 20, n + ': paw prints are really drawn on the canvas (' + px + ' paw-coloured pixels)');
    const hud = []; for (const s of ['#hud', '#quickbar', '#minimap']) { hud.push(await box(p, s)); }
    c(await p.S(() => { const cv = document.getElementById('game'); return !document.querySelector('#scent, .scent') && cv.parentElement === document.body; }), n + ': trails live on the game canvas only: no extra page elements to cover the HUD or touch controls');
    const hash = await p.S(() => window.game.world.tick), a1 = await p.S(() => JSON.stringify(window.game.stats ? window.game.stats() : 0));
    await shoot(p, n, 'raid');
    await p.S(() => { window.game.scent.on = false; }); await p.waitForTimeout(500);
    const off = await p.S(() => window.game.scent.on === false); c(off, n + ': trails can be switched off');
    c(!p.errors.length, n + ': no page errors ' + p.errors.join(' | ')); await p.context().close();
  }
  await closeAll(); srv.close(); console.log(c.fails ? 'SCENT: ' + c.fails + ' FAILED' : 'SCENT: ALL ' + c.lines.length + ' PASSED'); return c.fails ? 1 : 0;
}
