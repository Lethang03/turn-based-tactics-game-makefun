// Ashen Banner — rules engine and mutable game state.
// Player phase: each hero activates once, in any order (move, then one
// action). Enemy phase: the Ashen Host acts by initiative order with a
// scoring AI. Turn order bar = heroes by speed, then foes by speed.

import { CLASSES, DIFFICULTIES, GRID_H, GRID_W, HERO_ROSTER, MAPS, TERRAIN } from "./data.js";
import { SeededRandom } from "./rng.js";

export const TILE = 58;
export const BOARD_X = 18;
export const BOARD_Y = 100;

let nextUnitId = 1;

export const G = {
  screen: "title", // title | battle | victory | defeat | campaignEnd
  overlay: null, // help | pause
  difficulty: "veteran",
  mapIndex: 0,
  round: 1,
  phase: "player", // player | enemy | done
  units: [],
  selectedId: null,
  mode: "idle", // idle | moved | targetAttack | targetAbility | forecast
  hover: { x: -1, y: -1 },
  cursor: { x: 1, y: 4 },
  forecastTargetId: null,
  preMove: null, // {unitId,x,y} so Esc can undo a move before acting
  log: [],
  banner: null, // {text, sub, until}
  floaters: [], // damage numbers {x,y,text,color,born}
  particles: [],
  shake: 0,
  buttons: [], // rebuilt by the renderer each frame {x,y,w,h,action,data}
  stats: freshStats(),
  campaignStats: freshStats(),
  heroesCarry: null, // levelled heroes between maps
  rng: new SeededRandom("ashen-banner"),
  seedText: "ashen-banner",
  muted: false,
  shotMode: null,
  enemyTimer: null,
  lastVictory: null,
  startedAt: 0,
};

function freshStats() {
  return { turns: 0, kills: 0, damageDealt: 0, damageTaken: 0, heals: 0, crits: 0, heroesDown: 0 };
}

export function currentMap() {
  return MAPS[G.mapIndex];
}
export function terrainAt(x, y) {
  const rows = currentMap().rows;
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return TERRAIN["#"];
  return TERRAIN[rows[y][x]] || TERRAIN["."];
}
export function terrainCharAt(x, y) {
  return currentMap().rows[y][x];
}
export function unitById(id) {
  return G.units.find((u) => u.id === id) || null;
}
export function livingUnits(side) {
  return G.units.filter((u) => !u.dead && (!side || u.side === side));
}
export function unitAt(x, y) {
  return G.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}
export function selectedUnit() {
  return unitById(G.selectedId);
}
export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

function makeUnit(clsKey, name, side, x, y, carry) {
  const c = CLASSES[clsKey];
  const diff = DIFFICULTIES[G.difficulty];
  const level = carry ? carry.level : 1;
  const bonus = level - 1;
  const maxHp = c.hp + bonus * 3 + (side === "enemy" ? diff.enemyHp : 0);
  const center = tileCenter(x, y);
  return {
    id: nextUnitId++,
    cls: clsKey,
    name: name || c.title,
    side,
    x, y,
    px: center.px, py: center.py,
    level,
    xp: carry ? carry.xp : 0,
    maxHp,
    hp: carry ? Math.min(maxHp, Math.max(1, Math.round(carry.hpFrac * maxHp) + 8)) : maxHp,
    atk: c.atk + bonus + (side === "enemy" ? diff.enemyAtk : 0),
    def: c.def + Math.floor(bonus / 2),
    spd: c.spd + Math.floor(bonus / 2),
    move: c.move,
    range: [...c.range],
    acted: false,
    cooldown: 0,
    buffAtk: 0,
    dead: false,
    boss: clsKey === "warlord" || name === currentMap().bossName,
    flash: 0,
    lunge: 0,
    lungeDx: 0,
    lungeDy: 0,
  };
}

export function newCampaign(difficulty) {
  G.difficulty = difficulty || G.difficulty;
  G.campaignStats = freshStats();
  G.heroesCarry = null;
  G.startedAt = Date.now();
  startMap(0);
}

