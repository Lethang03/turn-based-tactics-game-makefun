// Ashen Banner — title, help, pause and end-of-map ledger screens.
// The title paints the vale at dusk with the six heroes under their banner;
// victory/defeat overlay a stats ledger on the finished battlefield.

import { CLASSES, DIFFICULTIES, HERO_ROSTER } from "./data.js";
import { tileHash } from "./rng.js";
import { GOLD, INK, drawButton, drawPortrait, drawUnitSprite, panel, wrapText } from "./render.js";
import { G, bestCampaign, livingUnits } from "./state.js";

function paintDuskVale(ctx, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, "#2b2a4a");
  sky.addColorStop(0.42, "#7a4a5e");
  sky.addColorStop(0.62, "#d98a4e");
  sky.addColorStop(0.78, "#5d7a4a");
  sky.addColorStop(1, "#33482e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  // low sun
  const sun = ctx.createRadialGradient(640, 470, 8, 640, 470, 240);
  sun.addColorStop(0, "rgba(255,224,150,0.95)");
  sun.addColorStop(0.25, "rgba(255,170,90,0.55)");
  sun.addColorStop(1, "rgba(255,140,70,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(360, 210, 560, 420);
  ctx.fillStyle = "#ffe6b0";
  ctx.beginPath();
  ctx.arc(640, 470, 46, 0, Math.PI * 2);
  ctx.fill();
  // mountain ridges
  for (const [baseY, color, amp, salt] of [[470, "#4a4066", 90, 3], [520, "#3d4a4a", 64, 7], [575, "#2e4434", 44, 11]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 720);
    ctx.lineTo(0, baseY);
    for (let x = 0; x <= 1280; x += 64) {
      ctx.lineTo(x, baseY - tileHash(x / 64, salt, 5) * amp);
    }
    ctx.lineTo(1280, 720);
    ctx.closePath();
    ctx.fill();
  }
  // pine silhouettes
  ctx.fillStyle = "#22331f";
  for (let i = 0; i < 26; i++) {
    const x = tileHash(i, 21, 1) * 1280;
    const y = 600 + tileHash(i, 22, 2) * 90;
    const s = 0.8 + tileHash(i, 23, 3) * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y);
    ctx.lineTo(x, y - 44 * s);
    ctx.lineTo(x + 13 * s, y);
    ctx.closePath();
    ctx.fill();
  }
  // drifting embers
  ctx.fillStyle = "rgba(255,180,90,0.8)";
  for (let i = 0; i < 34; i++) {
    const x = (tileHash(i, 31, 1) * 1280 + now / 60 * (0.4 + tileHash(i, 32, 2))) % 1280;
    const y = 720 - ((tileHash(i, 33, 3) * 720 + now / 38) % 720);
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + tileHash(i, 34, 4) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawTitleScreen(ctx, now) {
  paintDuskVale(ctx, now);
  ctx.save();
  ctx.textAlign = "center";
  // banner pole + cloth behind the title
  ctx.strokeStyle = "#3a2c1e";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(640, 66);
  ctx.lineTo(640, 330);
  ctx.stroke();
  const wave = Math.sin(now / 420) * 7;
  const cloth = ctx.createLinearGradient(520, 80, 760, 210);
  cloth.addColorStop(0, "#8e2f26");
  cloth.addColorStop(1, "#5e1f1a");
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(522, 84);
  ctx.quadraticCurveTo(640, 70 + wave, 758, 84);
  ctx.lineTo(744, 196);
  ctx.quadraticCurveTo(640, 214 - wave, 536, 196);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = "46px Georgia, serif";
  ctx.fillText("⚑", 640, 152);
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.fillText("THE VALE REMEMBERS", 640, 182);

  ctx.fillStyle = "#fff6e0";
  ctx.font = "800 76px Georgia, serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(30,20,30,0.65)";
  ctx.strokeText("ASHEN BANNER", 640, 296);
  ctx.fillText("ASHEN BANNER", 640, 296);
  ctx.fillStyle = "#ffe9c4";
  ctx.font = "italic 600 21px Georgia, serif";
  ctx.fillText("Turn-based tactics of the burned vale — six heroes, three maps, one warlord.", 640, 332);

  // hero line-up
  HERO_ROSTER.forEach((hero, i) => {
    const x = 640 + (i - 2.5) * 118;
    const fake = { id: i + 1, cls: hero.cls, side: "player", name: hero.name, hp: 1, maxHp: 1, level: 1, boss: false };
    drawUnitSprite(ctx, fake, x, 486, 1.55, now);
    ctx.fillStyle = "rgba(16,18,28,0.72)";
    ctx.beginPath();
    ctx.roundRect(x - 54, 494, 108, 40, 8);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = "700 13px Verdana, sans-serif";
    ctx.fillText(hero.name, x, 512);
    ctx.fillStyle = "#b9c2d8";
    ctx.font = "600 11px Verdana, sans-serif";
    ctx.fillText(CLASSES[hero.cls].title, x, 528);
  });

  // difficulty picker
  const diffKeys = Object.keys(DIFFICULTIES);
  diffKeys.forEach((key, i) => {
    const x = 640 + (i - 1) * 196 - 90;
    const active = G.difficulty === key;
    drawButton(ctx, x, 556, 180, 42, `difficulty:${key}`,
      `${active ? "◆ " : ""}${DIFFICULTIES[key].label}`, { primary: active, fontSize: 16 });
  });
  ctx.fillStyle = "#e8dfca";
  ctx.font = "italic 600 14px Georgia, serif";
  ctx.fillText(DIFFICULTIES[G.difficulty].blurb, 640, 620);

  drawButton(ctx, 470, 636, 340, 54, "startCampaign", "⚑  BEGIN THE CAMPAIGN", { primary: true, fontSize: 19 });
  drawButton(ctx, 1026, 636, 180, 54, "openHelp", "How to play  (H)", { fontSize: 15 });
  const best = bestCampaign();
  if (best) {
    ctx.fillStyle = "rgba(255,240,210,0.85)";
    ctx.font = "600 13px Verdana, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Best campaign: ${best.mapsCleared}/3 maps cleared on ${best.difficulty} · ${best.kills} foes felled`, 36, 668);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,240,210,0.7)";
  ctx.font = "600 12.5px Verdana, sans-serif";
  ctx.fillText("Grid tactics · move + attack ranges · turn order · forecast · abilities · enemy AI", 36, 692);
  ctx.restore();
}

export function drawHelpOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(10,12,20,0.72)";
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 290, 62, 700, 596, 18);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "800 30px Georgia, serif";
  ctx.fillText("How to play", 340, 116);
  const sections = [
    ["Your phase", "Each hero acts once, in any order. Click a hero (or Tab), click a blue tile to move, then attack a foe in the red range, use an ability, or Wait. Esc undoes a move before you act. Press E / END TURN when done — the Ashen Host then moves by speed, hunting your wounded."],
    ["Reading the field", "Blue tiles = movement range. Red tiles = attack range from where the hero stands. The top bar is the turn order: heroes first (dimmed once they have acted), then enemies by speed. Hover any unit or tile for its card."],
    ["Forecast", "Clicking a foe in range opens the forecast: damage, hit %, critical chance and the counterattack you would take. Confirm or cancel — no surprises."],
    ["Terrain matters", "Pinewood +2 DEF / -15 HIT taken · Hills +1 DEF and +1 range for bows & crossbows · Watch forts +3 DEF / -20 HIT · Rivers block, bridges cross · Ember shrines heal 6 HP each phase."],
    ["Abilities & growth", "Every hero has a signature ability (rally, pierce, volley, nova, mend, charge) with a cooldown. Kills and heals earn XP; levels raise HP, ATK, DEF and SPD, and heroes carry over between the three maps."],
    ["Winning", "Map 1: rout the raiders. Map 2: defeat Captain Rusk. Map 3: defeat Vargath the Ash Warlord. If all six heroes fall, the banner falls."],
    ["Keys", "Arrows + Enter cursor · Tab next hero · Space wait · E end turn · Esc cancel/undo · H help · P pause · M mute. Add ?seed=anything for a reproducible battle."],
  ];
  let y = 152;
  for (const [title, body] of sections) {
    ctx.fillStyle = GOLD;
    ctx.font = "800 15px Verdana, sans-serif";
    ctx.fillText(title, 340, y);
    ctx.fillStyle = INK;
    ctx.font = "600 13.5px Verdana, sans-serif";
    y += 20;
    y += wrapText(ctx, body, 340, y, 600, 18, 3) * 18 + 12;
  }
  drawButton(ctx, 520, 596, 240, 44, "closeOverlay", "Back to battle  (Esc)", { primary: true });
  ctx.restore();
}

export function drawPauseOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(10,12,20,0.66)";
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 440, 196, 400, 328, 18);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "800 38px Georgia, serif";
  ctx.fillText("PAUSED", 640, 262);
  ctx.fillStyle = INK;
  ctx.font = "600 14px Verdana, sans-serif";
  ctx.fillText("The banner rests. The vale waits.", 640, 292);
  drawButton(ctx, 520, 322, 240, 48, "closeOverlay", "Resume  (P / Esc)", { primary: true });
  drawButton(ctx, 520, 382, 240, 44, "openHelp", "How to play  (H)");
  drawButton(ctx, 520, 438, 240, 44, "restartMap", "Restart this map");
  drawButton(ctx, 520, 492, 240, 44, "quitToTitle", "Abandon campaign");
  ctx.restore();
}

