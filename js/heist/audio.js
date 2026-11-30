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
    playSynth({ freq: 520, endFreq: 140, type: 'triangle', duration: 0.065, gain: 0.07 });
    playNoiseBurst({ duration: 0.045, filterFreq: 2400, gain: 0.05 });
  } else if (weaponId === 'smg') {
    playSynth({ freq: 340, endFreq: 95, type: 'sawtooth', duration: 0.055, gain: 0.06 });
    playNoiseBurst({ duration: 0.05, filterFreq: 1800, gain: 0.07 });
  } else if (weaponId === 'shotgun') {
    playSynth({ freq: 170, endFreq: 42, type: 'sawtooth', duration: 0.19, gain: 0.11 });
    playNoiseBurst({ duration: 0.16, filterFreq: 900, gain: 0.12 });
  } else {
    // carbine
    playSynth({ freq: 290, endFreq: 75, type: 'square', duration: 0.09, gain: 0.07 });
    playNoiseBurst({ duration: 0.075, filterFreq: 1500, gain: 0.08 });
  }
}

export function playRicochet() {
  playSynth({ freq: 1650, endFreq: 780, type: 'sine', duration: 0.11, gain: 0.04 });
}

export function playGlassShatter() {
  playNoiseBurst({ duration: 0.18, filterFreq: 4200, gain: 0.09 });
  playSynth({ freq: 2100, endFreq: 1200, type: 'triangle', duration: 0.09, gain: 0.04, delay: 0.02 });
}

export function playExplosion() {
  playSynth({ freq: 125, endFreq: 28, type: 'sawtooth', duration: 0.42, gain: 0.14 });
  playNoiseBurst({ duration: 0.38, filterFreq: 420, gain: 0.15 });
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
  // Smooth frequency pitch shift mimicking passing police cruiser
  playSynth({ freq: 640, endFreq: 860, type: 'sine', duration: 0.22, gain: 0.045, delay: 0 });
  playSynth({ freq: 860, endFreq: 520, type: 'sine', duration: 0.34, gain: 0.04, delay: 0.22 });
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
