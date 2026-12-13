// Ashen Banner — keyboard and mouse input.
// Click flow: select hero → blue tile moves → red foe opens the forecast →
// confirm. Buttons are registered by the renderer each frame; this module
// hit-tests them first, then falls through to board tiles.

import { CLASSES, GRID_H, GRID_W } from "./data.js";
import { sfx, strikeSoundFor } from "./audio.js";
import {
  BOARD_X, BOARD_Y, G, TILE, abilityTargets, attackableEnemies, confirmForecastAttack,
  cycleHero, endPlayerPhase, moveSelectedTo, newCampaign, selectUnit, selectedUnit,
  startMap, undoMove, unitAt, unitById, useAbilityOn, waitSelected,
} from "./state.js";

export function tileFromPoint(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

function buttonAt(px, py) {
  // Last registered wins (overlays register after the board HUD).
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b;
  }
  return null;
}

export function dispatchAction(action) {
  if (action.startsWith("difficulty:")) {
    G.difficulty = action.split(":")[1];
    sfx.uiClick();
    return;
  }
  switch (action) {
    case "startCampaign":
      sfx.rallyHorn();
      newCampaign(G.difficulty);
      break;
    case "openHelp":
      G.overlay = "help";
      sfx.uiClick();
      break;
    case "closeOverlay":
      G.overlay = null;
      sfx.uiClick();
      break;
    case "quitToTitle":
      G.screen = "title";
      G.overlay = null;
      sfx.uiClick();
      break;
    case "restartMap":
    case "retryMap":
      G.overlay = null;
      startMap(G.mapIndex);
      sfx.rallyHorn();
      break;
    case "nextMap":
      startMap(G.mapIndex + 1);
      sfx.rallyHorn();
      break;
    case "attackMode":
      G.mode = "targetAttack";
      sfx.select();
      break;
    case "abilityMode": {
      const unit = selectedUnit();
      if (!unit) break;
      const ability = CLASSES[unit.cls].ability;
      if (ability && ability.kind === "rally") {
        sfx.rallyHorn();
        useAbilityOn(unit, { x: unit.x, y: unit.y, unitId: unit.id });
      } else {
        G.mode = "targetAbility";
        sfx.select();
      }
      break;
    }
    case "wait":
      sfx.uiClick();
      waitSelected();
      break;
    case "undoMove":
      undoMove();
      sfx.uiClick();
      break;
    case "cycleHero":
      cycleHero();
      sfx.select();
      break;
    case "confirmAttack": {
      const attacker = selectedUnit();
      if (attacker) strikeSoundFor(attacker);
      confirmForecastAttack();
      break;
    }
    case "cancelForecast":
      G.mode = G.preMove ? "moved" : "idle";
      G.forecastTargetId = null;
      sfx.uiClick();
      break;
    case "endTurn":
      sfx.phaseBanner(true);
      endPlayerPhase();
      break;
    default:
      break;
  }
}

export function clickTile(tile) {
  if (G.screen !== "battle" || G.overlay || G.phase !== "player") return;
  G.cursor = { ...tile };
  const clicked = unitAt(tile.x, tile.y);
  const unit = selectedUnit();

  if (G.mode === "forecast") return;

  if (G.mode === "targetAbility" && unit) {
    const target = abilityTargets(unit).find((t) => t.x === tile.x && t.y === tile.y);
    if (target) {
      const kind = CLASSES[unit.cls].ability.kind;
      if (kind === "mend") sfx.healChime();
      else if (kind === "nova" || kind === "volley") sfx.emberBlast();
      else strikeSoundFor(unit);
      useAbilityOn(unit, target);
    } else {
      G.mode = G.preMove ? "moved" : "idle";
    }
    return;
  }

  if (G.mode === "targetAttack" && unit) {
    if (clicked && clicked.side === "enemy" && attackableEnemies(unit).some((f) => f.id === clicked.id)) {
      G.forecastTargetId = clicked.id;
      G.mode = "forecast";
      sfx.select();
    } else {
      G.mode = G.preMove ? "moved" : "idle";
    }
    return;
  }

  // idle / moved
  if (clicked && clicked.side === "player") {
    if (G.mode === "moved" && clicked.id !== unit?.id) return; // finish this hero first
    selectUnit(clicked.id);
    if (G.mode !== "moved") G.mode = "idle";
    sfx.select();
    return;
  }
  if (clicked && clicked.side === "enemy") {
    if (unit && unit.side === "player" && !unit.acted && attackableEnemies(unit).some((f) => f.id === clicked.id)) {
      G.forecastTargetId = clicked.id;
      G.mode = "forecast";
      sfx.select();
    } else if (G.mode === "idle") {
      selectUnit(clicked.id); // inspect the foe's card
      sfx.select();
    }
    return;
  }
  if (G.mode === "idle" && unit && unit.side === "player" && !unit.acted) {
    if (moveSelectedTo(tile.x, tile.y)) sfx.move();
  }
}

