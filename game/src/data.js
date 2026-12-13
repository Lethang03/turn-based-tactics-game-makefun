// Ashen Banner — static design data: terrain, unit classes and the three
// campaign maps. Everything here is original: names, numbers and layouts
// were written for this game. The rules engine lives in state.js.

// ---------------------------------------------------------------- terrain
// cost: movement points to enter (Infinity = impassable)
// def: flat damage reduction for a unit standing there
// avoid: hit-chance penalty for attackers shooting at a unit there
export const TERRAIN = {
  ".": { name: "Meadow", cost: 1, def: 0, avoid: 0, blurb: "Open grass. No cover." },
  R: { name: "Old Road", cost: 1, def: 0, avoid: 0, blurb: "Packed stone. Fast going." },
  F: { name: "Pinewood", cost: 2, def: 2, avoid: 15, blurb: "Cover: +2 DEF, attackers -15 HIT." },
  H: { name: "High Hill", cost: 2, def: 1, avoid: 10, blurb: "+1 DEF, -10 HIT taken. Ranged units gain +1 range." },
  W: { name: "River", cost: Infinity, def: 0, avoid: 0, blurb: "Too deep to cross. Find a bridge." },
  B: { name: "Stone Bridge", cost: 1, def: 0, avoid: 0, blurb: "The only way across the river." },
  "#": { name: "Ruined Wall", cost: Infinity, def: 0, avoid: 0, blurb: "Broken ashlar. Impassable." },
  T: { name: "Watch Fort", cost: 2, def: 3, avoid: 20, blurb: "Strongpoint: +3 DEF, attackers -20 HIT." },
  S: { name: "Ember Shrine", cost: 1, def: 1, avoid: 0, blurb: "Restores 6 HP at the start of your phase." },
};

// ------------------------------------------------------------ unit classes
// range is [min, max] in Manhattan tiles. ability.kind drives state.js.
export const CLASSES = {
  captain: {
    title: "Banner Captain", weapon: "Oathblade", color: "#2f6fb4", accent: "#f2c14e",
    hp: 30, atk: 11, def: 6, spd: 7, move: 5, range: [1, 1],
    desc: "Steady sword-arm. The banner must not fall.",
    ability: { name: "Rally the Vale", kind: "rally", cooldown: 3, desc: "Allies within 2 tiles gain +3 ATK until your next phase." },
  },
  lancer: {
    title: "Thorn Lancer", weapon: "Thorn Pike", color: "#3e8e5a", accent: "#d8e6c3",
    hp: 27, atk: 10, def: 5, spd: 8, move: 5, range: [1, 2],
    desc: "Pike reach lets her strike over the front line.",
    ability: { name: "Piercing Thrust", kind: "pierce", cooldown: 2, desc: "One strike at +5 damage that ignores terrain cover." },
  },
  archer: {
    title: "Vale Archer", weapon: "Yew Longbow", color: "#7a9e43", accent: "#f4e3b2",
    hp: 22, atk: 10, def: 3, spd: 9, move: 5, range: [2, 3],
    desc: "Deadly at distance, helpless up close. Hills extend her reach.",
    ability: { name: "Arrow Volley", kind: "volley", cooldown: 3, desc: "Rain arrows on a tile and its neighbours (range 2-3)." },
  },
  mage: {
    title: "Ember Mage", weapon: "Cinder Staff", color: "#8e44ad", accent: "#ffb347",
    hp: 21, atk: 13, def: 2, spd: 6, move: 5, range: [1, 2],
    desc: "Glass cannon. Ember magic ignores half of enemy DEF.",
    ability: { name: "Ember Nova", kind: "nova", cooldown: 3, desc: "Blast a tile and its neighbours with fire (range 1-2)." },
  },
  cleric: {
    title: "Dawn Cleric", weapon: "Dawn Mace", color: "#e8e3d5", accent: "#f2c14e",
    hp: 24, atk: 7, def: 4, spd: 7, move: 5, range: [1, 1],
    desc: "Keeps the squad standing. Healing earns experience too.",
    ability: { name: "Mend Wounds", kind: "mend", cooldown: 0, desc: "Restore 14 HP to an ally within 2 tiles (or herself)." },
  },
  rider: {
    title: "Ash Rider", weapon: "Cavalry Lance", color: "#b4552d", accent: "#ffe0b3",
    hp: 28, atk: 11, def: 5, spd: 10, move: 7, range: [1, 1],
    desc: "Fastest hooves in the vale. Charges hit like a falling gate.",
    ability: { name: "Gatebreaker Charge", kind: "charge", cooldown: 2, desc: "One strike at +6 damage, -10 HIT. Best after a long ride." },
  },
  // --- the Ashen Host (enemy force) ---
  raider: {
    title: "Ash Raider", weapon: "Notched Axe", color: "#6e3b3b", accent: "#c9a227",
    hp: 24, atk: 10, def: 4, spd: 6, move: 5, range: [1, 1],
    desc: "Looters of the burned villages.", ability: null,
  },
  crossbow: {
    title: "Host Crossbow", weapon: "Heavy Crossbow", color: "#5d4a36", accent: "#d8c9a3",
    hp: 20, atk: 11, def: 3, spd: 5, move: 4, range: [2, 3],
    desc: "Slow to reload, cruel at range.", ability: null,
  },
  brute: {
    title: "Cinder Brute", weapon: "Maul", color: "#4a4a55", accent: "#e06c3f",
    hp: 38, atk: 13, def: 7, spd: 3, move: 4, range: [1, 1],
    desc: "A wall of scarred muscle. Bring magic or numbers.", ability: null,
  },
  hexer: {
    title: "Ash Hexer", weapon: "Hex Rod", color: "#3d2b52", accent: "#9be15d",
    hp: 19, atk: 12, def: 2, spd: 7, move: 5, range: [1, 2],
    desc: "Whispers rot into wounds. Fragile — punish her.", ability: null,
  },
  hound: {
    title: "War Hound", weapon: "Fangs", color: "#7a6a55", accent: "#3b2f2f",
    hp: 18, atk: 9, def: 2, spd: 11, move: 7, range: [1, 1],
    desc: "Fast and fearless. Hunts your wounded.", ability: null,
  },
  warlord: {
    title: "Vargath, Ash Warlord", weapon: "Kingsbane Greatsword", color: "#2b2b33", accent: "#e03e2d",
    hp: 52, atk: 15, def: 8, spd: 8, move: 5, range: [1, 1],
    desc: "He burned the vale once. End him here.", ability: null,
  },
};

