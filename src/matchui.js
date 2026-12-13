// Tutorial objectives panel + post-match stats panel (DOM only; reads the world, never changes it).
// The stats panel sits on the right of the Victory / Defeat screen, clear of the banner, the 'Not scored' line (#msg),
// the shop nudge (bottom centre) and the wallet tip (left). Phone landscape first (844x390, 750x342), then desktop.
import { fmtTime } from './stats.js';
const CSS = `
#tut-panel{position:fixed;left:max(12px,env(safe-area-inset-left));top:84px;width:260px;z-index:5;box-sizing:border-box;padding:8px 10px;background:rgba(40,25,10,.9);border:2px solid #d4a640;color:#f4e2b8;font:13px/1.3 system-ui,sans-serif;text-shadow:0 1px 1px #000}
#tut-panel[hidden],#match-stats[hidden]{display:none}
#tut-panel h3{margin:0 0 4px;font:bold 14px system-ui,sans-serif;color:#ffd86b;display:flex;justify-content:space-between;gap:6px;align-items:center}
#tut-panel h3 button{font:bold 12px sans-serif;min-width:30px;min-height:26px;padding:0 6px;background:#5a3c18;color:#f4e2b8;border:1px solid #a07a3a;border-radius:4px;cursor:pointer}
#tut-panel ul{margin:0;padding:0;list-style:none}#tut-panel li{padding:1px 0}#tut-panel li.done{color:#9f9}#tut-panel li i{font-style:normal;display:inline-block;width:1.2em}
#tut-panel .th{margin-top:5px;padding-top:4px;border-top:1px solid #a07a3a88;color:#ffe2a0;font-size:12px}#tut-panel .tf{margin-top:3px;font-size:11px;opacity:.8}
#tut-panel.min ul,#tut-panel.min .th,#tut-panel.min .tf{display:none}
#match-stats{position:fixed;right:max(16px,env(safe-area-inset-right));top:96px;width:270px;z-index:41;box-sizing:border-box;padding:10px 12px;background:rgba(40,25,10,.95);border:2px solid #d4a640;color:#f4e2b8;font:14px/1.3 system-ui,sans-serif;text-shadow:0 1px 1px #000}
#match-stats h3{margin:0 0 6px;font:bold 16px serif;color:#ffd86b}#match-stats table{width:100%;border-collapse:collapse}#match-stats td{padding:2px 0}#match-stats td:last-child{text-align:right;font-weight:bold;font-variant-numeric:tabular-nums}
#match-stats .res{font-size:12px;opacity:.9;text-align:right}#match-stats .note{font-size:12px;color:#ffe2a0;margin-top:4px}
#match-stats .ms-row{display:flex;gap:8px;margin-top:8px}#match-stats button{flex:1;font:bold 13px system-ui,sans-serif;min-height:34px;padding:4px 8px;background:#5a3a1c;color:#ffe2a0;border:1px solid #d4a640;cursor:pointer}
#match-stats button:focus-visible,#match-stats button.pad-on{outline:3px solid #ffd84a;outline-offset:1px}
body.match-over #touchbar,body.match-over #cmdtab,body.match-over #commands,body.match-over #minimap,body.match-over #info,body.match-over #tut-panel{display:none!important}
@media (max-height:360px){#menu .mode[data-mode=campaign]{gap:3px}}
#tut-panel .tb{font-size:11px;color:#ffd77a;margin:2px 0}
#story-brief{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(10,5,2,.62);padding:10px;box-sizing:border-box}#story-brief[hidden]{display:none}
#story-brief .sb-card{max-width:540px;max-height:calc(100vh - 20px);overflow:auto;background:#2a1708;border:3px solid #c8962e;border-radius:10px;padding:14px 18px;color:#f5e6c8;font-family:sans-serif;box-shadow:0 8px 30px #000a}
#story-brief .sb-k{font-size:12px;color:#e8c070;letter-spacing:.04em}#story-brief h2{margin:4px 0 6px;font-size:22px;color:#ffd77a}#story-brief p{margin:0 0 8px;font-size:14px;line-height:1.4}
#story-brief .sb-o{font-size:13px;background:#1a0e06;border:1px solid #5a3c18;border-radius:6px;padding:6px 8px;margin-bottom:10px}#story-brief .sb-o span{color:#e0a080;font-size:12px}
#story-brief button{display:block;margin-left:auto;font-size:16px;padding:8px 18px;min-height:40px}
#story-brief .sb-art{display:block;width:100%;height:auto;aspect-ratio:16/9;border-radius:6px;border:2px solid #5a3c18;margin-bottom:8px;image-rendering:pixelated;background:#1a0e06}
@media (max-height:520px){#story-brief .sb-card{display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr);gap:10px;align-items:start;max-width:min(780px,calc(100vw - 20px))}#story-brief .sb-art{margin:0}} /* phones: scene beside the text */
@media (max-height:360px){#story-brief .sb-card{grid-template-columns:minmax(0,34%) minmax(0,1fr);padding:6px 10px}#story-brief p{font-size:11.5px;line-height:1.25}#story-brief h2{font-size:15px}}
@media (max-height:520px){#story-brief .sb-card{padding:8px 12px}#story-brief h2{font-size:17px;margin:2px 0 4px}#story-brief p{font-size:12.5px;line-height:1.3;margin-bottom:5px}#story-brief .sb-o{font-size:11.5px;padding:4px 6px;margin-bottom:6px}#story-brief button{font-size:14px;padding:5px 14px;min-height:36px}} /* campaign list with the 3 tutorials fits 750x342 without scrolling */
@media (max-height:520px){
 #tut-panel{top:calc(64px + env(safe-area-inset-top));left:max(8px,env(safe-area-inset-left));width:210px;max-height:calc(100vh - 210px);overflow:auto;font-size:11px;padding:5px 7px}#tut-panel h3{font-size:12px}#tut-panel .th{font-size:11px}#tut-panel .tf{font-size:10px}
 #match-stats{top:calc(58px + env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));width:188px;max-height:calc(100vh - 100px);overflow:auto;font-size:12px;padding:6px 8px}#match-stats h3{font-size:13px;margin-bottom:3px}#match-stats td{padding:0}#match-stats .res,#match-stats .note{font-size:10px}
 body.match-over #shop-nudge{left:calc(50% - 90px)} /* shift the results nudge left so it clears the stats panel on narrow phones */
 #match-stats .ms-row{margin-top:5px;gap:5px}#match-stats button{min-height:32px;font-size:12px;padding:2px 4px}}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function mountMatchUi(doc = document) {
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.appendChild(st);
  const tp = doc.createElement('div'); tp.id = 'tut-panel'; tp.hidden = true; tp.setAttribute('aria-live', 'polite');
  const ms = doc.createElement('div'); ms.id = 'match-stats'; ms.hidden = true; ms.setAttribute('role', 'dialog'); ms.setAttribute('aria-label', 'Match stats');
  doc.body.append(tp, ms);
  let tutKey = '', shownFor = null, btns = [], focus = 0;
  tp.addEventListener('click', e => { if (e.target.closest('[data-tmin]')) { tp.classList.toggle('min'); tutKey = ''; } });
  const api = {
    tut(state) { if (!state || state.status !== 'playing') { tp.hidden = true; return; } tp.hidden = false;
      const objs = state.objectives, k = JSON.stringify(objs.map(o => [o.text, o.done])) + tp.className; if (k === tutKey) return; tutKey = k;
      const n = objs.filter(o => o.done).length, min = tp.classList.contains('min');
      tp.innerHTML = `<h3><span>${state.kind === 'story' ? '📖 Mission' : '🎓 Tutorial'} ${state.m.id}: ${esc(state.m.title)}${min ? ` · ${n}/${objs.length}` : ''}</span><button type="button" data-tmin aria-label="${min ? 'Show' : 'Hide'} objectives">${min ? '▾' : '▴'}</button></h3>`
        + `<ul>${objs.map(o => `<li class="${o.done ? 'done' : ''}"><i>${o.done ? '✓' : '○'}</i>${esc(o.text)}</li>`).join('')}</ul>`
        + (state.starGoals ? `<div class="tb">⭐ Star goals: ${state.starGoals.map(g => esc(g.text)).join(' · ')}</div>` : '') + `<div class="th">💡 ${esc(state.hint())}</div><div class="tf">${esc(state.m.failText)}</div>`; },
    // results: called every HUD refresh; ctx = { summary, over, difficulty, scoredNote, tutorial: { id, won, next } , onMenu, onRetry, onNext }
    results(world, ctx) { const over = !!(world && world.winner && world.banner) && !ctx.lobby;
      doc.body.classList.toggle('match-over', over);
      if (!over) { ms.hidden = true; shownFor = null; return; }
      if (shownFor === world) return; shownFor = world;
      const s = ctx.summary(), g = s.gathered, t = ctx.tutorial;
      const rows = [['⏱ Time', fmtTime(s.time)], ['🐾 Units trained', s.trained], ['💀 Units lost', s.lost], ['⚔ Enemy units defeated', s.kills], ['🏠 Buildings built', s.built], ['🔥 Enemy buildings destroyed', s.razed], ['📦 Resources gathered', g.total]];
      ms.innerHTML = `<h3>📊 Match stats</h3><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`
        + `<div class="res">🍖 ${g.food} · 🪵 ${g.wood} · 🪙 ${g.gold} · 🪨 ${g.stone}</div>`
        + (ctx.note ? `<div class="note">${esc(ctx.note)}</div>` : '')
        + `<div class="ms-row">${t && t.won && t.next ? '<button type="button" data-ms="next">Next ' + (t.kind === 'story' ? 'mission' : 'tutorial') + ' ▸</button>' : ''}${t && !t.won ? '<button type="button" data-ms="retry">Retry</button>' : ''}<button type="button" data-ms="menu">Main menu</button></div>`;
      btns = [...ms.querySelectorAll('button')]; focus = 0;
      for (const b of btns) b.addEventListener('click', () => ({ next: ctx.onNext, retry: ctx.onRetry, menu: ctx.onMenu })[b.dataset.ms]?.());
      ms.hidden = false; },
    // story briefing: intro text over the paused map; Start (or A / Enter) begins the mission
    briefing(m, chap, onStart) { let bx = doc.getElementById('story-brief'); if (!bx) { bx = doc.createElement('div'); bx.id = 'story-brief'; doc.body.append(bx); }
      const art = 'art/story/story-' + m.id + '-';
      bx.innerHTML = '<div class="sb-card" role="dialog" aria-modal="true" aria-labelledby="sb-t"><img class="sb-art" src="' + art + '480x270.webp" srcset="' + art + '480x270.webp 480w, ' + art + '960x540.webp 960w" sizes="(max-height: 520px) 300px, 540px" width="960" height="540" alt="" loading="lazy" decoding="async"><div class="sb-txt"><div class="sb-k">📖 ' + esc(chap.title) + ' · Chapter ' + chap.id + ' · Mission ' + m.id + '</div><h2 id="sb-t">' + esc(m.title) + '</h2><p>' + esc(m.intro) + '</p>'
        + '<div class="sb-o"><b>Goal:</b> ' + esc(m.blurb) + '<br><span>' + esc(m.failText) + '</span></div><button type="button" id="brief-start">Start mission ▸</button></div></div>';
      bx.hidden = false; const go = bx.querySelector('#brief-start'); go.onclick = () => { bx.hidden = true; onStart(); }; go.focus(); },
    briefNav: { visible: () => true, nav() {}, ok() { doc.getElementById('brief-start')?.click(); return true; }, back() { doc.getElementById('brief-start')?.click(); return true; }, show() {} },
    visible: () => !ms.hidden,
    // controller / keyboard: D-pad moves between the buttons, A presses, B = main menu
    nav: { visible: () => !ms.hidden, nav(dir) { if (!btns.length) return; focus = (focus + (dir === 'left' || dir === 'up' ? btns.length - 1 : 1)) % btns.length; btns.forEach((b, i) => b.classList.toggle('pad-on', i === focus)); btns[focus].focus(); },
      ok() { btns[focus]?.click(); return true; }, back() { btns.find(b => b.dataset.ms === 'menu')?.click(); return true; }, show() {} },
    el: { tp, ms } };
  return api;
}