export function startMap(mapIndex) {
  G.mapIndex = mapIndex;
  const map = currentMap();
  G.units = [];
  G.round = 1;
  G.phase = "player";
  G.selectedId = null;
  G.mode = "idle";
  G.forecastTargetId = null;
  G.preMove = null;
  G.floaters = [];
  G.particles = [];
  G.stats = freshStats();
  G.screen = "battle";
  G.overlay = null;
  HERO_ROSTER.forEach((hero, i) => {
    const [x, y] = map.spawns[i];
    const carry = G.heroesCarry ? G.heroesCarry[i] : null;
    G.units.push(makeUnit(hero.cls, hero.name, "player", x, y, carry));
  });
  for (const [cls, x, y, name] of map.foes) {
    G.units.push(makeUnit(cls, name, "enemy", x, y, null));
  }
  G.cursor = { x: map.spawns[0][0], y: map.spawns[0][1] };
  G.log = [map.intro, `Objective: ${map.objective}`];
  showBanner(map.title, map.objective, 2600);
  const first = livingUnits("player")[0];
  if (first) selectUnit(first.id);
}

export function showBanner(text, sub, ms = 1600) {
  G.banner = { text, sub: sub || "", until: performance.now() + ms, born: performance.now() };
}
export function pushLog(text) {
  G.log.push(text);
  if (G.log.length > 40) G.log.shift();
}
export function addFloater(x, y, text, color) {
  const c = tileCenter(x, y);
  G.floaters.push({ px: c.px, py: c.py - 30, text, color, born: performance.now() });
}
export function burstParticles(x, y, color, count = 14) {
  const c = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 90;
    G.particles.push({
      px: c.px, py: c.py - 10,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
      life: 0.45 + Math.random() * 0.4, born: performance.now(), color,
      size: 2 + Math.random() * 3,
    });
  }
}

// ------------------------------------------------------------- movement
// Dijkstra over terrain costs. Enemy tiles block; ally tiles may be passed
// through but not stopped on. Returns Map "x,y" -> {x,y,cost,path}.
export function computeReachableTiles(unit) {
  const result = new Map();
  const startKey = `${unit.x},${unit.y}`;
  result.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [result.get(startKey)];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const terrain = terrainAt(nx, ny);
      if (!Number.isFinite(terrain.cost)) continue;
      const occupant = unitAt(nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = node.cost + terrain.cost;
      if (cost > unit.move) continue;
      const key = `${nx},${ny}`;
      const existing = result.get(key);
      if (existing && existing.cost <= cost) continue;
      const entry = { x: nx, y: ny, cost, path: [...node.path, { x: nx, y: ny }] };
      result.set(key, entry);
      frontier.push(entry);
    }
  }
  // Cannot end on an ally's tile (own start tile stays).
  for (const [key, entry] of [...result]) {
    const occupant = unitAt(entry.x, entry.y);
    if (occupant && occupant.id !== unit.id) result.delete(key);
  }
  return result;
}

// Effective [min,max] range: hills extend ranged weapons by one tile.
export function effectiveRange(unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = unit.range;
  const hillBonus = max > 1 && terrainCharAt(fromX, fromY) === "H" ? 1 : 0;
  return [min, max + hillBonus];
}

