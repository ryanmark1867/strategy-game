// Anonymous usage counting with GoatCounter (no cookies, no personal data).
// Only the public site reports; local copies (file://, localhost) never do.
// Open the site once with ?me to switch counting off in that browser, ?me=off to switch it back on.
'use strict';
(function () {
  const SITE_HOST = 'ryanmark1867.github.io';
  const ENDPOINT = 'https://ryanmark1867.goatcounter.com/count';
  const OFF_KEY = 'ww2hex-notrack';

  const q = new URLSearchParams(location.search);
  if (q.has('me')) {
    if (q.get('me') === 'off') { localStorage.removeItem(OFF_KEY); toast('Usage counting is back on in this browser.', 4000); }
    else { localStorage.setItem(OFF_KEY, '1'); toast('Usage counting is off in this browser. Your visits and play time will not be counted.', 5000); }
    q.delete('me'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  const enabled = location.hostname === SITE_HOST && localStorage.getItem(OFF_KEY) !== '1';
  if (!enabled) return;

  const s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = ENDPOINT;
  document.head.append(s);

  const pending = [];
  function track(path, title) {
    const ev = { path, title: title || path, event: true };
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count(ev); else pending.push(ev);
  }
  const flush = setInterval(() => {
    if (!(window.goatcounter && window.goatcounter.count)) return;
    clearInterval(flush); pending.splice(0).forEach(ev => window.goatcounter.count(ev));
  }, 1000);

  const scenLabel = () => G && SCENARIOS[G.scen] ? SCENARIOS[G.scen].title : (G ? G.scen : '');
  const players = () => !G ? '' : G.humans.length === 1 ? 'single player as ' + FACTIONS[G.humans[0]].name : 'hot-seat, ' + G.humans.length + ' humans';

  // Games started and loaded.
  const wrap = (id, fn) => { const b = $(id), orig = b.onclick; b.onclick = e => { const r = orig.call(b, e); if (G) fn(); return r; }; };
  let overSent = false;
  wrap('#btnStart', () => { overSent = !!G.over; track('game-start', `Game started: ${scenLabel()}, ${players()}`); });
  wrap('#btnLoad', () => { overSent = !!G.over; track('game-load', `Saved game loaded: ${scenLabel()}`); });

  // Human turns completed (the button reads "End turn" in the combat phase).
  const phaseBtn = $('#btnPhase'), origPhase = phaseBtn.onclick;
  phaseBtn.onclick = e => {
    const endingTurn = G && G.phase === 'combat' && canAct();
    const r = origPhase.call(phaseBtn, e);
    if (endingTurn) track('turn-end', `Turn ended: ${scenLabel()}`);
    return r;
  };

  // Active play time: one event per minute while a game is open, the tab is visible
  // and the player has used the mouse or keyboard in the last two minutes.
  let lastInput = 0;
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true });
  setInterval(() => {
    if (G && !G.over && !document.hidden && Date.now() - lastInput < 120000) track('play-minute', 'Minute of active play');
    if (G && G.over && !overSent) { overSent = true; track('game-over', `Game over: ${G.over.winner} victory (${scenLabel()})`); }
  }, 60000);
})();
