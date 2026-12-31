import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStorageAdapter,
  SETTINGS_KEY,
  FAVORITES_KEY,
  gameStorageKey,
} from '../../shared/js/storage.js';

describe('shared/js/storage', () => {
  it('uses versioned keys', () => {
    assert.equal(SETTINGS_KEY, 'brain-games:v1:settings');
    assert.equal(FAVORITES_KEY, 'brain-games:v1:favorites');
    assert.equal(gameStorageKey('001'), 'brain-games:v1:game:001');
  });

  it('reads and writes JSON with a backing store', () => {
    const map = new Map();
    const backend = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
    const store = createStorageAdapter(backend);
    assert.equal(store.writeJson(SETTINGS_KEY, { lang: 'he', theme: 'dark' }), true);
    assert.deepEqual(store.readJson(SETTINGS_KEY, {}), { lang: 'he', theme: 'dark' });
    store.remove(SETTINGS_KEY);
    assert.deepEqual(store.readJson(SETTINGS_KEY, { fallback: true }), { fallback: true });
  });

  it('returns fallback on malformed JSON or failing validator', () => {
    const map = new Map([[SETTINGS_KEY, '{broken json']]);
    const backend = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
    const store = createStorageAdapter(backend);
    assert.deepEqual(store.readJson(SETTINGS_KEY, { ok: false }), { ok: false });

    map.set(SETTINGS_KEY, JSON.stringify({ lang: 123 }));
    const validated = store.readJson(
      SETTINGS_KEY,
      { lang: 'en' },
      (val) => typeof val?.lang === 'string',
    );
    assert.deepEqual(validated, { lang: 'en' });
  });

  it('falls back to memory cleanly when storage throws SecurityError', () => {
    const throwingBackend = {
      getItem() {
        throw new Error('SecurityError: storage blocked');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('SecurityError');
      },
    };
    const store = createStorageAdapter(throwingBackend);
    assert.equal(store.writeJson('k1', { score: 42 }), false);
    assert.deepEqual(store.readJson('k1', { score: 0 }), { score: 42 });
    store.remove('k1');
    assert.deepEqual(store.readJson('k1', { score: 0 }), { score: 0 });
  });
});
