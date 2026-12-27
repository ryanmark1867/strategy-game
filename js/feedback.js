// Player feedback: a small button that opens a form, and Submit files an anonymous GitHub issue.
// The browser never holds a GitHub token. It posts to a relay (tools/feedback-relay) that holds the
// token and creates the issue; the player needs no GitHub account and nothing identifying is sent.
'use strict';
(function () {
  // The relay's web app URL (a Google Apps Script deployment). If it fails, Submit offers GitHub's own issue form instead.
  const ENDPOINT = 'https://script.google.com/macros/s/AKfycbzF1LgwZba8b2eUd2KDej0DEjkaayFPlyE7s0ptf9BYVrBGz7uRLuy2F73TjpdvlTalxQ/exec';
  const REPO_URL = 'https://github.com/ryanmark1867/strategy-game';
  const GAME_VERSION = '1.2';
  const MAX_TEXT = 4000;
  const TYPES = { bug: 'Report bug', feature: 'Request feature', other: 'Other' };
  const CATS = ['Historical accuracy', 'Game play', 'Map', 'Overall user interface', 'LOVE IT!!', 'Other'];

  const ov = $('#fbOv'), form = $('#fbForm'), text = $('#fbText'), status = $('#fbStatus'), submit = $('#fbSubmit');
  let type = null, sending = false, lastSent = 0;

  // Build the type buttons and category boxes.
  const typeBox = $('#fbTypes');
  for (const [k, label] of Object.entries(TYPES)) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fbType'; b.dataset.type = k; b.textContent = label;
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => pickType(k);
    typeBox.append(b);
  }
  const catBox = $('#fbCats');
  CATS.forEach((c, i) => {
    const l = document.createElement('label'); l.className = 'fbCat';
    l.innerHTML = `<input type="checkbox" value="${c}" id="fbCat${i}"> <span></span>`;
    l.querySelector('span').textContent = c;
    catBox.append(l);
  });
  text.maxLength = MAX_TEXT;

  function pickType(k) {
    type = k;
    for (const b of typeBox.children) { const on = b.dataset.type === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    $('#fbDetails').classList.remove('hidden');
    submit.disabled = false;
    setStatus('');
  }
  function setStatus(msg, kind) { status.textContent = msg; status.className = 'fbStatus' + (kind ? ' ' + kind : ''); }

  function open() {
    type = null; sending = false; form.reset();
    for (const b of typeBox.children) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }
    $('#fbDetails').classList.add('hidden');
    $('#fbFallback').classList.add('hidden');
    submit.disabled = true; submit.textContent = 'Submit';
    $('#fbCancel').textContent = 'Cancel';
    form.classList.remove('hidden'); setStatus('');
    ov.classList.remove('hidden'); document.body.classList.add('fbOpen');
    typeBox.firstChild.focus();
  }
  function close() { if (sending) return; ov.classList.add('hidden'); document.body.classList.remove('fbOpen'); }

  function context() {
    const native = document.body.classList.contains('nativeApp');
    const c = { version: GAME_VERSION, platform: native ? 'Android app' : 'Web browser', screen: `${innerWidth}×${innerHeight}`, touch: matchMedia('(pointer: coarse)').matches };
    if (typeof G !== 'undefined' && G) {
      c.scenario = SCENARIOS[G.scen] ? SCENARIOS[G.scen].title : G.scen;
      c.gameDate = `${MONTHS[G.date.m - 1]} ${G.date.y}`;
      c.players = G.humans.length === 1 ? 'single player as ' + FACTIONS[G.humans[0]].name : `hot-seat, ${G.humans.length} players`;
    }
    return c;
  }
  function payload() {
    const cats = [...catBox.querySelectorAll('input:checked')].map(i => i.value);
    const p = { type, categories: cats, text: text.value.trim().slice(0, MAX_TEXT), website: $('#fbWebsite').value };
    if ($('#fbContext').checked) p.context = context();
    return p;
  }

  // GitHub's own new-issue form, pre-filled. Used when the relay is not set up or fails; needs a GitHub account.
  function fallbackUrl(p) {
    const lines = [`**Type:** ${TYPES[p.type]}`, `**Categories:** ${p.categories.join(', ') || 'none'}`, '', p.text || '(no details)'];
    if (p.context) lines.push('', '**Game details:** ' + Object.entries(p.context).map(([k, v]) => `${k}: ${v}`).join('; '));
    const title = `[${TYPES[p.type]}] ` + (p.text.split('\n')[0].slice(0, 60) || 'Player feedback');
    return `${REPO_URL}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(lines.join('\n').slice(0, 6000))}`;
  }
  function showFallback(p, msg) {
    setStatus(msg, 'err');
    const a = $('#fbFallbackLink'); a.href = fallbackUrl(p);
    $('#fbFallback').classList.remove('hidden');
  }

  async function send() {
    if (!type || sending) return;
    const p = payload();
    if (!ENDPOINT) return showFallback(p, 'Sending feedback directly isn\'t set up yet.');
    if (Date.now() - lastSent < 60000) return setStatus('Thanks! Please wait a minute before sending more feedback.', 'err');
    sending = true; submit.disabled = true; submit.textContent = 'Sending…'; setStatus('');
    try {
      // text/plain keeps this a "simple" request, so no CORS preflight is needed.
      const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p) });
      const res = await r.json().catch(() => ({}));
      if (!r.ok || !res.ok) throw new Error(res.error || 'HTTP ' + r.status);
      lastSent = Date.now(); sending = false;
      form.classList.add('hidden');
      setStatus('Thank you! Your feedback was sent.', 'ok');
      if (res.url) { status.append(' '); const a = document.createElement('a'); a.href = res.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'View it on GitHub'; status.append(a); }
      submit.disabled = true; submit.textContent = 'Sent';
      $('#fbCancel').textContent = 'Close';
    } catch (e) {
      sending = false; submit.disabled = false; submit.textContent = 'Submit';
      showFallback(p, 'Sorry, your feedback couldn\'t be sent. Check your connection and try again.');
    }
  }

  $('#btnFeedback').onclick = open;
  $('#fbCancel').onclick = close;
  submit.onclick = send;
  form.onsubmit = e => { e.preventDefault(); send(); };
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.classList.contains('hidden')) { e.stopImmediatePropagation(); close(); } }, true);
})();
