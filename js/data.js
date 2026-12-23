// Static game data: factions, unit types, cities, scenarios.
'use strict';

const POWERS = ['GER', 'ITA', 'UK', 'FRA', 'USSR', 'USA'];
const AXIS = ['GER', 'ITA'];

const FACTIONS = {
  GER: { name: 'Germany', color: '#7d8591', land: '#b9bec6' },
  ITA: { name: 'Italy', color: '#3d8f5a', land: '#9ccaa6' },
  UK: { name: 'United Kingdom', color: '#b8925a', land: '#e2cfa8' },
  FRA: { name: 'France', color: '#4f74c8', land: '#a9bde9' },
  USSR: { name: 'Soviet Union', color: '#bf3f3a', land: '#e6a3a0' },
  USA: { name: 'United States', color: '#8f9a2e', land: '#d0d78e' },
  POL: { name: 'Poland', color: '#c76b9c', land: '#efc3da' },
  BEL: { name: 'Belgium', color: '#c9a92a', land: '#f2e39a' },
  NLD: { name: 'Netherlands', color: '#e07b28', land: '#f6c69c' },
  LUX: { name: 'Luxembourg', color: '#a47cc0', land: '#dccbe8' },
  DEN: { name: 'Denmark', color: '#d35d5d', land: '#f1b9b9' },
  NOR: { name: 'Norway', color: '#9c4f4f', land: '#d9b4b4' },
  SWE: { name: 'Sweden', color: '#4f8fbf', land: '#bcd8ec' },
  FIN: { name: 'Finland', color: '#6e8fa8', land: '#dfe9f0' },
  EST: { name: 'Estonia', color: '#5c7fa3', land: '#c4d3e2' },
  LAT: { name: 'Latvia', color: '#8c4a5a', land: '#dcbcc4' },
  LIT: { name: 'Lithuania', color: '#a6a23a', land: '#e3e1a6' },
  SLK: { name: 'Slovakia', color: '#6d6d8f', land: '#cfcfe0' },
  HUN: { name: 'Hungary', color: '#8d6e4f', land: '#d9c6b2' },
  ROM: { name: 'Romania', color: '#c9a400', land: '#f3df8f' },
  BUL: { name: 'Bulgaria', color: '#4f9a5f', land: '#b8dfbf' },
  YUG: { name: 'Yugoslavia', color: '#7a5cb0', land: '#d0c3e8' },
  GRE: { name: 'Greece', color: '#2f9ac9', land: '#b6e0f2' },
  TUR: { name: 'Turkey', color: '#c25a6a', land: '#efc0c7' },
  SPA: { name: 'Spain', color: '#d08c2f', land: '#f4d6a8' },
  POR: { name: 'Portugal', color: '#6f9f3f', land: '#cde3b4' },
  SWI: { name: 'Switzerland', color: '#d04040', land: '#f2c4c4' },
  IRE: { name: 'Ireland', color: '#3f9f5f', land: '#bde6c8' },
  IRN: { name: 'Iran', color: '#9a7f6a', land: '#e2d6cc' },
  SAU: { name: 'Saudi Arabia', color: '#a89a6a', land: '#ece3c6' },
  NEU: { name: 'Neutral', color: '#999999', land: '#e4e4e4' },
  VIC: { name: 'Vichy France', color: '#7880b8', land: '#cdd1ec' },
};
// map nationality code -> owning faction (colonies and annexed lands)
const NAT_FACTION = { ITC: 'ITA', UKC: 'UK', FRC: 'FRA', ALB: 'ITA' };
const NAT_NAME = { ITC: 'Italian colony', UKC: 'British Empire', FRC: 'French colony', ALB: 'Albania (Italian)' };

const UNIT_TYPES = {
  inf: { name: 'Infantry', dom: 'land', a: 3, d: 4, m: 3, cost: 8 },
  arm: { name: 'Armour', dom: 'land', a: 6, d: 4, m: 5, cost: 14 },
  art: { name: 'Artillery', dom: 'land', a: 3, d: 2, m: 2, cost: 10 },
  ftr: { name: 'Fighter squadron', dom: 'air', a: 3, d: 5, m: 8, cost: 12 },
  bmr: { name: 'Bomber squadron', dom: 'air', a: 3, d: 2, m: 10, cost: 14 },
  dd: { name: 'Destroyer', dom: 'sea', a: 3, d: 3, m: 8, cost: 10 },
  sub: { name: 'Submarine', dom: 'sea', a: 4, d: 2, m: 6, cost: 10 },
  bb: { name: 'Battleship', dom: 'sea', a: 7, d: 7, m: 5, cost: 22 },
  cv: { name: 'Aircraft carrier', dom: 'sea', a: 6, d: 4, m: 6, cost: 24 },
};
const UNIT_ORDER = ['inf', 'arm', 'art', 'ftr', 'bmr', 'dd', 'sub', 'bb', 'cv'];
const MINORS = Object.keys(FACTIONS).filter(f => !POWERS.includes(f));

// national / period modifiers to the base unit values
function unitStats(t, f, y) {
  const b = UNIT_TYPES[t]; let a = b.a, d = b.d, m = b.m;
  const minor = !POWERS.includes(f);
  if (minor && b.dom === 'land') { a -= 1; d -= 1; }
  if (f === 'FIN' && t === 'inf') { a += 1; d += 1; }
  if (f === 'SWI' && t === 'inf') { d += 1; }
  if (f === 'GER' && t === 'arm') { a += 1; m += 1; }
  if (f === 'GER' && t === 'inf' && y >= 1943) { d += 0; }
  if (f === 'ITA' && b.dom === 'land') { a -= 1; d -= 1; }
  if (f === 'USSR' && t === 'inf' && y < 1943) { a -= 1; }
  if (f === 'USSR' && t === 'arm' && y < 1942) { a -= 1; }
  if (f === 'USSR' && t === 'arm' && y >= 1943) { a += 1; }
  if (f === 'USA' && t === 'bmr') { a += 1; }
  if (f === 'UK' && t === 'ftr') { d += 1; }
  return { a: Math.max(1, a), d: Math.max(1, d), m };
}

