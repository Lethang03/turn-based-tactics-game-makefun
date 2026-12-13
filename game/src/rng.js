// Deterministic seeded randomness for Ashen Banner.
// Combat rolls, AI tie-breaks and decorative scatter all draw from one
// stream, so ?seed=anything replays the same battle every time.

function hashSeedString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class SeededRandom {
  constructor(seedText) {
    this.state = hashSeedString(String(seedText || "ashen-banner")) || 1;
    this.seedText = String(seedText || "ashen-banner");
  }
  nextFloat() {
    // mulberry32: small, fast, good enough for hit rolls and scatter.
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  nextInt(minInclusive, maxInclusive) {
    return minInclusive + Math.floor(this.nextFloat() * (maxInclusive - minInclusive + 1));
  }
  chance(percent) {
    return this.nextFloat() * 100 < percent;
  }
  pick(list) {
    return list[Math.floor(this.nextFloat() * list.length)];
  }
}

// Stable per-tile hash for decoration (grass tufts, stones, tree shapes).
// Independent of the combat stream so rendering never changes a roll.
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
