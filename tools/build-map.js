// Builds js/mapdata.js from Natural Earth 1:50m admin-0 countries (public domain).
// Usage: node tools/build-map.js <path-to-ne_50m_admin_0_countries.geojson> [hexRadiusKm]
// Modern borders are remapped to 1939 borders with the override polygons below,
// then terrain regions are painted on. Output is a compact string grid.
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2];
const S = parseFloat(process.argv[3] || '39.5'); // hex circumradius, km
if (!SRC) { console.error('usage: node build-map.js ne50.geojson [radiusKm]'); process.exit(1); }

const R = 6371, LON0 = 22, LAT0 = 47.5, D = Math.PI / 180;
function proj(lon, lat) {
  const l = (lon - LON0) * D, p = lat * D, p0 = LAT0 * D;
  const k = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l)));
  return [R * k * Math.cos(p) * Math.sin(l), -R * k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l))];
}
function unproj(x, y) {
  y = -y; const rho = Math.hypot(x, y); if (rho < 1e-9) return [LON0, LAT0];
  const c = 2 * Math.asin(rho / (2 * R)), p0 = LAT0 * D;
  const lat = Math.asin(Math.cos(c) * Math.sin(p0) + y * Math.sin(c) * Math.cos(p0) / rho);
  const lon = LON0 * D + Math.atan2(x * Math.sin(c), rho * Math.cos(p0) * Math.cos(c) - y * Math.sin(p0) * Math.sin(c));
  return [lon / D, lat / D];
}

// ---- map extent: Trondheim (N), Asyut (S), off Portugal (W), Urals (E)
const ext = [[10.4, 63.9], [31.2, 26.6], [-11.6, 38.7], [-10.8, 52.2], [61.0, 56.5], [60.0, 51.5], [-10, 29.5]].map(p => proj(p[0], p[1]));
const xmin = Math.min(...ext.map(p => p[0])) - 20, xmax = Math.max(...ext.map(p => p[0])) + 20;
const ymin = Math.min(...ext.map(p => p[1])) - 10, ymax = Math.max(...ext.map(p => p[1])) + 10;
const W = Math.sqrt(3) * S, H = 1.5 * S;
const cols = Math.ceil((xmax - xmin) / W) + 1, rows = Math.ceil((ymax - ymin) / H) + 1;
function center(c, r) { return [xmin + W * (c + 0.5 * (r & 1)), ymin + H * r]; }

// ---- 1939 nationality codes
const CODES = ['', 'GER', 'ITA', 'UK', 'FRA', 'USSR', 'POL', 'BEL', 'NLD', 'LUX', 'DEN', 'NOR', 'SWE', 'FIN', 'EST', 'LAT', 'LIT',
  'SLK', 'HUN', 'ROM', 'BUL', 'YUG', 'GRE', 'ALB', 'TUR', 'SPA', 'POR', 'SWI', 'IRE', 'IRN', 'SAU', 'NEU', 'ITC', 'UKC', 'FRC'];
