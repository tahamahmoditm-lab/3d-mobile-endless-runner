# Rail Rush 3D

An original 3D endless runner for the browser, built with React, Three.js and WebGL.
You sprint three live railway lanes through five worlds while a very determined inspector
and his dog try to get a hand on you.

## Run it

```bash
npm install
npm run dev      # local development
npm run build    # production build in dist/
```

The built game is a static site — any static host will do. It's also a PWA: once a
player has loaded it over HTTPS, the service worker caches everything and the game
plays fully offline. Progress lives in `localStorage`, so closing the tab loses nothing.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Change lanes | Swipe ← → | ← → or A / D |
| Jump | Swipe up | ↑, W or Space |
| Slide / slam down | Swipe down | ↓ or S |
| Hoverboard | Double-tap, or the glowing button | B, X or Shift |
| Pause | Pause button | P or Esc |

## How the project is organised

- `src/game/engine.ts` — the Three.js engine: canvas-painted train liveries, building
  facades and billboards; articulated animated runners; pooled coins and particles;
  pattern-based spawning that always leaves a fair way through; the chase AI.
- `src/game/data.ts` — 24 runners, 16 hoverboards, 5 worlds, missions, upgrades, shop.
- `src/game/audio.ts` — procedural WebAudio: a different driving track per world, plus the
  full sound kit. No audio files, so offline play works from first load.
- `src/App.tsx` — menu, HUD, shop, missions, records, settings and the save system.

Everything — characters, artwork, music, names — is original to this project. No third-party
game assets are used.
