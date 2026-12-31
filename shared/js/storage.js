/**
 * Safe versioned localStorage wrapper with in-memory fallback.
 * Keys follow `brain-games:v1:settings`, `brain-games:v1:favorites`,
 * and `brain-games:v1:game:<id>`.
 */

export const STORAGE_PREFIX = 'brain-games:v1';
export const SETTINGS_KEY = `${STORAGE_PREFIX}:settings`;
export const FAVORITES_KEY = `${STORAGE_PREFIX}:favorites`;

export function gameStorageKey(gameId) {
  return `${STORAGE_PREFIX}:game:${String(gameId)}`;
}

export function createStorageAdapter(backend = null) {
  const memory = new Map();

  function getBackend() {
    if (backend !== null) return backend;
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch {
      return null;
    }
    return null;
  }

  function readRaw(key) {
    const store = getBackend();
    if (store) {
      try {
        const val = store.getItem(key);
        if (val !== null) return val;
      } catch {
        // Fallback to memory below
      }
    }
    return memory.has(key) ? memory.get(key) : null;
  }

  function writeRaw(key, value) {
    memory.set(key, value);
    const store = getBackend();
    if (!store) return false;
    try {
      store.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function remove(key) {
    memory.delete(key);
    const store = getBackend();
    if (!store) return false;
    try {
      store.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  function readJson(key, fallback, validator = null) {
    const raw = readRaw(key);
    if (raw === null) return fallback;
    try {
      const parsed = JSON.parse(raw);
      if (typeof validator === 'function' && !validator(parsed)) {
        return fallback;
      }
      return parsed;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      return writeRaw(key, JSON.stringify(value));
    } catch {
      return false;
    }
  }

  return {
    readRaw,
    writeRaw,
    readJson,
    writeJson,
    remove,
  };
}

export const storage = createStorageAdapter();