export function attachInput(canvas) {
  G.mouse = { x: -1, y: -1 };
  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener("mousemove", (event) => {
    const point = toCanvas(event);
    G.mouse = point;
    const tile = tileFromPoint(point.x, point.y);
    G.hover = tile || { x: -1, y: -1 };
    if (tile) G.cursor = { ...tile };
  });
  canvas.addEventListener("mouseleave", () => {
    G.hover = { x: -1, y: -1 };
    G.mouse = { x: -1, y: -1 };
  });
  canvas.addEventListener("click", (event) => {
    const point = toCanvas(event);
    const button = buttonAt(point.x, point.y);
    if (button) {
      dispatchAction(button.action);
      return;
    }
    const tile = tileFromPoint(point.x, point.y);
    if (tile) clickTile(tile);
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key;
    if (["Tab", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) event.preventDefault();
    if (key === "m" || key === "M") {
      G.muted = !G.muted;
      return;
    }
    if (G.overlay) {
      if (key === "Escape" || key === "h" || key === "H" || key === "p" || key === "P" || key === "Enter") {
        G.overlay = null;
      }
      return;
    }
    if (key === "h" || key === "H") {
      G.overlay = "help";
      return;
    }
    if (G.screen === "title") {
      if (key === "Enter" || key === " ") dispatchAction("startCampaign");
      if (key === "1") G.difficulty = "story";
      if (key === "2") G.difficulty = "veteran";
      if (key === "3") G.difficulty = "ashen";
      return;
    }
    if (G.screen === "victory") {
      if (key === "Enter" || key === " ") dispatchAction("nextMap");
      return;
    }
    if (G.screen === "campaignEnd") {
      if (key === "Enter" || key === " ") dispatchAction("quitToTitle");
      return;
    }
    if (G.screen === "defeat") {
      if (key === "Enter" || key === " ") dispatchAction("retryMap");
      return;
    }
    // battle
    if (key === "p" || key === "P") {
      G.overlay = "pause";
      return;
    }
    if (key.startsWith("Arrow")) {
      const dx = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
      const dy = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
      G.cursor = {
        x: Math.max(0, Math.min(GRID_W - 1, G.cursor.x + dx)),
        y: Math.max(0, Math.min(GRID_H - 1, G.cursor.y + dy)),
      };
      G.hover = { ...G.cursor };
      return;
    }
    if (G.phase !== "player") return;
    switch (key) {
      case "Enter":
        if (G.mode === "forecast") dispatchAction("confirmAttack");
        else clickTile({ ...G.cursor });
        break;
      case "Tab":
        cycleHero();
        sfx.select();
        break;
      case "e":
      case "E":
        dispatchAction("endTurn");
        break;
      case " ":
        if (selectedUnit() && !selectedUnit().acted) dispatchAction("wait");
        break;
      case "Escape":
        if (G.mode === "forecast") dispatchAction("cancelForecast");
        else if (G.mode === "targetAttack" || G.mode === "targetAbility") G.mode = G.preMove ? "moved" : "idle";
        else if (G.mode === "moved") undoMove();
        else G.overlay = "pause";
        break;
      default:
        break;
    }
  });
}