const MODERN = {
  DEU: 'GER', AUT: 'GER', CZE: 'GER', SVK: 'SLK', POL: 'POL', LTU: 'LIT', LVA: 'LAT', EST: 'EST', BLR: 'USSR', UKR: 'USSR',
  MDA: 'ROM', RUS: 'USSR', FIN: 'FIN', SWE: 'SWE', NOR: 'NOR', DNK: 'DEN', NLD: 'NLD', BEL: 'BEL', LUX: 'LUX', FRA: 'FRA',
  ESP: 'SPA', PRT: 'POR', ITA: 'ITA', CHE: 'SWI', LIE: 'SWI', GBR: 'UK', IRL: 'IRE', HUN: 'HUN', ROU: 'ROM', BGR: 'BUL',
  SRB: 'YUG', HRV: 'YUG', SVN: 'YUG', BIH: 'YUG', MNE: 'YUG', MKD: 'YUG', KOS: 'YUG', ALB: 'ALB', GRC: 'GRE', TUR: 'TUR',
  CYP: 'UKC', CYN: 'UKC', SYR: 'FRC', LBN: 'FRC', ISR: 'UKC', PSX: 'UKC', PSE: 'UKC', JOR: 'UKC', IRQ: 'UKC', KWT: 'UKC',
  SAU: 'SAU', EGY: 'UKC', LBY: 'ITC', TUN: 'FRC', DZA: 'FRC', MAR: 'FRC', SAH: 'SPA', IRN: 'IRN', GEO: 'USSR', ARM: 'USSR',
  AZE: 'USSR', KAZ: 'USSR', TKM: 'USSR', UZB: 'USSR', AND: 'SPA', MCO: 'FRA', SMR: 'ITA', VAT: 'ITA', MLT: 'UKC',
  AFG: 'NEU', SDN: 'NEU', TCD: 'NEU', NER: 'NEU', MLI: 'NEU', MRT: 'NEU', ISL: 'NEU', IMN: 'UK', GGY: 'UK', JEY: 'UK',
  FRO: 'DEN', ALD: 'FIN', SJM: 'NOR', BHR: 'NEU', QAT: 'NEU',
};
// Override polygons (lon,lat): 1939 borders that differ from today's. Applied in order.
const OVERRIDES = [
  { to: 'POL', from: ['BLR', 'UKR', 'LTU'], poly: [[23.4, 54.1], [24.3, 54.4], [24.8, 54.9], [25.6, 55.4], [26.6, 55.75], [27.6, 55.6], [27.3, 54.9], [26.9, 54.0], [27.4, 53.3], [27.7, 52.6], [27.4, 51.7], [26.3, 51.1], [26.6, 50.3], [26.0, 49.8], [26.2, 48.5], [25.0, 48.3], [24.0, 48.7], [23.0, 49.0], [22.2, 49.3], [22.0, 50.0], [23.0, 52.0], [23.3, 53.5]] },
  { to: 'HUN', from: ['UKR'], poly: [[22.1, 48.4], [22.6, 49.1], [23.6, 48.95], [24.6, 48.4], [24.9, 47.9], [24.0, 47.9], [22.9, 47.95]] },
  { to: 'ROM', from: ['UKR'], poly: [[25.0, 47.7], [25.0, 48.4], [26.6, 48.3], [27.0, 48.0], [26.6, 47.7]] },
  { to: 'ROM', from: ['UKR'], poly: [[28.2, 45.2], [29.8, 45.2], [30.3, 46.0], [29.7, 46.5], [28.9, 46.6], [28.2, 46.4]] },
  { to: 'GER', from: ['POL'], poly: [[14.0, 54.2], [16.0, 54.6], [17.6, 54.85], [17.55, 53.7], [17.3, 53.2], [16.6, 53.25], [16.1, 52.85], [15.8, 52.4], [16.1, 51.9], [16.8, 51.5], [17.6, 51.3], [18.2, 51.0], [18.4, 50.6], [18.7, 50.2], [18.5, 49.9], [17.0, 50.0], [15.0, 50.7], [14.5, 51.5], [14.3, 52.6]] },
  { to: 'GER', from: ['POL', 'RUS'], poly: [[18.6, 54.5], [19.3, 54.45], [19.9, 54.95], [21.2, 55.4], [22.9, 55.1], [22.8, 54.35], [22.6, 53.9], [21.0, 53.25], [20.0, 53.2], [19.3, 53.5], [18.9, 53.9], [18.7, 54.1]] },
  { to: 'GER', from: ['LTU'], poly: [[20.9, 55.25], [21.0, 56.0], [21.8, 56.0], [22.0, 55.1]] },
  { to: 'FIN', from: ['RUS'], poly: [[27.8, 60.5], [28.5, 60.3], [29.5, 60.15], [30.0, 60.2], [30.5, 60.7], [31.5, 61.6], [32.2, 62.0], [31.0, 62.9], [29.8, 61.9], [28.0, 61.0]] },
  { to: 'ITA', from: ['SVN', 'HRV'], poly: [[13.5, 46.3], [14.0, 46.0], [14.4, 45.6], [14.45, 45.3], [14.0, 44.9], [13.5, 44.9], [13.0, 45.6]] },
  { to: 'SPA', from: ['MAR'], poly: [[-6.2, 35.9], [-5.3, 35.95], [-2.9, 35.3], [-2.0, 35.1], [-2.0, 34.9], [-4.0, 34.9], [-5.8, 34.9], [-6.3, 35.2]] },
  { to: 'ITC', from: ['GRC'], poly: [[26.8, 35.3], [28.5, 35.3], [28.5, 37.5], [26.6, 37.5]] },
];
const TERRAIN = [ // painted in order; later wins
  ['f', [[26, 57.5], [61, 57.5], [61, 66], [26, 66]]],
  ['f', [[21.5, 60.3], [32, 60.3], [32, 66], [21.5, 66]]],
  ['f', [[12.5, 60], [19, 60.5], [22, 65.5], [13, 65.5]]],
  ['f', [[31, 52.5], [35, 52.5], [35, 55], [31, 55]]],
  ['f', [[52, 54.5], [58, 54.5], [58, 58], [52, 58]]],
  ['f', [[4.6, 50.3], [6.4, 50.4], [6.3, 49.6], [5.0, 49.6]]],
  ['f', [[7.8, 47.6], [8.8, 47.6], [8.8, 48.9], [8.0, 48.9]]],
  ['f', [[12.3, 48.5], [14.0, 48.5], [15.0, 50.4], [16.5, 50.5], [15.5, 50.9], [12.0, 50.5]]],
  ['s', [[23.8, 51.3], [30.6, 51.2], [30.6, 52.7], [25.0, 52.7]]],
  ['s', [[30.5, 58.0], [34, 58.0], [34, 59.4], [30.8, 59.4]]],
  ['m', [[5.6, 43.9], [7.5, 43.8], [7.7, 44.4], [7.0, 45.2], [7.9, 45.9], [9.0, 46.0], [10.5, 46.0], [12.0, 46.1], [13.6, 46.2], [15.5, 46.6], [15.8, 47.3], [14.0, 47.7], [12.0, 47.6], [10.0, 47.4], [9.5, 47.2], [8.4, 46.8], [7.0, 46.4], [6.0, 46.2], [5.6, 45.3]]],
  ['m', [[-1.8, 43.3], [0, 43.0], [2.0, 42.7], [3.2, 42.5], [3.0, 42.2], [1.0, 42.2], [-1.5, 42.7]]],
  ['m', [[-8, 43.2], [-4, 43.3], [-2, 43.0], [-3.5, 42.6], [-7.5, 42.4]]],
  ['m', [[-7, 40.6], [-3.5, 41.1], [-3, 40.8], [-6.5, 40.1]]],
  ['m', [[-5.5, 37.2], [-2, 37.6], [-1.5, 37.1], [-5, 36.6]]],
  ['m', [[8.5, 44.5], [10.5, 44.0], [12.5, 43.3], [13.6, 42.3], [15.0, 41.2], [16.2, 40.3], [16.5, 39.3], [16.1, 38.2], [15.6, 38.5], [15.5, 40.0], [14.6, 40.9], [13.2, 41.8], [12.3, 42.6], [11.0, 43.6], [9.0, 44.2]]],
  ['m', [[14.0, 46.0], [15.5, 45.5], [16.5, 44.5], [18.0, 43.8], [19.5, 43.3], [20.5, 42.5], [20.6, 41.6], [20.0, 41.0], [19.5, 41.8], [18.5, 42.4], [17.0, 43.2], [15.6, 44.0], [14.5, 45.0]]],
  ['m', [[20.4, 40.7], [21.5, 40.6], [22.4, 39.5], [22.4, 38.5], [21.3, 38.6], [20.8, 39.6]]],
  ['m', [[22.2, 43.3], [24.5, 42.9], [26.5, 42.9], [26.0, 42.5], [25.0, 41.4], [23.5, 41.3], [22.0, 41.6], [21.5, 42.4]]],
  ['m', [[17.6, 48.9], [19.0, 49.6], [21.0, 49.5], [22.6, 49.3], [24.3, 48.6], [25.4, 47.8], [26.2, 46.6], [26.4, 45.8], [25.6, 45.6], [25.0, 46.6], [24.2, 47.7], [22.8, 48.5], [21.0, 48.9], [19.0, 48.8]]],
  ['m', [[22.0, 45.0], [23.5, 45.7], [25.8, 45.7], [26.0, 45.3], [24.0, 45.2], [22.4, 44.6]]],
  ['m', [[5.5, 59.0], [7.0, 59.0], [8.5, 59.6], [10.0, 61.0], [11.8, 62.3], [12.3, 63.0], [14.0, 64.5], [13.0, 65.5], [9.0, 63.5], [7.0, 62.0], [5.0, 60.5]]],
  ['m', [[-6, 56.2], [-4.5, 56.1], [-3, 56.6], [-2, 57.2], [-3.5, 58.6], [-5.2, 58.6], [-6, 57.5]]],
  ['m', [[37.5, 44.8], [40.0, 44.0], [43.0, 43.0], [45.0, 42.5], [47.5, 41.8], [49.5, 40.8], [48.5, 40.3], [46.0, 41.0], [43.5, 41.8], [42.0, 42.4], [40.0, 43.2], [38.0, 44.2]]],
  ['m', [[40, 41.2], [43, 41.5], [46.5, 40.8], [46.5, 38.5], [44.5, 37.0], [40, 37.8], [38, 38.5], [38.5, 40.5]]],
  ['m', [[29.5, 37.0], [32, 36.5], [34.5, 36.8], [36.5, 37.5], [38.5, 38.0], [38.5, 38.8], [36.0, 38.3], [33, 37.4], [30, 37.6]]],
  ['m', [[31.5, 41.0], [36, 41.3], [40, 40.8], [41.5, 41.2], [41, 40.3], [36, 40.3], [32, 40.5]]],
  ['m', [[44.5, 37.5], [46.5, 35.5], [48.0, 33.5], [50.0, 31.5], [51.5, 30.0], [53, 30], [50, 33], [48, 35.5], [46, 37.8]]],
  ['m', [[48, 37.5], [50, 36.5], [53, 36.3], [56, 37.2], [55, 36], [51, 35.6], [48.5, 36.5]]],
  ['m', [[57.5, 66], [60.8, 66], [60.8, 55], [59.5, 52], [58.5, 51], [57.5, 52], [58.5, 55], [58.5, 60]]],
  ['m', [[-9.8, 30.6], [-7, 31.4], [-4.5, 32.3], [-2.0, 33.0], [1.0, 34.3], [4, 35.2], [7.5, 35.5], [9, 35.8], [8, 34.6], [4, 34.4], [0, 33.6], [-3, 32.0], [-6.5, 30.6], [-9.5, 29.8]]],
  ['m', [[-5.5, 35.2], [-3.0, 35.0], [-3.0, 34.6], [-5.5, 34.7]]],
  ['m', [[1.0, 36.4], [5, 36.6], [8.5, 36.6], [8.5, 36.0], [4, 35.9], [1, 35.8]]],
  ['m', [[2.0, 45.9], [3.8, 46.0], [4.6, 45.0], [3.8, 44.0], [2.3, 44.3], [1.8, 45.0]]],
];

