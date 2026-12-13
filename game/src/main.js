// Ashen Banner — entry point. Wires the canvas, seeded RNG, input and the
// render loop. Query params: ?seed=anything (reproducible battle),
// ?shot=cover|title|boss|victory (staged screenshot scenes).

import { sfx } from "./audio.js";
import { attachInput, dispatchAction } from "./input.js";
import { drawBattle } from "./render.js";
import {
  drawDefeatScreen, drawHelpOverlay, drawPauseOverlay, drawTitleScreen, drawVictoryScreen,
} from "./screens.js";
import { applyShotScene } from "./shots.js";
import { SeededRandom } from "./rng.js";
import {
  G, abilityTargets, attackableEnemies, computeReachableTiles, forecastAttack,
  livingUnits, selectedUnit, turnOrderList,
} from "./state.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
G.seedText = params.get("seed") || "ashen-banner";
G.rng = new SeededRandom(G.seedText);

const shot = params.get("shot");
if (shot) applyShotScene(shot);

attachInput(canvas);

let previousScreen = G.screen;
let previousPhase = G.phase;

function frame(now) {
  G.buttons = [];
  if (G.screen === "title") {
    drawTitleScreen(ctx, now);
  } else {
    drawBattle(ctx, now);
    if (G.screen === "victory" || G.screen === "campaignEnd") drawVictoryScreen(ctx, now);
    if (G.screen === "defeat") drawDefeatScreen(ctx);
  }
  if (G.overlay === "help") drawHelpOverlay(ctx);
  if (G.overlay === "pause") drawPauseOverlay(ctx);

  // one-shot sounds on state transitions
  if (G.screen !== previousScreen) {
    if ((G.screen === "victory" || G.screen === "campaignEnd") && !G.shotMode) sfx.victoryFanfare();
    if (G.screen === "defeat" && !G.shotMode) sfx.defeatDirge();
    previousScreen = G.screen;
  }
  if (G.phase !== previousPhase) {
    if (G.phase === "player" && G.screen === "battle" && !G.shotMode) sfx.phaseBanner(false);
    previousPhase = G.phase;
  }

  // prune transient effects
  G.floaters = G.floaters.filter((f) => now - f.born < 1200);
  G.particles = G.particles.filter((p) => (now - p.born) / 1000 < p.life);
  G.shake *= 0.86;
  if (G.shake < 0.15) G.shake = 0;

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small inspection handle for automated playtests (state + read-only
// queries + the same action dispatch the buttons use). Not a cheat UI.
window.__ashen = {
  state: G,
  dispatchAction,
  selectedUnit,
  livingUnits,
  turnOrderList,
  reachableCount(unit) {
    return computeReachableTiles(unit).size;
  },
  attackableCount(unit) {
    return attackableEnemies(unit).length;
  },
  abilityTargetCount(unit) {
    return abilityTargets(unit).length;
  },
  forecast(attacker, defender) {
    return forecastAttack(attacker, defender);
  },
};