// The six heroes, in roster order. Names are original to this game.
export const HERO_ROSTER = [
  { cls: "captain", name: "Mira Solace" },
  { cls: "lancer", name: "Tomas Reed" },
  { cls: "archer", name: "Wren Halloway" },
  { cls: "mage", name: "Sef Emberlyn" },
  { cls: "cleric", name: "Brother Ansel" },
  { cls: "rider", name: "Kova Dain" },
];

// ------------------------------------------------------------------- maps
// 15 x 10 grids. spawns: hero tiles in roster order.
// foes: [classKey, x, y, displayName?]
export const MAPS = [
  {
    id: "vale-gate",
    title: "Map 1 — The Vale Gate",
    objectiveKind: "rout",
    objective: "Rout the raiding party — defeat every enemy.",
    intro: "Raiders hold the old gate road. Drive them out of the vale.",
    rows: [
      "....FF.....FF..",
      "..F....HH......",
      "....F..HH...F..",
      ".RRRRRRRRRRRR..",
      "....F......F...",
      "..H.....T......",
      "..HH....FF..F..",
      "....F.......H..",
      ".F......S......",
      "....FF.....FF..",
    ],
    spawns: [[1, 4], [2, 5], [1, 6], [0, 5], [1, 7], [2, 3]],
    foes: [
      ["raider", 11, 3], ["raider", 12, 5], ["hound", 10, 6],
      ["crossbow", 13, 2], ["raider", 9, 4], ["hexer", 13, 6],
      ["brute", 12, 4, "Ghor the Mauler"],
    ],
  },
  {
    id: "river-crossing",
    title: "Map 2 — The River Crossing",
    objectiveKind: "boss",
    objective: "Defeat Captain Rusk holding the far bank.",
    intro: "One bridge, one toll paid in steel. Cross and break their captain.",
    rows: [
      "...FF.WW...FF..",
      "..H...WW..H....",
      "......WW...F...",
      ".F....WW....T..",
      "..RRRRBBRRRRR..",
      "....F.WW...F...",
      ".H....WW.......",
      "......WW..HH...",
      "..F.S.WW.......",
      "....FFWW...FF..",
    ],
    spawns: [[1, 4], [2, 5], [1, 6], [0, 4], [1, 7], [2, 3]],
    foes: [
      ["raider", 8, 4], ["crossbow", 10, 2], ["hound", 9, 6],
      ["raider", 11, 5], ["hexer", 12, 3], ["crossbow", 13, 6],
      ["brute", 11, 4], ["raider", 13, 4, "Captain Rusk"],
    ],
    bossName: "Captain Rusk",
  },
  {
    id: "ashen-keep",
    title: "Map 3 — The Ashen Keep",
    objectiveKind: "boss",
    objective: "Defeat Vargath, the Ash Warlord, in his ruined keep.",
    intro: "The banner goes up the hill one last time. Finish it.",
    rows: [
      "..FF..####..FF.",
      "......#..#.....",
      ".H....#TT#..H..",
      "....F.####.....",
      "..RRRR....RRR..",
      ".F....F..F...F.",
      "....H......H...",
      "..F....S....F..",
      ".HH...FF....HH.",
      "....F......F...",
    ],
    spawns: [[6, 9], [7, 9], [5, 9], [8, 9], [6, 8], [8, 8]],
    foes: [
      ["warlord", 7, 2], ["brute", 6, 4], ["brute", 8, 4],
      ["hexer", 5, 2], ["hexer", 10, 2], ["crossbow", 4, 1],
      ["crossbow", 10, 1], ["hound", 3, 5], ["hound", 11, 5],
      ["raider", 6, 6], ["raider", 8, 6],
    ],
    bossName: "Vargath, Ash Warlord",
  },
];

export const DIFFICULTIES = {
  story: { label: "Story", enemyAtk: -2, enemyHp: -4, blurb: "A gentler vale. Learn the ropes." },
  veteran: { label: "Veteran", enemyAtk: 0, enemyHp: 0, blurb: "The intended fight." },
  ashen: { label: "Ashen", enemyAtk: 2, enemyHp: 6, blurb: "The Host shows no mercy." },
};

export const GRID_W = 15;
export const GRID_H = 10;