// [name, lon, lat, nat, value, flags]  flags: C capital, O objective, X fortress, F force hex to this nationality
const CITIES = [
  ['Berlin', 13.4, 52.5, 'GER', 4, 'CO'], ['Hamburg', 10.0, 53.55, 'GER', 3, ''], ['Wilhelmshaven', 8.1, 53.5, 'GER', 1, ''],
  ['Kiel', 10.13, 54.32, 'GER', 1, ''], ['Essen', 7.0, 51.45, 'GER', 4, ''], ['Cologne', 6.96, 50.94, 'GER', 2, ''],
  ['Frankfurt', 8.68, 50.11, 'GER', 1, ''], ['Stuttgart', 9.18, 48.78, 'GER', 1, ''], ['Munich', 11.58, 48.14, 'GER', 2, ''],
  ['Nuremberg', 11.08, 49.45, 'GER', 1, ''], ['Leipzig', 12.37, 51.34, 'GER', 2, ''], ['Breslau', 17.04, 51.11, 'GER', 2, ''],
  ['Stettin', 14.55, 53.43, 'GER', 1, ''], ['Königsberg', 20.5, 54.7, 'GER', 1, ''], ['Vienna', 16.37, 48.2, 'GER', 3, 'O'],
  ['Prague', 14.42, 50.08, 'GER', 2, ''], ['Danzig', 18.65, 54.35, 'GER', 1, ''],
  ['Rome', 12.5, 41.9, 'ITA', 3, 'CO'], ['Milan', 9.19, 45.46, 'ITA', 3, ''], ['Turin', 7.68, 45.07, 'ITA', 2, ''],
  ['Genoa', 8.93, 44.4, 'ITA', 1, ''], ['Venice', 12.33, 45.44, 'ITA', 1, ''], ['Naples', 14.27, 40.85, 'ITA', 2, ''],
  ['Taranto', 17.24, 40.47, 'ITA', 1, ''], ['Palermo', 13.36, 38.12, 'ITA', 1, ''], ['Cagliari', 9.11, 39.22, 'ITA', 0, ''],
  ['Trieste', 13.77, 45.65, 'ITA', 1, ''], ['Bologna', 11.34, 44.49, 'ITA', 1, ''], ['Tirana', 19.82, 41.33, 'ALB', 0, ''],
  ['Tripoli', 13.18, 32.89, 'ITC', 1, ''], ['Benghazi', 20.07, 32.12, 'ITC', 1, ''], ['Tobruk', 23.96, 32.08, 'ITC', 0, 'X'],
  ['Rhodes', 28.22, 36.43, 'ITC', 0, ''],
  ['London', -0.13, 51.5, 'UK', 5, 'CO'], ['Birmingham', -1.9, 52.48, 'UK', 3, ''], ['Manchester', -2.24, 53.48, 'UK', 3, ''],
  ['Liverpool', -2.98, 53.4, 'UK', 1, ''], ['Glasgow', -4.25, 55.86, 'UK', 2, ''], ['Newcastle', -1.6, 54.97, 'UK', 1, ''],
  ['Portsmouth', -1.09, 50.8, 'UK', 1, ''], ['Plymouth', -4.14, 50.37, 'UK', 0, ''], ['Scapa Flow', -3.1, 58.9, 'UK', 0, ''],
  ['Belfast', -5.93, 54.6, 'UK', 1, ''], ['Edinburgh', -3.2, 55.95, 'UK', 1, ''],
  ['Gibraltar', -5.35, 36.14, 'UKC', 0, 'XF'], ['Malta', 14.51, 35.9, 'UKC', 0, 'XF'], ['Alexandria', 29.92, 31.2, 'UKC', 2, 'O'],
  ['Cairo', 31.24, 30.04, 'UKC', 3, 'O'], ['Port Said', 32.3, 31.26, 'UKC', 1, ''], ['Haifa', 35.0, 32.8, 'UKC', 1, ''],
  ['Jerusalem', 35.2, 31.77, 'UKC', 0, ''], ['Baghdad', 44.36, 33.31, 'UKC', 1, ''], ['Basra', 47.8, 30.5, 'UKC', 1, ''],
  ['Mosul', 43.1, 36.3, 'UKC', 1, ''], ['Famagusta', 33.9, 35.1, 'UKC', 0, ''], ['Asyut', 31.18, 27.18, 'UKC', 0, ''],
  ['Paris', 2.35, 48.86, 'FRA', 5, 'CO'], ['Lille', 3.06, 50.63, 'FRA', 2, ''], ['Lyon', 4.83, 45.76, 'FRA', 2, ''],
  ['Marseille', 5.37, 43.3, 'FRA', 2, ''], ['Toulon', 5.93, 43.12, 'FRA', 1, ''], ['Bordeaux', -0.58, 44.84, 'FRA', 1, ''],
  ['Brest', -4.49, 48.39, 'FRA', 1, ''], ['Cherbourg', -1.62, 49.64, 'FRA', 0, ''], ['Le Havre', 0.1, 49.49, 'FRA', 1, ''],
  ['St Nazaire', -2.2, 47.27, 'FRA', 0, ''], ['Strasbourg', 7.75, 48.58, 'FRA', 1, ''], ['Metz', 6.18, 49.12, 'FRA', 1, ''],
  ['Calais', 1.86, 50.95, 'FRA', 0, ''],
  ['Algiers', 3.06, 36.75, 'FRC', 1, ''], ['Oran', -0.64, 35.7, 'FRC', 1, ''], ['Tunis', 10.18, 36.8, 'FRC', 1, ''],
  ['Casablanca', -7.6, 33.57, 'FRC', 1, ''], ['Beirut', 35.5, 33.89, 'FRC', 0, ''], ['Damascus', 36.3, 33.5, 'FRC', 1, ''],
  ['Aleppo', 37.16, 36.2, 'FRC', 0, ''],
  ['Moscow', 37.62, 55.75, 'USSR', 6, 'CO'], ['Leningrad', 30.32, 59.94, 'USSR', 4, 'OX'], ['Stalingrad', 44.5, 48.7, 'USSR', 3, 'O'],
  ['Kiev', 30.52, 50.45, 'USSR', 3, 'O'], ['Kharkov', 36.23, 50.0, 'USSR', 3, ''], ['Odessa', 30.73, 46.48, 'USSR', 1, ''],
  ['Sevastopol', 33.52, 44.6, 'USSR', 1, 'X'], ['Rostov', 39.7, 47.23, 'USSR', 2, ''], ['Minsk', 27.56, 53.9, 'USSR', 1, ''],
  ['Smolensk', 32.04, 54.78, 'USSR', 1, ''], ['Gorky', 44.0, 56.3, 'USSR', 3, ''], ['Kuibyshev', 50.1, 53.2, 'USSR', 2, ''],
  ['Kazan', 49.1, 55.8, 'USSR', 1, ''], ['Magnitogorsk', 59.0, 53.4, 'USSR', 2, ''], ['Baku', 49.87, 40.4, 'USSR', 3, 'O'],
  ['Grozny', 45.7, 43.3, 'USSR', 1, ''], ['Maikop', 40.1, 44.6, 'USSR', 1, ''], ['Tbilisi', 44.8, 41.7, 'USSR', 1, ''],
  ['Novorossiysk', 37.77, 44.72, 'USSR', 0, ''], ['Voronezh', 39.2, 51.66, 'USSR', 1, ''], ['Tula', 37.6, 54.2, 'USSR', 1, ''],
  ['Yaroslavl', 39.9, 57.6, 'USSR', 1, ''], ['Saratov', 46.0, 51.5, 'USSR', 1, ''], ['Astrakhan', 48.03, 46.35, 'USSR', 0, ''],
  ['Ufa', 55.97, 54.73, 'USSR', 1, ''], ['Orenburg', 55.1, 51.77, 'USSR', 1, ''], ['Perm', 56.25, 58.0, 'USSR', 2, ''],
  ['Vologda', 39.9, 59.2, 'USSR', 0, ''], ['Dnepropetrovsk', 35.0, 48.45, 'USSR', 2, ''], ['Stalino', 37.8, 48.0, 'USSR', 2, ''],
  ['Sverdlovsk', 60.6, 56.84, 'USSR', 3, ''], ['Novgorod', 31.27, 58.52, 'USSR', 0, ''], ['Kalinin', 35.9, 56.86, 'USSR', 1, ''],
  ['Warsaw', 21.0, 52.23, 'POL', 2, 'CO'], ['Kraków', 19.94, 50.06, 'POL', 1, ''], ['Lwów', 24.03, 49.84, 'POL', 1, ''],
  ['Gdynia', 18.53, 54.52, 'POL', 0, ''], ['Wilno', 25.28, 54.69, 'POL', 0, ''], ['Brest-Litovsk', 23.7, 52.1, 'POL', 0, ''],
  ['Poznań', 16.93, 52.41, 'POL', 1, ''],
  ['Brussels', 4.35, 50.85, 'BEL', 2, 'CO'], ['Antwerp', 4.4, 51.22, 'BEL', 1, ''], ['Liège', 5.57, 50.63, 'BEL', 1, 'X'],
  ['Amsterdam', 4.9, 52.37, 'NLD', 2, 'CO'], ['Rotterdam', 4.48, 51.92, 'NLD', 1, ''], ['Luxembourg', 6.13, 49.61, 'LUX', 0, 'CF'],
  ['Copenhagen', 12.57, 55.68, 'DEN', 1, 'CO'], ['Oslo', 10.75, 59.91, 'NOR', 1, 'CO'], ['Bergen', 5.32, 60.39, 'NOR', 0, ''],
  ['Trondheim', 10.4, 63.43, 'NOR', 0, ''], ['Stavanger', 5.73, 58.97, 'NOR', 0, ''],
  ['Stockholm', 18.07, 59.33, 'SWE', 2, 'C'], ['Gothenburg', 11.97, 57.71, 'SWE', 1, ''], ['Malmö', 13.0, 55.6, 'SWE', 0, ''],
  ['Helsinki', 24.94, 60.17, 'FIN', 1, 'C'], ['Turku', 22.27, 60.45, 'FIN', 0, ''], ['Viipuri', 28.73, 60.71, 'FIN', 0, ''],
  ['Tallinn', 24.75, 59.44, 'EST', 0, 'C'], ['Riga', 24.1, 56.95, 'LAT', 1, 'C'], ['Kaunas', 23.9, 54.9, 'LIT', 0, 'C'],
  ['Bratislava', 17.1, 48.15, 'SLK', 0, 'C'], ['Budapest', 19.04, 47.5, 'HUN', 2, 'CO'], ['Bucharest', 26.1, 44.43, 'ROM', 2, 'CO'],
  ['Ploesti', 26.02, 44.94, 'ROM', 3, ''], ['Constanța', 28.63, 44.17, 'ROM', 0, ''], ['Cluj', 23.6, 46.77, 'ROM', 0, ''],
  ['Chișinău', 28.86, 47.0, 'ROM', 0, ''], ['Sofia', 23.32, 42.7, 'BUL', 1, 'C'], ['Varna', 27.91, 43.21, 'BUL', 0, ''],
  ['Belgrade', 20.46, 44.8, 'YUG', 1, 'CO'], ['Zagreb', 15.98, 45.81, 'YUG', 1, ''], ['Sarajevo', 18.41, 43.86, 'YUG', 0, ''],
  ['Split', 16.44, 43.51, 'YUG', 0, ''], ['Skopje', 21.43, 42.0, 'YUG', 0, ''], ['Athens', 23.73, 37.98, 'GRE', 1, 'CO'],
  ['Salonika', 22.94, 40.64, 'GRE', 1, ''], ['Heraklion', 25.14, 35.34, 'GRE', 0, ''], ['Ankara', 32.86, 39.93, 'TUR', 1, 'C'],
  ['Istanbul', 28.6, 41.15, 'TUR', 2, ''], ['Izmir', 27.14, 38.42, 'TUR', 1, ''], ['Adana', 35.3, 37.0, 'TUR', 0, ''],
  ['Erzurum', 41.27, 39.9, 'TUR', 0, ''], ['Trabzon', 39.7, 41.0, 'TUR', 0, ''], ['Madrid', -3.7, 40.42, 'SPA', 2, 'C'],
  ['Barcelona', 2.17, 41.39, 'SPA', 1, ''], ['Valencia', -0.38, 39.47, 'SPA', 0, ''], ['Seville', -5.98, 37.39, 'SPA', 1, ''],
  ['Bilbao', -2.93, 43.26, 'SPA', 1, ''], ['La Coruña', -8.4, 43.37, 'SPA', 0, ''], ['Tetuán', -5.36, 35.57, 'SPA', 0, ''],
  ['Lisbon', -9.14, 38.72, 'POR', 1, 'C'], ['Porto', -8.61, 41.15, 'POR', 0, ''], ['Bern', 7.45, 46.95, 'SWI', 1, 'C'],
  ['Zurich', 8.54, 47.37, 'SWI', 1, ''], ['Dublin', -6.26, 53.35, 'IRE', 1, 'C'], ['Cork', -8.47, 51.9, 'IRE', 0, ''],
  ['Tehran', 51.39, 35.69, 'IRN', 1, 'C'], ['Abadan', 48.3, 30.35, 'IRN', 1, ''], ['Tabriz', 46.3, 38.08, 'IRN', 0, ''],
];
const CAPITAL_OF = {}; CITIES.forEach(c => { if (c[5].includes('C')) CAPITAL_OF[NAT_FACTION[c[3]] || c[3]] = c[0]; });

