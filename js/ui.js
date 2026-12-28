// Rendering and input.
'use strict';
const $ = s => document.querySelector(s);
const cv = $('#map'), ctx = cv.getContext('2d');
let dpr = 1, cam = { x: 0, y: 0, k: 0.1 }, kMin = 0.05;
let sel = { hex: -1, ids: new Set() }, reachInfo = null, attackerId = null, buildType = null, hoverHex = -1;
let busy = false, lastHuman = null, dirty = true, flashes = [];
// touchMode: the last input came from a finger, not a mouse. rc() names the attack gesture in messages.
let touchMode = matchMedia('(pointer: coarse)').matches;
addEventListener('touchstart', () => { touchMode = true; }, { capture: true, passive: true });
addEventListener('mousedown', () => { touchMode = false; }, { capture: true, passive: true });
const rc = (cap) => touchMode ? (cap ? 'Tap' : 'tap') : (cap ? 'Right-click' : 'right-click');
const CORN = [0, 1, 2, 3, 4, 5].map(j => [Math.cos((60 * j - 30) * RAD), Math.sin((60 * j - 30) * RAD)]);
const EDGE = [[0, 1], [3, 4], [4, 5], [5, 0], [2, 3], [1, 2]];
const LABELS = [['GERMANY', 10.5, 51.2], ['FRANCE', 2.5, 46.8], ['ITALY', 12.6, 43.0], ['SPAIN', -3.8, 40.0], ['PORTUGAL', -8.0, 39.6],
  ['UNITED KINGDOM', -2.0, 53.0], ['IRELAND', -8.0, 53.3], ['POLAND', 21.5, 52.0], ['SOVIET UNION', 42, 54], ['SWEDEN', 15.5, 61.2],
  ['NORWAY', 8.5, 61.0], ['FINLAND', 26.5, 62.6], ['TURKEY', 34, 39.2], ['ROMANIA', 24.8, 45.8], ['HUNGARY', 19.4, 47.0],
  ['YUGOSLAVIA', 18.8, 44.2], ['GREECE', 22.0, 39.6], ['BULGARIA', 25.3, 42.7], ['LIBYA', 18, 29.5], ['EGYPT', 29, 28.5],
  ['ALGERIA', 3, 32], ['MOROCCO', -6, 32], ['TUNISIA', 9.5, 34], ['SYRIA', 38.5, 35], ['IRAQ', 43.5, 33], ['IRAN', 52, 33],
  ['SAUDI ARABIA', 41, 29], ['DENMARK', 9.3, 56.1], ['NETH.', 5.6, 52.4], ['BELGIUM', 4.6, 50.6], ['SWITZ.', 8.2, 46.8],
  ['SLOVAKIA', 19.5, 48.7], ['ESTONIA', 25.5, 58.8], ['LATVIA', 25.2, 56.8], ['LITHUANIA', 23.8, 55.3], ['ALBANIA', 20.0, 40.8],
  ['Atlantic Ocean', -9.5, 46], ['Mediterranean Sea', 18, 34.5], ['Black Sea', 34, 43.4], ['North Sea', 3.5, 56], ['Baltic Sea', 19, 57.5], ['Caspian Sea', 50.5, 42]];

// ---------- view ----------
function resize() {
  dpr = window.devicePixelRatio || 1; const r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const WW = HEX_W * (COLS + 0.5), WH = HEX_H * ROWS;
  kMin = Math.min(r.width / WW, r.height / WH) * 0.9; dirty = true;
}
function toScreen(x, y) { return [(x - cam.x) * cam.k, (y - cam.y) * cam.k]; }
function toWorld(sx, sy) { return [sx / cam.k + cam.x, sy / cam.k + cam.y]; }
function centerOn(lon, lat, k) { const r = cv.getBoundingClientRect(); const [x, y] = proj(lon, lat); if (k) cam.k = k; cam.x = x - r.width / 2 / cam.k; cam.y = y - r.height / 2 / cam.k; dirty = true; }
function centerHex(h, k) { const r = cv.getBoundingClientRect(); const [x, y] = hexXY(h); if (k) cam.k = k; cam.x = x - r.width / 2 / cam.k; cam.y = y - r.height / 2 / cam.k; dirty = true; }

