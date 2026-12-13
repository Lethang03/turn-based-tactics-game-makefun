// Procedural WebAudio sound for Ashen Banner — no audio files, everything
// is synthesised: steel hits, bowstrings, ember whooshes, healing chimes
// and a short victory horn. Created lazily on first user gesture.

import { G } from "./state.js";

let ctx = null;
let master = null;

function ensureContext() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone({ freq = 440, end = null, type = "sine", dur = 0.15, gain = 0.2, delay = 0 }) {
  if (G.muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.12, gain = 0.15, delay = 0, lowpass = 2400 }) {
  if (G.muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  source.connect(filter).connect(amp).connect(master);
  source.start(t0);
}

export const sfx = {
  select() { tone({ freq: 660, dur: 0.06, type: "triangle", gain: 0.08 }); },
  move() { noiseBurst({ dur: 0.09, gain: 0.05, lowpass: 900 }); },
  swordHit() {
    noiseBurst({ dur: 0.1, gain: 0.18, lowpass: 5200 });
    tone({ freq: 190, end: 70, type: "square", dur: 0.12, gain: 0.1 });
  },
  bowShot() {
    tone({ freq: 900, end: 240, type: "sawtooth", dur: 0.14, gain: 0.05 });
    noiseBurst({ dur: 0.08, gain: 0.08, delay: 0.1, lowpass: 3600 });
  },
  emberBlast() {
    noiseBurst({ dur: 0.4, gain: 0.22, lowpass: 1400 });
    tone({ freq: 120, end: 45, type: "sawtooth", dur: 0.4, gain: 0.14 });
  },
  healChime() {
    tone({ freq: 784, dur: 0.25, type: "sine", gain: 0.1 });
    tone({ freq: 1175, dur: 0.35, type: "sine", gain: 0.08, delay: 0.09 });
  },
  rallyHorn() {
    tone({ freq: 392, dur: 0.28, type: "sawtooth", gain: 0.07 });
    tone({ freq: 523, dur: 0.34, type: "sawtooth", gain: 0.07, delay: 0.14 });
  },
  miss() { noiseBurst({ dur: 0.12, gain: 0.06, lowpass: 3000 }); },
  fall() { tone({ freq: 220, end: 55, type: "triangle", dur: 0.45, gain: 0.14 }); },
  phaseBanner(enemy) {
    tone({ freq: enemy ? 262 : 523, dur: 0.18, type: "triangle", gain: 0.09 });
    tone({ freq: enemy ? 196 : 784, dur: 0.24, type: "triangle", gain: 0.09, delay: 0.12 });
  },
  victoryFanfare() {
    [523, 659, 784, 1047].forEach((freq, i) =>
      tone({ freq, dur: 0.4, type: "triangle", gain: 0.12, delay: i * 0.16 }));
  },
  defeatDirge() {
    [392, 370, 349, 262].forEach((freq, i) =>
      tone({ freq, dur: 0.5, type: "triangle", gain: 0.1, delay: i * 0.24 }));
  },
  levelUp() {
    [659, 880, 1319].forEach((freq, i) =>
      tone({ freq, dur: 0.22, type: "sine", gain: 0.09, delay: i * 0.08 }));
  },
  uiClick() { tone({ freq: 520, dur: 0.05, type: "triangle", gain: 0.06 }); },
};

export function strikeSoundFor(unit) {
  if (unit.cls === "archer" || unit.cls === "crossbow") sfx.bowShot();
  else if (unit.cls === "mage" || unit.cls === "hexer") sfx.emberBlast();
  else sfx.swordHit();
}
