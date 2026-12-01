// Procedural Web Audio Heist Engine (adaptive synth layers, weapon signatures, Doppler sirens)
// Respects global Settings sound toggle (OFF by default). Zero external audio files.

import { getSharedAudioContext, isSoundEnabled } from '../audio.js';

function playSynth({ freq = 440, endFreq = null, type = 'triangle', duration = 0.08, gain = 0.07, delay = 0 }) {
  if (!isSoundEnabled()) return;
  const ac = getSharedAudioContext();
  if (!ac) return;
  try {
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore autoplay errors
  }
}

function playNoiseBurst({ duration = 0.09, filterFreq = 1200, gain = 0.08, delay = 0 }) {
  if (!isSoundEnabled()) return;
  const ac = getSharedAudioContext();
  if (!ac) return;
  try {
    const len = Math.max(64, Math.floor(ac.sampleRate * duration));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = ac.createGain();
    const now = ac.currentTime + delay;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(ac.destination);
    src.start(now);
  } catch {
    // Ignore
  }
}

export function playWeaponShot(weaponId = 'pistol') {
  if (!isSoundEnabled()) return;
  if (weaponId === 'pistol') {
    playSynth({ freq: 440, endFreq: 110, type: 'triangle', duration: 0.075, gain: 0.075 });
    playNoiseBurst({ duration: 0.05, filterFreq: 2600, gain: 0.065 });
    playSynth({ freq: 1480, endFreq: 680, type: 'square', duration: 0.025, gain: 0.025, delay: 0.032 });
  } else if (weaponId === 'smg') {
    playSynth({ freq: 340, endFreq: 92, type: 'sawtooth', duration: 0.058, gain: 0.062 });
    playNoiseBurst({ duration: 0.048, filterFreq: 2100, gain: 0.07 });
    playSynth({ freq: 1180, endFreq: 540, type: 'triangle', duration: 0.02, gain: 0.022, delay: 0.022 });
  } else if (weaponId === 'shotgun') {
    playSynth({ freq: 155, endFreq: 36, type: 'sawtooth', duration: 0.22, gain: 0.12 });
    playNoiseBurst({ duration: 0.18, filterFreq: 860, gain: 0.13 });
    playNoiseBurst({ duration: 0.14, filterFreq: 480, gain: 0.06, delay: 0.08 });
    playSynth({ freq: 720, endFreq: 420, type: 'square', duration: 0.045, gain: 0.028, delay: 0.25 });
  } else if (weaponId === 'sniper') {
    playSynth({ freq: 135, endFreq: 30, type: 'sawtooth', duration: 0.25, gain: 0.125 });
    playNoiseBurst({ duration: 0.14, filterFreq: 3200, gain: 0.115 });
    playNoiseBurst({ duration: 0.22, filterFreq: 720, gain: 0.065, delay: 0.12 });
    playSynth({ freq: 1620, endFreq: 880, type: 'triangle', duration: 0.04, gain: 0.026, delay: 0.36 });
  } else {
    // carbine
    playSynth({ freq: 270, endFreq: 68, type: 'square', duration: 0.095, gain: 0.072 });
    playNoiseBurst({ duration: 0.075, filterFreq: 1850, gain: 0.085 });
    playNoiseBurst({ duration: 0.09, filterFreq: 920, gain: 0.036, delay: 0.08 });
  }
}

export function playCasingClink() {
  if (!isSoundEnabled()) return;
  playSynth({ freq: 3100, endFreq: 2400, type: 'sine', duration: 0.032, gain: 0.018, delay: 0.24 });
  playSynth({ freq: 3950, endFreq: 3200, type: 'sine', duration: 0.022, gain: 0.012, delay: 0.33 });
}

export function playBulletWhizz() {
  if (!isSoundEnabled()) return;
  playSynth({ freq: 1240, endFreq: 390, type: 'triangle', duration: 0.085, gain: 0.036 });
  playNoiseBurst({ duration: 0.075, filterFreq: 2800, gain: 0.032 });
}

