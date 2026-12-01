// Synthesized Web Audio sound engine (zero external audio files, OFF by default)

let ctx = null;
let enabled = false;

function getCtx() {
  if (!ctx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function setSoundEnabled(val) {
  enabled = Boolean(val);
}

export function isSoundEnabled() {
  return enabled;
}

export function getSharedAudioContext() {
  return enabled ? getCtx() : null;
}

function playTone({ freq = 440, endFreq = null, type = 'sine', duration = 0.08, gain = 0.08, delay = 0 }) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  try {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore audio context autoplay blocks gracefully
  }
}

export function playTap() {
  playTone({ freq: 520, endFreq: 340, type: 'triangle', duration: 0.045, gain: 0.045 });
}

export function playCashRegister() {
  playTone({ freq: 987.77, type: 'triangle', duration: 0.07, gain: 0.08, delay: 0 });
  playTone({ freq: 1318.51, type: 'triangle', duration: 0.16, gain: 0.09, delay: 0.065 });
}

export function playCoinChime() {
  playTone({ freq: 880, type: 'sine', duration: 0.08, gain: 0.07, delay: 0 });
  playTone({ freq: 1174.66, type: 'sine', duration: 0.12, gain: 0.07, delay: 0.05 });
  playTone({ freq: 1567.98, type: 'sine', duration: 0.18, gain: 0.07, delay: 0.1 });
}

export function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    playTone({ freq: f, type: 'triangle', duration: idx === 3 ? 0.38 : 0.12, gain: 0.09, delay: idx * 0.09 });
  });
}

export function playCrashAlert() {
  playTone({ freq: 240, endFreq: 130, type: 'sawtooth', duration: 0.18, gain: 0.06, delay: 0 });
  playTone({ freq: 185, endFreq: 95, type: 'sawtooth', duration: 0.22, gain: 0.06, delay: 0.14 });
}

export function playRingtone(id = 'default', forceTest = false) {
  const prev = enabled;
  if (forceTest) enabled = true;
  if (!enabled) return;

  if (id === 'vice-arpeggio') {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      playTone({ freq: f, type: 'sawtooth', duration: 0.14, gain: 0.055, delay: i * 0.085 });
    });
  } else if (id === 'marina-chime') {
    [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => {
      playTone({ freq: f, type: 'sine', duration: 0.22, gain: 0.07, delay: i * 0.1 });
    });
  } else if (id === 'chrome-pulse') {
    [587.33, 587.33, 880].forEach((f, i) => {
      playTone({ freq: f, type: 'square', duration: 0.09, gain: 0.045, delay: i * 0.11 });
    });
  } else {
    playTone({ freq: 587.33, type: 'sine', duration: 0.12, gain: 0.07, delay: 0 });
    playTone({ freq: 880, type: 'sine', duration: 0.2, gain: 0.07, delay: 0.1 });
  }

  if (forceTest) enabled = prev;
}

// =========================================================
// PROCEDURAL VICE FM SYNTHWAVE RADIO (Zero external audio)
// =========================================================

export const RADIO_STATIONS = [
  { id: 'flash', name: 'Flash FM 88.4', bpm: 112, scale: [220, 261.63, 329.63, 392.0, 440.0, 523.25], bass: [110, 110, 130.81, 98.0], wave: 'sawtooth' },
  { id: 'vc_synth', name: 'Vice Synth 98.1', bpm: 96, scale: [196, 246.94, 293.66, 392.0, 493.88, 587.33], bass: [98.0, 98.0, 123.47, 110.0], wave: 'triangle' },
  { id: 'emotion', name: 'Emotion 98.3', bpm: 86, scale: [261.63, 311.13, 392.0, 466.16, 523.25, 622.25], bass: [130.81, 116.54, 103.83, 98.0], wave: 'sine' },
  { id: 'waves', name: 'Leonida Waves 101.7', bpm: 104, scale: [246.94, 293.66, 369.99, 440.0, 587.33, 659.25], bass: [123.47, 123.47, 146.83, 110.0], wave: 'triangle' },
  { id: 'dark_86', name: 'DarkSynth 104.5', bpm: 124, scale: [164.81, 196.0, 246.94, 293.66, 329.63, 392.0], bass: [82.41, 82.41, 98.0, 73.42], wave: 'square' },
];

let radioStationIdx = -1; // -1 = OFF
let radioTimer = null;
let radioStep = 0;