// fortified regions: [natCode, polygon]
const FORT_ZONES = [
  ['FRA', [[5.5, 49.6], [8.3, 49.1], [7.6, 47.5], [7.2, 47.5], [7.3, 48.6], [5.5, 49.3]]],
  ['GER', [[5.9, 51.0], [6.6, 51.0], [8.5, 49.2], [8.2, 47.6], [7.4, 47.6], [6.2, 49.6]]],
  ['FIN', [[28.3, 60.1], [30.3, 60.1], [30.3, 61.0], [28.3, 61.0]]],
];

// Unit placement entries: [faction, type, count, lon, lat]
const SCENARIOS = {
  '1939-09': {
    title: '1 September 1939 — Invasion of Poland', y: 1939, m: 9,
    blurb: 'Germany invades Poland. Britain and France declare war. Italy, the USSR and the USA are neutral; the USSR and Germany have a non-aggression pact.',
    wars: [['GER', 'UK'], ['GER', 'FRA'], ['GER', 'POL']],
    minorAllies: { POL: 'UK', SLK: 'GER' },
    control: [],
    treasury: { GER: 24, ITA: 12, UK: 22, FRA: 18, USSR: 20, USA: 20 },
    units: [
      ['GER', 'inf', 3, 16.5, 53.6], ['GER', 'arm', 1, 16.8, 53.3], ['GER', 'inf', 2, 20.5, 54.0], ['GER', 'arm', 1, 21.0, 53.6],
      ['GER', 'inf', 4, 17.5, 50.8], ['GER', 'arm', 3, 18.0, 50.5], ['GER', 'art', 1, 18.3, 50.2], ['SLK', 'inf', 1, 19.5, 49.1],
      ['GER', 'inf', 1, 19.8, 49.3], ['GER', 'inf', 4, 7.0, 49.6], ['GER', 'art', 1, 7.4, 49.2], ['GER', 'inf', 1, 6.5, 51.2], ['GER', 'inf', 2, 8.0, 48.3], ['GER', 'inf', 1, 6.5, 50.4],
      ['GER', 'inf', 1, 13.4, 52.5], ['GER', 'ftr', 2, 16.0, 52.0], ['GER', 'bmr', 3, 15.5, 51.0], ['GER', 'ftr', 1, 8.5, 50.5],
      ['GER', 'bb', 1, 7.8, 54.3], ['GER', 'dd', 2, 8.2, 54.0], ['GER', 'sub', 3, 7.0, 55.0],
      ['POL', 'inf', 2, 18.0, 53.2], ['POL', 'inf', 1, 17.0, 52.4], ['POL', 'inf', 2, 19.0, 51.2], ['POL', 'inf', 1, 20.5, 52.8],
      ['POL', 'inf', 1, 21.0, 52.2], ['POL', 'inf', 1, 19.9, 50.1], ['POL', 'arm', 1, 18.5, 52.0], ['POL', 'ftr', 1, 21.0, 52.3],
      ['FRA', 'inf', 5, 6.5, 49.2], ['FRA', 'inf', 3, 3.5, 50.3], ['FRA', 'arm', 2, 4.5, 49.6], ['FRA', 'art', 2, 6.0, 49.0],
      ['FRA', 'inf', 1, 7.0, 44.5], ['FRA', 'inf', 1, 2.35, 48.86], ['FRA', 'ftr', 2, 3.0, 49.3], ['FRA', 'bmr', 1, 2.0, 48.5],
      ['FRA', 'bb', 1, -5.0, 48.2], ['FRA', 'bb', 1, 6.0, 42.8], ['FRA', 'dd', 2, 5.5, 42.5], ['FRA', 'sub', 1, -3.5, 47.0],
      ['FRA', 'inf', 1, 10.2, 36.5], ['FRA', 'inf', 1, 3.0, 36.6], ['FRA', 'inf', 1, 36.0, 33.6],
      ['UK', 'inf', 1, 3.2, 50.5], ['UK', 'inf', 2, -0.5, 51.6], ['UK', 'inf', 1, -3.5, 56.0], ['UK', 'arm', 1, -1.5, 52.0],
      ['UK', 'ftr', 3, -0.5, 51.8], ['UK', 'bmr', 2, -1.0, 53.0], ['UK', 'bb', 2, -2.5, 59.2], ['UK', 'cv', 1, -2.0, 59.5],
      ['UK', 'dd', 2, 1.0, 51.0], ['UK', 'sub', 1, 2.0, 53.5], ['UK', 'bb', 1, -5.0, 36.0], ['UK', 'bb', 1, 29.5, 31.8],
      ['UK', 'cv', 1, 28.5, 32.2], ['UK', 'dd', 2, 14.0, 35.5], ['UK', 'inf', 2, 29.0, 30.8], ['UK', 'arm', 1, 27.0, 31.0],
      ['UK', 'inf', 1, 35.2, 31.8], ['UK', 'inf', 1, 14.51, 35.9],
      ['ITA', 'inf', 3, 7.5, 45.0], ['ITA', 'inf', 1, 12.5, 41.9], ['ITA', 'inf', 1, 13.8, 45.8], ['ITA', 'inf', 1, 19.8, 41.3],
      ['ITA', 'inf', 3, 13.0, 32.7], ['ITA', 'inf', 1, 23.0, 32.0], ['ITA', 'arm', 1, 11.0, 45.0], ['ITA', 'art', 1, 9.2, 45.4],
      ['ITA', 'ftr', 2, 12.0, 43.0], ['ITA', 'bmr', 2, 14.5, 40.8], ['ITA', 'bb', 2, 17.0, 39.9], ['ITA', 'bb', 1, 9.5, 43.8],
      ['ITA', 'dd', 3, 14.0, 37.5], ['ITA', 'sub', 3, 16.0, 38.0],
      ['USSR', 'inf', 5, 27.8, 54.0], ['USSR', 'inf', 5, 27.5, 50.5], ['USSR', 'inf', 2, 29.5, 59.7], ['USSR', 'inf', 2, 37.6, 55.7],
      ['USSR', 'inf', 2, 30.0, 47.5], ['USSR', 'inf', 1, 44.8, 41.7], ['USSR', 'arm', 2, 29.0, 52.5], ['USSR', 'arm', 1, 30.5, 50.4],
      ['USSR', 'art', 2, 30.0, 54.5], ['USSR', 'ftr', 2, 31.0, 53.0], ['USSR', 'bmr', 2, 34.0, 52.0],
      ['USSR', 'bb', 1, 29.0, 60.0], ['USSR', 'dd', 1, 33.0, 44.0], ['USSR', 'sub', 2, 28.0, 59.9], ['USSR', 'sub', 1, 31.0, 44.5],
      ['USA', 'bb', 1, -11.5, 46.0], ['USA', 'cv', 1, -11.5, 47.0],
      ...minorGarrisons(['POL']),
    ],
  },
  '1940-04': {
    title: '1 April 1940 — The Phoney War ends', y: 1940, m: 4,
    blurb: 'Poland is partitioned between Germany and the USSR, and Finland has lost the Karelian Isthmus. Germany prepares to strike Scandinavia and the West. Italy enters the war in June.',
    wars: [['GER', 'UK'], ['GER', 'FRA']],
    minorAllies: { SLK: 'GER' },
    control: ['partitionPoland', 'finnishWinterWar'],
    removeMinors: ['POL'],
    treasury: { GER: 30, ITA: 16, UK: 26, FRA: 22, USSR: 26, USA: 30 },
    units: [
      ['GER', 'inf', 4, 6.5, 50.8], ['GER', 'inf', 4, 6.8, 49.8], ['GER', 'arm', 4, 6.9, 50.2], ['GER', 'arm', 1, 7.0, 51.6],
      ['GER', 'inf', 3, 7.6, 48.8], ['GER', 'art', 2, 7.2, 49.4], ['GER', 'inf', 2, 9.5, 54.6], ['GER', 'inf', 3, 20.5, 52.5],
      ['GER', 'inf', 1, 22.0, 50.5], ['GER', 'inf', 1, 13.4, 52.5], ['GER', 'ftr', 3, 7.5, 50.8], ['GER', 'bmr', 4, 8.5, 51.0],
      ['GER', 'ftr', 1, 10.0, 53.5], ['GER', 'bb', 1, 8.0, 54.2], ['GER', 'dd', 3, 9.0, 55.0], ['GER', 'sub', 4, 6.0, 56.0],
      ['FRA', 'inf', 5, 6.6, 49.2], ['FRA', 'inf', 3, 4.2, 50.0], ['FRA', 'inf', 1, 2.9, 50.7], ['FRA', 'arm', 3, 4.0, 49.5],
      ['FRA', 'art', 2, 6.0, 48.9], ['FRA', 'inf', 1, 7.0, 44.6], ['FRA', 'inf', 1, 2.35, 48.86], ['FRA', 'ftr', 2, 3.0, 49.3],
      ['FRA', 'bmr', 1, 2.0, 48.5], ['FRA', 'bb', 1, -5.0, 48.2], ['FRA', 'bb', 1, 6.0, 42.8], ['FRA', 'dd', 2, 5.5, 42.5],
      ['FRA', 'sub', 1, -3.5, 47.0], ['FRA', 'inf', 1, 10.2, 36.5], ['FRA', 'inf', 1, 3.0, 36.6], ['FRA', 'inf', 1, 36.0, 33.6],
      ['UK', 'inf', 3, 3.0, 50.6], ['UK', 'arm', 1, 3.4, 50.4], ['UK', 'inf', 2, -0.5, 51.6], ['UK', 'inf', 1, -3.5, 56.0],
      ['UK', 'ftr', 3, -0.5, 51.8], ['UK', 'bmr', 2, -1.0, 53.0], ['UK', 'bb', 2, -2.5, 59.2], ['UK', 'cv', 1, -2.0, 59.5],
      ['UK', 'dd', 3, 1.0, 51.0], ['UK', 'sub', 1, 2.0, 55.5], ['UK', 'bb', 1, -5.0, 36.0], ['UK', 'bb', 1, 29.5, 31.8],
      ['UK', 'cv', 1, 28.5, 32.2], ['UK', 'dd', 2, 14.0, 35.5], ['UK', 'inf', 2, 29.0, 30.8], ['UK', 'arm', 1, 27.0, 31.0],
      ['UK', 'inf', 1, 35.2, 31.8], ['UK', 'inf', 1, 14.51, 35.9],
      ['ITA', 'inf', 3, 7.5, 45.0], ['ITA', 'inf', 1, 12.5, 41.9], ['ITA', 'inf', 1, 13.8, 45.8], ['ITA', 'inf', 2, 19.8, 41.0],
      ['ITA', 'inf', 3, 13.0, 32.7], ['ITA', 'inf', 2, 23.0, 32.0], ['ITA', 'arm', 1, 11.0, 45.0], ['ITA', 'art', 1, 9.2, 45.4],
      ['ITA', 'ftr', 2, 12.0, 43.0], ['ITA', 'bmr', 2, 14.5, 40.8], ['ITA', 'bb', 2, 17.0, 39.9], ['ITA', 'bb', 1, 9.5, 43.8],
      ['ITA', 'dd', 3, 14.0, 37.5], ['ITA', 'sub', 3, 16.0, 38.0],
      ['USSR', 'inf', 6, 24.5, 52.5], ['USSR', 'inf', 4, 24.5, 49.8], ['USSR', 'inf', 3, 29.0, 60.6], ['USSR', 'inf', 2, 37.6, 55.7],
      ['USSR', 'inf', 2, 29.5, 47.5], ['USSR', 'inf', 1, 44.8, 41.7], ['USSR', 'arm', 2, 26.0, 52.5], ['USSR', 'arm', 1, 26.0, 50.0],
      ['USSR', 'art', 2, 28.0, 54.0], ['USSR', 'ftr', 2, 29.0, 53.0], ['USSR', 'bmr', 2, 32.0, 52.0],
      ['USSR', 'bb', 1, 29.0, 60.0], ['USSR', 'dd', 1, 33.0, 44.0], ['USSR', 'sub', 2, 28.0, 59.9], ['USSR', 'sub', 1, 31.0, 44.5],
      ['USA', 'bb', 1, -11.5, 46.0], ['USA', 'cv', 1, -11.5, 47.0], ['USA', 'dd', 1, -11.5, 45.0],
      ...minorGarrisons(['POL']),
    ],
  },
  '1941-06': {
    title: '1 June 1941 — Barbarossa', y: 1941, m: 6,
    blurb: 'France has fallen (Vichy France is neutral), the Low Countries, Denmark, Norway, Yugoslavia and Greece are occupied. Germany and its allies invade the USSR this month. Rommel besieges Tobruk. The USA is neutral until December 1941.',
    wars: [['GER', 'UK'], ['ITA', 'UK'], ['GER', 'USSR'], ['ITA', 'USSR'], ['GER', 'FRA'], ['ITA', 'FRA']],
    minorAllies: { SLK: 'GER', HUN: 'GER', ROM: 'GER', FIN: 'GER', BUL: 'GER' },
    control: ['partitionPoland', 'finnishWinterWar', 'sovietBaltic', 'sovietBessarabia', 'viennaAward', 'fallOfFrance', 'axisWest', 'axisBalkans', 'tobruk'],
    removeMinors: ['POL', 'BEL', 'NLD', 'LUX', 'DEN', 'NOR', 'YUG', 'GRE', 'EST', 'LAT', 'LIT'],
    exile: ['FRA'],
    treasury: { GER: 30, ITA: 14, UK: 30, FRA: 6, USSR: 30, USA: 60 },
    units: [
      ['GER', 'inf', 5, 21.5, 53.8], ['GER', 'arm', 2, 22.0, 54.3], ['GER', 'inf', 5, 22.8, 52.3], ['GER', 'arm', 2, 23.0, 51.8],
      ['GER', 'inf', 4, 23.0, 50.3], ['GER', 'arm', 2, 23.5, 50.6], ['GER', 'art', 3, 22.5, 52.8], ['GER', 'ftr', 3, 21.5, 52.0],
      ['GER', 'bmr', 3, 20.5, 52.5], ['GER', 'ftr', 1, 4.0, 50.5], ['GER', 'bmr', 1, 2.0, 50.0], ['GER', 'inf', 3, 0.5, 49.0],
      ['GER', 'inf', 1, 10.4, 61.0], ['GER', 'inf', 1, 22.0, 39.0], ['GER', 'inf', 1, 20.5, 44.0], ['GER', 'arm', 1, 22.0, 32.3],
      ['GER', 'inf', 1, 23.0, 31.8], ['GER', 'sub', 4, -6.0, 52.0], ['GER', 'bb', 1, -3.0, 47.0], ['GER', 'dd', 1, 9.0, 55.0],
      ['ROM', 'inf', 3, 26.8, 47.2], ['HUN', 'inf', 1, 22.8, 48.4], ['SLK', 'inf', 1, 21.5, 49.2], ['FIN', 'inf', 3, 28.0, 61.3],
      ['BUL', 'inf', 1, 25.5, 42.5],
      ['ITA', 'inf', 3, 21.0, 32.3], ['ITA', 'arm', 1, 21.5, 32.0], ['ITA', 'inf', 1, 13.2, 32.8], ['ITA', 'inf', 2, 12.5, 41.9],
      ['ITA', 'inf', 1, 9.0, 45.4], ['ITA', 'inf', 2, 20.0, 40.5], ['ITA', 'inf', 1, 16.5, 43.5], ['ITA', 'ftr', 2, 15.0, 37.5],
      ['ITA', 'bmr', 1, 13.5, 38.0], ['ITA', 'bb', 2, 17.0, 39.9], ['ITA', 'dd', 2, 14.5, 37.0], ['ITA', 'sub', 3, 17.0, 37.0],
      ['USSR', 'inf', 5, 23.5, 55.0], ['USSR', 'inf', 5, 24.0, 53.3], ['USSR', 'inf', 5, 24.5, 51.0], ['USSR', 'inf', 4, 26.5, 49.0],
      ['USSR', 'inf', 2, 28.5, 47.2], ['USSR', 'arm', 2, 25.0, 52.8], ['USSR', 'arm', 2, 25.2, 50.5], ['USSR', 'arm', 1, 24.5, 55.2],
      ['USSR', 'art', 3, 27.0, 53.0], ['USSR', 'inf', 3, 29.5, 60.4], ['USSR', 'inf', 3, 37.6, 55.7], ['USSR', 'inf', 2, 31.0, 50.5],
      ['USSR', 'inf', 1, 44.8, 41.7], ['USSR', 'ftr', 3, 26.0, 53.5], ['USSR', 'bmr', 2, 28.0, 52.0], ['USSR', 'arm', 1, 37.6, 55.5],
      ['USSR', 'bb', 1, 29.0, 60.0], ['USSR', 'dd', 1, 33.0, 44.0], ['USSR', 'sub', 2, 23.0, 58.5], ['USSR', 'sub', 1, 31.0, 44.5],
      ['UK', 'inf', 1, 23.96, 32.08], ['UK', 'inf', 2, 26.5, 31.2], ['UK', 'arm', 2, 27.5, 31.0], ['UK', 'inf', 1, 31.2, 30.0],
      ['UK', 'inf', 1, 35.2, 31.9], ['UK', 'inf', 1, 44.3, 33.3], ['UK', 'inf', 1, 14.51, 35.9], ['UK', 'ftr', 1, 29.5, 30.9],
      ['UK', 'bmr', 1, 30.5, 30.5], ['UK', 'bb', 2, 29.5, 31.8], ['UK', 'cv', 1, 28.5, 32.3], ['UK', 'dd', 2, 25.0, 33.0],
      ['UK', 'bb', 1, -5.0, 36.0], ['UK', 'inf', 4, -1.0, 51.5], ['UK', 'arm', 1, -1.5, 52.0], ['UK', 'ftr', 4, 0.0, 51.8],
      ['UK', 'bmr', 3, -0.5, 53.0], ['UK', 'bb', 2, -2.5, 59.2], ['UK', 'cv', 1, -2.0, 59.5], ['UK', 'dd', 3, -6.0, 55.5],
      ['UK', 'sub', 2, 1.5, 52.0],
      ['FRA', 'inf', 1, 34.8, 32.1], ['FRA', 'dd', 1, -1.0, 50.5],
      ['USA', 'bb', 1, -11.5, 46.0], ['USA', 'cv', 1, -11.5, 47.0], ['USA', 'dd', 1, -11.5, 45.0],
    ],
  },
  '1944-06': {
    title: '1 June 1944 — Overlord and Bagration', y: 1944, m: 6,
    blurb: 'Italy has changed sides; only a German-backed rump Italian state fights on in the north. Allied armies stand in southern Italy and are massed in Britain for the invasion of France. The Red Army is poised to strike in Belorussia.',
    wars: [['GER', 'UK'], ['GER', 'USSR'], ['GER', 'USA'], ['GER', 'FRA'], ['ITA', 'UK'], ['ITA', 'USSR'], ['ITA', 'USA'], ['ITA', 'FRA']],
    minorAllies: { SLK: 'GER', HUN: 'GER', ROM: 'GER', FIN: 'GER', BUL: 'GER' },
    control: ['partitionPoland', 'sovietBaltic', 'sovietBessarabia', 'viennaAward', 'fallOfFrance', 'axisWest', 'axisBalkans', 'allSouthFrance', 'alliedAfrica', 'italy1944', 'eastFront1944', 'iran'],
    removeMinors: ['POL', 'BEL', 'NLD', 'LUX', 'DEN', 'NOR', 'YUG', 'GRE', 'EST', 'LAT', 'LIT', 'IRN'],
    exile: ['FRA'],
    treasury: { GER: 20, ITA: 4, UK: 30, FRA: 10, USSR: 40, USA: 60 },
    units: [
      ['GER', 'inf', 4, 0.0, 49.3], ['GER', 'inf', 3, 2.5, 50.6], ['GER', 'inf', 2, -3.0, 48.2], ['GER', 'arm', 3, 1.5, 49.0],
      ['GER', 'arm', 1, 2.3, 48.8], ['GER', 'inf', 2, 4.0, 44.0], ['GER', 'inf', 1, 4.8, 52.2], ['GER', 'art', 1, 1.0, 50.0],
      ['GER', 'inf', 4, 13.5, 42.2], ['GER', 'arm', 2, 12.6, 42.3], ['GER', 'inf', 1, 11.0, 44.5],
      ['GER', 'inf', 5, 29.0, 55.0], ['GER', 'inf', 4, 29.0, 53.0], ['GER', 'arm', 1, 28.5, 53.5], ['GER', 'inf', 3, 27.5, 57.5],
      ['GER', 'inf', 4, 24.5, 50.0], ['GER', 'arm', 3, 24.0, 50.8], ['GER', 'inf', 2, 26.0, 47.5], ['GER', 'arm', 2, 26.5, 47.8],
      ['GER', 'art', 2, 28.5, 54.0], ['GER', 'inf', 2, 10.5, 60.5], ['GER', 'inf', 3, 20.0, 43.5], ['GER', 'inf', 1, 23.5, 38.2],
      ['GER', 'inf', 1, 9.5, 56.0], ['GER', 'ftr', 3, 8.0, 51.0], ['GER', 'ftr', 1, 22.0, 51.5], ['GER', 'bmr', 1, 21.0, 52.0],
      ['GER', 'sub', 4, -6.0, 47.5], ['GER', 'dd', 1, 9.0, 55.0],
      ['ITA', 'inf', 2, 10.0, 44.8], ['ITA', 'inf', 1, 9.2, 45.5],
      ['ROM', 'inf', 3, 27.5, 47.0], ['HUN', 'inf', 2, 24.0, 48.5], ['FIN', 'inf', 4, 29.0, 61.0], ['SLK', 'inf', 1, 19.0, 49.0],
      ['BUL', 'inf', 1, 23.3, 42.7],
      ['USSR', 'inf', 6, 31.0, 55.0], ['USSR', 'inf', 5, 31.0, 53.5], ['USSR', 'arm', 3, 31.5, 54.2], ['USSR', 'art', 2, 31.2, 54.6],
      ['USSR', 'inf', 4, 26.5, 51.5], ['USSR', 'inf', 5, 26.5, 50.0], ['USSR', 'arm', 3, 27.5, 50.3], ['USSR', 'art', 2, 27.5, 49.5],
      ['USSR', 'inf', 4, 28.5, 47.5], ['USSR', 'arm', 2, 29.0, 47.8], ['USSR', 'inf', 4, 29.5, 58.0], ['USSR', 'art', 2, 30.0, 57.0],
      ['USSR', 'inf', 3, 30.5, 60.0], ['USSR', 'arm', 2, 32.0, 52.0], ['USSR', 'ftr', 4, 32.0, 54.0], ['USSR', 'bmr', 3, 30.0, 51.0],
      ['USSR', 'ftr', 2, 30.0, 49.0], ['USSR', 'inf', 1, 37.6, 55.7], ['USSR', 'dd', 1, 33.0, 44.0], ['USSR', 'sub', 2, 31.0, 44.0],
      ['USSR', 'bb', 1, 29.0, 60.0],
      ['UK', 'inf', 4, -1.0, 51.0], ['UK', 'arm', 2, -0.5, 51.3], ['UK', 'art', 1, -1.5, 51.2], ['UK', 'ftr', 3, 0.0, 51.5],
      ['UK', 'bmr', 4, -0.5, 52.8], ['UK', 'bb', 2, -1.0, 50.3], ['UK', 'cv', 1, -2.0, 50.2], ['UK', 'dd', 4, 0.5, 50.5],
      ['UK', 'sub', 1, 3.0, 54.0], ['UK', 'inf', 3, 15.5, 41.6], ['UK', 'arm', 2, 15.0, 41.2], ['UK', 'art', 1, 16.0, 41.3],
      ['UK', 'ftr', 1, 15.5, 41.0], ['UK', 'inf', 1, 29.0, 30.9], ['UK', 'inf', 1, 35.0, 32.5], ['UK', 'bb', 1, 15.0, 38.5],
      ['UK', 'dd', 1, 18.0, 39.0], ['UK', 'inf', 1, 14.51, 35.9],
      ['USA', 'inf', 5, -2.5, 51.0], ['USA', 'arm', 3, -2.0, 51.5], ['USA', 'art', 1, -3.0, 51.2], ['USA', 'ftr', 3, -1.5, 52.0],
      ['USA', 'bmr', 5, 0.5, 52.5], ['USA', 'bb', 2, -3.0, 50.0], ['USA', 'cv', 1, -4.5, 49.8], ['USA', 'dd', 3, -2.5, 50.0],
      ['USA', 'inf', 3, 13.0, 41.5], ['USA', 'arm', 1, 13.5, 41.3], ['USA', 'ftr', 1, 14.3, 40.9], ['USA', 'bmr', 1, 14.5, 40.7],
      ['USA', 'dd', 1, 12.5, 40.5],
      ['FRA', 'inf', 2, 14.2, 41.4], ['FRA', 'arm', 1, -1.5, 51.6], ['FRA', 'inf', 2, 3.0, 36.6], ['FRA', 'bb', 1, 3.0, 37.5],
    ],
  },
};
function minorGarrisons(skip) {
  // neutral or minor armies present in every scenario (only placed if that minor still exists)
  const G = [
    ['BEL', 'inf', 2, 4.6, 50.8], ['NLD', 'inf', 2, 5.2, 52.0], ['LUX', 'inf', 0, 6.1, 49.6], ['DEN', 'inf', 1, 9.3, 55.5],
    ['NOR', 'inf', 1, 10.7, 59.9], ['NOR', 'inf', 1, 6.0, 60.4], ['SWE', 'inf', 2, 16.5, 59.0], ['FIN', 'inf', 3, 28.5, 60.8],
    ['EST', 'inf', 1, 25.0, 59.0], ['LAT', 'inf', 1, 24.5, 56.9], ['LIT', 'inf', 1, 24.0, 55.0], ['SLK', 'inf', 1, 18.5, 48.7],
    ['HUN', 'inf', 2, 19.0, 47.5], ['ROM', 'inf', 3, 26.0, 45.5], ['BUL', 'inf', 2, 24.0, 42.6], ['YUG', 'inf', 3, 19.5, 44.3],
    ['GRE', 'inf', 2, 21.5, 40.0], ['TUR', 'inf', 3, 29.0, 40.8], ['SPA', 'inf', 3, -3.7, 41.5], ['POR', 'inf', 1, -8.6, 40.2],
    ['SWI', 'inf', 2, 7.8, 46.9], ['IRE', 'inf', 1, -7.5, 53.2], ['IRN', 'inf', 1, 50.0, 35.5], ['TUR', 'inf', 1, 42.0, 40.0],
  ];
  return G.filter(g => !skip.includes(g[0]));
}
['1941-06', '1944-06'].forEach(k => SCENARIOS[k].units.push(...minorGarrisons(SCENARIOS[k].removeMinors).filter(g => !['SLK', 'HUN', 'ROM', 'FIN', 'BUL'].includes(g[0]))));
['1940-04'].forEach(k => { SCENARIOS[k].units = SCENARIOS[k].units.filter(u => u[0] !== 'POL'); });