function ledgerRows(final) {
  const s = final ? G.campaignStats : G.stats;
  return [
    ["Rounds fought", s.turns || G.round],
    ["Enemies defeated", s.kills],
    ["Damage dealt", s.damageDealt],
    ["Damage taken", s.damageTaken],
    ["HP mended", s.heals],
    ["Critical strikes", s.crits],
    ["Heroes fallen", s.heroesDown],
  ];
}

export function drawVictoryScreen(ctx, now) {
  const final = G.screen === "campaignEnd";
  ctx.save();
  ctx.fillStyle = "rgba(10,14,20,0.62)";
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 330, 84, 620, 552, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "800 52px Georgia, serif";
  ctx.fillText(final ? "THE VALE IS FREE" : "VICTORY", 640, 158);
  ctx.fillStyle = INK;
  ctx.font = "italic 600 17px Georgia, serif";
  ctx.fillText(
    final
      ? "Vargath is fallen and the Ashen Banner flies over a living vale."
      : `${G.lastVictory ? G.lastVictory.mapTitle : ""} — the road onward is open.`,
    640, 190);
  // rank seal
  const rank = G.lastVictory ? G.lastVictory.rank : "B";
  const seal = ctx.createRadialGradient(640, 252, 6, 640, 252, 44);
  seal.addColorStop(0, "#ffe6a0");
  seal.addColorStop(1, "#c98a26");
  ctx.fillStyle = seal;
  ctx.beginPath();
  ctx.arc(640, 252, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5f14";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#4a3208";
  ctx.font = "800 46px Georgia, serif";
  ctx.fillText(rank, 640, 268);
  ctx.fillStyle = "#b9c2d8";
  ctx.font = "700 12px Verdana, sans-serif";
  ctx.fillText("TACTICS RANK", 640, 312);
  // standing heroes
  const heroes = livingUnits("player");
  heroes.forEach((hero, i) => {
    const x = 640 + (i - (heroes.length - 1) / 2) * 74;
    drawPortrait(ctx, hero, x, 352, 24);
    ctx.fillStyle = INK;
    ctx.font = "700 11px Verdana, sans-serif";
    ctx.fillText(`Lv ${hero.level}`, x, 392);
  });
  // ledger
  let y = 424;
  for (const [label, value] of ledgerRows(final)) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#b9c2d8";
    ctx.font = "700 14px Verdana, sans-serif";
    ctx.fillText(label, 460, y);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.font = "800 15px Verdana, sans-serif";
    ctx.fillText(String(value), 820, y);
    y += 22;
  }
  ctx.textAlign = "center";
  if (final) {
    drawButton(ctx, 470, 578, 340, 46, "quitToTitle", "⚑  Return to title", { primary: true, fontSize: 17 });
  } else {
    drawButton(ctx, 470, 578, 340, 46, "nextMap", "March to the next map  →", { primary: true, fontSize: 17 });
  }
  void now;
  ctx.restore();
}

export function drawDefeatScreen(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(16,8,10,0.68)";
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 360, 150, 560, 420, 20);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff8a70";
  ctx.font = "800 50px Georgia, serif";
  ctx.fillText("THE BANNER FALLS", 640, 232);
  ctx.fillStyle = INK;
  ctx.font = "italic 600 16.5px Georgia, serif";
  ctx.fillText("Six heroes down. The vale goes quiet — but banners can be raised again.", 640, 268);
  let y = 322;
  for (const [label, value] of ledgerRows(false)) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#b9c2d8";
    ctx.font = "700 14px Verdana, sans-serif";
    ctx.fillText(label, 480, y);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.font = "800 15px Verdana, sans-serif";
    ctx.fillText(String(value), 800, y);
    y += 24;
  }
  ctx.textAlign = "center";
  drawButton(ctx, 500, 496, 280, 50, "retryMap", "↻  Retry this map", { primary: true, fontSize: 17 });
  ctx.restore();
}
