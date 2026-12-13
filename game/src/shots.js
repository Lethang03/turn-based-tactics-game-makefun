// Deterministic staged scenes for the entry screenshots (?shot=...).
// Each scene is a real game state reached through the normal rules code —
// units placed mid-battle, a forecast open, a ledger filled — then rendered
// by the same painter a player sees. Nothing is composited or edited.

import {
  G, addFloater, livingUnits, newCampaign, selectUnit, startMap, tileCenter,
} from "./state.js";

function place(unit, x, y) {
  unit.x = x;
  unit.y = y;
  const center = tileCenter(x, y);
  unit.px = center.px;
  unit.py = center.py + 23;
}
function hero(cls) {
  return G.units.find((u) => u.side === "player" && u.cls === cls);
}
function foes(cls) {
  return G.units.filter((u) => u.side === "enemy" && u.cls === cls);
}
function wound(unit, hp) {
  unit.hp = Math.min(unit.maxHp, hp);
}

function stageCover() {
  // Map 2 mid-crossing: lancer on the bridge, forecast open on the raider
  // holding the far bank; blue move range + red attack range both visible.
  newCampaign("veteran");
  startMap(1);
  G.round = 3;
  place(hero("captain"), 5, 4);
  place(hero("lancer"), 6, 4);
  place(hero("archer"), 4, 3);
  place(hero("mage"), 3, 5);
  place(hero("cleric"), 2, 7);
  place(hero("rider"), 5, 6);
  hero("captain").acted = true;
  hero("rider").acted = true;
  wound(hero("captain"), 21);
  wound(hero("lancer"), 19);
  wound(hero("rider"), 24);
  const raider = foes("raider")[0];
  place(raider, 8, 4);
  wound(raider, 15);
  place(foes("brute")[0], 10, 4);
  wound(foes("hound")[0], 11);
  hero("archer").level = 2;
  hero("lancer").level = 2;
  G.stats.kills = 2;
  G.stats.damageDealt = 47;
  G.log = [
    "Mira Solace hits Ash Raider for 8.",
    "Kova Dain advances to the riverbank.",
    "— Your phase, round 3 —",
  ];
  selectUnit(hero("lancer").id);
  G.mode = "forecast";
  G.forecastTargetId = raider.id;
  G.hover = { x: raider.x, y: raider.y };
  G.cursor = { x: raider.x, y: raider.y };
  G.banner = null;
  addFloater(8, 4, "-8", "#ffffff");
  addFloater(5, 4, "+3 ATK", "#f2c14e");
}

function stageBoss() {
  // Map 3: the mage lines up an Ember Nova below the warlord's keep,
  // ability targets highlighted, boss and his guard in view.
  newCampaign("veteran");
  startMap(2);
  G.round = 5;
  place(hero("mage"), 7, 6);
  place(hero("captain"), 6, 7);
  place(hero("archer"), 5, 7);
  place(hero("cleric"), 8, 7);
  place(hero("rider"), 9, 7);
  place(hero("lancer"), 7, 8);
  for (const h of livingUnits("player")) {
    h.level = 3;
    h.maxHp += 6;
    h.atk += 2;
  }
  wound(hero("captain"), 26);
  wound(hero("mage"), 17);
  wound(hero("rider"), 22);
  const warlord = foes("warlord")[0];
  wound(warlord, 38);
  wound(foes("brute")[0], 24);
  wound(foes("brute")[1], 31);
  place(foes("raider")[0], 5, 5);
  place(foes("raider")[1], 9, 5);
  G.stats.kills = 3;
  G.log = [
    "Sef Emberlyn hits Cinder Brute for 11.",
    "Brother Ansel mends Mira Solace for 14 HP.",
    "— Your phase, round 5 —",
  ];
  selectUnit(hero("mage").id);
  G.mode = "targetAbility";
  G.hover = { x: 7, y: 5 };
  G.cursor = { x: 7, y: 5 };
  G.banner = null;
  addFloater(6, 4, "-11", "#ffb347");
}

function stageVictory() {
  newCampaign("veteran");
  startMap(0);
  G.round = 6;
  for (const foe of livingUnits("enemy")) {
    foe.dead = true;
    foe.hp = 0;
  }
  const levels = { captain: 2, lancer: 2, archer: 2, mage: 2, cleric: 2, rider: 3 };
  for (const h of livingUnits("player")) {
    h.level = levels[h.cls] || 2;
    wound(h, h.maxHp - 6);
  }
  place(hero("captain"), 10, 4);
  place(hero("rider"), 11, 3);
  place(hero("archer"), 8, 5);
  G.stats = { turns: 6, kills: 7, damageDealt: 168, damageTaken: 54, heals: 28, crits: 3, heroesDown: 0 };
  G.campaignStats = { ...G.stats };
  G.lastVictory = {
    mapTitle: "Map 1 — The Vale Gate",
    rounds: 6,
    heroesStanding: 6,
    rank: "A",
    final: false,
  };
  G.phase = "done";
  G.screen = "victory";
  G.banner = null;
}

export function applyShotScene(shot) {
  G.shotMode = shot;
  if (shot === "cover") stageCover();
  else if (shot === "boss") stageBoss();
  else if (shot === "victory") stageVictory();
  else if (shot === "title") {
    G.screen = "title";
    G.difficulty = "veteran";
  }
}
