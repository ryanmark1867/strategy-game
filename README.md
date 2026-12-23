# Europe Aflame — WW2 hex strategy game

A browser-based grand-strategy wargame of the Second World War in Europe, North Africa and the Middle East.
It is a static web app (HTML, CSS and plain JavaScript on a canvas) with no build step and no backend.

<p align="center"><img src="docs/western-front-screenshot.jpg" alt="The hex map of Western Europe in the game: Britain, France, the Low Countries, western Germany, Switzerland and northern Italy, with unit counters, cities and the 1939 rail network" width="600"></p>
<p align="center"><em>The Western Front: France, the Low Countries, western Germany and the Alps, with the 1939 rail network.</em></p>

## Play

Clone the repository (or download it as a zip from GitHub), then open `index.html` in Edge, Chrome or Firefox by double-clicking it. From PowerShell, in the repository folder:

```powershell
Start-Process .\index.html
```

Or serve it locally and open http://localhost:8765:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Saved games live in the browser's local storage (one save slot).

The game also works in phone and tablet browsers (Chrome on Android, Safari on iPhone and iPad): tap to select and move, drag to pan, pinch to zoom, long-press for information, and in the Combat phase tap your unit and then the enemy. On a phone in portrait the side panel sits below the map and can be hidden.

<p align="center"><img src="docs/android-screenshot.webp" alt="The game in Chrome on an Android phone, October 1939, showing German units on the Western Front around Belgium, Luxembourg and Strasbourg" width="320"></p>
<p align="center"><em>Playing as Germany in Chrome on Android, October 1939.</em></p>

## What's in it

- Hex map from the Trondheim area in the north to Asyut in the south, and from the Atlantic off Portugal to the Urals. One hex is about 68 km across, so Belgium covers 7 hexes. The map uses 1939 borders; each scenario then sets who holds what. Terrain is clear, forest, mountain, swamp, desert and sea. There are about 175 cities and several fortified lines.
- Square counters show attack-defence-movement for infantry, armour, artillery, fighter and bomber squadrons, destroyers, submarines, battleships and aircraft carriers.
- Six playable powers: Germany, Italy, UK, France, USSR and USA. The minor countries are neutral, or are allies run by their major power.
- Four scenarios: 1 Sep 1939, 1 Apr 1940, 1 Jun 1941 and 1 Jun 1944.
- Hot-seat play (each power set to Human or Computer), or single player where the computer runs every power except yours.
- Rail lines (the main 1939 lines, including cross-border links) let ground units starting in a city move up to twice their allowance by rail. Each track gauge is a separate network with no through running at a break of gauge: standard gauge across most of Europe, Russian broad gauge in the USSR and Finland, Iberian gauge in Spain and Portugal, and Irish gauge in Ireland.
- Aircraft are based in cities and fly out to the front to join attacks, then return to base after combat. Fighters attack aircraft. Bombers attack ground units, ships and grounded fighters, at double strength against hexes with no enemy fighters. Artillery can bombard two hexes away at double strength. Battleships bombard coastal hexes.
- Battle royale: every unit that can reach one enemy hex attacks it together, summed attack against summed defence.
- Units take 1–4 months to build. Orders show as ghost counters with a countdown on their city. Moves and orders can be undone (Undo button or Ctrl+Z) until combat starts.
- Combat uses the brief's formula (attack − defence; a loss comes off the attacker's attack or the defender's defence; a unit at 0 is eliminated). Click **Rules** in the game for the full rules: sequence of play, supply, terrain, sea transport and invasions, production, entry of neutrals, surrender and victory.

## Files

- `index.html`, `css/style.css`: page and rules panel
- `js/mapdata.js`: generated hex grid (terrain and 1939 nationality per hex)
- `js/data.js`: factions, unit types, cities, scenarios and historical events
- `js/engine.js`: rules engine (movement, zones of control, supply, combat, production, diplomacy, surrender, turn order)
- `js/ai.js`: computer player
- `js/ui.js`: rendering and input
- `tools/build-map.js`: regenerates `js/mapdata.js` from Natural Earth 1:50m admin-0 countries (public domain): `node tools/build-map.js ne_50m_admin_0_countries.geojson`

## Licence

The game is released under the [MIT License](LICENSE): you may use, copy, modify and distribute it, including commercially, as long as the copyright notice and licence text are kept.

The map is derived from [Natural Earth](https://www.naturalearthdata.com/) data, which is in the public domain.
