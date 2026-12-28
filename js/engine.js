// Rules engine: map geometry, game state, diplomacy, movement, supply, combat, production, turn sequence.
'use strict';
const M = window.MAPDATA;
const COLS = M.cols, ROWS = M.rows, NH = COLS * ROWS, HEX_R = M.S, HEX_W = Math.sqrt(3) * M.S, HEX_H = 1.5 * M.S;
const RAD = Math.PI / 180, EARTH = 6371;

// ---------- geometry ----------
function proj(lon, lat) {
  const l = (lon - M.lon0) * RAD, p = lat * RAD, p0 = M.lat0 * RAD;
  const k = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l)));
  return [EARTH * k * Math.cos(p) * Math.sin(l), -EARTH * k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l))];
}
function unproj(x, y) {
  y = -y; const rho = Math.hypot(x, y); if (rho < 1e-9) return [M.lon0, M.lat0];
  const c = 2 * Math.asin(rho / (2 * EARTH)), p0 = M.lat0 * RAD;
  const lat = Math.asin(Math.cos(c) * Math.sin(p0) + y * Math.sin(c) * Math.cos(p0) / rho);
  const lon = M.lon0 * RAD + Math.atan2(x * Math.sin(c), rho * Math.cos(p0) * Math.cos(c) - y * Math.sin(p0) * Math.sin(c));
  return [lon / RAD, lat / RAD];
}
function hexXY(i) { const r = (i / COLS) | 0, c = i % COLS; return [M.xmin + HEX_W * (c + 0.5 * (r & 1)), M.ymin + HEX_H * r]; }
function hexAtXY(x, y) {
  const r0 = Math.round((y - M.ymin) / HEX_H); let best = -1, bd = 1e18;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    if (r < 0 || r >= ROWS) continue;
    const c0 = Math.round((x - M.xmin) / HEX_W - 0.5 * (r & 1));
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || c >= COLS) continue;
      const [hx, hy] = hexXY(r * COLS + c), d = (hx - x) ** 2 + (hy - y) ** 2;
      if (d < bd) { bd = d; best = r * COLS + c; }
    }
  }
  return bd <= HEX_R * HEX_R * 1.1 ? best : -1;
}
function hexAtLL(lon, lat) { const [x, y] = proj(lon, lat); return hexAtXY(x, y); }
const NAT = new Array(NH), TER = new Array(NH), NB = new Array(NH), LL = new Array(NH), COASTAL = new Array(NH);
// neighbour order: E, W, NW, NE, SW, SE
for (let i = 0; i < NH; i++) {
  TER[i] = M.terrain[i]; NAT[i] = M.codes[M.chars.indexOf(M.nat[i])] || '';
  const r = (i / COLS) | 0, c = i % COLS, odd = r & 1;
  const d = odd ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  NB[i] = d.map(([dc, dr]) => { const cc = c + dc, rr = r + dr; return cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS ? rr * COLS + cc : -1; });
  const [x, y] = hexXY(i); LL[i] = unproj(x, y);
}
const isLand = h => TER[h] !== '.';
for (let i = 0; i < NH; i++) COASTAL[i] = isLand(i) && NB[i].some(n => n >= 0 && !isLand(n));
function cube(h) { const r = (h / COLS) | 0, c = h % COLS; const x = c - (r - (r & 1)) / 2; return [x, r, -x - r]; }
function hexDist(a, b) { const A = cube(a), B = cube(b); return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2])); }
function pip(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const natFaction = n => NAT_FACTION[n] || n;

// ---------- cities and forts ----------
const CITY = new Array(NH).fill(null); const CITY_BY_NAME = {};
for (const [name, lon, lat, nat, value, flags] of [...CITIES.filter(c => c[5].includes('F')), ...CITIES.filter(c => !c[5].includes('F'))]) {
  let h = hexAtLL(lon, lat);
  if (h < 0) continue;
  if (!flags.includes('F')) {
    if (!isLand(h) || CITY[h] || NAT[h] !== nat) { // nearest free land hex, preferring the city's own country
      const cand = [h, ...NB[h], ...NB[h].flatMap(n => n >= 0 ? NB[n] : [])].filter(n => n >= 0 && isLand(n) && !CITY[n]);
      cand.sort((a, b) => (NAT[b] === nat) - (NAT[a] === nat) || hexDist(h, a) - hexDist(h, b));
      if (!cand.length) continue; if (isLand(h) && !CITY[h] && NAT[h] !== nat && NAT[cand[0]] !== nat) cand.unshift(h); h = cand[0];
    }
  } else { if (CITY[h]) continue; TER[h] = TER[h] === '.' ? 'c' : TER[h]; NAT[h] = nat; }
  CITY[h] = { name, nat, value, cap: flags.includes('C'), obj: flags.includes('O'), fort: flags.includes('X'), hex: h };
  CITY_BY_NAME[name] = CITY[h];
}
for (let i = 0; i < NH; i++) COASTAL[i] = isLand(i) && NB[i].some(n => n >= 0 && !isLand(n));
const FORT = new Array(NH).fill(false);
for (let i = 0; i < NH; i++) {
  if (CITY[i] && CITY[i].fort) FORT[i] = true;
  for (const [code, poly] of FORT_ZONES) if (NAT[i] === code && pip(LL[i], poly)) FORT[i] = true;
}
const CITY_HEXES = []; for (let i = 0; i < NH; i++) if (CITY[i]) CITY_HEXES.push(i);
// ---------- railways: each line is traced hex by hex inside the countries it joins ----------
// Lines join only cities of the same gauge, so the standard, Russian, Iberian and Irish networks never touch.
const RAIL_EDGE = new Set(), RAIL_HEX = new Set(), RAIL_PATHS = [], RAIL_HEX_GAUGE = new Map(), RAIL_SKIPPED = [];
const edgeKey = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const cityGauge = c => RAIL_GAUGE_CITY[c.name] || RAIL_GAUGE[c.nat] || 'standard';
for (const [na, nb, via] of RAILS) {
  const A = CITY_BY_NAME[na], B = CITY_BY_NAME[nb]; if (!A || !B) { RAIL_SKIPPED.push(`${na}–${nb}: unknown city`); continue; }
  const gauge = cityGauge(A);
  if (cityGauge(B) !== gauge) { RAIL_SKIPPED.push(`${na}–${nb}: break of gauge`); continue; }
  const nats = new Set([A.nat, B.nat, ...(via || [])]);
  const inside = h => nats.has(NAT[h]) || h === B.hex;
  const dist = new Map([[A.hex, 0]]), prev = new Map(), pq = [[0, A.hex]];
  while (pq.length) {
    let bi = 0; for (let i = 1; i < pq.length; i++) if (pq[i][0] < pq[bi][0]) bi = i;
    const [c, h] = pq.splice(bi, 1)[0]; if (h === B.hex) break; if (c > dist.get(h)) continue;
    for (const n of NB[h]) {
      if (n < 0 || !isLand(n) || !inside(n)) continue;
      if (RAIL_HEX_GAUGE.has(n) && RAIL_HEX_GAUGE.get(n) !== gauge) continue; // never share a hex with another gauge
      const nc = c + ({ c: 1, d: 1, f: 1.3, s: 2, m: 2.5 }[TER[n]]) + 0.02 * hexDist(n, B.hex);
      if (nc < (dist.has(n) ? dist.get(n) : 1e9)) { dist.set(n, nc); prev.set(n, h); pq.push([nc, n]); }
    }
  }
  if (!dist.has(B.hex)) { RAIL_SKIPPED.push(`${na}–${nb}: no land route`); continue; }
  const path = [B.hex]; while (path[path.length - 1] !== A.hex) path.push(prev.get(path[path.length - 1]));
  path.gauge = gauge; RAIL_PATHS.push(path);
  for (let i = 0; i < path.length; i++) { RAIL_HEX.add(path[i]); RAIL_HEX_GAUGE.set(path[i], gauge); if (i) RAIL_EDGE.add(edgeKey(path[i - 1], path[i])); }
}
if (RAIL_SKIPPED.length && typeof console !== 'undefined') console.warn('Rail lines not built:', RAIL_SKIPPED.join('; '));
const capitalHex = f => { const n = CAPITAL_OF[f]; return n && CITY_BY_NAME[n] ? CITY_BY_NAME[n].hex : -1; };

// ---------- state ----------
let G = null; let byHex = new Map();
const listeners = [];
function changed() { for (const f of listeners) f(); }
function log(msg, cls) { G.log.unshift({ t: `${MONTHS[G.date.m - 1].slice(0, 3)} ${G.date.y}`, msg, cls: cls || '' }); if (G.log.length > 300) G.log.length = 300; }
function reindex() { byHex = new Map(); for (const u of G.units) { if (!byHex.has(u.h)) byHex.set(u.h, []); byHex.get(u.h).push(u); } }
const unitsAt = h => byHex.get(h) || [];
const dom = u => UNIT_TYPES[u.t].dom;
const curPower = () => POWERS[G.idx];
const isPower = f => POWERS.includes(f);

// ---------- diplomacy ----------
const warKey = (a, b) => [a, b].sort().join('|');
const atWar = (a, b) => !!G.war[warKey(a, b)];
function setWar(a, b) { G.war[warKey(a, b)] = true; }
function factionAlive(f) { if (isPower(f)) return G.powers[f].alive; return !!(G.minors[f] && G.minors[f].alive); }
function leader(f) {
  if (isPower(f)) return f;
  const m = G.minors[f]; if (m && m.ally && G.powers[m.ally].alive) return m.ally;
  return f;
}
const camp = p => AXIS.includes(p) ? 'AX' : 'AL';
function belligerent(p) { return isPower(p) && POWERS.some(q => q !== p && camp(q) !== camp(p) && G.powers[q].alive && atWar(p, q)); }
function isEnemy(f1, f2) { if (!f1 || !f2) return false; const a = leader(f1), b = leader(f2); return a !== b && atWar(a, b); }
function allied(f1, f2) {
  if (!f1 || !f2) return false; const a = leader(f1), b = leader(f2); if (a === b) return true;
  if (isPower(a) && isPower(b)) return camp(a) === camp(b) && belligerent(a) && belligerent(b) && !atWar(a, b);
  return false;
}
function normalizeWars() {
  for (let pass = 0; pass < 3; pass++) {
    for (const a of POWERS) for (const b of POWERS)
      if (a < b && camp(a) !== camp(b) && G.powers[a].alive && G.powers[b].alive && belligerent(a) && belligerent(b)) setWar(a, b);
    for (const m of MINORS) {
      const mi = G.minors[m]; if (!mi || !mi.alive || leader(m) !== m) continue;
      const enemies = POWERS.filter(p => G.powers[p].alive && atWar(m, p));
      if (!enemies.length) continue;
      for (const p of enemies) for (const q of POWERS) if (q !== p && allied(p, q)) setWar(m, q);
      const enemies2 = POWERS.filter(p => G.powers[p].alive && atWar(m, p));
      const g = ['UK', 'FRA', 'USSR', 'USA', 'GER', 'ITA'].find(q => G.powers[q].alive && !atWar(m, q) && enemies2.every(e => atWar(q, e)));
      if (g) { mi.ally = g; log(`${FACTIONS[m].name} joins ${FACTIONS[g].name} as an ally; its forces are now controlled by ${FACTIONS[g].name}.`, 'dip'); }
    }
  }
}
function canDeclare(p, t) {
  if (!G.powers[p].alive || p === t || !FACTIONS[t] || !factionAlive(t)) return false;
  if (leader(t) !== t) return false; // declare on the major that controls it instead
  if (atWar(p, t) || allied(p, t)) return false;
  if (p === 'USA' && (G.date.y < 1941 || (G.date.y === 1941 && G.date.m < 12)) && isPower(t)) return false;
  if (isPower(t) && camp(t) === camp(p)) return false;
  return true;
}
function declareWar(p, t, why) {
  if (!canDeclare(p, t) && why !== 'history') return false;
  if (atWar(p, t)) return false;
  setWar(p, t);
  log(`${FACTIONS[p].name} declares war on ${FACTIONS[t].name}${why === 'history' ? ' (historical event)' : ''}.`, 'dip');
  if (!isPower(t)) for (const q of POWERS) if (q !== p && allied(p, q)) setWar(t, q);
  normalizeWars();
  return true;
}

// ---------- units ----------
function mkUnit(t, f, h) {
  const s = unitStats(t, f, G.date.y);
  return { id: G.nextId++, t, o: f, a: s.a, d: s.d, ma: s.a, md: s.d, m: s.m, mp: s.m, h, at: false, nw: false, moved: false, oos: false, base: h, sortie: false };
}
const LIMIT = { land: 3, air: 3, sea: 99 };
function stackCount(h, f, d) { return unitsAt(h).filter(u => dom(u) === d && (u.o === f || allied(u.o, f))).length; }
const stackOK = (h, f, d, extra = 1) => stackCount(h, f, d) + extra <= LIMIT[d];
const enemyAt = (h, f) => unitsAt(h).some(u => isEnemy(u.o, f));
// a land hex held only by enemy aircraft and/or ships: ground troops can overrun it
const overrunnable = (h, f) => isLand(h) && enemyAt(h, f) && !unitsAt(h).some(u => isEnemy(u.o, f) && dom(u) === 'land');
function inZOC(h, f) { return NB[h].some(n => n >= 0 && isLand(n) && unitsAt(n).some(u => dom(u) === 'land' && isEnemy(u.o, f))); }
function friendlyCtrl(h, f) { const c = G.ctrl[h]; return !!c && (c === f || allied(c, f)); }
function ctrlPassable(h, f) { const c = G.ctrl[h]; if (!c) return true; return c === f || allied(c, f) || isEnemy(c, f); }
const LAND_COST = { c: 1, d: 1, f: 2, s: 3, m: 3 };
const isPort = h => !!CITY[h] && COASTAL[h];
function controller(u) { const l = leader(u.o); return isPower(l) ? l : null; }
// an amphibious landing needs friendly surface warships within 2 hexes that outnumber the enemy's
// there, or (with at least one warship present) a friendly fighter within 4 hexes as air cover
// landing on the home country of an enemy great power (Sea Lion) needs command of the surrounding
// seas: more friendly than enemy surface warships within 6 hexes, with no substitute for air cover
const enemyHome = (h, f) => { const home = natFaction(NAT[h]); return POWERS.includes(home) && isEnemy(home, f) && G.powers[home].alive; };
function navalSupport(h, f) {
  const near = (u, r) => hexDist(u.h, h) <= r, mine = u => u.o === f || allied(u.o, f);
  const count = r => { const war = G.units.filter(u => dom(u) === 'sea' && u.t !== 'sub' && near(u, r)); return [war.filter(mine).length, war.filter(u => isEnemy(u.o, f)).length]; };
  const [F, E] = count(2);
  if (!F) return false;
  if (enemyHome(h, f)) { const [F6, E6] = count(6); return F6 > E6; }
  return F > E || G.units.some(u => u.t === 'ftr' && mine(u) && near(u, 4));
}
function seaMovesAllowed(p) { return Math.max(1, G.units.filter(u => controller(u) === p && dom(u) === 'sea' && u.t !== 'sub').length); }

// reachable destinations: { dests: Map(hex -> {cost, mode}), prev: Map }
function reach(u) {
  const dests = new Map(), prev = new Map(), f = u.o, d = dom(u);
  if (u.mp <= 0 || u.nw) return { dests, prev };
  const dist = new Map([[u.h, 0]]); const pq = [[0, u.h]];
  const pop = () => { let bi = 0; for (let i = 1; i < pq.length; i++) if (pq[i][0] < pq[bi][0]) bi = i; return pq.splice(bi, 1)[0]; };
  while (pq.length) {
    const [c, h] = pop(); if (c > dist.get(h)) continue;
    if (d === 'land' && h !== u.h && (inZOC(h, f) || enemyAt(h, f))) continue; // ZOC and overrun both end movement
    if (d === 'sea' && h !== u.h && isLand(h) && !isPort(h)) continue;
    for (const n of NB[h]) {
      if (n < 0) continue; let cost = 1;
      if (d === 'land') { if (!isLand(n) || (enemyAt(n, f) && !overrunnable(n, f)) || !ctrlPassable(n, f)) continue; cost = LAND_COST[TER[n]]; }
      else if (d === 'sea') { if (enemyAt(n, f)) continue; if (isLand(n) && !(isPort(n) && friendlyCtrl(n, f))) continue; }
      else { if (isLand(n) && !ctrlPassable(n, f)) continue; }
      const nc = c + cost; if (nc > u.mp) continue;
      if (nc < (dist.has(n) ? dist.get(n) : 1e9)) { dist.set(n, nc); prev.set(n, h); pq.push([nc, n]); }
    }
  }
  for (const [h, c] of dist) {
    if (h === u.h) continue;
    if (d === 'land' && stackOK(h, f, 'land')) dests.set(h, { cost: c, mode: enemyAt(h, f) ? 'overrun' : 'land' });
    if (d === 'air' && !enemyAt(h, f) && stackOK(h, f, 'air')) {
      if (CITY[h] && friendlyCtrl(h, f)) dests.set(h, { cost: c, mode: 'air' }); // another airfield
      else if (NB[h].some(n => n >= 0 && enemyAt(n, f))) dests.set(h, { cost: c, mode: 'strike' }); // sortie next to the enemy
    }
    if (d === 'sea') dests.set(h, { cost: c, mode: 'sea' });
  }
  // rail: a ground unit starting in a city may move up to twice its allowance along rail lines
  if (d === 'land' && !u.moved && CITY[u.h] && RAIL_HEX.has(u.h)) {
    const rd = new Map([[u.h, 0]]), q = [u.h], lim = 2 * u.mp;
    while (q.length) {
      const h = q.shift(), c = rd.get(h);
      if (h !== u.h && inZOC(h, f)) continue;
      for (const n of NB[h]) {
        if (n < 0 || rd.has(n) || !RAIL_EDGE.has(edgeKey(h, n)) || c + 1 > lim) continue;
        if (!friendlyCtrl(n, f) || enemyAt(n, f)) continue;
        rd.set(n, c + 1); q.push(n);
      }
    }
    for (const [h, c] of rd) if (h !== u.h && stackOK(h, f, 'land')) { const ex = dests.get(h); if (!ex || ex.cost > u.mp) dests.set(h, { cost: u.mp, mode: 'rail', rail: c }); else if (ex) ex.rail = c; }
  }
  // sea transport / amphibious invasion
  const p = controller(u);
  if (d === 'land' && p && !u.moved && isPort(u.h) && friendlyCtrl(u.h, f) && G.seaMoves < seaMovesAllowed(p)) {
    const seen = new Map(); let frontier = NB[u.h].filter(n => n >= 0 && !isLand(n) && !enemyAt(n, f));
    frontier.forEach(n => seen.set(n, 1));
    for (let step = 1; step <= 12 && frontier.length; step++) {
      const next = [];
      for (const s of frontier) for (const n of NB[s]) {
        if (n < 0) continue;
        if (!isLand(n)) { if (!seen.has(n) && !enemyAt(n, f)) { seen.set(n, step + 1); next.push(n); } continue; }
        if (n === u.h || dests.has(n) || enemyAt(n, f)) continue;
        if (friendlyCtrl(n, f)) { if (stackOK(n, f, 'land') && (!enemyHome(n, f) || navalSupport(n, f))) dests.set(n, { cost: u.mp, mode: 'sea' }); }
        else if (isEnemy(G.ctrl[n], f) && navalSupport(n, f)) dests.set(n, { cost: u.mp, mode: 'inv' });
      }
      frontier = next;
    }
  }
  return { dests, prev };
}
function capture(h, u) {
  const c = G.ctrl[h]; if (!c || !isEnemy(c, u.o)) return;
  const captor = leader(u.o); let nc = captor;
  const nf = natFaction(NAT[h]);
  if (nf !== captor && FACTIONS[nf] && factionAlive(nf) && allied(nf, captor)) nc = nf;
  G.ctrl[h] = nc;
  if (CITY[h]) log(`${FACTIONS[captor].name} captures ${CITY[h].name}.`, 'cap');
}
function moveUnit(u, dest) {
  const r = reach(u); const e = r.dests.get(dest); if (!e) return false;
  pushUndo();
  if (e.mode === 'rail') { u.h = dest; u.moved = true; u.mp = 0; reindex(); checkSurrenders(); return true; }
  if (e.mode === 'land' || e.mode === 'overrun') { let h = dest; while (h !== u.h && h !== undefined) { capture(h, u); h = r.prev.get(h); } }
  u.h = dest; u.moved = true;
  if (e.mode === 'sea' && dom(u) === 'land' || e.mode === 'inv') {
    u.mp = 0; G.seaMoves++; capture(dest, u);
    if (e.mode === 'inv') { u.landed = true; log(`${FACTIONS[u.o].name} ${UNIT_TYPES[u.t].name.toLowerCase()} makes an amphibious landing.`, 'cmb'); }
  } else u.mp -= e.cost;
  reindex();
  if (e.mode === 'overrun') { u.mp = 0; overrun(dest, u); }
  if (dom(u) === 'land' && inZOC(dest, u.o)) u.mp = 0;
  checkSurrenders();
  return true;
}

// ---------- combat ----------
function terrainBonus(h) {
  if (!isLand(h)) return 0;
  let b = { c: 0, d: 0, f: 1, s: 1, m: 2 }[TER[h]];
  if (CITY[h]) b = Math.max(b, 1);
  if (FORT[h]) b = Math.max(b, 3);
  return b;
}
// out of supply, or landed from the sea this turn: half attack
const effAtt = a => a.oos || a.landed ? Math.max(1, Math.floor(a.a / 2)) : a.a;
// attack strength against a particular defender, with the doubling rules
function attStr(a, d) {
  let v = effAtt(a);
  if (a.t === 'art' && hexDist(a.h, d.h) === 2) v *= 2; // artillery bombardment from one hex away
  if (a.t === 'bmr' && bomberDoubles(a, d.h)) v *= 2;
  return v;
}
// bombers attack at double strength only against units in the open (clear or desert terrain, or ships
// at sea) with no enemy fighters in the hex: cities, fortresses and rough terrain give cover
function bomberDoubles(a, h) {
  if (unitsAt(h).some(x => x.t === 'ftr' && isEnemy(x.o, a.o))) return false;
  return !isLand(h) || (!CITY[h] && !FORT[h] && (TER[h] === 'c' || TER[h] === 'd'));
}
function effDef(d) { let v = d.d; if (dom(d) === 'land' && isLand(d.h)) v += terrainBonus(d.h); return v; }
function canAttack(a, d) {
  if (!a || !d || a.at || a.nw || a.a <= 0 || !G.units.includes(d)) return false;
  if (!isEnemy(a.o, d.o)) return false;
  const dist = hexDist(a.h, d.h), da = dom(a), dd = dom(d);
  if (dist !== 1 && !(a.t === 'art' && dist === 2)) return false;
  if (da === 'land') return isLand(a.h) && isLand(d.h) && dd === 'land'; // aircraft and ships on their own are overrun by moving in
  if (da === 'sea') {
    if (dd === 'sea') return true;
    return a.t === 'bb' && dd === 'land' && COASTAL[d.h]; // battleships bombard shore hexes
  }
  if (a.t === 'ftr') return dd === 'air';
  // bombers: ground units, ships, and fighters sitting on their airfields
  return dd === 'land' || dd === 'sea' || (d.t === 'ftr' && !d.sortie && !!CITY[d.h]);
}
function targetsOf(a) {
  const out = [], seen = new Set([a.h]); let ring = [a.h];
  for (let k = 1; k <= (a.t === 'art' ? 2 : 1); k++) {
    const next = []; for (const h of ring) for (const n of NB[h]) if (n >= 0 && !seen.has(n)) { seen.add(n); next.push(n); }
    for (const h of next) for (const d of unitsAt(h)) if (canAttack(a, d)) out.push(d);
    ring = next;
  }
  return out;
}
function outcomeText(diff, attA, defD) {
  if (diff < 0) return attA + diff <= 0 ? 'attacker eliminated' : `attacker's attack −${-diff}`;
  if (diff > 0) return defD - diff <= 0 ? 'defender eliminated' : `defender's defence −${diff}`;
  return 'no effect';
}
// optional rule "luck in combat": a die roll shifts each result by -2 to +2 (1: -2, 2: -1, 3-4: 0, 5: +1, 6: +2)
const LUCK_ROLL = [-2, -1, 0, 0, 1, 2];
const luckOn = () => !!(G.opts && G.opts.luck);
const rollLuck = () => luckOn() ? LUCK_ROLL[Math.floor(Math.random() * 6)] : 0;
const luckNote = () => luckOn() ? ' (luck may shift it by up to 2)' : '';
const rollText = r => luckOn() ? `, luck ${r > 0 ? '+' : ''}${r}` : '';
function predict(a, d) {
  const A = attStr(a, d), D = effDef(d, a), diff = A - D;
  return { A, D, diff, text: outcomeText(diff, a.a, d.d) + luckNote() };
}
function removeUnit(u) { G.units = G.units.filter(x => x !== u); }
function attack(a, d) {
  if (!canAttack(a, d)) return null;
  clearUndo();
  const p0 = predict(a, d), roll = rollLuck(), r = { ...p0, roll, diff: p0.diff + roll }; a.at = true;
  const an = `${FACTIONS[a.o].name} ${UNIT_TYPES[a.t].name}`, dn = `${FACTIONS[d.o].name} ${UNIT_TYPES[d.t].name}`;
  let elimA = false, elimD = false;
  if (r.diff < 0) { a.a += r.diff; if (a.a <= 0) { elimA = true; removeUnit(a); } }
  else if (r.diff > 0) { d.d -= r.diff; if (d.d <= 0) { elimD = true; removeUnit(d); } }
  reindex();
  log(`${an} (${r.A}) attacks ${dn} (${r.D})${rollText(roll)}: ${r.diff > 0 ? '+' : ''}${r.diff} → ${elimA ? 'attacker eliminated' : elimD ? 'defender eliminated' : r.diff < 0 ? `attacker's attack reduced to ${a.a}` : r.diff > 0 ? `defender's defence reduced to ${d.d}` : 'no effect'}.`, 'cmb');
  let advanced = false;
  if (elimD && !elimA && dom(a) === 'land' && hexDist(a.h, d.h) === 1 && isLand(d.h) && !unitsAt(d.h).some(u => isEnemy(u.o, a.o)) && stackOK(d.h, a.o, 'land') && ctrlPassable(d.h, a.o)) {
    a.h = d.h; capture(d.h, a); reindex(); advanced = true;
  } else if (elimD && !unitsAt(d.h).some(u => isEnemy(u.o, a.o)) && isLand(d.h) && dom(a) === 'land' && hexDist(a.h, d.h) === 1) capture(d.h, a);
  checkSurrenders();
  return { ...r, elimA, elimD, advanced, hex: d.h };
}

// ---------- battle royale: every eligible unit attacks one hex together ----------
function royaleAttackers(h, p) {
  const out = [];
  for (const a of G.units) {
    if (controller(a) !== p || a.at || a.nw || hexDist(a.h, h) > 2) continue;
    if (unitsAt(h).some(d => canAttack(a, d))) out.push(a);
  }
  return out;
}
function royaleDefenders(h, f) { return unitsAt(h).filter(d => isEnemy(d.o, f)); }
const royaleText = (diff, sumA, sumD) => diff < 0 ? (sumA + diff <= 0 ? 'all attackers eliminated' : `attackers lose ${-diff} attack`) : diff > 0 ? (sumD - diff <= 0 ? 'all defenders eliminated' : `defenders lose ${diff} defence`) : 'no effect';
function predictRoyale(h, p, only) {
  const atts = only || royaleAttackers(h, p); const defs = atts.length ? royaleDefenders(h, atts[0].o) : [];
  if (atts.length < 2 || !defs.length) return null;
  const target = d => defs.find(x => canAttack(d, x)) || defs[0];
  const A = atts.reduce((s, a) => s + attStr(a, target(a)), 0);
  const D = defs.reduce((s, d) => s + d.d, 0) + (defs.some(d => dom(d) === 'land') ? terrainBonus(h) : 0);
  const diff = A - D;
  const sumA = atts.reduce((s, a) => s + a.a, 0), sumD = defs.reduce((s, d) => s + d.d, 0);
  const text = royaleText(diff, sumA, sumD) + luckNote();
  return { atts, defs, A, D, diff, text, sumA, sumD };
}
// losses are taken weakest unit first: it loses points until eliminated, then the next one
function applyLosses(list, n, key) {
  const dead = [];
  for (const u of list.slice().sort((a, b) => a[key] - b[key])) { if (n <= 0) break; const k = Math.min(n, u[key]); u[key] -= k; n -= k; if (u[key] <= 0) dead.push(u); }
  for (const u of dead) removeUnit(u);
  return dead;
}
function royale(h, p, only) {
  const r0 = predictRoyale(h, p, only); if (!r0) return null;
  const roll = rollLuck(), r = { ...r0, roll, diff: r0.diff + roll }; r.text = royaleText(r.diff, r.sumA, r.sumD);
  clearUndo();
  for (const a of r.atts) a.at = true;
  let dead = [];
  if (r.diff < 0) dead = applyLosses(r.atts, -r.diff, 'a');
  else if (r.diff > 0) dead = applyLosses(r.defs, r.diff, 'd');
  reindex();
  const cleared = !royaleDefenders(h, r.atts[0].o).length;
  log(`Battle royale at ${CITY[h] ? CITY[h].name : 'hex ' + h}: ${r.atts.length} units (${r.A}) against ${r.defs.length} (${r.D})${rollText(roll)}: ${r.diff > 0 ? '+' : ''}${r.diff} → ${dead.length ? `${dead.length} ${r.diff < 0 ? 'attacking' : 'defending'} unit${dead.length > 1 ? 's' : ''} eliminated` : r.text}.`, 'cmb');
  let advanced = 0;
  if (cleared && isLand(h)) {
    for (const a of r.atts.filter(a => G.units.includes(a) && dom(a) === 'land' && hexDist(a.h, h) === 1).sort((x, y) => y.a - x.a)) {
      if (!stackOK(h, a.o, 'land') || !ctrlPassable(h, a.o)) break;
      a.h = h; reindex(); advanced++;
    }
    const any = r.atts.find(a => G.units.includes(a) && dom(a) === 'land' && hexDist(a.h, h) <= 1);
    if (any) capture(h, any);
  }
  checkSurrenders();
  return { ...r, dead, cleared, advanced, hex: h };
}

// ---------- air units return to base after their sortie ----------
function startCombat() {
  for (const u of G.units) if (dom(u) === 'air' && controller(u) === curPower()) u.sortie = NB[u.h].some(n => n >= 0 && enemyAt(n, u.o));
}
function airfieldOK(h, u) { return h >= 0 && CITY[h] && friendlyCtrl(h, u.o) && !enemyAt(h, u.o) && stackOK(h, u.o, 'air'); }
// nearest usable friendly airfield within the unit's range, or undefined
function nearestAirfield(u, exclude = -1) {
  const alt = CITY_HEXES.filter(h => h !== exclude && airfieldOK(h, u)).sort((a, b) => hexDist(a, u.h) - hexDist(b, u.h))[0];
  return alt !== undefined && hexDist(alt, u.h) <= u.m ? alt : undefined;
}
// enemy ground troops enter a hex held only by aircraft and/or ships: they escape or are destroyed
function overrun(h, by) {
  const place = CITY[h] ? CITY[h].name : 'hex ' + h;
  for (const v of unitsAt(h).filter(x => isEnemy(x.o, by.o))) {
    const nm = `${FACTIONS[v.o].name} ${UNIT_TYPES[v.t].name.toLowerCase()}`;
    let to;
    if (dom(v) === 'air') to = nearestAirfield(v, h);
    else if (dom(v) === 'sea') to = NB[h].find(n => n >= 0 && !isLand(n) && !enemyAt(n, v.o));
    if (to !== undefined) { v.h = to; if (dom(v) === 'air') { v.base = to; v.sortie = false; } reindex(); log(`${nm} escapes from ${place} ${dom(v) === 'air' ? 'to ' + CITY[to].name : 'to sea'} as enemy troops overrun it.`, 'cmb'); }
    else { removeUnit(v); reindex(); log(`${nm} is destroyed as enemy troops overrun ${place}.`, 'cmb'); }
  }
  capture(h, by);
}
function returnAir(p) {
  for (const u of G.units.slice()) {
    if (dom(u) !== 'air' || controller(u) !== p) continue;
    const home = CITY[u.h] && friendlyCtrl(u.h, u.o) && !enemyAt(u.h, u.o);
    if (!u.sortie && home) { u.sortie = false; continue; }
    u.sortie = false;
    if (u.base === u.h && home) continue;
    if (airfieldOK(u.base, u)) { u.h = u.base; reindex(); continue; }
    const alt = nearestAirfield(u);
    if (alt !== undefined) { u.h = alt; reindex(); log(`${FACTIONS[u.o].name} ${UNIT_TYPES[u.t].name.toLowerCase()} cannot reach its airfield and diverts to ${CITY[alt].name}.`, 'cmb'); }
    else { removeUnit(u); reindex(); log(`${FACTIONS[u.o].name} ${UNIT_TYPES[u.t].name.toLowerCase()} has no airfield to return to and is lost.`, 'cmb'); }
  }
}

// ---------- undo (movement phase only; cleared by combat, builds and phase changes) ----------
let UNDO = [];
function pushUndo() { if (G.phase === 'move' && isHuman(curPower())) { UNDO.push(JSON.stringify(G)); if (UNDO.length > 60) UNDO.shift(); } }
function clearUndo() { UNDO = []; }
function canUndo() { return UNDO.length > 0 && G.phase === 'move' && !G.over; }
function undo() { if (!canUndo()) return false; G = JSON.parse(UNDO.pop()); reindex(); return true; }

// ---------- supply ----------
function supplyMap(p) {
  const S = new Set(), q = [];
  for (const h of CITY_HEXES) {
    if (!friendlyCtrl(h, p) || enemyAt(h, p)) continue;
    const nf = natFaction(CITY[h].nat);
    const enemyNavy = NB[h].some(n => n >= 0 && unitsAt(n).some(u => dom(u) === 'sea' && isEnemy(u.o, p)));
    if (allied(nf, p) || nf === p || (COASTAL[h] && !enemyNavy)) { S.add(h); q.push(h); }
  }
  // supply runs any distance along railways, but at most SUPPLY_RANGE hexes away from a source or a
  // railway it can use (inland desert hexes count double; the coast road does not): cheapest-path search with costs 0 (rail), 1 or 2
  const cost = new Map([...S].map(h => [h, 0]));
  const buckets = [q.slice()];
  for (let c = 0; c < buckets.length; c++) {
    for (const h of buckets[c] || []) {
      if (cost.get(h) !== c) continue;
      if (inZOC(h, p) && !unitsAt(h).some(u => dom(u) === 'land' && allied(u.o, p))) continue;
      for (const n of NB[h]) {
        if (n < 0 || !isLand(n) || !friendlyCtrl(n, p) || enemyAt(n, p)) continue;
        const nc = c + (RAIL_EDGE.has(edgeKey(h, n)) ? 0 : TER[n] === 'd' && !COASTAL[n] ? 2 : 1);
        if (nc > SUPPLY_RANGE || (cost.has(n) && cost.get(n) <= nc)) continue;
        cost.set(n, nc); S.add(n); (buckets[nc] = buckets[nc] || []).push(n);
      }
    }
  }
  return S;
}
const SUPPLY_RANGE = 6;
const adjEnemy = u => NB[u.h].some(n => n >= 0 && enemyAt(n, u.o));

// ---------- production ----------
const BASE_INCOME = { GER: 8, ITA: 1, UK: 6, FRA: 1, USSR: 5, USA: 10 };
const PEACE_SAVINGS = 2;
const atPeace = p => !belligerent(p) && !MINORS.some(m => G.minors[m].alive && atWar(m, p));
// economic balance levers (tuned with computer-vs-computer games: node tools/sim.js): share of a conquered city's value its holder
// receives, US income at war, and the Soviet multiplier while its industry relocates east (to end 1942)
const ECON = { conquered: 1, usaWar: 24, ussrEarly: 0.85 };
// difficulty: computer powers on the other side from the human players get less (Easy) or more (Hard) income
const DIFFICULTY = { easy: { name: 'Easy', mult: 0.75 }, normal: { name: 'Normal', mult: 1 }, hard: { name: 'Hard', mult: 1.25 } };
const sideOf = p => AXIS.includes(p) ? 'Axis' : 'Allies';
function handicap(p) {
  const lvl = DIFFICULTY[(G.opts && G.opts.difficulty) || 'normal'] || DIFFICULTY.normal;
  if (!G.humans.length || isHuman(p)) return 1;
  const sides = new Set(G.humans.map(sideOf));
  return sides.size === 1 && !sides.has(sideOf(p)) ? lvl.mult : 1;
}
function income(p) {
  let v = BASE_INCOME[p], conq = 0;
  if (p === 'USA' && belligerent('USA')) v = ECON.usaWar;
  if (G.powers[p].exile) v += 4;
  const peace = atPeace(p);
  for (const h of CITY_HEXES) {
    const c = G.ctrl[h]; if (!c || leader(c) !== p || enemyAt(h, p)) continue;
    const nf = natFaction(CITY[h].nat);
    if (nf === p || allied(nf, p)) v += CITY[h].value; else conq += CITY[h].value;
  }
  v += Math.floor(conq * ECON.conquered);
  if (p === 'USSR' && !peace && G.date.y < 1943) v = Math.round(v * ECON.ussrEarly);
  v = Math.round(v * handicap(p));
  return peace ? Math.floor(v / 2) : v;
}
function buildHexes(p, t) {
  const d = UNIT_TYPES[t].dom, out = [];
  for (const h of CITY_HEXES) {
    const c = G.ctrl[h]; let ok;
    if (p === 'USA') ok = belligerent('USA') && (c === 'USA' || c === 'UK') && COASTAL[h] && NAT[h] === 'UK';
    else if (G.powers[p].exile) ok = c === p || (belligerent(p) && c === 'UK' && NAT[h] === 'UK' && COASTAL[h]);
    else ok = c === p && natFaction(CITY[h].nat) === p;
    if (!ok || enemyAt(h, p)) continue;
    if (d === 'sea' && !COASTAL[h]) continue;
    if (d !== 'sea' && !stackOK(h, p, d, 1 + queuedAt(h, d))) continue;
    if (startedAt(h, p) >= cityBuildLimit(h, p)) continue;
    out.push(h);
  }
  if (p === 'USA' && d === 'sea') for (let r = 0; r < ROWS; r++) { const h = r * COLS; if (!isLand(h) && LL[h][1] > 40 && LL[h][1] < 57) out.push(h); }
  return out;
}
// each city may start CITY_BUILDS new units a turn (a capital CAPITAL_BUILDS), so production is spread out
const CITY_BUILDS = 1, CAPITAL_BUILDS = 2;
const cityBuildLimit = (h, p) => h === capitalHex(p) ? CAPITAL_BUILDS : CITY_BUILDS;
const startedAt = (h, p) => (G.queue || []).filter(q => q.h === h && q.o === p && q.fresh).length;
function queuedAt(h, d) { return (G.queue || []).filter(q => q.h === h && UNIT_TYPES[q.t].dom === d).length; }
function canBuildType(p, t) { return G.phase === 'move' && G.powers[p].treasury >= UNIT_TYPES[t].cost && buildHexes(p, t).length > 0; }
function build(p, t, h) {
  if (!canBuildType(p, t) || !buildHexes(p, t).includes(h)) return null;
  pushUndo();
  G.powers[p].treasury -= UNIT_TYPES[t].cost;
  if (!G.queue) G.queue = [];
  const q = { t, o: p, h, left: BUILD_TIME[t] || 1, fresh: !!CITY[h] }; G.queue.push(q);
  log(`${FACTIONS[p].name} orders ${UNIT_TYPES[t].name.toLowerCase()} at ${CITY[h] ? CITY[h].name : 'the Atlantic edge'}: ready in ${q.left} month${q.left > 1 ? 's' : ''}.`, 'bld');
  return q;
}
// at the start of a power's turn its orders count down; finished units appear ready to act
function deliverBuilds(p) {
  if (!G.queue) G.queue = [];
  for (const q of G.queue.slice()) {
    if (q.o !== p) continue;
    if (isLand(q.h) && !friendlyCtrl(q.h, p)) { G.queue.splice(G.queue.indexOf(q), 1); log(`${FACTIONS[p].name} loses the ${UNIT_TYPES[q.t].name.toLowerCase()} being built at ${CITY[q.h] ? CITY[q.h].name : 'sea'}: the city has fallen.`, 'cmb'); continue; }
    if (q.left > 1) { q.left--; continue; }
    const d = UNIT_TYPES[q.t].dom;
    if (enemyAt(q.h, p) || (d !== 'sea' && !stackOK(q.h, p, d))) { q.left = 1; continue; } // waits until there is room
    G.queue.splice(G.queue.indexOf(q), 1);
    const u = mkUnit(q.t, p, q.h); G.units.push(u); reindex();
    log(`New ${FACTIONS[p].name} ${UNIT_TYPES[q.t].name.toLowerCase()} ready at ${CITY[q.h] ? CITY[q.h].name : 'the Atlantic edge'}.`, 'bld');
  }
}

// ---------- surrender & victory ----------
function heldByEnemy(h, f) { return h >= 0 && isEnemy(G.ctrl[h], f); }
function transferHexes(from, to) { for (let i = 0; i < NH; i++) if (G.ctrl[i] === from) G.ctrl[i] = to; }
function checkSurrenders() {
  if (!G || G.over) return;
  for (const m of MINORS) {
    const mi = G.minors[m]; if (!mi || !mi.alive) continue;
    const ch = capitalHex(m); if (ch < 0 || !heldByEnemy(ch, m)) continue;
    const captor = leader(G.ctrl[ch]);
    mi.alive = false; G.units = G.units.filter(u => u.o !== m); transferHexes(m, captor);
    log(`${FACTIONS[m].name} surrenders to ${FACTIONS[captor].name}.`, 'big');
    if (m === 'POL' && G.powers.USSR.alive && !atWar('GER', 'USSR') && captor === 'GER') {
      for (let i = 0; i < NH; i++) if (NAT[i] === 'POL' && LL[i][0] > 23.4 && !unitsAt(i).length) G.ctrl[i] = 'USSR';
      log('Under the Nazi–Soviet pact the USSR occupies eastern Poland.', 'big');
    }
  }
  const P = G.powers;
  const fall = (p, captor, to) => {
    P[p].alive = false;
    G.units = G.units.filter(u => u.o !== p); transferHexes(p, to || captor);
    log(`${FACTIONS[p].name} surrenders!`, 'big'); normalizeWars();
  };
  const cap = p => capitalHex(p);
  if (P.FRA.alive && !P.FRA.exile && heldByEnemy(cap('FRA'), 'FRA')) {
    G.minors.VIC.alive = true; G.minors.VIC.ally = null;
    P.FRA.alive = false; G.units = G.units.filter(u => u.o !== 'FRA');
    for (let i = 0; i < NH; i++) if (G.ctrl[i] === 'FRA') G.ctrl[i] = 'VIC';
    log('France signs an armistice. Unoccupied France and the French colonies become neutral Vichy France.', 'big'); normalizeWars();
  }
  if (P.FRA.exile && P.FRA.alive && G.ctrl[cap('FRA')] === 'FRA') { P.FRA.exile = false; log('Paris is liberated! France is restored as a full power.', 'big'); }
  if (P.ITA.alive && heldByEnemy(cap('ITA'), 'ITA')) fall('ITA', leader(G.ctrl[cap('ITA')]), P.GER.alive ? 'GER' : leader(G.ctrl[cap('ITA')]));
  if (P.UK.alive && heldByEnemy(cap('UK'), 'UK')) fall('UK', leader(G.ctrl[cap('UK')]));
  if (P.USSR.alive && heldByEnemy(cap('USSR'), 'USSR') && (heldByEnemy(CITY_BY_NAME.Leningrad.hex, 'USSR') || heldByEnemy(CITY_BY_NAME.Stalingrad.hex, 'USSR'))) fall('USSR', leader(G.ctrl[cap('USSR')]));
  if (P.GER.alive && heldByEnemy(cap('GER'), 'GER')) fall('GER', leader(G.ctrl[cap('GER')]));
  // game end
  if (!P.GER.alive) return endGame('Allies', 'Germany has surrendered.');
  if (!P.GER.alive && !P.ITA.alive) return endGame('Allies', 'The Axis has been defeated.');
  if (!P.UK.alive && !P.USSR.alive) return endGame('Axis', 'Britain and the Soviet Union have both surrendered.');
  const humans = G.humans.filter(h => P[h]); if (humans.length && humans.every(h => !P[h].alive)) return endGame(AXIS.includes(humans[0]) ? 'Allies' : 'Axis', 'Every human-controlled power has surrendered.');
}
function objectives() { return CITY_HEXES.filter(h => CITY[h].obj); }
function endGame(winner, why) { if (G.over) return; G.over = { winner, why }; log(`GAME OVER — ${winner} victory. ${why}`, 'big'); }
function endByDate() {
  const ob = objectives(); const ax = ob.filter(h => AXIS.includes(leader(G.ctrl[h]))).length;
  endGame(ax * 2 >= ob.length ? 'Axis' : 'Allies', `Time is up. The Axis holds ${ax} of ${ob.length} objective cities (needs half to win).`);
}

// ---------- scenario setup ----------
const CONTROL_OPS = {
  partitionPoland() { for (let i = 0; i < NH; i++) if (NAT[i] === 'POL') G.ctrl[i] = LL[i][0] > 23.4 ? 'USSR' : 'GER'; },
  finnishWinterWar() { for (let i = 0; i < NH; i++) if (NAT[i] === 'FIN' && LL[i][0] > 27.8 && LL[i][1] < 61.6) G.ctrl[i] = 'USSR'; },
  sovietBaltic() { for (let i = 0; i < NH; i++) if (['EST', 'LAT', 'LIT'].includes(NAT[i])) G.ctrl[i] = 'USSR'; },
  sovietBessarabia() { for (let i = 0; i < NH; i++) if (NAT[i] === 'ROM' && ((LL[i][0] > 27.6 && LL[i][1] > 45.4 && LL[i][1] < 48.6) || (LL[i][1] > 47.8 && LL[i][0] > 25.2))) G.ctrl[i] = 'USSR'; },
  viennaAward() { const poly = [[22.3, 47.9], [25.0, 47.9], [25.9, 46.9], [24.2, 46.4], [22.9, 46.3], [21.9, 46.8]]; for (let i = 0; i < NH; i++) if (NAT[i] === 'ROM' && pip(LL[i], poly)) G.ctrl[i] = 'HUN'; },
  fallOfFrance() {
    for (let i = 0; i < NH; i++) {
      if (NAT[i] === 'FRA') { const [lon, lat] = LL[i]; G.ctrl[i] = (lat > 46.8 || lon < 0.2 || (lon > 6.0 && lat > 47.4)) ? 'GER' : 'VIC'; if (lat < 43.1 && lon > 8.4) G.ctrl[i] = 'VIC'; }
      if (NAT[i] === 'FRC') G.ctrl[i] = 'VIC';
    }
    G.minors.VIC.alive = true;
  },
  axisWest() { for (let i = 0; i < NH; i++) if (['BEL', 'NLD', 'LUX', 'DEN', 'NOR'].includes(NAT[i])) G.ctrl[i] = 'GER'; },
  axisBalkans() { for (let i = 0; i < NH; i++) { if (NAT[i] === 'YUG') G.ctrl[i] = (LL[i][1] < 43.2 && LL[i][0] < 20.2) ? 'ITA' : 'GER'; if (NAT[i] === 'GRE') G.ctrl[i] = 'GER'; } },
  tobruk() { G.ctrl[CITY_BY_NAME.Tobruk.hex] = 'UK'; },
  allSouthFrance() { for (let i = 0; i < NH; i++) if (NAT[i] === 'FRA') G.ctrl[i] = (LL[i][1] < 43.1 && LL[i][0] > 8.4) ? 'FRA' : 'GER'; },
  alliedAfrica() {
    for (let i = 0; i < NH; i++) { if (NAT[i] === 'FRC') G.ctrl[i] = 'FRA'; if (NAT[i] === 'ITC') G.ctrl[i] = LL[i][0] > 26 && LL[i][1] > 35 ? 'GER' : 'UK'; }
    G.minors.VIC.alive = false;
  },
  italy1944() {
    for (let i = 0; i < NH; i++) {
      const [lon, lat] = LL[i];
      if (NAT[i] === 'ITA' && lat < 41.75) G.ctrl[i] = (lon < 10.2) ? 'USA' : (lat < 38.5 ? 'UK' : (lon < 14.0 ? 'USA' : 'UK'));
      if (NAT[i] === 'ALB') G.ctrl[i] = 'GER';
      if (NAT[i] === 'ITA' && lat >= 41.75 && lat < 44.0 && lon > 13.0) G.ctrl[i] = 'GER';
    }
  },
  eastFront1944() {
    const F = [[60.0, 28.1], [59.4, 28.1], [58.0, 28.3], [56.5, 29.0], [55.2, 30.2], [54.0, 30.4], [53.1, 29.6], [52.4, 28.0], [52.0, 26.0], [51.2, 24.7], [50.1, 25.0], [49.0, 24.8], [48.3, 25.5], [47.6, 26.8], [47.2, 27.6], [46.6, 29.0], [46.2, 30.1], [45.0, 30.5]];
    const frontLon = lat => { for (let k = 0; k < F.length - 1; k++) { const [a, la] = F[k], [b, lb] = F[k + 1]; if (lat <= a && lat >= b) return la + (lb - la) * (a - lat) / (a - b); } return null; };
    for (let i = 0; i < NH; i++) {
      if (!NAT[i]) continue; const [lon, lat] = LL[i]; const fl = frontLon(lat);
      if (fl === null) continue;
      const east = lon > fl;
      if (['USSR', 'POL', 'EST', 'LAT', 'LIT'].includes(NAT[i]) || (NAT[i] === 'ROM' && G.ctrl[i] === 'USSR')) G.ctrl[i] = east ? 'USSR' : 'GER';
      else if (NAT[i] === 'ROM' && east) G.ctrl[i] = 'USSR';
    }
    for (let i = 0; i < NH; i++) { const [lon, lat] = LL[i]; if (NAT[i] === 'USSR' && lat > 60.6 && lat < 63.5 && lon > 29.5 && lon < 35.5) G.ctrl[i] = 'FIN'; }
  },
  iran() { for (let i = 0; i < NH; i++) if (NAT[i] === 'IRN') G.ctrl[i] = LL[i][1] > 35.3 ? 'USSR' : 'UK'; },
};
function placeUnit(f, t, lon, lat) {
  const d = UNIT_TYPES[t].dom; const start = hexAtLL(lon, lat); if (start < 0) return null;
  const seen = new Set([start]); let ring = [start];
  for (let k = 0; k < 10 && ring.length; k++) {
    for (const h of ring) {
      let ok;
      if (d === 'sea') ok = (!isLand(h) || (isPort(h) && (G.ctrl[h] === f || allied(G.ctrl[h], f)))) && !enemyAt(h, f);
      else ok = isLand(h) && (d !== 'air' || !!CITY[h]) && (G.ctrl[h] === f || leader(G.ctrl[h]) === leader(f) || allied(G.ctrl[h], f)) && !enemyAt(h, f) && stackCount(h, f, d) < (d === 'land' ? 2 : 3);
      if (ok) { const u = mkUnit(t, f, h); G.units.push(u); reindex(); return u; }
    }
    const next = []; for (const h of ring) for (const n of NB[h]) if (n >= 0 && !seen.has(n)) { seen.add(n); next.push(n); } ring = next;
  }
  console.warn('could not place', f, t, lon, lat); return null;
}
function newGame(scenKey, humans, opts = {}) {
  const sc = SCENARIOS[scenKey];
  G = { scen: scenKey, date: { y: sc.y, m: sc.m }, idx: 0, phase: 'move', ctrl: NAT.map(n => n ? natFaction(n) : ''), units: [], nextId: 1, war: {},
    powers: {}, minors: {}, log: [], seaMoves: 0, over: null, humans: humans.slice(), flags: {}, queue: [], opts: { luck: !!opts.luck, difficulty: DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal' } };
  for (const p of POWERS) G.powers[p] = { alive: true, treasury: sc.treasury[p] || 0, exile: (sc.exile || []).includes(p) };
  for (const m of MINORS) G.minors[m] = { alive: m !== 'VIC', ally: (sc.minorAllies || {})[m] || null };
  for (const m of sc.removeMinors || []) G.minors[m].alive = false;
  for (const op of sc.control) CONTROL_OPS[op]();
  for (const [a, b] of sc.wars) setWar(a, b);
  for (const [m, ally] of Object.entries(sc.minorAllies || {})) for (const q of POWERS) if (atWar(ally, q)) setWar(m, q);
  normalizeWars();
  reindex();
  for (const [f, t, n, lon, lat] of sc.units) { if (!factionAlive(f)) continue; for (let k = 0; k < n; k++) placeUnit(f, t, lon, lat); }
  G.log = [];
  log(`Scenario: ${sc.title}. ${sc.blurb}`, 'big');
  if (G.humans.length) log(`Difficulty: ${DIFFICULTY[G.opts.difficulty].name}.`, 'big');
  if (G.opts.luck) log('Optional rule: luck in combat.', 'big');
  beginPowerTurn();
}

// ---------- turn sequence ----------
let AI_HOOK = null, HUMAN_HOOK = null;
const isHuman = p => G.humans.includes(p);
function beginPowerTurn() {
  if (G.over) { changed(); return; }
  const p = curPower();
  if (!G.powers[p].alive) return advanceTurn();
  G.phase = 'move'; G.seaMoves = 0; clearUndo();
  const inc = income(p), before = G.powers[p].treasury; G.powers[p].treasury += inc;
  // a power at peace cannot build up a war chest: income that would take savings past
  // PEACE_SAVINGS turns of income is lost (money already in the treasury is kept)
  const cap = PEACE_SAVINGS * inc;
  if (atPeace(p) && G.powers[p].treasury > cap) G.powers[p].treasury = Math.max(before, cap);
  for (const q of G.queue || []) if (q.o === p) q.fresh = false;
  deliverBuilds(p);
  const sup = supplyMap(p);
  for (const u of G.units.slice()) {
    if (controller(u) !== p) continue;
    u.at = false; u.nw = false; u.moved = false; u.landed = false;
    const inS = (dom(u) === 'sea' && !isLand(u.h)) || sup.has(u.h);
    if (inS) { u.oos = false; if (!adjEnemy(u)) { u.a = Math.min(u.ma, u.a + 1); u.d = Math.min(u.md, u.d + 1); } }
    else { u.oos = true; u.d -= 1; if (u.d <= 0) { removeUnit(u); log(`${FACTIONS[u.o].name} ${UNIT_TYPES[u.t].name.toLowerCase()} is lost: out of supply.`, 'cmb'); continue; } }
    u.mp = u.oos ? Math.floor(u.m / 2) : u.m;
    u.base = u.h; u.sortie = false;
  }
  reindex();
  log(`${FACTIONS[p].name}'s turn: income ${inc}, treasury ${G.powers[p].treasury}.`, 'turn');
  changed();
  if (isHuman(p)) { if (HUMAN_HOOK) HUMAN_HOOK(p); }
  else if (AI_HOOK) AI_HOOK(p);
}
function nextPhase() {
  if (G.over) return;
  if (G.phase === 'move') { G.phase = 'combat'; clearUndo(); startCombat(); changed(); return; }
  endPowerTurn();
}
function endPowerTurn() {
  if (G.phase === 'move') startCombat();
  returnAir(curPower()); reindex(); clearUndo();
  checkSurrenders(); if (G.over) { changed(); return; }
  advanceTurn();
}
function advanceTurn() {
  G.idx++;
  if (G.idx >= POWERS.length) {
    G.idx = 0; G.date.m++; if (G.date.m > 12) { G.date.m = 1; G.date.y++; }
    if (G.date.y > END_DATE.y || (G.date.y === END_DATE.y && G.date.m > END_DATE.m)) { endByDate(); changed(); return; }
    monthEvents();
    if (G.over) { changed(); return; }
  }
  beginPowerTurn();
}
function monthEvents() {
  log(`—— ${MONTHS[G.date.m - 1]} ${G.date.y} ——`, 'month');
  for (const ev of HISTORY_EVENTS) {
    if (ev.y !== G.date.y || ev.m !== G.date.m) continue;
    let fired = false;
    for (const [a, b] of ev.dow) if (G.powers[a].alive && factionAlive(b) && !atWar(a, b)) { setWar(a, b); fired = true; }
    if (fired) { log(ev.desc, 'big'); normalizeWars(); }
  }
  const after = (y, m) => G.date.y > y || (G.date.y === y && G.date.m >= m);
  if (!G.flags.baltic && after(1940, 6) && G.powers.USSR.alive && !atWar('GER', 'USSR') && ['EST', 'LAT', 'LIT'].some(m => G.minors[m].alive && !atWar(m, 'GER'))) {
    G.flags.baltic = true;
    for (const m of ['EST', 'LAT', 'LIT']) if (G.minors[m].alive) { G.minors[m].alive = false; G.units = G.units.filter(u => u.o !== m); transferHexes(m, 'USSR'); }
    if (G.minors.ROM.alive && leader('ROM') === 'ROM' && !atWar('ROM', 'USSR')) for (let i = 0; i < NH; i++) if (NAT[i] === 'ROM' && G.ctrl[i] === 'ROM' && LL[i][0] > 27.6 && LL[i][1] > 45.4 && LL[i][1] < 48.6 && !unitsAt(i).length) G.ctrl[i] = 'USSR';
    log('The USSR annexes the Baltic states and Bessarabia.', 'big'); reindex();
  }
  // independent minors at war recover
  for (const u of G.units) if (!controller(u) && !adjEnemy(u)) { u.a = Math.min(u.ma, u.a + 1); u.d = Math.min(u.md, u.d + 1); }
}
function saveGame() { localStorage.setItem('ww2hex-save', JSON.stringify(G)); }
function loadGame() { const s = localStorage.getItem('ww2hex-save'); if (!s) return false; G = JSON.parse(s); if (!G.queue) G.queue = []; clearUndo(); reindex(); return true; }
