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
