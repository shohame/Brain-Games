import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLanguage,
  getDirection,
  interpolate,
  createTranslator,
} from '../../shared/js/i18n.js';
import { createSettingsStore } from '../../shared/js/settings.js';
import { createStorageAdapter, SETTINGS_KEY, FAVORITES_KEY } from '../../shared/js/storage.js';

describe('shared/js/i18n and settings', () => {
  it('normalizes languages and directions', () => {
    assert.equal(normalizeLanguage('he'), 'he');
    assert.equal(normalizeLanguage('he-IL'), 'he');
    assert.equal(normalizeLanguage('iw-IL'), 'he');
    assert.equal(normalizeLanguage('en-US'), 'en');
    assert.equal(normalizeLanguage('fr-FR'), 'en');
    assert.equal(getDirection('he'), 'rtl');
    assert.equal(getDirection('en'), 'ltr');
  });

  it('interpolates parameters and falls back to English', () => {
    assert.equal(interpolate('Hello {name} ({count})', { name: 'Ada', count: 3 }), 'Hello Ada (3)');
    const t = createTranslator({
      en: { greeting: 'Hi {who}', onlyEn: 'English only' },
      he: { greeting: 'שלום {who}' },
    });
    assert.equal(t('he', 'greeting', { who: 'דנה' }), 'שלום דנה');
    assert.equal(t('he', 'onlyEn'), 'English only');
    assert.equal(t('he', 'home'), 'דף הבית');
    assert.equal(t('en', 'home'), 'Home');
  });

  it('persists settings and favorites and ignores corrupt storage', () => {
    const map = new Map([
      [SETTINGS_KEY, 'not-json'],
      [FAVORITES_KEY, '{"bad":true}'],
    ]);
    const backend = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
    const store = createStorageAdapter(backend);
    const settings = createSettingsStore(store);

    assert.equal(settings.getState().theme, 'light');
    assert.equal(settings.getState().favorites.size, 0);

    settings.setLanguage('he');
    settings.setTheme('high-contrast');
    settings.toggleFavorite('001');

    const reloaded = createSettingsStore(store);
    assert.equal(reloaded.getState().lang, 'he');
    assert.equal(reloaded.getState().dir, 'rtl');
    assert.equal(reloaded.getState().theme, 'high-contrast');
    assert.equal(reloaded.isFavorite('001'), true);
  });
});