export function attackTilesFrom(unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = effectiveRange(unit, fromX, fromY);
  const tiles = [];
  for (let x = 0; x < GRID_W; x++) {
    for (let y = 0; y < GRID_H; y++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= min && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Enemies this unit could attack from where it stands (or a given tile).
export function attackableEnemies(unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = effectiveRange(unit, fromX, fromY);
  return livingUnits(unit.side === "player" ? "enemy" : "player").filter((foe) => {
    const d = Math.abs(foe.x - fromX) + Math.abs(foe.y - fromY);
    return d >= min && d <= max;
  });
}

// ---------------------------------------------------------------- combat
export function forecastAttack(attacker, defender, options = {}) {
  const terrain = terrainAt(defender.x, defender.y);
  const ignoreCover = options.kind === "pierce";
  const magic = attacker.cls === "mage" || attacker.cls === "hexer";
  let defValue = defender.def + (ignoreCover ? 0 : terrain.def);
  if (magic) defValue = Math.ceil(defValue / 2);
  let damage = Math.max(1, attacker.atk + attacker.buffAtk + (options.bonusDamage || 0) - defValue);
  let hit = 92 + (attacker.spd - defender.spd) * 2 - (ignoreCover ? 0 : terrain.avoid) + (options.hitDelta || 0);
  hit = Math.max(50, Math.min(100, hit));
  const crit = Math.max(0, Math.min(40, 6 + (attacker.spd - defender.spd) * 2));
  // Counterattack if the defender survives and the attacker is in its range.
  const [dMin, dMax] = effectiveRange(defender);
  const dist = manhattan(attacker, defender);
  let counter = null;
  if (dist >= dMin && dist <= dMax && !options.noCounter) {
    const aTerrain = terrainAt(attacker.x, attacker.y);
    const dMagic = defender.cls === "mage" || defender.cls === "hexer";
    let aDef = attacker.def + aTerrain.def;
    if (dMagic) aDef = Math.ceil(aDef / 2);
    counter = {
      damage: Math.max(1, defender.atk + defender.buffAtk - aDef),
      hit: Math.max(50, Math.min(100, 92 + (defender.spd - attacker.spd) * 2 - aTerrain.avoid)),
    };
  }
  return { damage, hit, crit, counter, kills: damage >= defender.hp };
}

function applyDamage(target, amount, source) {
  target.hp -= amount;
  target.flash = performance.now();
  if (source && source.side === "player") G.stats.damageDealt += amount;
  if (target.side === "player") G.stats.damageTaken += amount;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0;
    target.dead = true;
    burstParticles(target.x, target.y, target.side === "player" ? "#7fb2e5" : "#e06c3f", 26);
    pushLog(`${target.name} falls!`);
    if (target.side === "enemy") G.stats.kills++;
    if (target.side === "player") G.stats.heroesDown++;
    if (source && source.side === "player") gainExperience(source, target.boss ? 60 : 34);
  }
}

export function gainExperience(unit, amount) {
  if (unit.side !== "player" || unit.dead) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    unit.atk += 1;
    if (unit.level % 2 === 0) unit.def += 1;
    if (unit.level % 3 === 0) unit.spd += 1;
    addFloater(unit.x, unit.y, `LEVEL ${unit.level}!`, "#f2c14e");
    burstParticles(unit.x, unit.y, "#f2c14e", 22);
    pushLog(`${unit.name} reaches level ${unit.level}!`);
  }
}

// One strike (plus counter). Returns a summary for logs/tests.
export function resolveStrike(attacker, defender, options = {}) {
  const fc = forecastAttack(attacker, defender, options);
  attacker.lunge = performance.now();
  attacker.lungeDx = Math.sign(defender.x - attacker.x);
  attacker.lungeDy = Math.sign(defender.y - attacker.y);
  const summary = { hit: false, crit: false, damage: 0, killed: false, counterDamage: 0 };
  if (G.rng.chance(fc.hit)) {
    summary.hit = true;
    summary.crit = G.rng.chance(fc.crit);
    summary.damage = summary.crit ? Math.floor(fc.damage * 1.6) : fc.damage;
    if (summary.crit) {
      G.stats.crits++;
      G.shake = Math.max(G.shake, 6);
    }
    addFloater(defender.x, defender.y, summary.crit ? `${summary.damage} CRIT!` : `-${summary.damage}`,
      summary.crit ? "#ffd23f" : "#ffffff");
    burstParticles(defender.x, defender.y, summary.crit ? "#ffd23f" : "#e8e3d5", summary.crit ? 20 : 10);
    applyDamage(defender, summary.damage, attacker);
    summary.killed = defender.dead;
    pushLog(`${attacker.name} hits ${defender.name} for ${summary.damage}${summary.crit ? " (critical!)" : ""}.`);
  } else {
    addFloater(defender.x, defender.y, "MISS", "#a8c5e0");
    pushLog(`${attacker.name} misses ${defender.name}.`);
  }
  if (!defender.dead && fc.counter) {
    defender.lunge = performance.now();
    defender.lungeDx = Math.sign(attacker.x - defender.x);
    defender.lungeDy = Math.sign(attacker.y - defender.y);
    if (G.rng.chance(fc.counter.hit)) {
      summary.counterDamage = fc.counter.damage;
      addFloater(attacker.x, attacker.y, `-${fc.counter.damage}`, "#ffb3a0");
      applyDamage(attacker, fc.counter.damage, defender);
      pushLog(`${defender.name} counters for ${fc.counter.damage}.`);
    } else {
      addFloater(attacker.x, attacker.y, "MISS", "#a8c5e0");
      pushLog(`${defender.name}'s counter misses.`);
    }
  }
  if (attacker.side === "player" && !summary.killed) gainExperience(attacker, 12);
  return summary;
}

// ------------------------------------------------------------ player acts
export function selectUnit(id) {
  const unit = unitById(id);
  if (!unit) return;
  G.selectedId = id;
  G.cursor = { x: unit.x, y: unit.y };
  if (G.mode === "forecast") G.mode = "idle";
  G.forecastTargetId = null;
}

export function moveSelectedTo(x, y) {
  const unit = selectedUnit();
  if (!unit || unit.side !== "player" || unit.acted || G.phase !== "player") return false;
  if (G.mode !== "idle") return false;
  const reachable = computeReachableTiles(unit);
  const entry = reachable.get(`${x},${y}`);
  if (!entry) return false;
  G.preMove = { unitId: unit.id, x: unit.x, y: unit.y };
  unit.x = x;
  unit.y = y;
  G.cursor = { x, y };
  G.mode = "moved";
  pushLog(`${unit.name} moves to ${terrainAt(x, y).name}.`);
  return true;
}

export function undoMove() {
  const unit = selectedUnit();
  if (!unit || !G.preMove || G.preMove.unitId !== unit.id || G.mode !== "moved") return false;
  unit.x = G.preMove.x;
  unit.y = G.preMove.y;
  G.cursor = { x: unit.x, y: unit.y };
  G.preMove = null;
  G.mode = "idle";
  return true;
}

function finishActivation(unit) {
  unit.acted = true;
  G.mode = "idle";
  G.preMove = null;
  G.forecastTargetId = null;
  if (checkMapEnd()) return;
  const next = livingUnits("player").find((u) => !u.acted);
  if (next) selectUnit(next.id);
  else pushLog("All heroes have acted — press End Turn (E).");
}

export function waitSelected() {
  const unit = selectedUnit();
  if (!unit || unit.acted || G.phase !== "player") return;
  pushLog(`${unit.name} holds position.`);
  finishActivation(unit);
}

export function confirmForecastAttack() {
  const attacker = selectedUnit();
  const defender = unitById(G.forecastTargetId);
  if (!attacker || !defender || attacker.acted) return null;
  const summary = resolveStrike(attacker, defender);
  finishActivation(attacker);
  return summary;
}

// Ability targeting: which units/tiles are valid right now?
export function abilityTargets(unit) {
  const ability = CLASSES[unit.cls].ability;
  if (!ability || unit.cooldown > 0) return [];
  if (ability.kind === "rally") return [{ x: unit.x, y: unit.y, unitId: unit.id }];
  if (ability.kind === "mend") {
    return livingUnits("player")
      .filter((ally) => manhattan(unit, ally) <= 2)
      .map((ally) => ({ x: ally.x, y: ally.y, unitId: ally.id }));
  }
  if (ability.kind === "volley") {
    return attackTilesFrom(unit).filter((t) => {
      const d = manhattan(unit, t);
      return d >= 2 && d <= effectiveRange(unit)[1];
    });
  }
  if (ability.kind === "nova") return attackTilesFrom(unit);
  // pierce / charge: single enemy in weapon range
  return attackableEnemies(unit).map((foe) => ({ x: foe.x, y: foe.y, unitId: foe.id }));
}

export function useAbilityOn(unit, target) {
  const ability = CLASSES[unit.cls].ability;
  if (!ability || unit.cooldown > 0 || unit.acted) return false;
  unit.cooldown = ability.cooldown;
  if (ability.kind === "rally") {
    let rallied = 0;
    for (const ally of livingUnits("player")) {
      if (manhattan(unit, ally) <= 2) {
        ally.buffAtk = 3;
        addFloater(ally.x, ally.y, "+3 ATK", "#f2c14e");
        rallied++;
      }
    }
    pushLog(`${unit.name} rallies ${rallied} hero${rallied === 1 ? "" : "es"} (+3 ATK).`);
    burstParticles(unit.x, unit.y, "#f2c14e", 24);
  } else if (ability.kind === "mend") {
    const ally = unitById(target.unitId);
    if (!ally) return false;
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed;
    G.stats.heals += healed;
    addFloater(ally.x, ally.y, `+${healed} HP`, "#8be08b");
    burstParticles(ally.x, ally.y, "#8be08b", 18);
    pushLog(`${unit.name} mends ${ally.name} for ${healed} HP.`);
    gainExperience(unit, 16);
  } else if (ability.kind === "volley" || ability.kind === "nova") {
    const isNova = ability.kind === "nova";
    G.shake = Math.max(G.shake, isNova ? 7 : 3);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      burstParticles(target.x + dx, target.y + dy, isNova ? "#ff8c42" : "#e8e3d5", 12);
    }
    const victims = livingUnits("enemy").filter((foe) => manhattan(foe, target) <= 1);
    if (!victims.length) pushLog(`${unit.name}'s ${ability.name} strikes empty ground.`);
    for (const foe of victims) {
      const fc = forecastAttack(unit, foe, { bonusDamage: isNova ? 2 : -2, noCounter: true });
      if (G.rng.chance(fc.hit)) {
        addFloater(foe.x, foe.y, `-${fc.damage}`, isNova ? "#ffb347" : "#ffffff");
        applyDamage(foe, fc.damage, unit);
        pushLog(`${ability.name} hits ${foe.name} for ${fc.damage}.`);
      } else {
        addFloater(foe.x, foe.y, "MISS", "#a8c5e0");
      }
    }
    if (victims.length) gainExperience(unit, 14);
  } else if (ability.kind === "pierce") {
    const foe = unitById(target.unitId);
    if (!foe) return false;
    resolveStrike(unit, foe, { kind: "pierce", bonusDamage: 5 });
  } else if (ability.kind === "charge") {
    const foe = unitById(target.unitId);
    if (!foe) return false;
    resolveStrike(unit, foe, { bonusDamage: 6, hitDelta: -10 });
  }
  finishActivation(unit);
  return true;
}