// Historical entry into the war (applied at the start of that month if not already at war)
const HISTORY_EVENTS = [
  { y: 1940, m: 6, desc: 'Italy declares war on Britain and France.', dow: [['ITA', 'UK'], ['ITA', 'FRA']] },
  { y: 1941, m: 6, desc: 'Operation Barbarossa: Germany and Italy at war with the USSR.', dow: [['GER', 'USSR'], ['ITA', 'USSR']] },
  { y: 1941, m: 12, desc: 'Pearl Harbor: the United States enters the war against Germany and Italy.', dow: [['GER', 'USA'], ['ITA', 'USA']] },
];
// Declarations of war the computer makes for a power it controls (date-driven, historical)
const AI_DOW = {
  GER: [[1940, 4, 'DEN'], [1940, 4, 'NOR'], [1940, 5, 'BEL'], [1940, 5, 'NLD'], [1940, 5, 'LUX'], [1941, 4, 'YUG'], [1941, 4, 'GRE']],
  ITA: [[1940, 10, 'GRE']],
  USSR: [],
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const END_DATE = { y: 1945, m: 12 };

// Months from ordering a unit until it is ready in its city
const BUILD_TIME = { inf: 1, art: 2, arm: 2, ftr: 2, bmr: 2, dd: 2, sub: 2, bb: 4, cv: 4 };

// Main railway lines of 1939, city to city, only within one country (one line per pair of cities)
const RAILS = [
  // Germany (incl. Austria and Bohemia)
  ['Berlin', 'Hamburg'], ['Berlin', 'Stettin'], ['Berlin', 'Leipzig'], ['Berlin', 'Breslau'], ['Hamburg', 'Kiel'], ['Hamburg', 'Wilhelmshaven'],
  ['Wilhelmshaven', 'Essen'], ['Essen', 'Cologne'], ['Cologne', 'Frankfurt'], ['Frankfurt', 'Stuttgart'], ['Stuttgart', 'Munich'],
  ['Munich', 'Nuremberg'], ['Nuremberg', 'Leipzig'], ['Nuremberg', 'Frankfurt'], ['Leipzig', 'Prague'], ['Prague', 'Vienna'],
  ['Prague', 'Breslau'], ['Munich', 'Vienna'], ['Danzig', 'Königsberg'],
  // Italy
  ['Turin', 'Milan'], ['Turin', 'Genoa'], ['Milan', 'Genoa'], ['Milan', 'Venice'], ['Venice', 'Trieste'], ['Milan', 'Bologna'],
  ['Bologna', 'Venice'], ['Bologna', 'Rome'], ['Rome', 'Naples'], ['Naples', 'Taranto'], ['Bologna', 'Taranto'],
  // United Kingdom
  ['London', 'Birmingham'], ['Birmingham', 'Manchester'], ['Manchester', 'Liverpool'], ['London', 'Portsmouth'], ['Birmingham', 'Plymouth'],
  ['London', 'Newcastle'], ['Newcastle', 'Edinburgh'], ['Manchester', 'Glasgow'], ['Glasgow', 'Edinburgh'], ['Edinburgh', 'Scapa Flow'],
  // Egypt, Palestine, Iraq
  ['Alexandria', 'Cairo'], ['Cairo', 'Port Said'], ['Cairo', 'Asyut'], ['Haifa', 'Jerusalem'], ['Baghdad', 'Basra'], ['Baghdad', 'Mosul'],
  // France
  ['Paris', 'Lille'], ['Lille', 'Calais'], ['Paris', 'Le Havre'], ['Paris', 'Cherbourg'], ['Paris', 'Brest'], ['Paris', 'St Nazaire'],
  ['Paris', 'Bordeaux'], ['Paris', 'Lyon'], ['Lyon', 'Marseille'], ['Marseille', 'Toulon'], ['Paris', 'Metz'], ['Metz', 'Strasbourg'],
  ['Bordeaux', 'Marseille'],
  // Algeria, Levant
  ['Oran', 'Algiers'], ['Beirut', 'Damascus'], ['Damascus', 'Aleppo'],
  // Soviet Union
  ['Moscow', 'Kalinin'], ['Kalinin', 'Leningrad'], ['Leningrad', 'Novgorod'], ['Leningrad', 'Vologda'], ['Vologda', 'Yaroslavl'],
  ['Yaroslavl', 'Moscow'], ['Moscow', 'Gorky'], ['Moscow', 'Kazan'], ['Kazan', 'Sverdlovsk'], ['Perm', 'Sverdlovsk'], ['Vologda', 'Perm'],
  ['Moscow', 'Kuibyshev'], ['Kuibyshev', 'Ufa'], ['Ufa', 'Magnitogorsk'], ['Kuibyshev', 'Orenburg'], ['Kuibyshev', 'Saratov'],
  ['Moscow', 'Tula'], ['Tula', 'Kharkov'], ['Kharkov', 'Kiev'], ['Kiev', 'Odessa'], ['Kiev', 'Moscow'], ['Moscow', 'Smolensk'],
  ['Smolensk', 'Minsk'], ['Kharkov', 'Dnepropetrovsk'], ['Dnepropetrovsk', 'Stalino'], ['Stalino', 'Rostov'], ['Moscow', 'Voronezh'],
  ['Voronezh', 'Rostov'], ['Saratov', 'Stalingrad'], ['Stalingrad', 'Rostov'], ['Saratov', 'Astrakhan'], ['Rostov', 'Novorossiysk'],
  ['Rostov', 'Maikop'], ['Rostov', 'Grozny'], ['Grozny', 'Baku'], ['Baku', 'Tbilisi'], ['Sevastopol', 'Dnepropetrovsk'],
  // Poland
  ['Warsaw', 'Poznań'], ['Warsaw', 'Kraków'], ['Warsaw', 'Brest-Litovsk'], ['Warsaw', 'Wilno'], ['Kraków', 'Lwów'], ['Warsaw', 'Gdynia'],
  // smaller countries
  ['Brussels', 'Antwerp'], ['Brussels', 'Liège'], ['Amsterdam', 'Rotterdam'], ['Oslo', 'Bergen'], ['Oslo', 'Trondheim'],
  ['Stockholm', 'Gothenburg'], ['Gothenburg', 'Malmö'], ['Stockholm', 'Malmö'], ['Helsinki', 'Turku'], ['Helsinki', 'Viipuri'],
  ['Bucharest', 'Ploesti'], ['Ploesti', 'Cluj'], ['Bucharest', 'Constanța'], ['Ploesti', 'Chișinău'], ['Sofia', 'Varna'],
  ['Belgrade', 'Zagreb'], ['Belgrade', 'Skopje'], ['Zagreb', 'Split'], ['Belgrade', 'Sarajevo'], ['Athens', 'Salonika'],
  ['Ankara', 'Adana'], ['Ankara', 'Erzurum'], ['Izmir', 'Ankara'],
  ['Madrid', 'Barcelona'], ['Madrid', 'Valencia'], ['Madrid', 'Seville'], ['Madrid', 'Bilbao'], ['Madrid', 'La Coruña'], ['Barcelona', 'Valencia'],
  ['Lisbon', 'Porto'], ['Bern', 'Zurich'], ['Dublin', 'Cork'],
  // ---- cross-border connections as of 1939 (same gauge only; a third element lists countries a line passes through) ----
  // Germany with its neighbours
  ['Berlin', 'Poznań'], ['Breslau', 'Kraków'], ['Danzig', 'Gdynia'], ['Königsberg', 'Warsaw'], ['Stettin', 'Danzig', ['POL']],
  ['Königsberg', 'Kaunas'], ['Vienna', 'Bratislava'], ['Vienna', 'Budapest'], ['Stuttgart', 'Zurich'], ['Munich', 'Bologna'],
  ['Vienna', 'Trieste'], ['Stuttgart', 'Strasbourg'], ['Frankfurt', 'Metz'], ['Cologne', 'Liège'], ['Essen', 'Amsterdam'],
  ['Cologne', 'Luxembourg'], ['Hamburg', 'Copenhagen'],
  // Low Countries, France, Switzerland, Italy
  ['Lille', 'Brussels'], ['Antwerp', 'Rotterdam'], ['Brussels', 'Luxembourg'], ['Metz', 'Luxembourg'], ['Strasbourg', 'Zurich'],
  ['Lyon', 'Bern'], ['Bern', 'Milan'], ['Zurich', 'Milan'], ['Lyon', 'Turin'], ['Toulon', 'Genoa'],
  // Baltic states and Poland
  ['Wilno', 'Kaunas'], ['Kaunas', 'Riga'], ['Riga', 'Tallinn'], ['Lwów', 'Chișinău'], ['Lwów', 'Budapest'],
  // Danube and Balkans
  ['Bratislava', 'Budapest'], ['Budapest', 'Belgrade'], ['Budapest', 'Zagreb'], ['Budapest', 'Cluj'], ['Trieste', 'Zagreb'],
  ['Belgrade', 'Sofia'], ['Skopje', 'Salonika'], ['Sofia', 'Istanbul'], ['Salonika', 'Istanbul'],
  // Scandinavia (Swedish and Norwegian standard gauge; Finland is broad gauge, so no link at Haparanda–Tornio)
  ['Stockholm', 'Oslo'], ['Gothenburg', 'Oslo'], ['Stockholm', 'Trondheim'],
  // Russian broad gauge: Finland and the Soviet Union
  ['Viipuri', 'Leningrad'],
  // Iberian broad gauge: Spain and Portugal
  ['Madrid', 'Lisbon'], ['La Coruña', 'Porto'],
  // Irish gauge
  ['Dublin', 'Belfast'],
  // Middle East and North Africa
  ['Adana', 'Aleppo'], ['Haifa', 'Port Said'], ['Algiers', 'Tunis'], ['Oran', 'Casablanca'],
];
// Track gauge by country (default standard, 1435 mm). Lines join only cities of the same gauge, so trains
// cannot run between networks: there was a break of gauge at every border between them.
const RAIL_GAUGE = { USSR: 'Russian', FIN: 'Russian', SPA: 'Iberian', POR: 'Iberian', IRE: 'Irish' };
const RAIL_GAUGE_CITY = { Belfast: 'Irish' };
