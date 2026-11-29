// Haptics wrapper via navigator.vibrate (OFF by default)

let enabled = false;

export function setHapticsEnabled(val) {
  enabled = Boolean(val);
}

function vibrate(pattern) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

export function hapticLight() {
  vibrate(10);
}

export function hapticSuccess() {
  vibrate([12, 30, 18]);
}

export function hapticHeavy() {
  vibrate([24, 40, 28]);
}