// -------------------------------------------------------------- map ends
export function checkMapEnd() {
  if (G.screen !== "battle") return true;
  const map = currentMap();
  const heroesAlive = livingUnits("player").length;
  const foesAlive = livingUnits("enemy");
  const bossDown = foesAlive.every((u) => !u.boss) && G.units.some((u) => u.boss && u.dead);
  let won = false;
  if (map.objectiveKind === "rout" && foesAlive.length === 0) won = true;
  if (map.objectiveKind === "boss" && bossDown) won = true;
  if (heroesAlive === 0) {
    G.phase = "done";
    G.screen = "defeat";
    showBanner("THE BANNER FALLS", "The vale goes quiet…", 3000);
    return true;
  }
  if (won) {
    G.phase = "done";
    G.stats.turns = G.round;
    for (const key of Object.keys(G.campaignStats)) {
      if (key !== "turns") G.campaignStats[key] += G.stats[key];
    }
    G.campaignStats.turns += G.round;
    G.heroesCarry = HERO_ROSTER.map((hero) => {
      const unit = G.units.find((u) => u.side === "player" && u.cls === hero.cls);
      return unit
        ? { level: unit.level, xp: unit.xp, hpFrac: unit.dead ? 0.35 : unit.hp / unit.maxHp }
        : { level: 1, xp: 0, hpFrac: 0.5 };
    });
    G.lastVictory = {
      mapTitle: map.title,
      rounds: G.round,
      heroesStanding: heroesAlive,
      rank: victoryRank(),
      final: G.mapIndex === MAPS.length - 1,
    };
    G.screen = G.lastVictory.final ? "campaignEnd" : "victory";
    showBanner("VICTORY", map.objective, 3000);
    saveBestCampaign();
    return true;
  }
  return false;
}

