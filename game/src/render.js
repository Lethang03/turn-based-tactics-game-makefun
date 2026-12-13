// Ashen Banner — all canvas painting: terrain, unit sprites, highlights,
// turn-order bar, forecast panel and HUD. No image assets; every tree,
// hill, sword and banner is drawn from paths and gradients here.

import { CLASSES, GRID_H, GRID_W, TERRAIN } from "./data.js";
import { tileHash } from "./rng.js";
import {
  BOARD_X, BOARD_Y, G, TILE, abilityTargets, attackTilesFrom, attackableEnemies,
  computeReachableTiles, currentMap, effectiveRange, forecastAttack,
  livingUnits, selectedUnit, terrainAt, terrainCharAt, turnOrderList, unitAt, unitById,
} from "./state.js";

export const INK = "#f3ead8";
export const GOLD = "#f2c14e";
export const PANEL_BG = "rgba(24,26,38,0.92)";
export const PANEL_LINE = "rgba(242,193,78,0.55)";

export function panel(ctx, x, y, w, h, radius = 12) {
  ctx.save();
  ctx.fillStyle = PANEL_BG;
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function addButton(x, y, w, h, action, label, options = {}) {
  const button = { x, y, w, h, action, label, data: options.data, disabled: !!options.disabled };
  G.buttons.push(button);
  return button;
}

export function drawButton(ctx, x, y, w, h, action, label, options = {}) {
  const hovered = G.mouse && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const disabled = !!options.disabled;
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (disabled) {
    grad.addColorStop(0, "#3a3d4a");
    grad.addColorStop(1, "#2c2f3a");
  } else if (options.primary) {
    grad.addColorStop(0, hovered ? "#ffd97a" : "#f2c14e");
    grad.addColorStop(1, hovered ? "#e8a93c" : "#c98a26");
  } else if (options.danger) {
    grad.addColorStop(0, hovered ? "#c94f3d" : "#a83a2c");
    grad.addColorStop(1, "#7e2a20");
  } else {
    grad.addColorStop(0, hovered ? "#4a5170" : "#39405c");
    grad.addColorStop(1, hovered ? "#39405c" : "#2b3049");
  }
  ctx.fillStyle = grad;
  ctx.strokeStyle = disabled ? "#555a6e" : options.primary ? "#8a5f14" : PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = disabled ? "#8b90a5" : options.primary ? "#3a2a08" : INK;
  ctx.font = `700 ${options.fontSize || 16}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  if (!disabled) addButton(x, y, w, h, action, label, options);
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text).split(" ");
  let line = "";
  let lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineHeight);
    lines++;
  }
  return lines;
}

// ---------------------------------------------------------------- terrain
function paintMeadow(ctx, x, y, px, py) {
  const shade = tileHash(x, y, 1);
  const base = (x + y) % 2 === 0 ? "#6fa055" : "#67954e";
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = shade > 0.5 ? "rgba(255,255,220,0.06)" : "rgba(20,50,20,0.07)";
  ctx.fillRect(px, py, TILE, TILE);
  // grass tufts
  ctx.strokeStyle = "rgba(46,92,40,0.8)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const gx = px + 8 + tileHash(x, y, 10 + i) * (TILE - 16);
    const gy = py + 12 + tileHash(x, y, 20 + i) * (TILE - 18);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2.5, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
  if (tileHash(x, y, 31) > 0.82) {
    // tiny wildflowers
    ctx.fillStyle = tileHash(x, y, 32) > 0.5 ? "#f6d8e8" : "#fff3b0";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(px + 12 + tileHash(x, y, 40 + i) * 34, py + 14 + tileHash(x, y, 50 + i) * 30, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintPine(ctx, cx, cy, s, tone) {
  ctx.fillStyle = "#5a4230";
  ctx.fillRect(cx - 2 * s, cy + 6 * s, 4 * s, 7 * s);
  const layers = [[15, 8], [12, -2], [8.5, -11]];
  layers.forEach(([half, dy], i) => {
    ctx.fillStyle = i === 0 ? tone : i === 1 ? "#2e6b3e" : "#37804c";
    ctx.beginPath();
    ctx.moveTo(cx - half * s, cy + dy * s + 8 * s);
    ctx.lineTo(cx, cy + dy * s - 9 * s);
    ctx.lineTo(cx + half * s, cy + dy * s + 8 * s);
    ctx.closePath();
    ctx.fill();
  });
}

function paintTerrainTile(ctx, x, y, now) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = terrainCharAt(x, y);
  if (ch === "W") {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, "#3d7ea6");
    grad.addColorStop(1, "#2c5f85");
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = "rgba(220,242,255,0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 13 + i * 17 + Math.sin(now / 700 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 7 + tileHash(x, y, i) * 12, wy);
      ctx.quadraticCurveTo(px + TILE / 2, wy - 5, px + TILE - 9 - tileHash(x, y, i + 5) * 10, wy);
      ctx.stroke();
    }
    return;
  }
  paintMeadow(ctx, x, y, px, py);
  if (ch === "R" || ch === "B") {
    ctx.fillStyle = ch === "B" ? "#9a8f7d" : "#c2ab7e";
    ctx.fillRect(px, py + 9, TILE, TILE - 18);
    ctx.fillStyle = "rgba(90,70,45,0.35)";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 8 + tileHash(x, y, 60 + i) * 42, py + 16 + tileHash(x, y, 70 + i) * 28, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (ch === "B") {
      ctx.fillStyle = "#6e6252";
      ctx.fillRect(px, py + 5, TILE, 5);
      ctx.fillRect(px, py + TILE - 10, TILE, 5);
      ctx.strokeStyle = "rgba(60,50,38,0.7)";
      ctx.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(px + i * (TILE / 4), py + 10);
        ctx.lineTo(px + i * (TILE / 4), py + TILE - 10);
        ctx.stroke();
      }
    }
  } else if (ch === "F") {
    paintPine(ctx, px + 17, py + 30, 0.95, "#265c34");
    paintPine(ctx, px + 40, py + 24, 0.8, "#2a663a");
    paintPine(ctx, px + 30, py + 42, 0.7, "#22602f");
  } else if (ch === "H") {
    ctx.fillStyle = "#8a9a5b";
    ctx.beginPath();
    ctx.moveTo(px + 3, py + TILE - 6);
    ctx.lineTo(px + TILE / 2, py + 7);
    ctx.lineTo(px + TILE - 3, py + TILE - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#a9ba76";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 7);
    ctx.lineTo(px + TILE - 3, py + TILE - 6);
    ctx.lineTo(px + TILE / 2, py + TILE - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e8e4d2";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2 - 7, py + 16);
    ctx.lineTo(px + TILE / 2, py + 7);
    ctx.lineTo(px + TILE / 2 + 7, py + 16);
    ctx.lineTo(px + TILE / 2 + 2, py + 13);
    ctx.lineTo(px + TILE / 2 - 2, py + 17);
    ctx.closePath();
    ctx.fill();
  } else if (ch === "#") {
    ctx.fillStyle = "#7d7a72";
    ctx.fillRect(px + 2, py + 6, TILE - 4, TILE - 12);
    ctx.fillStyle = "#948f83";
    ctx.fillRect(px + 2, py + 6, TILE - 4, 9);
    ctx.strokeStyle = "rgba(50,48,44,0.65)";
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(px + 2, py + 20 + r * 12);
      ctx.lineTo(px + TILE - 2, py + 20 + r * 12);
      ctx.stroke();
      for (let cix = 0; cix < 3; cix++) {
        const bx = px + 12 + cix * 18 + (r % 2) * 8;
        ctx.beginPath();
        ctx.moveTo(bx, py + 8 + r * 12);
        ctx.lineTo(bx, py + 20 + r * 12);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(70,110,60,0.8)";
    ctx.beginPath();
    ctx.arc(px + 10, py + 9, 5, 0, Math.PI * 2);
    ctx.arc(px + TILE - 12, py + 12, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (ch === "T") {
    ctx.fillStyle = "#a89a7c";
    ctx.fillRect(px + 7, py + 12, TILE - 14, TILE - 16);
    ctx.fillStyle = "#8a7c60";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 7 + i * 12, py + 5, 8, 10);
    ctx.fillStyle = "#5d4a36";
    ctx.fillRect(px + TILE / 2 - 6, py + TILE - 24, 12, 20);
    ctx.fillStyle = "#b4552d";
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 2);
    ctx.lineTo(px + TILE / 2 + 13, py + 7);
    ctx.lineTo(px + TILE / 2, py + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#4a3a28";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 2);
    ctx.lineTo(px + TILE / 2, py + 16);
    ctx.stroke();
  } else if (ch === "S") {
    ctx.fillStyle = "#cfc4a5";
    ctx.beginPath();
    ctx.ellipse(px + TILE / 2, py + TILE - 12, 19, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a7c60";
    ctx.fillRect(px + TILE / 2 - 4, py + 20, 8, 24);
    const flicker = 0.85 + Math.sin(now / 130 + x * 3) * 0.15;
    const flame = ctx.createRadialGradient(px + TILE / 2, py + 14, 1, px + TILE / 2, py + 14, 13 * flicker);
    flame.addColorStop(0, "rgba(255,230,160,0.95)");
    flame.addColorStop(0.5, "rgba(255,150,60,0.75)");
    flame.addColorStop(1, "rgba(255,100,40,0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + 14, 13 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ------------------------------------------------------------ unit sprites
// One parametric painter, distinct silhouette + weapon per class.
// cx,cy = feet centre; s = scale (1 ≈ fits a 58px tile).
export function drawUnitSprite(ctx, unit, cx, cy, s = 1, now = 0) {
  const cls = CLASSES[unit.cls];
  const foe = unit.side === "enemy";
  const bob = Math.sin(now / 480 + unit.id * 1.7) * 1.1 * s;
  const big = unit.cls === "brute" || unit.cls === "warlord" ? 1.18 : 1;
  const k = s * big;
  ctx.save();
  ctx.translate(cx, cy + bob);
  // ground shadow
  ctx.fillStyle = "rgba(20,35,20,0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 2 * s, 17 * k, 5.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  if (unit.cls === "hound") {
    drawWarHound(ctx, cls, k);
    ctx.restore();
    return;
  }
  if (unit.cls === "rider") drawHorse(ctx, k);

  const hipY = unit.cls === "rider" ? -26 * k : -16 * k;
  // cape for captain / warlord / mage
  if (["captain", "warlord", "mage", "hexer"].includes(unit.cls)) {
    ctx.fillStyle = unit.cls === "warlord" ? "#5e1f1a" : unit.cls === "captain" ? "#274b73" : "#4a2b63";
    ctx.beginPath();
    ctx.moveTo(-8 * k, hipY - 14 * k);
    ctx.quadraticCurveTo(-16 * k, hipY + 8 * k, -11 * k, hipY + 17 * k);
    ctx.lineTo(9 * k, hipY + 17 * k);
    ctx.quadraticCurveTo(13 * k, hipY, 8 * k, hipY - 14 * k);
    ctx.closePath();
    ctx.fill();
  }
  // legs / skirt
  if (unit.cls !== "rider") {
    ctx.fillStyle = foe ? "#3d3436" : "#4a4038";
    ctx.fillRect(-7 * k, hipY, 5.5 * k, 15 * k);
    ctx.fillRect(1.5 * k, hipY, 5.5 * k, 15 * k);
    ctx.fillStyle = "#2e2723";
    ctx.fillRect(-8 * k, hipY + 14 * k, 7 * k, 3.4 * k);
    ctx.fillRect(1 * k, hipY + 14 * k, 7 * k, 3.4 * k);
  }
  if (unit.cls === "cleric" || unit.cls === "mage" || unit.cls === "hexer") {
    ctx.fillStyle = cls.color;
    ctx.beginPath();
    ctx.moveTo(-8 * k, hipY - 6 * k);
    ctx.lineTo(8 * k, hipY - 6 * k);
    ctx.lineTo(12 * k, hipY + 16 * k);
    ctx.lineTo(-12 * k, hipY + 16 * k);
    ctx.closePath();
    ctx.fill();
  }
  // torso armour / tunic
  const torsoGrad = ctx.createLinearGradient(-10 * k, 0, 10 * k, 0);
  torsoGrad.addColorStop(0, cls.color);
  torsoGrad.addColorStop(0.5, lighten(cls.color, 26));
  torsoGrad.addColorStop(1, cls.color);
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.roundRect(-9.5 * k, hipY - 17 * k, 19 * k, 19 * k, 5 * k);
  ctx.fill();
  // chest emblem / belt
  ctx.fillStyle = cls.accent;
  ctx.fillRect(-9.5 * k, hipY - 3 * k, 19 * k, 3 * k);
  ctx.beginPath();
  ctx.arc(0, hipY - 11 * k, 3.2 * k, 0, Math.PI * 2);
  ctx.fill();
  // pauldrons
  ctx.fillStyle = foe ? "#55505a" : "#c8ccd4";
  ctx.beginPath();
  ctx.arc(-10 * k, hipY - 15 * k, 4.6 * k, 0, Math.PI * 2);
  ctx.arc(10 * k, hipY - 15 * k, 4.6 * k, 0, Math.PI * 2);
  ctx.fill();
  // shield for captain / raider / brute
  if (["captain", "raider", "brute"].includes(unit.cls)) {
    ctx.fillStyle = unit.cls === "captain" ? "#2f6fb4" : "#5d4a36";
    ctx.strokeStyle = cls.accent;
    ctx.lineWidth = 1.6 * k;
    ctx.beginPath();
    ctx.moveTo(-17 * k, hipY - 14 * k);
    ctx.lineTo(-6 * k, hipY - 14 * k);
    ctx.lineTo(-6 * k, hipY - 1 * k);
    ctx.quadraticCurveTo(-11.5 * k, hipY + 5 * k, -17 * k, hipY - 1 * k);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = cls.accent;
    ctx.beginPath();
    ctx.arc(-11.5 * k, hipY - 8 * k, 2.4 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  drawWeapon(ctx, unit, hipY, k, now);
  // head
  const headY = hipY - 24 * k;
  ctx.fillStyle = foe && unit.cls === "hexer" ? "#c9d6b8" : "#eec39a";
  ctx.beginPath();
  ctx.arc(0, headY, 7.2 * k, 0, Math.PI * 2);
  ctx.fill();
  drawHeadgear(ctx, unit, headY, k);
  // eyes
  ctx.fillStyle = "#26221e";
  ctx.fillRect(-3.4 * k, headY - 0.6 * k, 1.7 * k, 2.2 * k);
  ctx.fillRect(1.8 * k, headY - 0.6 * k, 1.7 * k, 2.2 * k);
  ctx.restore();
}

function drawHorse(ctx, k) {
  ctx.fillStyle = "#7a5238";
  ctx.beginPath();
  ctx.ellipse(0, -14 * k, 19 * k, 9 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  // legs
  ctx.fillRect(-15 * k, -10 * k, 4.4 * k, 13 * k);
  ctx.fillRect(-7 * k, -10 * k, 4.4 * k, 13 * k);
  ctx.fillRect(7 * k, -10 * k, 4.4 * k, 13 * k);
  ctx.fillRect(14 * k, -10 * k, 4.4 * k, 13 * k);
  // neck + head
  ctx.save();
  ctx.translate(15 * k, -19 * k);
  ctx.rotate(0.5);
  ctx.fillRect(-3.4 * k, -12 * k, 7 * k, 15 * k);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(21 * k, -27 * k, 7.5 * k, 4.4 * k, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a3423"; // mane + tail
  ctx.beginPath();
  ctx.moveTo(11 * k, -30 * k);
  ctx.quadraticCurveTo(16 * k, -18 * k, 12 * k, -12 * k);
  ctx.lineTo(8 * k, -14 * k);
  ctx.quadraticCurveTo(10 * k, -24 * k, 8 * k, -29 * k);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18 * k, -19 * k);
  ctx.quadraticCurveTo(-25 * k, -8 * k, -21 * k, 1 * k);
  ctx.lineTo(-16 * k, -2 * k);
  ctx.quadraticCurveTo(-17 * k, -12 * k, -14 * k, -18 * k);
  ctx.closePath();
  ctx.fill();
  // saddle blanket
  ctx.fillStyle = "#b4552d";
  ctx.fillRect(-8 * k, -23 * k, 15 * k, 8 * k);
  ctx.fillStyle = "#f2c14e";
  ctx.fillRect(-8 * k, -16.5 * k, 15 * k, 1.8 * k);
}

function drawWarHound(ctx, cls, k) {
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.ellipse(0, -13 * k, 16 * k, 8 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-13 * k, -9 * k, 4 * k, 11 * k);
  ctx.fillRect(-5 * k, -9 * k, 4 * k, 11 * k);
  ctx.fillRect(6 * k, -9 * k, 4 * k, 11 * k);
  ctx.fillRect(12 * k, -9 * k, 4 * k, 11 * k);
  ctx.beginPath(); // head + snout
  ctx.ellipse(16 * k, -19 * k, 7 * k, 5.4 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(19 * k, -19 * k, 8 * k, 4.4 * k);
  ctx.fillStyle = "#fff"; // fangs
  ctx.beginPath();
  ctx.moveTo(23 * k, -14.6 * k);
  ctx.lineTo(24.6 * k, -11 * k);
  ctx.lineTo(25.6 * k, -14.6 * k);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cls.color; // ears
  ctx.beginPath();
  ctx.moveTo(11 * k, -23 * k);
  ctx.lineTo(13 * k, -30 * k);
  ctx.lineTo(16 * k, -23 * k);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = cls.color; // tail
  ctx.lineWidth = 3.4 * k;
  ctx.beginPath();
  ctx.moveTo(-15 * k, -16 * k);
  ctx.quadraticCurveTo(-22 * k, -22 * k, -20 * k, -28 * k);
  ctx.stroke();
  ctx.fillStyle = "#a83a2c"; // spiked collar
  ctx.fillRect(10 * k, -21 * k, 4 * k, 7 * k);
  ctx.fillStyle = "#26221e";
  ctx.beginPath();
  ctx.arc(18 * k, -20 * k, 1.3 * k, 0, Math.PI * 2);
  ctx.fill();
}

function drawWeapon(ctx, unit, hipY, k, now) {
  const handX = 11 * k;
  const handY = hipY - 8 * k;
  ctx.save();
  ctx.lineCap = "round";
  switch (unit.cls) {
    case "captain":
    case "warlord": {
      const len = unit.cls === "warlord" ? 30 : 24;
      ctx.strokeStyle = "#dfe5ee";
      ctx.lineWidth = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(handX + 9 * k, handY - len * k);
      ctx.stroke();
      ctx.strokeStyle = "#f2c14e";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(handX - 2 * k, handY - 3 * k);
      ctx.lineTo(handX + 5 * k, handY + 2 * k);
      ctx.stroke();
      break;
    }
    case "lancer":
    case "rider": {
      ctx.strokeStyle = "#8a6a45";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(handX - 4 * k, handY + 12 * k);
      ctx.lineTo(handX + 7 * k, handY - 30 * k);
      ctx.stroke();
      ctx.fillStyle = "#dfe5ee";
      ctx.beginPath();
      ctx.moveTo(handX + 7 * k, handY - 38 * k);
      ctx.lineTo(handX + 11 * k, handY - 28 * k);
      ctx.lineTo(handX + 4 * k, handY - 27 * k);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = unit.cls === "rider" ? "#b4552d" : "#3e8e5a"; // pennant
      ctx.beginPath();
      ctx.moveTo(handX + 6 * k, handY - 29 * k);
      ctx.lineTo(handX + 17 * k, handY - 25 * k);
      ctx.lineTo(handX + 6 * k, handY - 21 * k);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "archer": {
      ctx.strokeStyle = "#7a5230";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.arc(handX + 3 * k, handY - 8 * k, 15 * k, -1.25, 1.25);
      ctx.stroke();
      ctx.strokeStyle = "rgba(240,240,230,0.9)";
      ctx.lineWidth = 1.2 * k;
      const topX = handX + 3 * k + Math.cos(-1.25) * 15 * k;
      const topY = handY - 8 * k + Math.sin(-1.25) * 15 * k;
      const botY = handY - 8 * k + Math.sin(1.25) * 15 * k;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(topX, botY);
      ctx.stroke();
      ctx.strokeStyle = "#c9a86a"; // nocked arrow
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.moveTo(topX - 4 * k, handY - 8 * k);
      ctx.lineTo(topX + 13 * k, handY - 8 * k);
      ctx.stroke();
      break;
    }
    case "crossbow": {
      ctx.strokeStyle = "#6e5236";
      ctx.lineWidth = 4 * k;
      ctx.beginPath();
      ctx.moveTo(handX - 2 * k, handY);
      ctx.lineTo(handX + 14 * k, handY - 4 * k);
      ctx.stroke();
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(handX + 12 * k, handY - 13 * k);
      ctx.lineTo(handX + 12 * k, handY + 5 * k);
      ctx.stroke();
      break;
    }
    case "mage":
    case "hexer": {
      ctx.strokeStyle = "#6e4a2f";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 12 * k);
      ctx.lineTo(handX + 4 * k, handY - 24 * k);
      ctx.stroke();
      const glow = 0.8 + Math.sin(now / 220 + unit.id) * 0.2;
      const orb = ctx.createRadialGradient(handX + 4 * k, handY - 28 * k, 1, handX + 4 * k, handY - 28 * k, 9 * k * glow);
      const core = unit.cls === "mage" ? "255,180,80" : "155,225,93";
      orb.addColorStop(0, `rgba(${core},0.95)`);
      orb.addColorStop(1, `rgba(${core},0)`);
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(handX + 4 * k, handY - 28 * k, 9 * k * glow, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "cleric": {
      ctx.strokeStyle = "#8a6a45";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 4 * k);
      ctx.lineTo(handX + 6 * k, handY - 14 * k);
      ctx.stroke();
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath();
      ctx.arc(handX + 7 * k, handY - 17 * k, 5 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "raider": { // axe
      ctx.strokeStyle = "#8a6a45";
      ctx.lineWidth = 3.2 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 6 * k);
      ctx.lineTo(handX + 7 * k, handY - 16 * k);
      ctx.stroke();
      ctx.fillStyle = "#b9c0cc";
      ctx.beginPath();
      ctx.moveTo(handX + 7 * k, handY - 19 * k);
      ctx.quadraticCurveTo(handX + 17 * k, handY - 14 * k, handX + 14 * k, handY - 5 * k);
      ctx.quadraticCurveTo(handX + 9 * k, handY - 9 * k, handX + 6 * k, handY - 9 * k);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "brute": { // maul
      ctx.strokeStyle = "#6e5236";
      ctx.lineWidth = 4 * k;
      ctx.beginPath();
      ctx.moveTo(handX, handY + 8 * k);
      ctx.lineTo(handX + 8 * k, handY - 18 * k);
      ctx.stroke();
      ctx.fillStyle = "#55505a";
      ctx.save();
      ctx.translate(handX + 10 * k, handY - 21 * k);
      ctx.rotate(0.5);
      ctx.fillRect(-8 * k, -5 * k, 16 * k, 10 * k);
      ctx.restore();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

function drawHeadgear(ctx, unit, headY, k) {
  const cls = CLASSES[unit.cls];
  ctx.save();
  switch (unit.cls) {
    case "captain":
    case "lancer":
    case "rider":
    case "raider":
    case "brute": {
      ctx.fillStyle = unit.side === "player" ? "#c8ccd4" : "#6a6570";
      ctx.beginPath();
      ctx.arc(0, headY - 1 * k, 7.6 * k, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-7.6 * k, headY - 1.6 * k, 15.2 * k, 2.4 * k);
      if (unit.cls === "captain") { // gold crest
        ctx.fillStyle = "#f2c14e";
        ctx.beginPath();
        ctx.moveTo(-2 * k, headY - 8.4 * k);
        ctx.quadraticCurveTo(4 * k, headY - 13 * k, 9 * k, headY - 8 * k);
        ctx.quadraticCurveTo(3 * k, headY - 6.4 * k, -2 * k, headY - 6.4 * k);
        ctx.closePath();
        ctx.fill();
      }
      if (unit.cls === "lancer") { // green plume
        ctx.fillStyle = "#3e8e5a";
        ctx.beginPath();
        ctx.ellipse(5 * k, headY - 9 * k, 5 * k, 2.6 * k, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "archer":
    case "crossbow": { // hood
      ctx.fillStyle = cls.color;
      ctx.beginPath();
      ctx.arc(0, headY - 0.5 * k, 8.4 * k, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(8 * k, headY + 5 * k, 4.5 * k, headY + 6 * k);
      ctx.lineTo(-4.5 * k, headY + 6 * k);
      ctx.quadraticCurveTo(-8 * k, headY + 5 * k, -8.4 * k, headY - 0.5 * k);
      ctx.fill();
      break;
    }
    case "mage":
    case "hexer": { // pointed hat
      ctx.fillStyle = cls.color;
      ctx.beginPath();
      ctx.moveTo(-8.5 * k, headY - 3 * k);
      ctx.lineTo(2 * k, headY - 19 * k);
      ctx.quadraticCurveTo(6 * k, headY - 12 * k, 8.5 * k, headY - 3 * k);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-9.5 * k, headY - 4.4 * k, 19 * k, 2.6 * k);
      ctx.fillStyle = cls.accent;
      ctx.beginPath();
      ctx.arc(2 * k, headY - 19 * k, 2 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "cleric": { // circlet + hair
      ctx.fillStyle = "#8a6a45";
      ctx.beginPath();
      ctx.arc(0, headY - 1.5 * k, 7.4 * k, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = "#f2c14e";
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(0, headY - 2 * k, 7.2 * k, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      break;
    }
    case "warlord": { // horned helm
      ctx.fillStyle = "#3a3a44";
      ctx.beginPath();
      ctx.arc(0, headY - 1 * k, 7.8 * k, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(-7.8 * k, headY - 1.6 * k, 15.6 * k, 2.6 * k);
      ctx.fillStyle = "#e8e0cc";
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 7 * k, headY - 5 * k);
        ctx.quadraticCurveTo(dir * 14 * k, headY - 8 * k, dir * 15 * k, headY - 15 * k);
        ctx.quadraticCurveTo(dir * 10 * k, headY - 9 * k, dir * 6 * k, headY - 8 * k);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#e03e2d";
      ctx.beginPath();
      ctx.arc(0, headY - 5 * k, 2 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export function lighten(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amount);
  const g = Math.min(255, ((n >> 8) & 0xff) + amount);
  const b = Math.min(255, (n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}

// Small round portrait used in the turn-order bar and unit cards.
export function drawPortrait(ctx, unit, cx, cy, radius, options = {}) {
  const cls = CLASSES[unit.cls];
  ctx.save();
  const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 2, cx, cy, radius);
  grad.addColorStop(0, lighten(cls.color, 34));
  grad.addColorStop(1, cls.color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.clip();
  // mini bust
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + radius * 1.05, radius * 0.72, radius * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = unit.cls === "hound" ? cls.color : "#eec39a";
  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.12, radius * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cls.accent;
  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.42, radius * 0.44, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = options.ring || (unit.side === "player" ? "#7fb2e5" : "#e06c3f");
  ctx.lineWidth = options.ringWidth || 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  if (options.dim) {
    ctx.fillStyle = "rgba(18,20,30,0.55)";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------- battle view
export function drawBattle(ctx, now) {
  // backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 720);
  bg.addColorStop(0, "#1c2438");
  bg.addColorStop(0.55, "#27324a");
  bg.addColorStop(1, "#141a29");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 720);

  drawTurnOrderBar(ctx, now);
  drawBoard(ctx, now);
  drawSidePanel(ctx, now);
  drawBottomStrip(ctx);
  drawBanner(ctx, now);
}

function drawBoard(ctx, now) {
  const shakeX = G.shake > 0.2 ? (Math.random() - 0.5) * G.shake : 0;
  const shakeY = G.shake > 0.2 ? (Math.random() - 0.5) * G.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // board frame
  ctx.fillStyle = "#10141f";
  ctx.beginPath();
  ctx.roundRect(BOARD_X - 6, BOARD_Y - 6, GRID_W * TILE + 12, GRID_H * TILE + 12, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) paintTerrainTile(ctx, x, y, now);
  }
  drawRangeHighlights(ctx, now);
  // grid lines
  ctx.strokeStyle = "rgba(20,30,20,0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= GRID_W; x++) {
    ctx.moveTo(BOARD_X + x * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + GRID_H * TILE);
  }
  for (let y = 0; y <= GRID_H; y++) {
    ctx.moveTo(BOARD_X, BOARD_Y + y * TILE);
    ctx.lineTo(BOARD_X + GRID_W * TILE, BOARD_Y + y * TILE);
  }
  ctx.stroke();

  drawHoverAndCursor(ctx, now);

  // units, back row first
  const units = [...G.units].filter((u) => !u.dead).sort((a, b) => a.y - b.y);
  for (const unit of units) drawUnitOnBoard(ctx, unit, now);

  drawParticlesAndFloaters(ctx, now);
  ctx.restore();
}

function drawRangeHighlights(ctx, now) {
  const unit = selectedUnit();
  if (!unit || G.phase !== "player" || G.screen !== "battle") return;
  const pulse = 0.82 + Math.sin(now / 260) * 0.18;

  if (G.mode === "targetAbility") {
    for (const target of abilityTargets(unit)) {
      const px = BOARD_X + target.x * TILE;
      const py = BOARD_Y + target.y * TILE;
      ctx.fillStyle = `rgba(255,170,60,${0.34 * pulse})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = "#ffb347";
      ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
      // splash preview for area abilities
      const kind = CLASSES[unit.cls].ability.kind;
      if ((kind === "volley" || kind === "nova") && G.hover.x === target.x && G.hover.y === target.y) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          ctx.fillStyle = "rgba(255,120,60,0.30)";
          ctx.fillRect(BOARD_X + (target.x + dx) * TILE + 1, BOARD_Y + (target.y + dy) * TILE + 1, TILE - 2, TILE - 2);
        }
      }
    }
    return;
  }

  if (unit.side === "player" && !unit.acted) {
    // movement range (blue) — shown until the hero has actually moved,
    // including while a forecast is open so both ranges read together
    if (!G.preMove && ["idle", "forecast", "targetAttack"].includes(G.mode)) {
      const reachable = computeReachableTiles(unit);
      for (const tile of reachable.values()) {
        if (tile.x === unit.x && tile.y === unit.y) continue;
        const px = BOARD_X + tile.x * TILE;
        const py = BOARD_Y + tile.y * TILE;
        ctx.fillStyle = `rgba(70,140,255,${0.34 * pulse})`;
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = "rgba(140,190,255,0.75)";
        ctx.lineWidth = 1.4;
        ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      }
      // path preview to hovered reachable tile
      const hoverEntry = reachable.get(`${G.hover.x},${G.hover.y}`);
      if (hoverEntry && hoverEntry.path.length > 1) {
        ctx.fillStyle = "#ffffff";
        for (const step of hoverEntry.path.slice(1)) {
          ctx.beginPath();
          ctx.arc(BOARD_X + step.x * TILE + TILE / 2, BOARD_Y + step.y * TILE + TILE / 2, 4.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        hoverEntry.path.forEach((step, i) => {
          const cx = BOARD_X + step.x * TILE + TILE / 2;
          const cy = BOARD_Y + step.y * TILE + TILE / 2;
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
      }
    }
    // attack range (red outline) from current position
    for (const tile of attackTilesFrom(unit)) {
      const px = BOARD_X + tile.x * TILE;
      const py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = `rgba(224,62,45,${0.20 * pulse})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = `rgba(255,96,72,${0.9 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }

  // forecast target marker
  if (G.mode === "forecast" && G.forecastTargetId) {
    const foe = unitById(G.forecastTargetId);
    if (foe) {
      const px = BOARD_X + foe.x * TILE;
      const py = BOARD_Y + foe.y * TILE;
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 3.4;
      const c = 13;
      for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * (3 + c));
        ctx.lineTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * 3);
        ctx.lineTo(px + sx * TILE + dx * (3 + c), py + sy * TILE + dy * 3);
        ctx.stroke();
      }
    }
  }
}

function drawHoverAndCursor(ctx, now) {
  if (G.hover.x >= 0 && G.screen === "battle") {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X + G.hover.x * TILE + 1, BOARD_Y + G.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
  // keyboard cursor corners
  const px = BOARD_X + G.cursor.x * TILE;
  const py = BOARD_Y + G.cursor.y * TILE;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  const c = 11;
  for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(px + sx * TILE + dx * 2, py + sy * TILE + dy * (2 + c));
    ctx.lineTo(px + sx * TILE + dx * 2, py + sy * TILE + dy * 2);
    ctx.lineTo(px + sx * TILE + dx * (2 + c), py + sy * TILE + dy * 2);
    ctx.stroke();
  }
  void now;
}

function drawUnitOnBoard(ctx, unit, now) {
  // smooth glide toward its tile
  const targetX = BOARD_X + unit.x * TILE + TILE / 2;
  const targetY = BOARD_Y + unit.y * TILE + TILE - 6;
  unit.px += (targetX - unit.px) * 0.22;
  unit.py += (targetY - unit.py) * 0.22;
  let drawX = unit.px;
  let drawY = unit.py;
  const lungeAge = now - unit.lunge;
  if (unit.lunge && lungeAge < 260) {
    const t = Math.sin((lungeAge / 260) * Math.PI);
    drawX += unit.lungeDx * 13 * t;
    drawY += unit.lungeDy * 9 * t;
  }
  const selected = unit.id === G.selectedId && G.phase === "player";
  // faction ring
  ctx.save();
  ctx.strokeStyle = unit.side === "player" ? "rgba(110,175,255,0.95)" : "rgba(255,110,80,0.95)";
  ctx.lineWidth = selected ? 3.4 : 2.2;
  ctx.beginPath();
  ctx.ellipse(unit.px, unit.py - 2, selected ? 23 : 20, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (selected) {
    ctx.strokeStyle = `rgba(242,193,78,${0.65 + Math.sin(now / 240) * 0.3})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(unit.px, unit.py - 2, 26, 9.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // bouncing marker
    ctx.fillStyle = GOLD;
    const my = unit.py - 62 + Math.sin(now / 220) * 3;
    ctx.beginPath();
    ctx.moveTo(unit.px - 7, my);
    ctx.lineTo(unit.px + 7, my);
    ctx.lineTo(unit.px, my + 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const greyed = unit.side === "player" && unit.acted && G.phase === "player";
  if (greyed) ctx.save(), (ctx.globalAlpha = 0.55);
  drawUnitSprite(ctx, unit, drawX, drawY, 0.92, now);
  if (greyed) ctx.restore();

  // hit flash
  if (unit.flash && now - unit.flash < 180) {
    ctx.save();
    ctx.globalAlpha = 0.45 * (1 - (now - unit.flash) / 180);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(drawX, drawY - 22, 17, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // HP bar + level / boss crown
  const barW = 42;
  const barX = unit.px - barW / 2;
  const barY = unit.py + 3;
  ctx.fillStyle = "rgba(12,14,22,0.85)";
  ctx.fillRect(barX - 1, barY - 1, barW + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#63c96b" : frac > 0.25 ? "#f2c14e" : "#e03e2d";
  ctx.fillRect(barX, barY, barW * frac, 6);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 9.5px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${unit.hp}`, unit.px, barY + 3.4);
  if (unit.boss) {
    ctx.fillStyle = GOLD;
    ctx.font = "13px Georgia, serif";
    ctx.fillText("♛", unit.px + 24, unit.py - 48);
  }
  if (unit.buffAtk > 0) {
    ctx.fillStyle = GOLD;
    ctx.font = "700 10px Verdana, sans-serif";
    ctx.fillText("▲ATK", unit.px - 24, unit.py - 44);
  }
  if (greyed) {
    ctx.fillStyle = "#cfe3ff";
    ctx.font = "700 13px Verdana, sans-serif";
    ctx.fillText("✓", unit.px + 22, unit.py - 40);
  }
}

function drawParticlesAndFloaters(ctx, now) {
  for (const p of G.particles) {
    const age = (now - p.born) / 1000;
    if (age > p.life) continue;
    ctx.save();
    ctx.globalAlpha = 1 - age / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.px + p.vx * age, p.py + p.vy * age + 130 * age * age, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of G.floaters) {
    const age = (now - f.born) / 1000;
    if (age > 1.15) continue;
    ctx.save();
    ctx.globalAlpha = age < 0.15 ? age / 0.15 : 1 - Math.max(0, age - 0.7) / 0.45;
    ctx.font = "800 19px Georgia, serif";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(16,18,28,0.9)";
    const y = f.py - age * 42;
    ctx.strokeText(f.text, f.px, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.px, y);
    ctx.restore();
  }
}

// ------------------------------------------------------------ turn order
function drawTurnOrderBar(ctx, now) {
  panel(ctx, 12, 10, 1256, 80, 14);
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "800 21px Georgia, serif";
  ctx.fillText("ASHEN BANNER", 28, 34);
  ctx.fillStyle = INK;
  ctx.font = "600 13.5px Verdana, sans-serif";
  const phaseText = G.phase === "player" ? "YOUR PHASE" : G.phase === "enemy" ? "ENEMY PHASE" : "BATTLE OVER";
  ctx.fillText(`Round ${G.round} · ${phaseText}`, 28, 62);
  ctx.fillStyle = G.phase === "player" ? "#7fb2e5" : "#ff8a70";
  ctx.beginPath();
  ctx.arc(30, 62, 0, 0, 0);
  ctx.fill();

  // portraits in activation order
  const order = turnOrderList();
  ctx.fillStyle = "#b9c2d8";
  ctx.font = "700 11px Verdana, sans-serif";
  ctx.fillText("TURN ORDER →", 252, 26);
  const startX = 262;
  const step = Math.min(46, 700 / Math.max(1, order.length));
  order.forEach((unit, i) => {
    const cx = startX + i * step + 18;
    const cy = 56;
    const isCurrent = unit.id === G.selectedId && G.phase === "player" && unit.side === "player" && !unit.acted;
    if (isCurrent) {
      ctx.fillStyle = `rgba(242,193,78,${0.35 + Math.sin(now / 240) * 0.15})`;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    drawPortrait(ctx, unit, cx, cy, 18, {
      dim: unit.side === "player" && unit.acted,
      ring: isCurrent ? GOLD : undefined,
      ringWidth: isCurrent ? 3.4 : 2.2,
    });
    // hp tick under portrait
    ctx.fillStyle = "rgba(12,14,22,0.9)";
    ctx.fillRect(cx - 15, cy + 20, 30, 4.5);
    ctx.fillStyle = unit.side === "player" ? "#63c96b" : "#e06c3f";
    ctx.fillRect(cx - 15, cy + 20, 30 * Math.max(0, unit.hp / unit.maxHp), 4.5);
    if (unit.boss) {
      ctx.fillStyle = GOLD;
      ctx.font = "12px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("♛", cx + 15, cy - 15);
      ctx.textAlign = "left";
    }
  });

  const foes = livingUnits("enemy").length;
  const heroes = livingUnits("player").length;
  ctx.textAlign = "right";
  ctx.fillStyle = INK;
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.fillText(`Heroes ${heroes}  ·  Enemies ${foes}`, 1252, 34);
  ctx.fillStyle = "#b9c2d8";
  ctx.font = "600 12.5px Verdana, sans-serif";
  ctx.fillText(`${currentMap().title} · ${G.difficulty}`, 1252, 60);
  ctx.restore();
}

// -------------------------------------------------------------- side panel
const PANEL_X = 902;
const PANEL_W = 366;

function drawSidePanel(ctx, now) {
  panel(ctx, PANEL_X, BOARD_Y - 6, PANEL_W, GRID_H * TILE + 12, 14);
  ctx.save();
  ctx.textBaseline = "alphabetic";
  const map = currentMap();
  // objective
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "800 14px Verdana, sans-serif";
  ctx.fillText("⚑ OBJECTIVE", PANEL_X + 18, BOARD_Y + 22);
  ctx.fillStyle = INK;
  ctx.font = "600 14.5px Verdana, sans-serif";
  wrapText(ctx, map.objective, PANEL_X + 18, BOARD_Y + 44, PANEL_W - 36, 19, 2);
  // legend
  const legendY = BOARD_Y + 84;
  ctx.fillStyle = "rgba(70,140,255,0.55)";
  ctx.fillRect(PANEL_X + 18, legendY - 11, 16, 13);
  ctx.fillStyle = "#cfe0ff";
  ctx.font = "600 12px Verdana, sans-serif";
  ctx.fillText("move range", PANEL_X + 40, legendY);
  ctx.fillStyle = "rgba(224,62,45,0.4)";
  ctx.fillRect(PANEL_X + 140, legendY - 11, 16, 13);
  ctx.strokeStyle = "#ff6048";
  ctx.strokeRect(PANEL_X + 140, legendY - 11, 16, 13);
  ctx.fillStyle = "#ffd2c9";
  ctx.fillText("attack range", PANEL_X + 162, legendY);
  ctx.fillStyle = "#b9c2d8";
  ctx.fillText(`Round ${G.round}`, PANEL_X + 292, legendY);

  ctx.strokeStyle = "rgba(242,193,78,0.3)";
  ctx.beginPath();
  ctx.moveTo(PANEL_X + 16, BOARD_Y + 98);
  ctx.lineTo(PANEL_X + PANEL_W - 16, BOARD_Y + 98);
  ctx.stroke();

  let y = BOARD_Y + 112;
  if (G.mode === "forecast" && G.forecastTargetId) {
    y = drawForecastCard(ctx, y);
  } else {
    const focus = focusUnit();
    if (focus) y = drawUnitCard(ctx, focus, y, now);
  }
  y = drawActionButtons(ctx, y);
  drawTerrainInfoAndLog(ctx, y);
  ctx.restore();
}

function focusUnit() {
  const hovered = G.hover.x >= 0 ? unitAt(G.hover.x, G.hover.y) : null;
  return hovered || selectedUnit();
}

function drawUnitCard(ctx, unit, y, now) {
  const cls = CLASSES[unit.cls];
  drawPortrait(ctx, unit, PANEL_X + 42, y + 30, 27);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "800 19px Georgia, serif";
  ctx.fillText(unit.name, PANEL_X + 80, y + 24);
  ctx.fillStyle = unit.side === "player" ? "#9cc4f2" : "#ffb3a0";
  ctx.font = "700 13px Verdana, sans-serif";
  ctx.fillText(`${cls.title} · Lv ${unit.level}${unit.boss ? " · BOSS ♛" : ""}`, PANEL_X + 80, y + 44);
  // HP bar
  const barX = PANEL_X + 80;
  const barW = PANEL_W - 98;
  ctx.fillStyle = "rgba(12,14,22,0.9)";
  ctx.fillRect(barX, y + 52, barW, 13);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#63c96b" : frac > 0.25 ? "#f2c14e" : "#e03e2d";
  ctx.fillRect(barX, y + 52, barW * frac, 13);
  ctx.fillStyle = "#fff";
  ctx.font = "700 11px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, barX + barW / 2, y + 62);
  ctx.textAlign = "left";
  // stat chips: MOV RNG ATK DEF SPD
  const [rMin, rMax] = effectiveRange(unit);
  const stats = [
    ["MOV", unit.move], ["RNG", rMin === rMax ? `${rMin}` : `${rMin}-${rMax}`],
    ["ATK", unit.atk + unit.buffAtk], ["DEF", unit.def], ["SPD", unit.spd],
  ];
  const chipW = (PANEL_W - 36 - 4 * 7) / 5;
  stats.forEach(([label, value], i) => {
    const cx = PANEL_X + 18 + i * (chipW + 7);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath();
    ctx.roundRect(cx, y + 76, chipW, 44, 8);
    ctx.fill();
    ctx.fillStyle = "#b9c2d8";
    ctx.font = "700 10.5px Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, cx + chipW / 2, y + 92);
    ctx.fillStyle = INK;
    ctx.font = "800 17px Georgia, serif";
    ctx.fillText(String(value), cx + chipW / 2, y + 113);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#d8deee";
  ctx.font = "600 12.5px Verdana, sans-serif";
  const weaponLine = `⚔ ${cls.weapon}${unit.side === "player" ? ` · XP ${unit.xp}/100` : ""}`;
  ctx.fillText(weaponLine, PANEL_X + 18, y + 140);
  ctx.fillStyle = "#aeb8d0";
  ctx.font = "italic 12.5px Georgia, serif";
  wrapText(ctx, cls.desc, PANEL_X + 18, y + 159, PANEL_W - 36, 16, 2);
  if (cls.ability) {
    ctx.fillStyle = unit.cooldown > 0 ? "#8b90a5" : GOLD;
    ctx.font = "700 12.5px Verdana, sans-serif";
    const cdText = unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : " (ready)";
    ctx.fillText(`✦ ${cls.ability.name}${cdText}`, PANEL_X + 18, y + 192);
  }
  void now;
  return y + 206;
}

function drawForecastCard(ctx, y) {
  const attacker = selectedUnit();
  const defender = unitById(G.forecastTargetId);
  if (!attacker || !defender) return y;
  const fc = forecastAttack(attacker, defender);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "800 15px Verdana, sans-serif";
  ctx.fillText("⚔ ATTACK FORECAST", PANEL_X + 18, y + 16);
  // two portraits with VS
  drawPortrait(ctx, attacker, PANEL_X + 52, y + 58, 26);
  drawPortrait(ctx, defender, PANEL_X + PANEL_W - 52, y + 58, 26);
  ctx.fillStyle = INK;
  ctx.font = "800 20px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("VS", PANEL_X + PANEL_W / 2, y + 65);
  ctx.font = "700 12.5px Verdana, sans-serif";
  ctx.fillText(attacker.name, PANEL_X + 52, y + 100);
  ctx.fillText(defender.name, PANEL_X + PANEL_W - 52, y + 100);
  ctx.font = "600 12px Verdana, sans-serif";
  ctx.fillStyle = "#b9c2d8";
  ctx.fillText(`HP ${attacker.hp}/${attacker.maxHp}`, PANEL_X + 52, y + 117);
  ctx.fillText(`HP ${defender.hp}/${defender.maxHp}`, PANEL_X + PANEL_W - 52, y + 117);

  const rows = [
    ["Damage", `${fc.damage}${fc.kills ? "  — LETHAL!" : ""}`, fc.kills ? "#ffd23f" : INK],
    ["Hit chance", `${fc.hit}%`, INK],
    ["Critical", `${fc.crit}%  (×1.6 damage)`, INK],
    ["Counter", fc.counter ? `${fc.counter.damage} dmg · ${fc.counter.hit}% hit` : "none — out of range", fc.counter ? "#ffb3a0" : "#8be08b"],
    ["Terrain", `${terrainAt(defender.x, defender.y).name} (+${terrainAt(defender.x, defender.y).def} DEF)`, "#b9c2d8"],
  ];
  let ry = y + 146;
  for (const [label, value, color] of rows) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#b9c2d8";
    ctx.font = "700 13px Verdana, sans-serif";
    ctx.fillText(label, PANEL_X + 22, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = color;
    ctx.font = "800 14.5px Verdana, sans-serif";
    ctx.fillText(value, PANEL_X + PANEL_W - 22, ry);
    ry += 25;
  }
  return ry + 4;
}

function drawActionButtons(ctx, y) {
  const unit = selectedUnit();
  const btnX = PANEL_X + 18;
  const btnW = PANEL_W - 36;
  let by = y + 6;
  if (G.screen !== "battle") return by;
  if (G.mode === "forecast") {
    drawButton(ctx, btnX, by, btnW, 46, "confirmAttack", "⚔  CONFIRM ATTACK", { primary: true, fontSize: 17 });
    by += 54;
    drawButton(ctx, btnX, by, btnW, 38, "cancelForecast", "Cancel  (Esc)");
    by += 46;
    return by;
  }
  if (G.phase === "player" && unit && unit.side === "player" && !unit.acted) {
    const targets = attackableEnemies(unit);
    const ability = CLASSES[unit.cls].ability;
    const half = (btnW - 10) / 2;
    drawButton(ctx, btnX, by, half, 44, "attackMode",
      targets.length ? `⚔ Attack (${targets.length})` : "⚔ Attack",
      { disabled: targets.length === 0, primary: targets.length > 0 });
    const abilityReady = ability && unit.cooldown === 0;
    drawButton(ctx, btnX + half + 10, by, half, 44, "abilityMode",
      ability ? `✦ ${ability.name.split(" ")[0]}${unit.cooldown ? ` (${unit.cooldown})` : ""}` : "✦ Ability",
      { disabled: !abilityReady });
    by += 52;
    drawButton(ctx, btnX, by, half, 40, "wait", "◈ Wait  (Space)");
    if (G.mode === "moved") {
      drawButton(ctx, btnX + half + 10, by, half, 40, "undoMove", "↩ Undo move");
    } else {
      drawButton(ctx, btnX + half + 10, by, half, 40, "cycleHero", "⇥ Next hero");
    }
    by += 48;
    if (G.mode === "targetAttack") {
      ctx.fillStyle = "#ffb3a0";
      ctx.font = "700 13px Verdana, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Choose a target in the red range…", btnX, by + 6);
      by += 22;
    } else if (G.mode === "targetAbility" && ability) {
      ctx.fillStyle = "#ffd9a0";
      ctx.font = "700 13px Verdana, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${ability.name}: choose a highlighted tile…`, btnX, by + 6);
      by += 22;
    } else if (G.mode === "idle") {
      ctx.fillStyle = "#b9c2d8";
      ctx.font = "600 12.5px Verdana, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Click a blue tile to move, or a foe in red to strike.", btnX, by + 6);
      by += 22;
    }
  } else if (G.phase === "enemy") {
    ctx.fillStyle = "#ffb3a0";
    ctx.font = "800 15px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("The Ashen Host is moving…", btnX, by + 16);
    by += 34;
  }
  const heroesLeft = livingUnits("player").filter((u) => !u.acted).length;
  drawButton(ctx, btnX, by, btnW, 46, "endTurn",
    G.phase === "player" ? `END TURN  (E)${heroesLeft ? ` · ${heroesLeft} hero${heroesLeft === 1 ? "" : "es"} unacted` : ""}` : "ENEMY PHASE…",
    { danger: G.phase === "player", disabled: G.phase !== "player", fontSize: 16 });
  by += 56;
  return by;
}

function drawTerrainInfoAndLog(ctx, y) {
  const bottom = BOARD_Y + GRID_H * TILE - 8;
  if (y > bottom - 70) return;
  ctx.strokeStyle = "rgba(242,193,78,0.3)";
  ctx.beginPath();
  ctx.moveTo(PANEL_X + 16, y + 2);
  ctx.lineTo(PANEL_X + PANEL_W - 16, y + 2);
  ctx.stroke();
  let ty = y + 22;
  if (G.hover.x >= 0) {
    const terrain = terrainAt(G.hover.x, G.hover.y);
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = "800 12.5px Verdana, sans-serif";
    ctx.fillText(terrain.name.toUpperCase(), PANEL_X + 18, ty);
    ctx.fillStyle = "#c6cee2";
    ctx.font = "600 12px Verdana, sans-serif";
    ty += 17;
    ty += wrapText(ctx, terrain.blurb, PANEL_X + 18, ty, PANEL_W - 36, 15, 2) * 15;
  }
  ty += 6;
  ctx.fillStyle = "#8b96b5";
  ctx.font = "600 11.5px Verdana, sans-serif";
  const lines = G.log.slice(-4);
  for (const line of lines) {
    if (ty > bottom) break;
    const shown = line.length > 52 ? `${line.slice(0, 51)}…` : line;
    ctx.fillText(shown, PANEL_X + 18, ty);
    ty += 16;
  }
}

function drawBottomStrip(ctx) {
  panel(ctx, 12, 688, 1256, 26, 8);
  ctx.save();
  ctx.fillStyle = "#b9c2d8";
  ctx.font = "600 12.5px Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "Mouse: select · move (blue) · strike (red)      Arrows + Enter: cursor      Tab: next hero      E: end turn      Space: wait      H: help      P: pause      M: mute",
    26, 702);
  ctx.restore();
}

function drawBanner(ctx, now) {
  if (!G.banner || now > G.banner.until) return;
  const age = now - G.banner.born;
  const remain = G.banner.until - now;
  const alpha = Math.min(1, age / 220, remain / 380);
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  const cx = BOARD_X + (GRID_W * TILE) / 2;
  const cy = BOARD_Y + 120;
  const grad = ctx.createLinearGradient(cx - 330, 0, cx + 330, 0);
  grad.addColorStop(0, "rgba(16,18,28,0)");
  grad.addColorStop(0.18, "rgba(16,18,28,0.88)");
  grad.addColorStop(0.82, "rgba(16,18,28,0.88)");
  grad.addColorStop(1, "rgba(16,18,28,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - 330, cy - 44, 660, 88);
  ctx.strokeStyle = PANEL_LINE;
  ctx.beginPath();
  ctx.moveTo(cx - 270, cy - 44);
  ctx.lineTo(cx + 270, cy - 44);
  ctx.moveTo(cx - 270, cy + 44);
  ctx.lineTo(cx + 270, cy + 44);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "800 34px Georgia, serif";
  ctx.fillText(G.banner.text, cx, cy + 2);
  ctx.fillStyle = INK;
  ctx.font = "600 14.5px Verdana, sans-serif";
  ctx.fillText(G.banner.sub, cx, cy + 28);
  ctx.restore();
}
