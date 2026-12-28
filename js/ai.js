// Computer player. Heuristic: build near the front, advance toward enemy territory and cities,
// keep capitals garrisoned, then make every attack that the combat formula says is favourable.
'use strict';
const AI = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const UNIT_VALUE = t => UNIT_TYPES[t].cost;
  // computer-controlled Britain and France stay on the defensive in the west until May 1940, as historically
  const phoney = u => ['UK', 'FRA'].includes(u.o) && (G.date.y < 1940 || (G.date.y === 1940 && G.date.m < 5));
  const offLimits = (u, h) => phoney(u) && dom(u) === 'land' && NAT[h] === 'GER';

  // distance (movement cost) over land from enemy-held land, with cities pulling harder
  function enemyField(p) {
    const dist = new Float64Array(NH).fill(Infinity); const q = [];
    for (let h = 0; h < NH; h++) {
      if (!isLand(h)) continue;
      const enemyHex = isEnemy(G.ctrl[h], p) || enemyAt(h, p);
      if (enemyHex) { dist[h] = CITY[h] ? -4 - CITY[h].value : 0; q.push(h); }
    }
    // Dijkstra with small integer weights (bucket-free; arrays are small)
    q.sort((a, b) => dist[a] - dist[b]);
    const heap = q.map(h => [dist[h], h]);
    while (heap.length) {
      let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
      const [d, h] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
      if (d > dist[h]) continue;
      for (const n of NB[h]) {
        if (n < 0 || !isLand(n)) continue;
        const c = G.ctrl[n]; if (c && !(c === p || allied(c, p) || isEnemy(c, p))) continue; // neutral blocks
        const nd = d + LAND_COST[TER[n]];
        if (nd < dist[n]) { dist[n] = nd; heap.push([nd, n]); }
      }
    }
    return dist;
  }
  function adjEnemyStrength(h, f) {
    let maxA = 0, sum = 0;
    for (const n of NB[h]) if (n >= 0) for (const e of unitsAt(n)) if (isEnemy(e.o, f) && dom(e) !== 'sea') { maxA = Math.max(maxA, e.a); sum += e.a; }
    return { maxA, sum };
  }
  function bestAttackFrom(u, h) {
    let best = 0; const save = u.h; u.h = h;
    const wasAt = u.at; u.at = false;
    for (const e of targetsOf(u)) { const r = predict(u, e); if (r.diff > 0) best = Math.max(best, r.diff >= e.d ? 6 + UNIT_VALUE(e.t) / 4 : r.diff); }
    u.at = wasAt;
    u.h = save; return best;
  }

  async function aiBuild(p, field) {
    const P = G.powers[p]; const bel = belligerent(p) || MINORS.some(m => G.minors[m].alive && atWar(m, p));
    let budget = bel ? P.treasury : (P.treasury > 30 ? UNIT_TYPES.inf.cost : 0);
    if (!bel && p === 'USA') return;
    const naval = ['UK', 'USA', 'ITA'].includes(p);
    const enemyBmr = G.units.filter(u => u.t === 'bmr' && isEnemy(u.o, p)).length, ownFtr = G.units.filter(u => u.t === 'ftr' && u.o === p).length;
    let guard = 0;
    while (guard++ < 20) {
      const r = Math.random(); let t;
      if (!bel) t = 'inf';
      else if (naval && r < 0.15) t = Math.random() < 0.5 ? 'dd' : (p === 'ITA' ? 'sub' : 'bb');
      else if (r < 0.5) t = 'inf'; else if (r < 0.72) t = 'arm'; else if (r < 0.84) t = 'art'; else if (r < 0.93) t = 'ftr'; else t = 'bmr';
      if (p === 'GER' && bel && r < 0.08) t = 'sub';
      if (bel && t !== 'inf' && enemyBmr > ownFtr && Math.random() < 0.5) t = 'ftr'; // answer enemy bombers with fighters
      if (UNIT_TYPES[t].cost > budget) { if (budget >= UNIT_TYPES.inf.cost) t = 'inf'; else break; }
      const hs = buildHexes(p, t); if (!hs.length) { if (t === 'inf') break; continue; }
      hs.sort((a, b) => fieldOrNear(field, a, p) - fieldOrNear(field, b, p) + (Math.random() - 0.5) * 4);
      if (build(p, t, hs[0])) budget -= UNIT_TYPES[t].cost; else break;
    }
  }

  // land distance to the enemy, or for islands 100 + straight-line hex distance to enemy-held land
  function fieldOrNear(field, h, p) {
    if (isFinite(field[h])) return field[h];
    let best = 999; for (let i = 0; i < NH; i += 1) if (isLand(i) && isEnemy(G.ctrl[i], p)) { const d = hexDist(h, i); if (d < best) best = d; }
    return 100 + best;
  }
  // how many of our land units a city we hold should keep
  function cityNeed(h, p, field, enemyLand, enemyFleet) {
    if (!CITY[h] || leader(G.ctrl[h]) !== p) return 0;
    const near = r => enemyLand.some(e => hexDist(e, h) <= r);
    if (h === capitalHex(p)) return near(10) ? 2 : 1;
    if (field[h] <= 2) return 1; // on the land front
    if (COASTAL[h] && (CITY[h].value >= 1 || CITY[h].obj) && enemyFleet && near(14)) return 1; // invasion risk
    return 0;
  }
  // before the general advance, send the nearest free units to cities that need a garrison
  function garrisonPass(p, field, mine) {
    const enemyLand = G.units.filter(e => dom(e) === 'land' && isEnemy(e.o, p)).map(e => e.h);
    const enemyFleet = G.units.some(e => dom(e) === 'sea' && e.t !== 'sub' && isEnemy(e.o, p));
    const held = new Set();
    const need = [];
    for (const h of CITY_HEXES) {
      const n = cityNeed(h, p, field, enemyLand, enemyFleet); if (!n) continue;
      const here = unitsAt(h).filter(u => dom(u) === 'land' && controller(u) === p);
      here.slice(0, n).forEach(u => held.add(u.id));
      if (here.length < n) need.push([h, n - here.length]);
    }
    need.sort((a, b) => (b[0] === capitalHex(p)) - (a[0] === capitalHex(p)) || CITY[b[0]].value - CITY[a[0]].value);
    let budget = Math.ceil(mine.filter(u => dom(u) === 'land').length * 0.35);
    for (const [h, k] of need) {
      for (let i = 0; i < k && budget > 0; i++) {
        let best = null, bd = 1e9;
        for (const u of mine) {
          if (dom(u) !== 'land' || held.has(u.id) || u.mp <= 0 || u.moved || !G.units.includes(u)) continue;
          const d = hexDist(u.h, h); if (d > 2 * u.m + 1 || d >= bd) continue;
          if (field[u.h] <= 1 && adjEnemyStrength(u.h, p).sum > 0 && h !== capitalHex(p)) continue; // don't strip the front line
          const e = reach(u).dests.get(h); if (!e || e.mode === 'inv') continue;
          best = u; bd = d;
        }
        if (!best) break;
        if (moveUnit(best, h)) { held.add(best.id); budget--; }
      }
    }
    return held;
  }
  function garrisonNeeded(u, p, field) {
    if (dom(u) !== 'land' || !CITY[u.h]) return false;
    const n = unitsAt(u.h).filter(x => dom(x) === 'land' && controller(x) === p).length;
    if (n > 1) return false;
    if (u.h === capitalHex(p)) return field[u.h] < 10;
    // coastal cities facing enemy forces across the sea keep one defender
    if (COASTAL[u.h] && (CITY[u.h].value >= 1 || CITY[u.h].obj)) {
      if (field[u.h] <= 6) return false; // on the land front: normal scoring decides
      return G.units.some(e => dom(e) !== 'air' && isEnemy(e.o, u.o) && hexDist(e.h, u.h) <= 9);
    }
    return false;
  }

  function scoreLand(u, h, e, field, obj) {
    const f = u.o; let s = 0;
    const fd = field[h];
    s -= (isFinite(fd) ? fd : 60) * 2;
    if (isEnemy(G.ctrl[h], f)) s += 3 + (CITY[h] ? 10 + CITY[h].value * 2 : 0);
    const tb = terrainBonus(h); s += tb;
    const friends = unitsAt(h).filter(x => x !== u && dom(x) === 'land' && allied(x.o, f)).length; s += Math.min(friends, 2) * 0.8;
    const th = adjEnemyStrength(h, f);
    s -= Math.max(0, th.maxA - (u.d + tb)) * 1.5;
    const atk = bestAttackFrom(u, h); s += atk * 1.2;
    // concentrate: units near the main objective close in on it
    if (obj >= 0 && hexDist(u.h, obj) <= 15) s -= hexDist(h, obj) * 0.6;
    // armour waits behind the line unless it has an attack to make
    if (u.t === 'arm' && th.sum > 0 && atk <= 0) s -= 2;
    // landings: risky against defenders, worth it on an empty coast next to an enemy city
    if (e && e.mode === 'inv') {
      s -= th.sum ? 4 + th.sum * 0.5 : 1;
      if (NB[h].some(n => n >= 0 && CITY[n] && isEnemy(G.ctrl[n], f) && !unitsAt(n).some(x => dom(x) === 'land' && isEnemy(x.o, f)))) s += 4;
    }
    if (e && e.mode === 'sea' && h !== u.h) s -= 1;
    if (e && e.mode === 'overrun') s += 4 + unitsAt(h).filter(x => isEnemy(x.o, f)).length * 2; // free capture, enemy aircraft and ships driven off
    return s + Math.random() * 0.5;
  }

  // the main objective: an enemy-held city reachable over land, worth the most for the least distance
  // from our army; kept from turn to turn while it is still worth taking, so the effort is not scattered
  function objective(p, field, mine) {
    const land = mine.filter(u => dom(u) === 'land'); if (!land.length) return -1;
    const ok = h => CITY[h] && isLand(h) && isEnemy(G.ctrl[h], p) && isFinite(field[h]) && !offLimits(land[0], h);
    const key = 'aiobj-' + p, kept = G.flags[key];
    if (kept !== undefined && ok(kept)) return kept;
    let best = -1, bv = -Infinity;
    for (const h of CITY_HEXES) {
      if (!ok(h)) continue;
      const ds = land.map(u => hexDist(u.h, h)).sort((a, b) => a - b).slice(0, 8);
      const avg = ds.reduce((s, d) => s + d, 0) / ds.length; if (avg > 15) continue; // too far away to be this front's goal
      const v = CITY[h].value * 3 + (CITY[h].obj ? 6 : 0) - avg;
      if (v > bv) { bv = v; best = h; }
    }
    if (best >= 0) G.flags[key] = best; else delete G.flags[key];
    return best;
  }
  async function moveAll(p, field) {
    const mine = G.units.filter(u => controller(u) === p && !u.nw);
    const held = garrisonPass(p, field, mine);
    const obj = objective(p, field, mine);
    const order = { sea: 0, land: 1, air: 2 };
    mine.sort((a, b) => order[dom(a)] - order[dom(b)] || b.m - a.m);
    // an invasion target for navies: nearest enemy coast to our ports when land units are stranded
    for (const u of mine) {
      if (!G.units.includes(u) || u.mp <= 0) continue;
      const r = reach(u);
      let best = u.h, bs = -Infinity;
      if (dom(u) === 'land') {
        if (held.has(u.id) || garrisonNeeded(u, p, field)) continue;
        bs = scoreLand(u, u.h, null, field, obj);
        for (const [h, e] of r.dests) { if (offLimits(u, h)) continue; const s = scoreLand(u, h, e, field, obj); if (s > bs) { bs = s; best = h; } }
      } else if (dom(u) === 'air') {
        const sc = h => (r.dests.get(h) && r.dests.get(h).mode === 'strike' && bestAttackFrom(u, h) <= 0 ? -99 : 0) + bestAttackFrom(u, h) * 2 - (isFinite(field[h]) ? field[h] : 50) * 0.15 + unitsAt(h).filter(x => dom(x) === 'land' && allied(x.o, u.o)).length * 0.5 - (adjEnemyStrength(h, u.o).maxA > u.d ? 3 : 0);
        bs = sc(u.h);
        for (const [h] of r.dests) { const s = sc(h) + Math.random() * 0.3; if (s > bs) { bs = s; best = h; } }
      } else {
        const sc = h => {
          let s = bestAttackFrom(u, h) * 2;
          // support landings: be near enemy coast that is close to friendly-held land on the far side
          if (!isLand(h)) for (const n of NB[h]) if (n >= 0 && isLand(n) && isEnemy(G.ctrl[n], u.o) && !enemyAt(n, u.o)) { s += 1.5; break; }
          const threat = NB[h].some(n => n >= 0 && unitsAt(n).some(e => isEnemy(e.o, u.o) && e.a > u.d + 1)); if (threat) s -= 3;
          return s + Math.random() * 0.3;
        };
        bs = sc(u.h);
        for (const [h] of r.dests) { const s = sc(h); if (s > bs) { bs = s; best = h; } }
      }
      if (best !== u.h) moveUnit(u, best);
    }
  }

  // smallest group of attackers that wipes out every defender in hex h (or null)
  function bestRoyale(h, p) {
    const elig = royaleAttackers(h, p).filter(a => !(phoney(a) && NAT[h] === 'GER' && isLand(h)));
    if (elig.length < 2) return null;
    const defs = royaleDefenders(h, elig[0].o); if (!defs.length) return null;
    const tgt = a => defs.find(d => canAttack(a, d)) || defs[0];
    elig.sort((x, y) => attStr(y, tgt(y)) - attStr(x, tgt(x)));
    const sumD = defs.reduce((s, d) => s + d.d, 0);
    for (let k = 2; k <= elig.length; k++) {
      const r = predictRoyale(h, p, elig.slice(0, k));
      if (r && r.diff - (luckOn() ? 1 : 0) >= sumD) return { atts: elig.slice(0, k), r, value: 20 + defs.reduce((s, d) => s + UNIT_VALUE(d.t), 0) + (CITY[h] && isLand(h) ? 10 + CITY[h].value * 3 : 0) - k * 2.5 };
    }
    return null;
  }

  function combat(p) {
    for (let guard = 0; guard < 400; guard++) {
      let best = null, bv = 0;
      const hexes = new Set();
      for (const a of G.units) {
        if (controller(a) !== p || a.at || a.nw) continue;
        for (const d of targetsOf(a)) {
          if (phoney(a) && dom(d) === 'land' && NAT[d.h] === 'GER') continue;
          hexes.add(d.h);
          const r = predict(a, d); if (r.diff <= 0) continue;
          const last = r.diff >= d.d && royaleDefenders(d.h, a.o).length === 1;
          const v = (r.diff >= d.d ? 20 + UNIT_VALUE(d.t) + (last && CITY[d.h] && isLand(d.h) ? 10 + CITY[d.h].value * 3 : 0) : r.diff * 2) - UNIT_VALUE(a.t) * 0.05;
          if (v > bv) { bv = v; best = { single: [a, d] }; }
        }
      }
      for (const h of hexes) { const b = bestRoyale(h, p); if (b && b.value > bv) { bv = b.value; best = { roy: h, atts: b.atts }; } }
      if (!best) break;
      if (best.single) attack(best.single[0], best.single[1]); else royale(best.roy, p, best.atts);
      if (G.over) break;
    }
  }

  async function takeTurn(p) {
    await sleep(30);
    // historical declarations of war by a computer-controlled power
    for (const [y, m, t] of AI_DOW[p] || []) {
      if (G.date.y > y || (G.date.y === y && G.date.m >= m)) {
        const key = `aidow-${p}-${t}`; if (G.flags[key]) continue; G.flags[key] = true;
        if (canDeclare(p, t)) declareWar(p, t);
      }
    }
    let field = enemyField(p);
    await aiBuild(p, field);
    changed(); await sleep(10);
    const active = belligerent(p) || MINORS.some(m => G.minors[m].alive && atWar(m, p));
    if (active) { await moveAll(p, field); changed(); await sleep(10); }
    G.phase = 'combat'; startCombat(); changed();
    if (active) combat(p);
    changed(); await sleep(30);
  }
  return { takeTurn };
})();
