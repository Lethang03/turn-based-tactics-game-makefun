# Ashen Banner — turn-based tactics of the burned vale

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Lethang03/turn-based-tactics-game-makefun/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Lethang03/turn-based-tactics-game-makefun/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game for the [make.fun "Make the best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Six heroes carry a banner back through a burned vale across **three grid
maps** — rout the raiders at the Vale Gate, force the River Crossing and
break Captain Rusk, then storm the Ashen Keep and defeat Vargath the Ash
Warlord. Every hero moves on a blue movement range and strikes inside a red
attack range; the top bar shows the **turn order** (heroes, then the enemy
force by speed), and clicking a foe opens an **attack forecast** — damage,
hit %, critical chance and the counterattack you would take — before you
commit. Terrain is a weapon: pinewood cover, hills that extend bow range, a
river only bridges cross, watch forts and healing ember shrines. Each hero
has a signature ability (rally, piercing thrust, arrow volley, ember nova,
mend, gatebreaker charge), earns XP, levels up and carries over between
maps, while the enemy AI scores every reachable strike, hunts your wounded
and holds good cover.

![Ashen Banner mid-battle on the River Crossing: the lancer on the stone bridge with blue move range and red attack range showing, attack forecast open against the raider on the far bank, turn-order bar across the top](screenshots/1-cover.jpg)

## Play

Static files, no build step, no network requests, fully offline:

```sh
node serve.ts            # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html` in a
desktop browser.

- **Your phase** — each of the six heroes (captain, lancer, archer, ember mage, cleric, ash rider) acts once in any order: click a hero, click a blue tile to move (path preview follows the mouse), then attack, use an ability, or Wait; Esc undoes a move
- **Forecast** — click a foe inside the red range to see damage / hit % / crit / counter before confirming; archers and crossbows cannot counter up close, pikes reach two tiles, hills add +1 range to ranged weapons
- **Turn order** — the portrait bar across the top is the activation order with live HP ticks; heroes dim once they have acted, then the Ashen Host (raiders, crossbows, brutes, hexers, war hounds, bosses) moves by speed
- **Terrain** — pinewood +2 DEF / −15 HIT taken, hills +1 DEF, watch forts +3 DEF / −20 HIT, rivers impassable except bridges, ember shrines heal 6 HP per phase
- **Campaign** — three maps that end (rout → defeat the captain → defeat the warlord), victory/defeat ledgers with a tactics rank, XP and levels carried between maps, Story / Veteran / Ashen difficulties
- **Keys** — arrows + Enter cursor · Tab next hero · Space wait · E end turn · Esc cancel/undo · H help · P pause · M mute; add `?seed=anything` for a reproducible battle

All art and sound are generated in code (canvas paths/gradients, WebAudio
synthesis) — the game ships no image, font or audio files and loads nothing
from the network.

## Layout

- `game/index.html` + `game/style.css` — page shell (1280×720 canvas, letterboxed)
- `game/src/data.js` — terrain table, twelve unit classes, hero roster, the three campaign maps, difficulties
- `game/src/state.js` — rules engine: Dijkstra movement ranges, attack ranges, forecast maths, strikes/counters/crits, abilities, XP/levels, objectives, enemy scoring AI, turn order
- `game/src/render.js` — terrain painter, parametric unit sprites per class, move/attack highlights, turn-order bar, forecast card, HUD
- `game/src/screens.js` — title (dusk vale, hero line-up, difficulty), help, pause, victory/defeat ledgers
- `game/src/input.js` — keyboard + mouse (select → move → forecast → confirm)
- `game/src/audio.js` — procedural WebAudio steel, bowstrings, ember blasts, chimes, horns
- `game/src/shots.js` — deterministic staged scenes for the screenshots (`?shot=cover|title|boss|victory`)
- `game/src/rng.js` — seeded randomness (`?seed=`) and stable tile decoration hashes
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged
- `screenshots/` — four real renders of the game

## Hand in / verify locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see [LICENSE](LICENSE).
