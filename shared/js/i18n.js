import { SHARED_TRANSLATIONS } from '../i18n/translations.js';

export const SUPPORTED_LANGUAGES = ['en', 'he'];

export function normalizeLanguage(lang) {
  if (typeof lang !== 'string') return 'en';
  const lower = lang.trim().toLowerCase();
  if (lower === 'he' || lower.startsWith('he-') || lower === 'iw' || lower.startsWith('iw-')) {
    return 'he';
  }
  return 'en';
}

export function getDirection(lang) {
  return normalizeLanguage(lang) === 'he' ? 'rtl' : 'ltr';
}

function lookupPath(obj, key) {
  if (!obj || typeof key !== 'string') return undefined;
  if (key in obj) return obj[key];
  const parts = key.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && part in cur) {
      cur = cur[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function interpolate(template, params = {}) {
  if (typeof template !== 'string') return String(template ?? '');
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function createTranslator(extraDictionaries = null) {
  return function translate(lang, key, params = {}) {
    const code = normalizeLanguage(lang);
    const localVal = extraDictionaries ? lookupPath(extraDictionaries[code], key) : undefined;
    const localFallback = extraDictionaries ? lookupPath(extraDictionaries.en, key) : undefined;
    const sharedVal = lookupPath(SHARED_TRANSLATIONS[code], key);
    const sharedFallback = lookupPath(SHARED_TRANSLATIONS.en, key);

    const resolved = localVal ?? localFallback ?? sharedVal ?? sharedFallback ?? key;
    return interpolate(resolved, params);
  };
}

export const tShared = createTranslator();
