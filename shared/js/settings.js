import { storage, SETTINGS_KEY, FAVORITES_KEY } from './storage.js';
import { normalizeLanguage, getDirection } from './i18n.js';

export const SUPPORTED_THEMES = ['light', 'dark', 'high-contrast'];

export function detectDefaultLanguage() {
  try {
    if (typeof navigator !== 'undefined') {
      const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
      for (const l of langs) {
        if (typeof l === 'string' && l.trim().length > 0) {
          return normalizeLanguage(l);
        }
      }
    }
  } catch {
    // ignore
  }
  return 'en';
}

export function isValidSettings(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    (val.lang === undefined || typeof val.lang === 'string') &&
    (val.theme === undefined || SUPPORTED_THEMES.includes(val.theme))
  );
}

export function isValidFavorites(val) {
  return Array.isArray(val) && val.every((id) => typeof id === 'string');
}

export function createSettingsStore(store = storage) {
  const listeners = new Set();

  function loadSettings() {
    const saved = store.readJson(SETTINGS_KEY, null, isValidSettings);
    const lang = saved?.lang ? normalizeLanguage(saved.lang) : detectDefaultLanguage();
    const theme = saved?.theme && SUPPORTED_THEMES.includes(saved.theme) ? saved.theme : 'light';
    return { lang, theme };
  }

  function loadFavorites() {
    const saved = store.readJson(FAVORITES_KEY, [], isValidFavorites);
    return new Set(saved);
  }

  let state = {
    ...loadSettings(),
    favorites: loadFavorites(),
  };

  function emit() {
    const snapshot = getState();
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  function getState() {
    return {
      lang: state.lang,
      dir: getDirection(state.lang),
      theme: state.theme,
      favorites: new Set(state.favorites),
    };
  }

  function setLanguage(lang) {
    const nextLang = normalizeLanguage(lang);
    if (state.lang === nextLang) return;
    state.lang = nextLang;
    store.writeJson(SETTINGS_KEY, { lang: state.lang, theme: state.theme });
    applyToDocument(getState());
    emit();
  }

  function toggleLanguage() {
    setLanguage(state.lang === 'he' ? 'en' : 'he');
  }

  function setTheme(theme) {
    if (!SUPPORTED_THEMES.includes(theme)) return;
    if (state.theme === theme) return;
    state.theme = theme;
    store.writeJson(SETTINGS_KEY, { lang: state.lang, theme: state.theme });
    applyToDocument(getState());
    emit();
  }

  function toggleFavorite(gameId) {
    const id = String(gameId);
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
    } else {
      state.favorites.add(id);
    }
    store.writeJson(FAVORITES_KEY, Array.from(state.favorites));
    emit();
  }

  function isFavorite(gameId) {
    return state.favorites.has(String(gameId));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    getState,
    setLanguage,
    toggleLanguage,
    setTheme,
    toggleFavorite,
    isFavorite,
    subscribe,
  };
}

export function applyToDocument({ lang, dir, theme }) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = dir;
  root.dataset.theme = theme;
}

export const settingsStore = createSettingsStore();
