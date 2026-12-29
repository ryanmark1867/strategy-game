# Europe Aflame - WW2 Grand Strategy Game

A browser-based grand-strategy wargame of the Second World War in Europe, North Africa and the Middle East.
It is a static web app (HTML, CSS and plain JavaScript on a canvas) with no build step and no backend.

<p align="center"><img src="docs/attack.gif" alt="An attack in the game, September 1939: a German armoured unit is selected, the enemy hexes it can reach turn red, a battle royale is launched on Poznań, and the city falls" width="600"></p>
<p align="center"><em>A battle royale: all adjacent attacking units combine.</em></p>

## Trailer

<p align="center"><a href="https://youtu.be/skZ_0QlGedA"><img src="docs/trailer-thumbnail.jpg" alt="Play the Europe Aflame trailer on YouTube: the map of France in August 1944 as the Allies break out of Normandy" width="600"></a></p>
<p align="center"><em>Watch the one-minute narrated trailer on YouTube.</em></p>

## Play

- **In a browser (desktop, Android or iPhone):** https://ryanmark1867.github.io/strategy-game/
- **Android app:** [download the APK](https://github.com/ryanmark1867/strategy-game/releases/latest/download/europe-aflame.apk) on your phone and open it ([all releases](https://github.com/ryanmark1867/strategy-game/releases)). It is a test build for Android 8 or later: allow installs from your browser if asked, and choose "Install anyway" if Play Protect warns about an unknown app.

To run it from your own copy instead, clone the repository (or download it as a zip from GitHub), then open `index.html` in Edge, Chrome or Firefox by double-clicking it. From PowerShell, in the repository folder:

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
- `js/analytics.js`: anonymous usage counting on the public site (GoatCounter)
- `js/feedback.js`: the Feedback button and form; Submit files an anonymous GitHub issue through the relay in `tools/feedback-relay/` (setup steps in its README)
- `js/native.js`: Android app only (Back button handling)
- `manifest.webmanifest`, `icons/`: web app manifest and icons
- `tools/make-icons.py`: draws the icons (`python tools/make-icons.py`, needs Pillow)
- `app/`: the Android app (see below)
- `tools/sim.js`: plays whole games computer against computer, with no browser, to check balance after a rule change: `node tools/sim.js 1939-09 5` (about 30 seconds a game)
- `tools/build-map.js`: regenerates `js/mapdata.js` from Natural Earth 1:50m admin-0 countries (public domain): `node tools/build-map.js ne_50m_admin_0_countries.geojson`

## Android app

`app/` wraps the same game in a native Android app with [Capacitor](https://capacitorjs.com/). The app bundles the game files, so it works offline, and keeps its own saved game.

To build it you need Node.js, JDK 21 and the Android SDK (Android Studio installs both), with `JAVA_HOME` and `ANDROID_HOME` set. Then, from `app/`:

```
npm install
npm run apk
```

This copies the game into `app/www/`, syncs it into the Android project and builds `app/android/app/build/outputs/apk/debug/app-debug.apk`, which you can install on a phone directly. After changing the game, run `npm run apk` again. `npm run icons` regenerates the Android icons and splash screen from `app/assets/`. A Play Store release needs a signed bundle (`npm run bundle`) and a Play developer account.

## Background article

For more information about how this game was put together, see the [background article](https://medium.com/@markryan-69718/vibe-coding-a-ww2-strategy-game-with-claude-code-f67ec2f804d2?sharedUserId=markryan-69718) that describes the origin of the game and how Claude Code was used to help create and update the game.

## Privacy

The Android app collects no usage data. The web version counts anonymous usage with GoatCounter, without cookies. Feedback that players choose to send with the Feedback button is posted anonymously as a public issue in this repository. See the [privacy policy](https://ryanmark1867.github.io/strategy-game/privacy.html).

## Licence

The game is released under the [MIT License](LICENSE): you may use, copy, modify and distribute it, including commercially, as long as the copyright notice and licence text are kept.

The map is derived from [Natural Earth](https://www.naturalearthdata.com/) data, which is in the public domain.