export function victoryRank() {
  const score = 100 - (G.round - 4) * 6 - G.stats.heroesDown * 18 - Math.floor(G.stats.damageTaken / 4);
  if (score >= 85) return "S";
  if (score >= 65) return "A";
  if (score >= 45) return "B";
  return "C";
}

function saveBestCampaign() {
  try {
    const prev = JSON.parse(localStorage.getItem("ashen-banner-best") || "null");
    const entry = { mapsCleared: G.mapIndex + 1, difficulty: G.difficulty, kills: G.campaignStats.kills };
    if (!prev || entry.mapsCleared > prev.mapsCleared) {
      localStorage.setItem("ashen-banner-best", JSON.stringify(entry));
    }
  } catch {
    // storage may be unavailable; the game plays fine without it
  }
}
export function bestCampaign() {
  try {
    return JSON.parse(localStorage.getItem("ashen-banner-best") || "null");
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ enemy phase
export function endPlayerPhase(onDone) {
  if (G.phase !== "player" || G.screen !== "battle") return;
  G.phase = "enemy";
  G.mode = "idle";
  G.forecastTargetId = null;
  showBanner("ENEMY PHASE", "The Ashen Host moves…", 1400);
  pushLog(`— Enemy phase, round ${G.round} —`);
  const queue = livingUnits("enemy").sort((a, b) => b.spd - a.spd);
  let index = 0;
  const step = () => {
    if (G.screen !== "battle") return;
    if (index >= queue.length) {
      beginPlayerPhase();
      if (onDone) onDone();
      return;
    }
    const foe = queue[index++];
    if (!foe.dead) enemyActivate(foe);
    if (checkMapEnd()) return;
    G.enemyTimer = setTimeout(step, G.shotMode ? 10 : 620);
  };
  G.enemyTimer = setTimeout(step, G.shotMode ? 10 : 750);
}

function beginPlayerPhase() {
  G.round++;
  G.phase = "player";
  for (const unit of G.units) {
    unit.acted = false;
    unit.buffAtk = 0;
    if (unit.cooldown > 0) unit.cooldown--;
  }
  // Ember shrines mend heroes who start the phase upon them.
  for (const hero of livingUnits("player")) {
    if (terrainCharAt(hero.x, hero.y) === "S" && hero.hp < hero.maxHp) {
      const healed = Math.min(6, hero.maxHp - hero.hp);
      hero.hp += healed;
      addFloater(hero.x, hero.y, `+${healed} HP`, "#8be08b");
      pushLog(`The Ember Shrine mends ${hero.name} (+${healed}).`);
    }
  }
  showBanner("YOUR PHASE", `Round ${G.round} — ${currentMap().objective}`, 1500);
  pushLog(`— Your phase, round ${G.round} —`);
  const first = livingUnits("player")[0];
  if (first) selectUnit(first.id);
}

// Enemy AI: score every (destination, target) pair it can reach; prefer
// kills, then expected damage on the frailest hero, then good cover.
// If nobody is reachable, advance toward the nearest hero.
export function enemyActivate(foe) {
  const reachable = computeReachableTiles(foe);
  let best = null;
  for (const tile of reachable.values()) {
    const cover = terrainAt(tile.x, tile.y).def * 2 + terrainAt(tile.x, tile.y).avoid / 10;
    for (const hero of livingUnits("player")) {
      const [min, max] = effectiveRange(foe, tile.x, tile.y);
      const dist = Math.abs(hero.x - tile.x) + Math.abs(hero.y - tile.y);
      if (dist < min || dist > max) continue;
      const probe = { ...foe, x: tile.x, y: tile.y };
      const fc = forecastAttack(probe, hero);
      const expected = (fc.damage * fc.hit) / 100;
      let score = expected * 3 + cover;
      if (fc.kills) score += 60;
      score += (1 - hero.hp / hero.maxHp) * 14; // hunt the wounded
      if (hero.cls === "cleric" || hero.cls === "mage") score += 5;
      if (fc.counter) score -= (fc.counter.damage * fc.counter.hit) / 100;
      score += G.rng.nextFloat() * 2;
      if (!best || score > best.score) best = { score, tile, hero };
    }
  }
  if (best) {
    foe.x = best.tile.x;
    foe.y = best.tile.y;
    if (!best.hero.dead) resolveStrike(foe, best.hero);
    return;
  }
  // Advance: reachable tile minimising distance to the nearest hero,
  // preferring cover when distances tie.
  let advance = null;
  for (const tile of reachable.values()) {
    const nearest = Math.min(...livingUnits("player").map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    const score = -nearest * 10 + terrainAt(tile.x, tile.y).def * 2 - tile.cost * 0.1;
    if (!advance || score > advance.score) advance = { score, tile };
  }
  if (advance) {
    foe.x = advance.tile.x;
    foe.y = advance.tile.y;
    pushLog(`${foe.name} advances.`);
  }
}

// Turn order for the top bar: heroes (unacted first) then foes, by speed.
export function turnOrderList() {
  const heroes = livingUnits("player").sort((a, b) => Number(a.acted) - Number(b.acted) || b.spd - a.spd);
  const foes = livingUnits("enemy").sort((a, b) => b.spd - a.spd);
  return [...heroes, ...foes];
}

export function cycleHero() {
  const heroes = livingUnits("player").filter((u) => !u.acted);
  if (!heroes.length) return;
  const idx = heroes.findIndex((u) => u.id === G.selectedId);
  selectUnit(heroes[(idx + 1) % heroes.length].id);
  G.mode = "idle";
  G.preMove = null;
}