function pip(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function bbox(ring) { let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of ring) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); } return a; }

const gj = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const parts = []; // {code, outer, holes, bb}
for (const f of gj.features) {
  const a3 = f.properties.ADM0_A3; const code = MODERN[a3];
  if (!code) continue;
  const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys) parts.push({ a3, outer: p[0], holes: p.slice(1), bb: bbox(p[0]) });
}

const N = cols * rows;
const modern = new Array(N).fill(null);
const ll = new Array(N);
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const i = r * cols + c; const [x, y] = center(c, r); const [lon, lat] = unproj(x, y); ll[i] = [lon, lat];
  for (const pt of parts) {
    if (lon < pt.bb[0] || lon > pt.bb[2] || lat < pt.bb[1] || lat > pt.bb[3]) continue;
    if (pip([lon, lat], pt.outer) && !pt.holes.some(h => pip([lon, lat], h))) { modern[i] = pt.a3; break; }
  }
}
// make sure sizeable islands get at least one hex
function areaKm2(ring) { let a = 0; const pr = ring.map(p => proj(p[0], p[1])); for (let i = 0, j = pr.length - 1; i < pr.length; j = i++) a += (pr[j][0] + pr[i][0]) * (pr[j][1] - pr[i][1]); return Math.abs(a / 2); }
let added = 0;
for (const pt of parts) {
  const a = areaKm2(pt.outer); if (a < 250) continue;
  const pr = pt.outer.map(p => proj(p[0], p[1]));
  const cx = pr.reduce((s, p) => s + p[0], 0) / pr.length, cy = pr.reduce((s, p) => s + p[1], 0) / pr.length;
  const r = Math.round((cy - ymin) / H), c = Math.round((cx - xmin) / W - 0.5 * (r & 1));
  if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
  // any hex center already inside this part?
  let hit = false;
  for (let i = 0; i < N && !hit; i++) { const [lon, lat] = ll[i]; if (modern[i] === pt.a3 && lon >= pt.bb[0] && lon <= pt.bb[2] && lat >= pt.bb[1] && lat <= pt.bb[3] && pip([lon, lat], pt.outer)) hit = true; }
  if (!hit && !modern[r * cols + c]) { modern[r * cols + c] = pt.a3; added++; }
}