export function getRadioStation() {
  return radioStationIdx >= 0 ? RADIO_STATIONS[radioStationIdx] : null;
}

export function stopRadio() {
  radioStationIdx = -1;
  if (radioTimer) {
    clearInterval(radioTimer);
    radioTimer = null;
  }
}

function playSynthStep(station, stepIdx) {
  const ac = getCtx();
  if (!ac) return;
  try {
    const now = ac.currentTime;
    const stepDur = 60 / station.bpm / 2; // eighth-note pulse

    // Lead arpeggio voice through warm lowpass filter
    const leadFreq = station.scale[(stepIdx * 3 + (stepIdx % 4)) % station.scale.length];
    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = station.wave;
    osc.frequency.setValueAtTime(leadFreq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + stepDur * 0.9);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 0.92);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + stepDur);

    // Driving 80s bassline on downbeats
    if (stepIdx % 2 === 0) {
      const bassFreq = station.bass[Math.floor(stepIdx / 4) % station.bass.length];
      const bOsc = ac.createOscillator();
      const bGain = ac.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassFreq, now);
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(0.028, now + 0.012);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDur * 1.6);
      bOsc.connect(bGain);
      bGain.connect(ac.destination);
      bOsc.start(now);
      bOsc.stop(now + stepDur * 1.7);
    }
  } catch {
    // Ignore autoplay errors gracefully
  }
}

export function toggleRadio() {
  if (radioTimer) {
    clearInterval(radioTimer);
    radioTimer = null;
  }
  radioStationIdx++;
  if (radioStationIdx >= RADIO_STATIONS.length) {
    radioStationIdx = -1;
    return null;
  }
  const station = RADIO_STATIONS[radioStationIdx];
  radioStep = 0;
  const stepMs = Math.round((60 / station.bpm / 2) * 1000);
  playSynthStep(station, radioStep++);
  radioTimer = setInterval(() => {
    const st = getRadioStation();
    if (!st) return;
    playSynthStep(st, radioStep++);
  }, stepMs);
  return station;
}

export function playEngineRev(powerHp = 220) {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const hp = Math.max(90, Math.min(1800, Number(powerHp) || 220));
  const pitchFactor = 0.85 + Math.min(1.1, hp / 900);
  const now = ac.currentTime;

  try {
    const osc1 = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const osc3 = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc3.type = 'sine';

    const baseHz = 52 * pitchFactor;
    const peakHz = 165 * pitchFactor;

    osc1.frequency.setValueAtTime(baseHz, now);
    osc1.frequency.exponentialRampToValueAtTime(peakHz, now + 0.24);
    osc1.frequency.exponentialRampToValueAtTime(baseHz * 1.15, now + 0.52);

    osc2.frequency.setValueAtTime(baseHz * 0.5, now);
    osc2.frequency.exponentialRampToValueAtTime(peakHz * 0.5, now + 0.24);
    osc2.frequency.exponentialRampToValueAtTime(baseHz * 0.6, now + 0.52);

    osc3.frequency.setValueAtTime(baseHz * 2.02, now);
    osc3.frequency.exponentialRampToValueAtTime(peakHz * 2.15, now + 0.23);
    osc3.frequency.exponentialRampToValueAtTime(baseHz * 1.4, now + 0.52);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1450 * pitchFactor, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.52);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.072, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.056, now + 0.26);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc1.connect(filter);
    osc2.connect(filter);
    osc3.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + 0.56);
    osc2.stop(now + 0.56);
    osc3.stop(now + 0.56);
  } catch {
    // Ignore audio context errors gracefully
  }
}

export function playNitroBoost() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  } catch {
    // Ignore
  }
}

export function playCrashHit() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.2);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Ignore
  }
}

export function playBurnerPing() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    [980, 1320].forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
      gain.gain.linearRampToValueAtTime(0.05, now + idx * 0.075 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.065);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.07);
    });
  } catch {
    // Ignore
  }
}

export function playRadarSweep() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // Ignore
  }
}

export function playPoliceSirenBlip() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    [740, 980].forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.16, now + idx * 0.11 + 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.034, now + idx * 0.11 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.1);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.11);
    });
  } catch {
    // Ignore
  }
}

export function playHackSuccess() {
  if (!enabled) return;
  const ac = getCtx();
  if (!ac) return;
  const now = ac.currentTime;
  try {
    [880, 1175, 1568].forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.055, now + idx * 0.055 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.095);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.1);
    });
  } catch {
    // Ignore
  }
}