// ---------- colours ----------
const colCache = new Map();
function mix(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
function hexColor(i) {
  if (!isLand(i)) return '#9cc3e2';
  const c = G ? G.ctrl[i] : natFaction(NAT[i]); const key = c + TER[i];
  if (colCache.has(key)) return colCache.get(key);
  let col = (FACTIONS[c] || FACTIONS.NEU).land;
  if (TER[i] === 'd') col = mix(col, '#efdcae', 0.45);
  if (TER[i] === 'm') col = mix(col, '#9c8a72', 0.22);
  if (TER[i] === 'f') col = mix(col, '#5f8f55', 0.18);
  if (TER[i] === 's') col = mix(col, '#6f9fa0', 0.18);
  colCache.set(key, col); return col;
}

// ---------- drawing ----------
function hexPath(c, x, y, R) { c.beginPath(); for (let j = 0; j < 6; j++) { const px = x + CORN[j][0] * R, py = y + CORN[j][1] * R; j ? c.lineTo(px, py) : c.moveTo(px, py); } c.closePath(); }
function draw() {
  dirty = false; if (!G) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#8fb7d8'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const Wc = cv.width / dpr, Hc = cv.height / dpr, R = HEX_R * cam.k;
  ctx.fillStyle = '#7fa9cd'; ctx.fillRect(0, 0, Wc, Hc);
  const [wx0, wy0] = toWorld(-R * 2, -R * 2), [wx1, wy1] = toWorld(Wc + R * 2, Hc + R * 2);
  const r0 = Math.max(0, Math.floor((wy0 - M.ymin) / HEX_H)), r1 = Math.min(ROWS - 1, Math.ceil((wy1 - M.ymin) / HEX_H));
  const c0 = Math.max(0, Math.floor((wx0 - M.xmin) / HEX_W) - 1), c1 = Math.min(COLS - 1, Math.ceil((wx1 - M.xmin) / HEX_W) + 1);
  const vis = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) vis.push(r * COLS + c);
  const P = i => toScreen(...hexXY(i));
  // fills
  for (const i of vis) { const [x, y] = P(i); hexPath(ctx, x, y, R + 0.4); ctx.fillStyle = hexColor(i); ctx.fill(); }
  if (R > 7) { ctx.strokeStyle = '#00000018'; ctx.lineWidth = 0.6; for (const i of vis) { const [x, y] = P(i); hexPath(ctx, x, y, R); ctx.stroke(); } }
  // terrain glyphs
  if (R > 8) for (const i of vis) {
    const t = TER[i]; if (t === '.' || t === 'c') continue; const [x, y] = P(i); const g = R * 0.22;
    ctx.lineWidth = Math.max(1, R * 0.05);
    if (t === 'm') { ctx.strokeStyle = '#6b5640'; for (const dx of [-0.4, 0.15]) { ctx.beginPath(); ctx.moveTo(x + dx * R - g, y + R * 0.25); ctx.lineTo(x + dx * R, y - R * 0.1); ctx.lineTo(x + dx * R + g, y + R * 0.25); ctx.stroke(); } }
    if (t === 'f') { ctx.fillStyle = '#3f6f3a'; for (const [dx, dy] of [[-0.35, 0.1], [0.0, 0.3], [0.35, 0.1]]) { ctx.beginPath(); ctx.arc(x + dx * R, y + dy * R, g * 0.6, 0, 7); ctx.fill(); } }
    if (t === 's') { ctx.strokeStyle = '#3f7f8f'; for (const dy of [0.05, 0.25]) { ctx.beginPath(); ctx.moveTo(x - R * 0.45, y + dy * R); ctx.lineTo(x + R * 0.45, y + dy * R); ctx.stroke(); } }
    if (t === 'd') { ctx.fillStyle = '#b8955a'; for (const [dx, dy] of [[-0.3, 0.2], [0.1, 0.35], [0.35, 0.1], [-0.05, 0.05]]) ctx.fillRect(x + dx * R, y + dy * R, 1.5, 1.5); }
  }
  // borders: coast, nationality, control
  const edge = (x, y, k) => { const [a, b] = EDGE[k]; ctx.moveTo(x + CORN[a][0] * R, y + CORN[a][1] * R); ctx.lineTo(x + CORN[b][0] * R, y + CORN[b][1] * R); };
  ctx.beginPath(); ctx.strokeStyle = '#2f5f86'; ctx.lineWidth = Math.max(1, R * 0.08);
  for (const i of vis) if (isLand(i)) { const [x, y] = P(i); NB[i].forEach((n, k) => { if (n >= 0 && !isLand(n)) edge(x, y, k); }); }
  ctx.stroke();
  ctx.beginPath(); ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = Math.max(0.8, R * 0.07); ctx.setLineDash([Math.max(2, R * 0.25), Math.max(1.5, R * 0.12)]);
  for (const i of vis) if (isLand(i)) { const [x, y] = P(i); for (const k of [0, 3, 5]) { const n = NB[i][k]; if (n >= 0 && isLand(n) && NAT[n] !== NAT[i] && natFaction(NAT[n]) !== natFaction(NAT[i])) edge(x, y, k); } }
  ctx.stroke(); ctx.setLineDash([]);
  if (G) {
    ctx.beginPath(); ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1.2, R * 0.12);
    for (const i of vis) if (isLand(i)) { const [x, y] = P(i); for (const k of [0, 3, 5]) { const n = NB[i][k]; if (n >= 0 && isLand(n) && G.ctrl[n] !== G.ctrl[i]) edge(x, y, k); } }
    ctx.stroke();
    ctx.beginPath(); ctx.strokeStyle = '#d42020'; ctx.lineWidth = Math.max(1.5, R * 0.14);
    for (const i of vis) if (isLand(i)) { const [x, y] = P(i); for (const k of [0, 3, 5]) { const n = NB[i][k]; if (n >= 0 && isLand(n) && isEnemy(G.ctrl[n], G.ctrl[i])) edge(x, y, k); } }
    ctx.stroke();
  }
  // railways
  if (R > 2.5) {
    // each track gauge has its own colour, so the breaks of gauge at borders are visible
    const line = (w, col, dash, gauge) => {
      ctx.beginPath(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []);
      for (const path of RAIL_PATHS) if (path.gauge === gauge) path.forEach((h, k) => { const [x, y] = P(h); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    };
    ctx.lineJoin = 'round';
    for (const [gauge, col] of Object.entries(GAUGE_COL)) {
      line(Math.max(1.6, R * 0.16), col, null, gauge);
      if (R > 9) line(Math.max(0.8, R * 0.07), '#f3eadf', [R * 0.22, R * 0.22], gauge);
    }
  }
  // forts
  if (R > 6) { ctx.fillStyle = '#222'; for (const i of vis) if (FORT[i]) { const [x, y] = P(i); const s = R * 0.16; for (let k = -1; k <= 1; k++) ctx.fillRect(x + k * s * 1.6 - s / 2, y + R * 0.55, s, s); ctx.fillRect(x - s * 2.1, y + R * 0.55 + s, s * 4.2, s * 0.8); } }
  // highlights
  if (G) {
    if (reachInfo) for (const [h, mode] of reachInfo) { const [x, y] = P(h); hexPath(ctx, x, y, R * 0.92); ctx.fillStyle = REACH_COL[mode] || REACH_COL.land; ctx.fill(); }
    if (buildType && isHuman(curPower())) for (const h of buildHexes(curPower(), buildType)) { const [x, y] = P(h); hexPath(ctx, x, y, R * 0.86); ctx.strokeStyle = '#18a018'; ctx.lineWidth = Math.max(2, R * 0.16); ctx.stroke(); }
    const att = attackerId && G.units.find(u => u.id === attackerId);
    if (att && G.phase === 'combat') {
      { const [x, y] = P(att.h); hexPath(ctx, x, y, R * 0.9); ctx.strokeStyle = '#ff9a00'; ctx.lineWidth = Math.max(2, R * 0.18); ctx.stroke(); }
      for (const n of new Set(targetsOf(att).map(d => d.h))) { const [x, y] = P(n); hexPath(ctx, x, y, R * 0.9); ctx.strokeStyle = '#e01010'; ctx.lineWidth = Math.max(2, R * 0.18); ctx.stroke(); }
    }
    if (sel.hex >= 0) { const [x, y] = P(sel.hex); hexPath(ctx, x, y, R * 0.97); ctx.strokeStyle = '#ffd200'; ctx.lineWidth = Math.max(2, R * 0.13); ctx.stroke(); }
    if (hoverHex >= 0) { const [x, y] = P(hoverHex); hexPath(ctx, x, y, R * 0.97); ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  // cities
  if (R > 3) for (const i of vis) if (CITY[i]) {
    const [x, y] = P(i), c = CITY[i], s = Math.max(2.5, R * 0.2);
    if (c.obj) { ctx.beginPath(); ctx.arc(x, y - R * 0.45, s * 1.6, 0, 7); ctx.strokeStyle = '#d4a017'; ctx.lineWidth = Math.max(1.5, R * 0.09); ctx.stroke(); }
    ctx.beginPath(); if (c.cap) ctx.arc(x, y - R * 0.45, s, 0, 7); else ctx.rect(x - s * 0.8, y - R * 0.45 - s * 0.8, s * 1.6, s * 1.6);
    ctx.fillStyle = c.cap ? '#c01818' : '#fff'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.stroke();
  }
  // units
  const unitHexes = [...byHex.keys()].filter(h => { const [x, y] = P(h); return x > -R * 2 && y > -R * 2 && x < Wc + R * 2 && y < Hc + R * 2; });
  for (const h of unitHexes) drawStack(h, P(h), R);
  // units being built: ghost counters with the months left
  if (G && R >= 5) {
    const per = new Map();
    for (const q of G.queue || []) { const [x, y] = P(q.h); if (x < -R * 2 || y < -R * 2 || x > Wc + R * 2 || y > Hc + R * 2) continue; const k = per.get(q.h) || 0; per.set(q.h, k + 1); drawGhost(q, x, y, R, k); }
  }
  // city names
  if (R > 10) {
    ctx.font = `600 ${Math.min(14, Math.max(10, R * 0.42))}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const i of vis) if (CITY[i]) { const [x, y] = P(i); const ty = y - R * 0.72; ctx.lineWidth = 3; ctx.strokeStyle = '#ffffffd0'; ctx.strokeText(CITY[i].name, x, ty); ctx.fillStyle = '#111'; ctx.fillText(CITY[i].name, x, ty); }
  }
  if (R < 15) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [name, lon, lat] of LABELS) {
      const [x, y] = toScreen(...proj(lon, lat)); const sea = name !== name.toUpperCase();
      ctx.font = `${sea ? 'italic ' : ''}700 ${Math.max(9, Math.min(15, R * 1.1))}px system-ui`;
      ctx.fillStyle = sea ? '#2d5a80b0' : '#00000070'; ctx.fillText(name, x, y);
    }
  }
  // flashes
  const now = performance.now(); flashes = flashes.filter(f => now - f.t0 < 1800);
  for (const f of flashes) { const [x, y] = P(f.hex); const a = 1 - (now - f.t0) / 1800; ctx.globalAlpha = a; ctx.font = '700 15px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; const ty = y - R - (1 - a) * 30; ctx.strokeText(f.text, x, ty); ctx.fillStyle = f.color; ctx.fillText(f.text, x, ty); ctx.globalAlpha = 1; }
  if (flashes.length) dirty = true;
}
function stackOrder(list) { const o = { land: 0, air: 1, sea: 2 }; return list.slice().sort((a, b) => o[dom(a)] - o[dom(b)] || (b.a + b.d) - (a.a + a.d)); }
function drawStack(h, [x, y], R) {
  const list = stackOrder(unitsAt(h)); const s = Math.max(6, R * 1.12); const p = curPower();
  if (R < 5) { const u = list[0]; ctx.fillStyle = FACTIONS[u.o].color; ctx.fillRect(x - R * 0.7, y - R * 0.7, R * 1.4, R * 1.4); ctx.strokeStyle = '#000'; ctx.lineWidth = 0.7; ctx.strokeRect(x - R * 0.7, y - R * 0.7, R * 1.4, R * 1.4); return; }
  // show selected / attacker unit on top
  let top = list[0];
  const pick = list.find(u => u.id === attackerId) || list.find(u => sel.ids.has(u.id)); if (pick) top = pick;
  const rest = list.filter(u => u !== top); const n = Math.min(rest.length, 3), off = Math.max(2, s * 0.08);
  for (let k = n; k >= 1; k--) drawCounter(ctx, rest[k - 1], x + k * off, y + R * 0.08 - k * off, s, { dim: false, flat: true });
  drawCounter(ctx, top, x, y + R * 0.08, s, { dim: controller(top) === p && G.phase === 'move' && (top.mp <= 0 || top.nw), sel: sel.ids.has(top.id) || top.id === attackerId });
  if (list.length > 1) { const bx = x + s / 2 + n * off, by = y - s / 2 - n * off + R * 0.08; ctx.beginPath(); ctx.arc(bx, by, Math.max(6, s * 0.2), 0, 7); ctx.fillStyle = '#111'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.max(9, s * 0.24)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(list.length, bx, by + 0.5); }
}
const GAUGE_COL = { standard: '#3b2f2a', Russian: '#8a1c1c', Iberian: '#1f5f8a', Irish: '#2f6b2f' };
const REACH_COL = { land: 'rgba(255,235,80,.42)', sea: 'rgba(60,220,230,.42)', inv: 'rgba(255,120,30,.45)', air: 'rgba(255,235,80,.42)', strike: 'rgba(255,90,90,.40)', overrun: 'rgba(255,60,60,.50)', rail: 'rgba(190,120,255,.40)' };
function ghostUnit(q) { const s = unitStats(q.t, q.o, G.date.y); return { t: q.t, o: q.o, a: s.a, d: s.d, ma: s.a, md: s.d, m: s.m, oos: false }; }
function drawGhost(q, x, y, R, k) {
  const alone = !unitsAt(q.h).length, s = Math.max(6, alone ? R * 0.9 : R * 0.6);
  const gx = alone ? x + k * s * 0.25 : x - R * 0.86, gy = alone ? y + R * 0.08 - k * s * 0.25 : y - R * 0.35 + k * s * 0.7;
  ctx.save(); ctx.globalAlpha = 0.6; drawCounter(ctx, ghostUnit(q), gx, gy, s, {}); ctx.restore();
  ctx.save(); ctx.setLineDash([3, 2]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; rrect(ctx, gx - s / 2, gy - s / 2, s, s, s * 0.1); ctx.stroke(); ctx.restore();
  const r = Math.max(6, s * 0.26); ctx.beginPath(); ctx.arc(gx + s / 2, gy - s / 2, r, 0, 7); ctx.fillStyle = '#18a018'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.max(9, r * 1.3)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(q.left, gx + s / 2, gy - s / 2 + 0.5);
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawCounter(c, u, x, y, s, o = {}) {
  const f = FACTIONS[u.o]; c.save(); if (o.dim) c.globalAlpha = 0.55;
  rrect(c, x - s / 2, y - s / 2, s, s, s * 0.1); c.fillStyle = f.color; c.fill();
  c.lineWidth = o.sel ? Math.max(2, s * 0.08) : 1; c.strokeStyle = o.sel ? '#ffd200' : '#111'; c.stroke();
  if (o.flat) { c.restore(); return; }
  const lw = Math.max(1, s * 0.045); c.lineWidth = lw; c.strokeStyle = '#fff'; c.fillStyle = '#fff';
  const bw = s * 0.62, bh = s * 0.38, bx = x - bw / 2, by = y - s / 2 + s * 0.1, cx = x, cy = by + bh / 2;
  switch (u.t) {
    case 'inf': c.strokeRect(bx, by, bw, bh); c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + bw, by + bh); c.moveTo(bx + bw, by); c.lineTo(bx, by + bh); c.stroke(); break;
    case 'arm': c.strokeRect(bx, by, bw, bh); c.beginPath(); c.ellipse(cx, cy, bw * 0.33, bh * 0.28, 0, 0, 7); c.stroke(); break;
    case 'art': c.strokeRect(bx, by, bw, bh); c.beginPath(); c.arc(cx, cy, bh * 0.2, 0, 7); c.fill(); break;
    case 'ftr': case 'bmr': {
      const big = u.t === 'bmr'; c.beginPath(); c.moveTo(cx, by); c.lineTo(cx, by + bh); // fuselage
      c.moveTo(cx - bw * (big ? 0.5 : 0.38), cy - bh * 0.05); c.lineTo(cx + bw * (big ? 0.5 : 0.38), cy - bh * 0.05);
      c.moveTo(cx - bw * 0.16, by + bh); c.lineTo(cx + bw * 0.16, by + bh); c.stroke();
      if (big) { c.fillRect(cx - bw * 0.3, cy - bh * 0.18, lw * 1.5, bh * 0.28); c.fillRect(cx + bw * 0.3 - lw * 1.5, cy - bh * 0.18, lw * 1.5, bh * 0.28); }
      break; }
    case 'dd': case 'bb': case 'cv': case 'sub': {
      const L = u.t === 'bb' ? bw : u.t === 'dd' ? bw * 0.75 : bw * 0.9, hy = by + bh * 0.62;
      c.beginPath(); c.moveTo(cx - L / 2, hy); c.lineTo(cx + L / 2, hy); c.lineTo(cx + L / 2 - L * 0.12, by + bh); c.lineTo(cx - L / 2 + L * 0.08, by + bh); c.closePath(); c.fill();
      if (u.t === 'bb') { c.fillRect(cx - L * 0.3, hy - bh * 0.25, L * 0.14, bh * 0.25); c.fillRect(cx + L * 0.16, hy - bh * 0.25, L * 0.14, bh * 0.25); c.fillRect(cx - L * 0.06, hy - bh * 0.45, L * 0.12, bh * 0.45); }
      if (u.t === 'dd') c.fillRect(cx - L * 0.08, hy - bh * 0.3, L * 0.16, bh * 0.3);
      if (u.t === 'cv') { c.fillRect(cx - L / 2, hy - bh * 0.14, L, bh * 0.14); c.fillRect(cx + L * 0.22, hy - bh * 0.42, L * 0.1, bh * 0.3); }
      if (u.t === 'sub') { c.clearRect(0, 0, 0, 0); c.fillRect(cx - L * 0.07, hy - bh * 0.32, L * 0.14, bh * 0.32); }
      break; }
  }
  // values
  const fs = Math.max(7, s * 0.27); c.font = `700 ${fs}px system-ui`; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const parts = [[String(u.a), u.a < u.ma], ['-', false], [String(u.d), u.d < u.md], ['-', false], [String(u.oos ? Math.floor(u.m / 2) : u.m), u.oos]];
  const tw = parts.reduce((w, [t]) => w + c.measureText(t).width, 0); let tx = x - tw / 2; const ty = y + s / 2 - s * 0.1;
  for (const [t, red] of parts) { c.fillStyle = red ? '#ffe14d' : '#fff'; c.lineWidth = Math.max(1.5, fs * 0.18); c.strokeStyle = '#000a'; c.strokeText(t, tx, ty); c.fillText(t, tx, ty); tx += c.measureText(t).width; }
  if (u.oos) { c.fillStyle = '#d01010'; c.fillRect(x + s * 0.12, y - s / 2, s * 0.38, s * 0.2); c.fillStyle = '#fff'; c.font = `700 ${s * 0.14}px system-ui`; c.fillText('OOS', x + s * 0.14, y - s / 2 + s * 0.16); }
  c.restore();
}
function requestDraw() { dirty = true; }
(function loop() { try { if (dirty) draw(); } catch (e) { console.error(e); } requestAnimationFrame(loop); })();

// ---------- helpers ----------
const canAct = () => G && !G.over && !busy && isHuman(curPower()) && $('#handOv').classList.contains('hidden');
const uName = u => `${FACTIONS[u.o].name} ${UNIT_TYPES[u.t].name.toLowerCase()}`;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', ms); }
function flash(h, text, color) { flashes.push({ hex: h, text, color: color || '#fff', t0: performance.now() }); dirty = true; }
function computeReach() {
  reachInfo = null; if (!canAct() || G.phase !== 'move' || !sel.ids.size) return;
  let inter = null;
  for (const id of sel.ids) {
    const u = G.units.find(x => x.id === id); if (!u) continue;
    const r = reach(u).dests; const m = new Map(); for (const [h, e] of r) m.set(h, e.mode);
    if (!inter) inter = m; else for (const h of [...inter.keys()]) if (!m.has(h)) inter.delete(h); else if (m.get(h) !== 'land') inter.set(h, m.get(h));
  }
  // group must also fit the stacking limit together
  if (inter) for (const h of [...inter.keys()]) {
    const sel2 = [...sel.ids].map(id => G.units.find(x => x.id === id)).filter(Boolean);
    for (const d of ['land', 'air']) { const k = sel2.filter(u => dom(u) === d).length; if (k && !stackOK(h, sel2[0].o, d, k)) inter.delete(h); }
  }
  reachInfo = inter;
}

// ---------- panels ----------
function refresh() {
  if (!G) return;
  const p = curPower(), P = G.powers[p];
  if (!G.units.find(u => u.id === attackerId) || G.phase !== 'combat') attackerId = null;
  for (const id of [...sel.ids]) { const u = G.units.find(x => x.id === id); if (!u || u.h !== sel.hex) sel.ids.delete(id); }
  computeReach();
  $('#date').textContent = `${MONTHS[G.date.m - 1]} ${G.date.y}`;
  $('#who').innerHTML = `<span class="sw" style="background:${FACTIONS[p].color}"></span>${FACTIONS[p].name}${P.exile ? ' (Free)' : ''} <span class="muted">${isHuman(p) ? '— human' : '— computer'}</span>`;
  $('#phase').textContent = busy ? 'Computer is moving…' : G.phase === 'move' ? 'Movement phase' : 'Combat phase';
  $('#money').textContent = `Treasury ${P.treasury}`;
  const b = $('#btnPhase'); b.textContent = G.phase === 'move' ? 'End movement ▸ Combat' : 'End turn'; b.disabled = !canAct();
  $('#btnBuild').disabled = !canAct() || G.phase !== 'move'; $('#btnDiplo').disabled = !canAct();
  $('#btnUndo').disabled = !canAct() || !canUndo();
  $('#busy').style.display = busy ? 'block' : 'none'; $('#busy').textContent = `Computer: ${FACTIONS[p].name}…`;
  renderHex(); renderBuild(); renderPowers(); renderLog();
  if (G.over && $('#overOv').dataset.shown !== '1') { $('#overOv').dataset.shown = '1'; $('#overTitle').textContent = `${G.over.winner} victory`; $('#overText').textContent = `${G.over.why} (${MONTHS[G.date.m - 1]} ${G.date.y})`; $('#overOv').classList.remove('hidden'); }
  dirty = true;
}
function unitRow(u) {
  const row = document.createElement('div'); row.className = 'urow' + (sel.ids.has(u.id) ? ' sel' : '') + (u.id === attackerId ? ' att' : '');
  const c = document.createElement('canvas'); c.width = 38 * dpr; c.height = 38 * dpr; c.style.width = c.style.height = '38px';
  const cc = c.getContext('2d'); cc.scale(dpr, dpr); drawCounter(cc, u, 19, 19, 34, {});
  const st = [];
  st.push(`A ${u.a}/${u.ma} · D ${u.d}/${u.md} · M ${u.mp}/${u.m}`);
  const flags = []; if (u.nw) flags.push('new'); if (u.at) flags.push('attacked'); if (u.oos) flags.push('out of supply'); if (!controller(u)) flags.push('independent');
  if (dom(u) === 'air' && controller(u) === curPower() && u.base !== u.h && CITY[u.base]) flags.push(`returns to ${CITY[u.base].name} after combat`);
  const info = document.createElement('div');
  info.innerHTML = `<div class="nm">${uName(u)}</div><div class="st">${st.join(' ')}${flags.length ? ' · ' + flags.join(', ') : ''}</div>`;
  row.append(c, info);
  row.onclick = e => { if (touchMode && G.phase === 'combat') return unitRight(u, e); if (!canAct() || G.phase !== 'move' || controller(u) !== curPower() || u.nw || u.mp <= 0) return; sel.ids.has(u.id) ? sel.ids.delete(u.id) : sel.ids.add(u.id); refresh(); };
  row.oncontextmenu = e => { e.preventDefault(); unitRight(u, e); };
  return row;
}
function renderHex() {
  const body = $('#hexbody'); const h = sel.hex;
  if (h < 0) { body.innerHTML = `<span class="muted">${touchMode ? 'Tap' : 'Click'} a hex to inspect it.</span>`; return; }
  const terr = { '.': 'Sea', c: 'Clear', f: 'Forest', m: 'Mountain', s: 'Swamp', d: 'Desert' }[TER[h]];
  const nat = NAT[h] ? (NAT_NAME[NAT[h]] || FACTIONS[NAT[h]].name) : '';
  const ctl = G.ctrl[h] ? FACTIONS[G.ctrl[h]].name : '';
  const bits = [terr]; if (CITY[h]) bits.push(`<b>${CITY[h].name}</b>${CITY[h].cap ? ' (capital)' : ''}${CITY[h].obj ? ' ★ objective' : ''}, value ${CITY[h].value}`);
  if (FORT[h]) bits.push('fortress'); if (isLand(h)) bits.push(`${nat}${ctl && ctl !== nat ? ` — held by ${ctl}` : ''}`); if (isLand(h) && terrainBonus(h)) bits.push(`defence +${terrainBonus(h)}`);
  body.innerHTML = `<div class="hexfacts">${bits.join(' · ')}</div>`;
  const us = stackOrder(unitsAt(h));
  if (canAct() && G.phase === 'move' && us.some(u => controller(u) === curPower())) {
    const br = document.createElement('div'); br.className = 'btnrow';
    const all = document.createElement('button'); all.textContent = 'Select all movable'; all.onclick = () => { selectHex(h, true); };
    const none = document.createElement('button'); none.textContent = 'Clear selection'; none.onclick = () => { sel.ids.clear(); refresh(); };
    br.append(all, none); body.append(br);
  }
  for (const q of (G.queue || []).filter(q => q.h === h)) body.insertAdjacentHTML('beforeend', `<div class="muted">Being built: ${FACTIONS[q.o].name} ${UNIT_TYPES[q.t].name.toLowerCase()} — ready in ${q.left} month${q.left > 1 ? 's' : ''}.</div>`);
  if (!us.length) body.insertAdjacentHTML('beforeend', '<div class="muted">No units.</div>');
  for (const u of us) body.append(unitRow(u));
  if (canAct() && G.phase === 'combat') body.insertAdjacentHTML('beforeend', `<div class="muted" style="margin-top:4px">${rc(true)} your unit, then ${rc()} an enemy unit (map or list). ${rc(true)} an enemy hex with no attacker chosen to see the Battle royale option.</div>`);
}
function renderBuild() {
  const box = $('#buildbox'); const p = curPower();
  if (!canAct() || G.phase !== 'move') { box.classList.add('hidden'); buildType = null; return; }
  box.classList.remove('hidden'); const L = $('#buildlist'); L.innerHTML = '';
  $('#buildwhere').textContent = buildType ? `— ${touchMode ? 'tap' : 'click'} a green city` : '';
  for (const t of UNIT_ORDER) {
    const row = document.createElement('div'); row.className = 'brow' + (buildType === t ? ' on' : '');
    const s = unitStats(t, p, G.date.y);
    const btn = document.createElement('button'); btn.textContent = `${UNIT_TYPES[t].name} ${s.a}-${s.d}-${s.m} — ${UNIT_TYPES[t].cost}`;
    btn.disabled = !canBuildType(p, t); btn.onclick = () => { buildType = buildType === t ? null : t; refresh(); };
    row.append(btn); L.append(row);
  }
}
function renderPowers() {
  const L = $('#powerlist'); L.innerHTML = '';
  for (const p of POWERS) {
    const P = G.powers[p]; const status = !P.alive ? 'surrendered' : belligerent(p) ? 'at war' : 'neutral';
    const enemies = POWERS.filter(q => q !== p && G.powers[q].alive && atWar(p, q)).map(q => q).join(', ');
    L.insertAdjacentHTML('beforeend', `<div class="prow${p === curPower() ? ' cur' : ''}${P.alive ? '' : ' dead'}"><span class="sw" style="background:${FACTIONS[p].color}"></span>${FACTIONS[p].name}${P.exile ? ' (Free)' : ''} — ${status}${enemies ? ' with ' + enemies : ''} · ${P.treasury} · ${isHuman(p) ? 'human' : 'AI'}</div>`);
  }
}
function renderLog() { $('#log').innerHTML = G.log.slice(0, 150).map(l => `<div class="${l.cls}"><span class="t">${l.t}</span>${l.msg}</div>`).join(''); }

// ---------- actions ----------
function selectHex(h, all) {
  sel.hex = h; sel.ids = new Set();
  if (canAct() && G.phase === 'move') {
    const mv = stackOrder(unitsAt(h)).filter(u => controller(u) === curPower() && !u.nw && u.mp > 0);
    if (all) mv.forEach(u => sel.ids.add(u.id)); else if (mv.length) sel.ids.add(mv[0].id);
  }
  refresh();
}
function leftClick(h, shift) {
  hidePopup();
  if (h < 0) return;
  const p = curPower();
  if (buildType) {
    if (canAct() && buildHexes(p, buildType).includes(h)) { const q = build(p, buildType, h); if (q) flash(h, `${UNIT_TYPES[q.t].name}: ${q.left} month${q.left > 1 ? 's' : ''}`, '#9f9'); if (!canBuildType(p, buildType)) buildType = null; sel.hex = h; sel.ids.clear(); }
    else buildType = null;
    refresh(); return;
  }
  if (canAct() && G.phase === 'move' && sel.ids.size && reachInfo && reachInfo.has(h)) {
    const moved = [];
    for (const id of [...sel.ids]) { const u = G.units.find(x => x.id === id); if (u && moveUnit(u, h)) moved.push(u); }
    sel.hex = h; sel.ids = new Set(moved.filter(u => u.mp > 0).map(u => u.id));
    if (!moved.length) toast('That move is not possible.');
    refresh(); return;
  }
  selectHex(h, shift);
}
function rightClick(h, e) {
  hidePopup(); if (h < 0 || !canAct()) return;
  if (G.phase !== 'combat') { toast('Attacks are made in the Combat phase — press "End movement ▸ Combat" first.'); return; }
  const p = curPower();
  const mine = stackOrder(unitsAt(h)).filter(u => controller(u) === p);
  if (mine.length) {
    const elig = mine.filter(u => targetsOf(u).length);
    sel.hex = h;
    if (!elig.length) { attackerId = null; toast('None of your units here can attack (no adjacent enemy, or already attacked).'); refresh(); return; }
    const i = elig.findIndex(u => u.id === attackerId);
    const next = i >= 0 ? elig[(i + 1) % elig.length] : elig[0];
    attackerId = next.id; toast(`Attacker: ${uName(next)} (${effAtt(next)}). ${rc(true)} an enemy unit in a red hex.`); refresh(); return;
  }
  chooseTarget(h, e);
}
function chooseTarget(h, e) {
  const att = G.units.find(u => u.id === attackerId);
  const roy = predictRoyale(h, curPower());
  const targets = att ? stackOrder(unitsAt(h)).filter(d => canAttack(att, d)) : [];
  if (!targets.length && !roy) { toast(att ? 'That unit cannot be attacked by the selected attacker.' : `${rc(true)} one of your own units first to choose the attacker.`); return; }
  if (targets.length === 1 && !roy && !touchMode) return doAttack(att, targets[0]); // on touch, always confirm in the popup
  showPopup(e.clientX, e.clientY, att, targets, roy, h);
}
const luckTag = r => r.roll ? ` (luck ${r.roll > 0 ? '+' : '−'}${Math.abs(r.roll)})` : '';
function doRoyale(h) {
  hidePopup(); attackerId = null;
  const r = royale(h, curPower()); if (!r) return;
  flash(h, (r.cleared ? 'Hex cleared!' : r.diff > 0 ? `Def −${r.diff}` : r.diff < 0 ? `Att −${-r.diff}` : 'No effect') + luckTag(r), r.diff > 0 ? '#ffd84d' : r.diff < 0 ? '#ff8080' : '#ddd');
  if (r.advanced) sel.hex = h;
  refresh();
}
function unitRight(u, e) {
  if (!canAct()) return;
  if (G.phase !== 'combat') { toast('Attacks are made in the Combat phase.'); return; }
  if (controller(u) === curPower()) { if (targetsOf(u).length) { attackerId = u.id; toast(`Attacker: ${uName(u)}. Now ${rc()} an enemy unit.`); } else toast('That unit has nothing it can attack.'); refresh(); return; }
  const att = G.units.find(x => x.id === attackerId);
  if (att && canAttack(att, u)) { if (touchMode && e) showPopup(e.clientX, e.clientY, att, [u], null, u.h); else doAttack(att, u); } else toast('Choose one of your adjacent units as attacker first.');
}
function doAttack(a, d) {
  hidePopup();
  const r = attack(a, d); if (!r) return;
  const txt = (r.elimD ? 'Destroyed!' : r.elimA ? 'Attacker lost!' : r.diff > 0 ? `Def −${r.diff}` : r.diff < 0 ? `Att −${-r.diff}` : 'No effect') + luckTag(r);
  flash(r.hex, txt, r.diff > 0 ? '#ffd84d' : r.diff < 0 ? '#ff8080' : '#ddd');
  const still = G.units.includes(a); if (!still || a.at) attackerId = null;
  if (r.advanced) sel.hex = a.h;
  refresh();
}
function showPopup(x, y, att, targets, roy, h) {
  const pp = $('#popup'); pp.innerHTML = att && targets.length ? `<div class="ph">Attack with ${uName(att)}:</div>` : '';
  for (const d of targets) {
    const r = predict(att, d); const it = document.createElement('div'); it.className = 'pi';
    const c = document.createElement('canvas'); c.width = 30 * dpr; c.height = 30 * dpr; c.style.width = c.style.height = '30px'; const cc = c.getContext('2d'); cc.scale(dpr, dpr); drawCounter(cc, d, 15, 15, 27, {});
    it.append(c); it.insertAdjacentHTML('beforeend', `<span>${uName(d)} — def ${r.D}: <b>${r.text}</b></span>`);
    it.onclick = () => doAttack(att, d); pp.append(it);
  }
  if (roy) {
    pp.insertAdjacentHTML('beforeend', `<div class="ph">Battle royale — every unit that can reach this hex:</div>`);
    const it = document.createElement('div'); it.className = 'pi roy';
    it.innerHTML = `<span>${roy.atts.length} units, attack <b>${roy.A}</b> vs ${roy.defs.length} defender${roy.defs.length > 1 ? 's' : ''}, defence <b>${roy.D}</b>: <b>${roy.text}</b></span>`;
    it.onclick = () => doRoyale(h); pp.append(it);
  }
  pp.classList.remove('hidden'); pp.style.left = Math.max(4, Math.min(x, innerWidth - pp.offsetWidth - 4)) + 'px'; pp.style.top = Math.max(4, Math.min(y, innerHeight - pp.offsetHeight - 4)) + 'px';
}
function hidePopup() { $('#popup').classList.add('hidden'); }
function updateTip(h, mx, my) {
  const tip = $('#tip'); let text = '';
  const att = G && G.units.find(u => u.id === attackerId);
  if (att && h >= 0 && G.phase === 'combat') { const ts = unitsAt(h).filter(d => canAttack(att, d)); if (ts.length) text = ts.map(d => `${uName(d)}: ${predict(att, d).A} vs ${predict(att, d).D} → ${predict(att, d).text}`).join('<br>'); }
  if (!text && h >= 0 && G && G.phase === 'combat' && canAct() && unitsAt(h).some(d => isEnemy(d.o, curPower()))) { const r = predictRoyale(h, curPower()); if (r) text = `Battle royale possible: ${r.A} vs ${r.D} (${rc()})`; }
  if (!text && h >= 0 && reachInfo && reachInfo.has(h)) text = { land: 'Move here', sea: 'Sea transport here (ends movement)', inv: 'Amphibious invasion here', air: 'Fly to this airfield', strike: 'Fly here to attack next to the enemy (returns to base after combat)', rail: 'Move by rail (ends movement)', overrun: 'Overrun: enemy aircraft and ships here must flee or are destroyed (ends movement)' }[reachInfo.get(h)] || 'Move here';
  if (!text && h >= 0 && G && (G.queue || []).some(q => q.h === h)) text = (G.queue || []).filter(q => q.h === h).map(q => `${FACTIONS[q.o].name} ${UNIT_TYPES[q.t].name.toLowerCase()} ready in ${q.left} month${q.left > 1 ? 's' : ''}`).join('<br>');
  if (!text && h >= 0 && CITY[h]) text = `${CITY[h].name}${G ? ' — ' + FACTIONS[G.ctrl[h]].name : ''}`;
  if (text) { tip.innerHTML = text; tip.style.display = 'block'; tip.style.left = (mx + 14) + 'px'; tip.style.top = (my + 10) + 'px'; } else tip.style.display = 'none';
}

// ---------- input ----------
let drag = null;
cv.addEventListener('mousedown', e => { if (e.button === 0) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; });
window.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; if (drag.moved) { cam.x = drag.cx - dx / cam.k; cam.y = drag.cy - dy / cam.k; dirty = true; } return; }
  if (e.target !== cv) return;
  const h = hexAtXY(...toWorld(mx, my)); if (h !== hoverHex) { hoverHex = h; dirty = true; } updateTip(h, mx, my);
});
window.addEventListener('mouseup', e => {
  if (!drag) return; const d = drag; drag = null;
  if (!d.moved && e.target === cv) { const r = cv.getBoundingClientRect(); leftClick(hexAtXY(...toWorld(e.clientX - r.left, e.clientY - r.top)), e.shiftKey); }
});
cv.addEventListener('contextmenu', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); rightClick(hexAtXY(...toWorld(e.clientX - r.left, e.clientY - r.top)), e); });
const K_MAX = 1.6;
function zoomBy(f, mx, my) {
  const r = cv.getBoundingClientRect(); if (mx == null) { mx = r.width / 2; my = r.height / 2; }
  const [wx, wy] = toWorld(mx, my); cam.k = Math.min(K_MAX, Math.max(kMin, cam.k * f));
  cam.x = wx - mx / cam.k; cam.y = wy - my / cam.k; dirty = true;
}
cv.addEventListener('wheel', e => {
  e.preventDefault(); const r = cv.getBoundingClientRect();
  // Normalise: pixel deltas (~100/notch), line deltas (~3/notch, e.g. Firefox) and page deltas all give ~1.25x per notch.
  let dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  dy = Math.max(-300, Math.min(300, dy));
  zoomBy(Math.exp(-dy * 0.0022), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
$('#zoomIn').onclick = () => zoomBy(1.3);
$('#zoomOut').onclick = () => zoomBy(1 / 1.3);
$('#zoomFit').onclick = () => { centerOn(16, 47, kMin * 1.05); };
cv.addEventListener('mouseleave', () => { hoverHex = -1; $('#tip').style.display = 'none'; dirty = true; });

// ---------- touch (phones and tablets) ----------
// (touchMode and rc() are defined near the top so messages can use them)
// One finger: tap = select / move (in the Combat phase: choose attacker, then target), drag = pan,
// double tap = select the whole stack, long press = show the info a mouse would show on hover.
// Two fingers: pinch to zoom and drag to pan. Mouse input above is unchanged.
const touchXY = (t) => { const r = cv.getBoundingClientRect(); return [t.clientX - r.left, t.clientY - r.top]; };
let tg = null, lastTap = { t: 0, h: -1 }, tipTimer = 0;
function showTouchTip(h, x, y) {
  hoverHex = h; dirty = true; updateTip(h, x, y);
  clearTimeout(tipTimer); tipTimer = setTimeout(() => { $('#tip').style.display = 'none'; hoverHex = -1; dirty = true; }, 3000);
}
function touchTap(h, x, y) {
  const r = cv.getBoundingClientRect(), ev = { clientX: r.left + x, clientY: r.top + y };
  if (G && G.phase === 'combat' && canAct() && h >= 0) {
    const p = curPower();
    const mine = unitsAt(h).filter(u => controller(u) === p && targetsOf(u).length);
    const enemy = unitsAt(h).some(d => isEnemy(d.o, p));
    if (mine.length) return rightClick(h, ev);                                  // choose (or cycle) the attacker
    if (enemy && (attackerId || predictRoyale(h, p))) { hidePopup(); return chooseTarget(h, ev); } // pick a target
  }
  const now = performance.now();
  const dbl = now - lastTap.t < 350 && lastTap.h === h; lastTap = { t: now, h };
  leftClick(h, dbl);
  if (h >= 0 && G) showTouchTip(h, x, y);
}
cv.addEventListener('touchstart', e => {
  e.preventDefault();
  const ts = [...e.touches];
  if (ts.length === 1) {
    const [x, y] = touchXY(ts[0]);
    tg = { mode: 'one', x0: x, y0: y, cx: cam.x, cy: cam.y, moved: false };
    tg.hold = setTimeout(() => { if (tg && !tg.moved) { tg.held = true; showTouchTip(hexAtXY(...toWorld(x, y)), x, y); if (navigator.vibrate) navigator.vibrate(15); } }, 500);
  } else if (ts.length === 2) {
    if (tg) clearTimeout(tg.hold);
    const [a, b] = [touchXY(ts[0]), touchXY(ts[1])], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    tg = { mode: 'two', d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k0: cam.k, w: toWorld(mx, my), moved: true };
  }
}, { passive: false });
cv.addEventListener('touchmove', e => {
  e.preventDefault(); if (!tg) return;
  const ts = [...e.touches];
  if (tg.mode === 'one' && ts.length === 1) {
    const [x, y] = touchXY(ts[0]), dx = x - tg.x0, dy = y - tg.y0;
    if (!tg.moved && Math.hypot(dx, dy) > 10) { tg.moved = true; clearTimeout(tg.hold); }
    if (tg.moved) { cam.x = tg.cx - dx / cam.k; cam.y = tg.cy - dy / cam.k; dirty = true; }
  } else if (tg.mode === 'two' && ts.length === 2) {
    const [a, b] = [touchXY(ts[0]), touchXY(ts[1])], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    cam.k = Math.min(K_MAX, Math.max(kMin, tg.k0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / tg.d0));
    cam.x = tg.w[0] - mx / cam.k; cam.y = tg.w[1] - my / cam.k; dirty = true;   // keep the pinched point under the fingers
  }
}, { passive: false });
cv.addEventListener('touchend', e => {
  e.preventDefault(); if (!tg) return;
  clearTimeout(tg.hold);
  if (e.touches.length) { if (tg.mode === 'two') tg = null; return; }      // lifting one finger of a pinch ends it
  const g = tg; tg = null;
  if (g.mode === 'one' && !g.moved && !g.held) touchTap(hexAtXY(...toWorld(g.x0, g.y0)), g.x0, g.y0);
}, { passive: false });
cv.addEventListener('touchcancel', () => { if (tg) clearTimeout(tg.hold); tg = null; });
// the canvas changes size when the phone rotates or the bottom panel opens or closes
if (window.ResizeObserver) new ResizeObserver(() => resize()).observe(cv);
$('#sideToggle').onclick = () => { document.body.classList.toggle('sideClosed'); $('#sideToggle').textContent = document.body.classList.contains('sideClosed') ? '▴ Show panel' : '▾ Hide panel'; };
window.addEventListener('keydown', e => { if (!$('#fbOv').classList.contains('hidden')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; } if (!e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { if (e.key === '+' || e.key === '=') { zoomBy(1.3); return; } if (e.key === '-' || e.key === '_') { zoomBy(1 / 1.3); return; } if (e.key === '0') { centerOn(16, 47, kMin * 1.05); return; } }
  if (e.key === 'Escape') { buildType = null; attackerId = null; sel.ids.clear(); hidePopup(); refresh(); } });
window.addEventListener('resize', () => { resize(); });
document.addEventListener('click', e => { if (!$('#popup').contains(e.target)) hidePopup(); }, true);

// ---------- buttons ----------
$('#btnPhase').onclick = () => { if (!canAct()) return; buildType = null; attackerId = null; sel.ids.clear(); nextPhase(); refresh(); };
function doUndo() { if (!canAct() || !undo()) return; sel.ids.clear(); attackerId = null; buildType = null; toast('Last move undone.'); refresh(); }
$('#btnUndo').onclick = doUndo;
$('#btnBuild').onclick = () => { $('#buildbox').scrollIntoView({ behavior: 'smooth' }); };
$('#btnHelp').onclick = $('#btnRulesStart').onclick = () => $('#helpOv').classList.remove('hidden');
$('#btnHelpClose').onclick = () => $('#helpOv').classList.add('hidden');
$('#btnSave').onclick = () => { if (!G) return; try { saveGame(); toast('Game saved in this browser.'); } catch (err) { toast('Could not save: ' + err.message); } };
$('#btnMenu').onclick = () => { if (!G || G.over || confirm('Abandon this game and start a new one?')) showStart(); };
$('#btnHand').onclick = () => { $('#handOv').classList.add('hidden'); const c = capitalHex(curPower()); refresh(); };
$('#btnOverMap').onclick = () => $('#overOv').classList.add('hidden');
$('#btnOverNew').onclick = () => { $('#overOv').classList.add('hidden'); showStart(); };
$('#btnDiplo').onclick = () => { renderDiplo(); $('#diploOv').classList.remove('hidden'); };
$('#btnDiploClose').onclick = () => $('#diploOv').classList.add('hidden');
function renderDiplo() {
  const p = curPower(), B = $('#diploBody'); B.innerHTML = `<p class="muted">You are ${FACTIONS[p].name}. Declaring war lets your units enter that country.</p>`;
  for (const f of [...POWERS, ...MINORS]) {
    if (f === p || !factionAlive(f)) continue;
    const l = leader(f);
    const st = atWar(p, l) ? '<b style="color:#b00">at war</b>' : allied(p, f) ? '<b style="color:#070">allied</b>' : l !== f ? `ally of ${FACTIONS[l].name}` : 'neutral';
    const row = document.createElement('div'); row.className = 'drow';
    row.innerHTML = `<span class="sw" style="background:${FACTIONS[f].color}"></span><span class="nm">${FACTIONS[f].name}</span><span class="stt">${st}</span>`;
    if (canDeclare(p, f) && canAct()) { const b = document.createElement('button'); b.textContent = 'Declare war'; b.onclick = () => { if (confirm(`Declare war on ${FACTIONS[f].name}?`)) { declareWar(p, f); renderDiplo(); refresh(); } }; row.append(b); }
    B.append(row);
  }
}

// ---------- turn hooks ----------
HUMAN_HOOK = p => {
  busy = false; buildType = null; attackerId = null; sel = { hex: -1, ids: new Set() };
  if (G.humans.length > 1 && lastHuman !== p) {
    $('#handTitle').textContent = `${FACTIONS[p].name} — ${MONTHS[G.date.m - 1]} ${G.date.y}`;
    $('#handText').textContent = `Pass the screen to the ${FACTIONS[p].name} player.`; $('#handOv').classList.remove('hidden');
  }
  lastHuman = p; refresh();
};
AI_HOOK = p => {
  busy = true; refresh();
  setTimeout(async () => {
    try { await AI.takeTurn(p); } catch (err) { console.error(err); log('Computer error: ' + err.message); }
    busy = false;
    if (!G.over) endPowerTurn(); else refresh();
  }, 40);
};
listeners.push(refresh);

// ---------- start screen ----------
let pickScen = '1939-09', pickCountry = 'GER';
function showStart() {
  $('#startOv').classList.remove('hidden');
  const SL = $('#scenList'); SL.innerHTML = '';
  for (const [k, sc] of Object.entries(SCENARIOS)) {
    const d = document.createElement('div'); d.className = 'scen' + (k === pickScen ? ' on' : '');
    d.innerHTML = `<b>${sc.title}</b><span>${sc.blurb}</span>`; d.onclick = () => { pickScen = k; showStart(); }; SL.append(d);
  }
  const CP = $('#countryPick'); CP.innerHTML = '';
  for (const p of POWERS) {
    const d = document.createElement('div'); d.className = 'pick' + (p === pickCountry ? ' on' : '');
    d.innerHTML = `<span class="sw" style="background:${FACTIONS[p].color}"></span>${FACTIONS[p].name}`; d.onclick = () => { pickCountry = p; showStart(); }; CP.append(d);
  }
  const HG = $('#hotGrid'); if (!HG.children.length) for (const p of POWERS) HG.insertAdjacentHTML('beforeend', `<div class="hotrow"><span class="sw" style="background:${FACTIONS[p].color}"></span><span>${FACTIONS[p].name}</span><select data-p="${p}"><option value="h">Human</option><option value="c">Computer</option></select></div>`);
  $('#btnLoad').disabled = !localStorage.getItem('ww2hex-save');
  if (!showStart.done) { $('#optDiff').value = localStorage.getItem('ww2hex-difficulty') || 'easy'; showStart.done = true; }
}
document.querySelectorAll('input[name=mode]').forEach(r => r.onchange = () => { const hot = $('input[name=mode]:checked').value === 'hot'; $('#singleOpts').classList.toggle('hidden', hot); $('#hotOpts').classList.toggle('hidden', !hot); });
$('#btnStart').onclick = () => {
  const hot = $('input[name=mode]:checked').value === 'hot';
  const humans = hot ? [...document.querySelectorAll('#hotGrid select')].filter(s => s.value === 'h').map(s => s.dataset.p) : [pickCountry];
  $('#startOv').classList.add('hidden'); $('#overOv').dataset.shown = '0'; lastHuman = null; colCache.clear();
  const focus = humans[0] || 'GER';
  const ch = capitalHex(focus); centerHex(ch >= 0 ? ch : capitalHex('UK'), 0.4);
  localStorage.setItem('ww2hex-difficulty', $('#optDiff').value);
  newGame(pickScen, humans, { luck: $('#optLuck').checked, difficulty: $('#optDiff').value });
};
$('#btnLoad').onclick = () => {
  if (!loadGame()) return toast('No saved game.');
  $('#startOv').classList.add('hidden'); $('#overOv').dataset.shown = G.over ? '1' : '0'; lastHuman = null;
  centerHex(capitalHex(G.humans[0] || 'GER') >= 0 ? capitalHex(G.humans[0] || 'GER') : capitalHex('UK'), 0.4);
  const p = curPower(); if (isHuman(p)) { busy = false; refresh(); } else AI_HOOK(p);
};
// make the way in obvious: Start game pulses until the first game, Enter starts, and a click
// outside the dialog shakes the button and highlights the hint
if (!localStorage.getItem('ww2hex-started')) document.body.classList.add('firstVisit');
const markStarted = () => { localStorage.setItem('ww2hex-started', '1'); document.body.classList.remove('firstVisit'); };
$('#btnStart').addEventListener('click', markStarted); $('#btnLoad').addEventListener('click', markStarted);
function nudgeStart() {
  const b = $('#btnStart'), h = $('.startHint');
  b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
  h.classList.add('flash'); clearTimeout(nudgeStart.t); nudgeStart.t = setTimeout(() => h.classList.remove('flash'), 1500);
}
$('#btnStart').addEventListener('animationend', e => { if (e.animationName === 'startNudge') e.target.classList.remove('nudge'); });
$('#startOv').addEventListener('click', e => { if (e.target === e.currentTarget) nudgeStart(); });
window.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || $('#startOv').classList.contains('hidden') || !$('#helpOv').classList.contains('hidden') || !$('#fbOv').classList.contains('hidden')) return;
  if (/BUTTON|SELECT|INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'radio') return;
  e.preventDefault(); $('#btnStart').click();
});
resize(); centerOn(16, 47, kMin * 1.05); showStart();