const nat = new Array(N).fill('');
for (let i = 0; i < N; i++) if (modern[i]) {
  let code = MODERN[modern[i]];
  for (const o of OVERRIDES) if (o.from.includes(modern[i]) && pip(ll[i], o.poly)) code = o.to;
  nat[i] = code;
}
// ---- hand clean-ups of the rasterised coastline (game-play readability)
function hexNear(lon, lat) {
  const [x, y] = proj(lon, lat); let best = -1, bd = 1e18;
  for (let i = 0; i < N; i++) { const [hx, hy] = center(i % cols, (i / cols) | 0); const d = (hx - x) ** 2 + (hy - y) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
const toSea = [[-6.24, 55.51], // Kintyre: keeps Great Britain and Ireland separate islands
  [8.86, 54.63], [10.96, 54.83], // North Frisia and Lolland: Jutland joins Germany at one hex only
  [26.58, 40.26], [27.03, 40.77], // Dardanelles open between the Aegean and the Sea of Marmara
  [23.28, 36.08]]; // Kythira: Crete is an island, not joined to the Peloponnese
for (const [lon, lat] of toSea) nat[hexNear(lon, lat)] = '';
nat[hexNear(8.2, 53.5)] = 'GER'; // fill the Jade/Weser notch: a short, straight German North Sea coast
for (const p of [[23.65, 35.53], [24.4, 35.5], [25.2, 35.47], [24.76, 34.97]]) nat[hexNear(p[0], p[1])] = 'GRE'; // Crete
{ // Greece: mainland and Crete only
  const seen = new Set(), comps = [];
  for (let i = 0; i < N; i++) {
    if (nat[i] !== 'GRE' || seen.has(i)) continue;
    const c = [i]; seen.add(i);
    for (let k = 0; k < c.length; k++) for (const n of nbrs(c[k])) if (nat[n] === 'GRE' && !seen.has(n)) { seen.add(n); c.push(n); }
    comps.push(c);
  }
  comps.sort((a, b) => b.length - a.length);
  const crete = new Set(comps.find(c => c.includes(hexNear(24.4, 35.5))) || []);
  for (const c of comps.slice(1)) if (!c.some(h => crete.has(h))) for (const h of c) nat[h] = '';
}
// Bulgaria had no Aegean coast in 1939 (Western Thrace was Greek)
for (let i = 0; i < N; i++) if (nat[i] === 'BUL' && ll[i][0] < 27 && nbrs(i).some(n => !nat[n])) nat[i] = 'GRE';
const terr = new Array(N).fill('.');
for (let i = 0; i < N; i++) if (nat[i]) {
  let t = 'c'; const [lon, lat] = ll[i];
  for (const [tt, poly] of TERRAIN) if (pip(ll[i], poly)) t = tt;
  terr[i] = t;
}
// deserts: interior hexes of N Africa / Middle East / Central Asia
function nbrs(i) { const r = Math.floor(i / cols), c = i % cols, odd = r & 1; const d = odd ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]]; return d.map(([dc, dr]) => [c + dc, r + dr]).filter(([cc, rr]) => cc >= 0 && rr >= 0 && cc < cols && rr < rows).map(([cc, rr]) => rr * cols + cc); }
for (let i = 0; i < N; i++) if (nat[i] && terr[i] === 'c') {
  const [lon, lat] = ll[i]; const coastal = nbrs(i).some(j => !nat[j]);
  const nile = lon > 30.2 && lon < 32.6 && lat > 26 && (lat > 29.9 || Math.abs(lon - (31.2 + (lat - 27) * 0.0)) < 0.6);
  let desert = false;
  if (lat < 33.5 && lon > -13 && lon < 36.3 && !coastal && !nile) desert = true;
  if (lat < 30.6 && lon < 36.3 && !nile) desert = true;
  if (lat < 34.8 && lon >= 36.3 && lon < 48.5 && !(lat > 32.5 && lat < 34.5 && lon > 43 && lon < 45.5)) desert = true;
  if (lat < 47.5 && lon > 52.5) desert = true;
  if (lat < 34.5 && lon > 50) desert = true;
  if (desert) terr[i] = 'd';
}

// Luxembourg is smaller than a hex: give it the hex nearest its capital
{ const p = proj(6.13, 49.61); const r = Math.round((p[1] - ymin) / H), c = Math.round((p[0] - xmin) / W - 0.5 * (r & 1)); nat[r * cols + c] = 'LUX'; }
const CH = '.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const natStr = nat.map(c => CH[CODES.indexOf(c)]).join('');
const out = { cols, rows, S, xmin, ymin, lon0: LON0, lat0: LAT0, codes: CODES, chars: CH, terrain: terr.join(''), nat: natStr };
fs.writeFileSync(path.join(__dirname, '..', 'js', 'mapdata.js'), '// Generated by tools/build-map.js from Natural Earth 1:50m data (public domain). Do not edit.\nwindow.MAPDATA = ' + JSON.stringify(out) + ';\n');
const count = c => nat.filter(x => x === c).length;
console.log({ cols, rows, hexes: N, land: nat.filter(Boolean).length, islandsAdded: added, BEL: count('BEL'), NLD: count('NLD'), LUX: count('LUX'), GER: count('GER'), FRA: count('FRA'), UK: count('UK') });
