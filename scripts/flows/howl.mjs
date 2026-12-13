// Clan Howl in a real browser: the 🐺 Howl button shows in single-player matches (on screen, clear of the HUD), heals + speeds up
// your fighters, shows the cooldown, and is absent vs the computer. Usage: ctl run howl [--url U] [--shots DIR] [--prefix b3-after-]
import { mkdirSync } from 'node:fs'; import { join } from 'node:path';
import { base, newPage, openTitle, menuTo, startSkirmish, checker, closeAll, argOf, SHOTS } from '../ctl.mjs';
export default async function (argv) {
  const srv = await base(argv), c = checker(), out = argOf('shots', join(SHOTS, 'howl-local'), argv), pre = argOf('prefix', 'howl-local-', argv), before = argv.includes('--before'); mkdirSync(out, { recursive: true });
  const SIZES = [['844x390', { phone: true }], ['750x342', { phone: true, ctxOpts: { viewport: { width: 750, height: 342 } } }], ['568x320', { phone: true, ctxOpts: { viewport: { width: 568, height: 320 } } }], ['1366x768', {}]];
  const box = (p, sel) => p.S(s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; }, sel);
  const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const on = (p, b) => { const v = p.viewportSize(); return b && b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height; };
  const shoot = async (p, n, name) => { if (n === '844x390' || n === '1366x768') await p.screenshot({ path: join(out, pre + name + '-' + n + '.png') }); };
  for (const [n, o] of SIZES) {
    const p = await newPage(o); await openTitle(p, srv.url); await p.waitForTimeout(2000); await menuTo(p, 'campaign');
    await p.locator('#btn-headstart').scrollIntoViewIfNeeded(); await p.press('#btn-headstart'); await p.waitForFunction(() => window.game.world); await p.S(() => window.game.tick(3)); await p.waitForTimeout(800);
    if (before) { await shoot(p, n, 'game'); await p.context().close(); continue; }
    const hb = await box(p, '#howl-btn'), clash = [];
    for (const s of ['#minimap', '#touchbar', '#quickbar', '#hud', '#cmdtab', '#commands', '#info', '#tut-panel', '#shop-nudge', '#inu-home', '.inu-home', '[data-inu-home]']) if (hit(hb, await box(p, s))) clash.push(s);
    c(on(p, hb) && !clash.length, n + ': 🐺 Howl button on screen in a single-player match, clear of ' + (clash.join(',') || 'minimap, touch bar, quick bar, HUD, menu tab, info, panels') + ' (' + hb + ')');
    await shoot(p, n, 'game');
    await p.press('[data-q=army]').catch(() => {}); await p.waitForTimeout(400); const hb2 = await box(p, '#howl-btn'), cl2 = []; for (const s of ['#info', '#commands', '#cmdtab', '#touchbar', '#minimap']) if (hit(hb2, await box(p, s))) cl2.push(s);
    c(on(p, hb2) && !cl2.length, n + ': with the army selected the Howl button stays clear of ' + (cl2.join(',') || 'the info / command panels') + ' (' + hb2 + ')');
    const sp0 = await p.S(() => window.game.world.units.filter(u => u.owner === 'player' && u.type !== 'villager').map(u => u.speed));
    await p.press('#howl-btn'); await p.waitForTimeout(400);
    const st = await p.S(() => ({ uses: window.game.howl.uses, sp: window.game.world.units.filter(u => u.owner === 'player' && u.type !== 'villager').map(u => u.speed), msg: document.getElementById('msg').innerText, txt: document.getElementById('howl-btn').textContent }));
    c(st.uses === 1 && st.sp.length === sp0.length && st.sp.every((s, i) => s > sp0[i]) && /Clan Howl/.test(st.msg) && /1:2\d|1:30/.test(st.txt), n + ': tapping Howl boosts ' + st.sp.length + ' fighters, says so (' + st.msg.slice(0, 50) + '), button shows the cooldown (' + st.txt + ')');
    await shoot(p, n, 'howl');
    await p.S(() => window.game.tick(13)); const back = await p.S(() => window.game.world.units.filter(u => u.owner === 'player' && u.type !== 'villager').map(u => u.speed));
    c(back.every((s, i) => s === sp0[i]), n + ': speeds back to normal after 12 s');
    if (n === '844x390') { await openTitle(p, srv.url); await startSkirmish(p); await p.waitForTimeout(800); c(!(await box(p, '#howl-btn')) && await p.S(() => !window.game.howl), n + ': no Howl in a vs-computer match (lockstep path untouched)'); }
    c(!p.errors.length, n + ': no page errors ' + p.errors.join(' | ')); await p.context().close();
  }
  await closeAll(); srv.close(); console.log(c.fails ? 'HOWL: ' + c.fails + ' FAILED' : 'HOWL: ALL ' + c.lines.length + ' PASSED'); return c.fails ? 1 : 0;
}