export function playFootstep(surface = 'cobble') {
  if (!isSoundEnabled()) return;
  if (surface === 'marble') {
    playSynth({ freq: 240, endFreq: 115, type: 'triangle', duration: 0.036, gain: 0.024 });
    playNoiseBurst({ duration: 0.028, filterFreq: 1950, gain: 0.02 });
  } else if (surface === 'concrete') {
    playSynth({ freq: 120, endFreq: 52, type: 'sine', duration: 0.052, gain: 0.03 });
    playNoiseBurst({ duration: 0.042, filterFreq: 780, gain: 0.022 });
  } else {
    playSynth({ freq: 145, endFreq: 64, type: 'triangle', duration: 0.045, gain: 0.028 });
    playNoiseBurst({ duration: 0.04, filterFreq: 1280, gain: 0.025 });
  }
}

export function playVaultHydraulic() {
  if (!isSoundEnabled()) return;
  playSynth({ freq: 92, endFreq: 44, type: 'sawtooth', duration: 0.55, gain: 0.075 });
  playNoiseBurst({ duration: 0.45, filterFreq: 1150, gain: 0.055, delay: 0.04 });
  playSynth({ freq: 210, endFreq: 78, type: 'square', duration: 0.14, gain: 0.06, delay: 0.26 });
}

export function playRicochet() {
  playSynth({ freq: 1650, endFreq: 780, type: 'sine', duration: 0.11, gain: 0.04 });
}

export function playGlassShatter() {
  playNoiseBurst({ duration: 0.18, filterFreq: 4200, gain: 0.09 });
  playSynth({ freq: 2100, endFreq: 1200, type: 'triangle', duration: 0.09, gain: 0.04, delay: 0.02 });
}

export function playExplosion() {
  playSynth({ freq: 125, endFreq: 26, type: 'sawtooth', duration: 0.46, gain: 0.145 });
  playNoiseBurst({ duration: 0.42, filterFreq: 420, gain: 0.15 });
  playNoiseBurst({ duration: 0.28, filterFreq: 1350, gain: 0.06, delay: 0.09 });
}

export function playSafeClick(sweet = false) {
  if (sweet) {
    playSynth({ freq: 880, type: 'sine', duration: 0.07, gain: 0.07 });
    playSynth({ freq: 1320, type: 'sine', duration: 0.1, gain: 0.07, delay: 0.05 });
  } else {
    playSynth({ freq: 420, endFreq: 310, type: 'triangle', duration: 0.04, gain: 0.04 });
  }
}

export function playAlarmKlaxon() {
  playSynth({ freq: 620, endFreq: 440, type: 'sawtooth', duration: 0.18, gain: 0.06, delay: 0 });
  playSynth({ freq: 620, endFreq: 440, type: 'sawtooth', duration: 0.18, gain: 0.06, delay: 0.22 });
}

export function playDopplerSiren() {
  // Dual-tone VCPD cruiser wail with smooth Doppler frequency falloff
  playSynth({ freq: 640, endFreq: 880, type: 'sine', duration: 0.22, gain: 0.042, delay: 0 });
  playSynth({ freq: 880, endFreq: 510, type: 'sine', duration: 0.36, gain: 0.038, delay: 0.22 });
  playSynth({ freq: 720, endFreq: 460, type: 'triangle', duration: 0.28, gain: 0.018, delay: 0.24 });
}

const BASS_NOTES = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
const ARP_NOTES = [220, 261.63, 329.63, 440, 329.63, 261.63, 293.66, 392];

export class HeistMusicLayer {
  constructor() {
    this.timer = null;
    this.step = 0;
    this.intensity = 0; // 0:stealth, 1:vault/alert, 2:shootout/escape
  }

  setIntensity(level) {
    this.intensity = Math.max(0, Math.min(2, level | 0));
  }

  start() {
    this.stop();
    this.step = 0;
    this.timer = window.setInterval(() => {
      if (!isSoundEnabled()) return;
      const s = this.step++;
      const bass = BASS_NOTES[s % BASS_NOTES.length];
      playSynth({
        freq: bass,
        type: 'sawtooth',
        duration: 0.16,
        gain: this.intensity === 0 ? 0.025 : 0.04,
      });

      if (this.intensity >= 1) {
        const arp = ARP_NOTES[s % ARP_NOTES.length];
        playSynth({
          freq: arp,
          type: 'triangle',
          duration: 0.09,
          gain: 0.024,
          delay: 0.04,
        });
      }

      if (this.intensity >= 2) {
        if (s % 2 === 0) {
          playSynth({ freq: 110, endFreq: 38, type: 'sine', duration: 0.1, gain: 0.065 });
        } else {
          playNoiseBurst({ duration: 0.055, filterFreq: 2200, gain: 0.032 });
        }
      }
    }, 190);
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
