// Headless computer-vs-computer simulator for Europe Aflame, used to tune game balance.
// Usage (from the repository folder): node tools/sim.js <scenario> <games> [months]
//   e.g. node tools/sim.js 1939-09 5     scenarios: 1939-09, 1940-04, 1941-06, 1944-06
// Prints one JSON line per game: winner, end date, builds, losses and key events.
// Optional: ECON='{conquered:0.75}' overrides the income levers in js/engine.js; CODE='...' runs any
// setup code first (e.g. CODE='BASE_INCOME.GER=6'); OUT=<folder> also saves a monthly trace per game.
// LUCK=1 plays with the optional luck-in-combat rule.
const vm = require('vm'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const [scen, nGames, monthsArg] = process.argv.slice(2);
const MAXM = +monthsArg || 999;
function runGame(seed) {
  return new Promise(resolve => {
    const ctx = { console, setTimeout: f => setImmediate(f), localStorage: { getItem() { return null; }, setItem() {} } };
    ctx.window = ctx; vm.createContext(ctx);
    for (const f of ['mapdata', 'data', 'engine', 'ai']) vm.runInContext(fs.readFileSync(path.join(dir, 'js', f + '.js'), 'utf8'), ctx, { filename: f });
    const stats = { builds: {}, buildCost: {}, lost: {}, units: [], events: [], spend: {} };
    ctx.__stats = stats;
    vm.runInContext(`
      const _build = build; build = function (p, t, h) { const r = _build(p, t, h); if (r !== false) { __stats.builds[p] = (__stats.builds[p] || 0) + 1; __stats.buildCost[p] = (__stats.buildCost[p] || 0) + UNIT_TYPES[t].cost; } return r; };
      const _rm = removeUnit; removeUnit = function (u) { const k = leader(u.o); __stats.lost[k] = (__stats.lost[k] || 0) + 1; return _rm(u); };
      const _log = log; log = function (msg, cls) { if (cls === 'big' || /surrender|captures (Paris|London|Moscow|Berlin|Rome|Leningrad|Stalingrad|Warsaw|Cairo|Suez|Alexandria)/.test(msg)) __stats.events.push(G.date.y + '-' + G.date.m + ' ' + msg.slice(0, 100)); return _log(msg, cls); };
      function snapshot() {
        const by = {}; for (const u of G.units) { const k = leader(u.o); by[k] = (by[k] || 0) + 1; }
        const cities = {}; for (const h of CITY_HEXES) { const c = leader(G.ctrl[h]); if (c) cities[c] = (cities[c] || 0) + 1; }
        const tre = {}; for (const p of POWERS) tre[p] = G.powers[p].treasury;
        __stats.units.push({ y: G.date.y, m: G.date.m, by, cities, alive: POWERS.filter(p => G.powers[p].alive), tre });
      }
      AI_HOOK = async p => { await AI.takeTurn(p); if (G.idx === POWERS.length - 1) snapshot(); endPowerTurn(); };
      `, ctx);
    if (process.env.ECON) vm.runInContext('Object.assign(ECON, ' + process.env.ECON + ')', ctx);
    if (process.env.CODE) vm.runInContext(process.env.CODE, ctx);
    vm.runInContext(`newGame(${JSON.stringify(scen)}, [], { luck: ${!!process.env.LUCK} });`, ctx);
    const t0 = Date.now();
    const iv = setInterval(() => {
      const G = vm.runInContext('G', ctx);
      const elapsed = (G.date.y - stats0.y) * 12 + G.date.m - stats0.m;
      if (G.over || elapsed >= MAXM || Date.now() - t0 > 600000) {
        clearInterval(iv);
        const big = G.log.filter(l => l.cls === 'big' || /surrender|captures (Paris|London|Moscow|Berlin|Rome|Leningrad|Stalingrad|Warsaw)/.test(l.msg)).map(l => l.t + ' ' + l.msg.slice(0, 110)).reverse();
        resolve({ over: G.over, date: G.date, stats, big, objectives: vm.runInContext('objectives().reduce((a,h)=>{const c=leader(G.ctrl[h]);a[AXIS.includes(c)?"Axis":"Allies"]++;return a;},{Axis:0,Allies:0})', ctx) });
      }
    }, 50);
    const stats0 = { ...vm.runInContext('G.date', ctx) };
  });
}
(async () => {
  for (let i = 0; i < +nGames; i++) {
    const r = await runGame(i);
    const last = r.stats.units[r.stats.units.length - 1] || {};
    console.log(JSON.stringify({ game: i, result: r.over, end: r.date, objectives: r.objectives, builds: r.stats.builds, spend: r.stats.buildCost, lost: r.stats.lost, finalUnits: last.by, finalCities: last.cities, alive: last.alive, events: r.stats.events.filter(e=>!/^.{6,8} Scenario/.test(e)).slice(0, 40) }));
    if (process.env.OUT) fs.writeFileSync(path.join(process.env.OUT, `trace-${scen}-${i}.json`), JSON.stringify(r.stats.units));
  }
})();
