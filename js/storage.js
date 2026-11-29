// Resilient localStorage persistence with debounced autosave, visibilitychange flush, and persist() request

import { createInitialState, migrateSaveState } from './engine/state.js';

export const STORAGE_KEY = 'leonida_phone_save_v1';

let storageError = false;
let saveTimer = null;
let pendingStateGetter = null;

export function hasStorageError() {
  return storageError;
}

export function requestPersistentStorage() {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
      const fresh = createInitialState(seed, Date.now());
      saveNow(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    storageError = false;
    return migrateSaveState(parsed);
  } catch {
    storageError = true;
    const seed = (Date.now() ^ 0x9e3779b9) >>> 0;
    return createInitialState(seed, Date.now());
  }
}

export function saveNow(state) {
  if (!state) return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageError = false;
    return true;
  } catch {
    storageError = true;
    return false;
  }
}

export function scheduleSave(getStateFn) {
  pendingStateGetter = getStateFn;
  if (saveTimer !== null) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    if (pendingStateGetter) {
      saveNow(pendingStateGetter());
    }
  }, 950); // Debounced <= 1 second
}

export function initVisibilitySave(getStateFn, onWarningChange) {
  pendingStateGetter = getStateFn;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      const ok = saveNow(getStateFn());
      if (!ok && onWarningChange) onWarningChange(true);
    }
  });
}

export function clearSavedState() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    storageError = false;
  } catch {
    storageError = true;
  }
}
