import { settingsStore, applyToDocument, SUPPORTED_THEMES } from './settings.js';
import { tShared } from './i18n.js';

function createBrandSvg() {
  return `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.95"></rect>
      <rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.55"></rect>
      <rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity="0.55"></rect>
      <circle cx="17" cy="17" r="4" fill="currentColor" opacity="0.95"></circle>
    </svg>
  `;
}

/**
 * Mounts the shared bilingual accessible site header and footer.
 * @param {object} options
 * @param {string} [options.rootPrefix='./'] Relative path to site root ('./' on home, '../../' on games/NNN-slug/)
 * @param {boolean} [options.isGamePage=false]
 * @param {function} [options.onLanguageChange]
 */
export function initSiteShell({
  rootPrefix = './',
  isGamePage = false,
  onLanguageChange = null,
} = {}) {
  const state = settingsStore.getState();
  applyToDocument(state);

  const headerHost = document.getElementById('site-header');
  const footerHost = document.getElementById('site-footer');
  const skipLink = document.getElementById('skip-link');

  function renderShell(current) {
    const { lang, theme } = current;
    if (skipLink) {
      skipLink.textContent = tShared(lang, 'skipToContent');
    }

    if (headerHost) {
      const homeHref = `${rootPrefix}index.html`;
      headerHost.className = 'site-header';
      headerHost.innerHTML = `
        <div class="container site-header__inner">
          <a class="site-brand" href="${homeHref}" data-nav="home">
            <span class="site-brand__mark">${createBrandSvg()}</span>
            <span>${tShared(lang, 'siteName')}</span>
          </a>
          <div class="site-controls">
            ${
              isGamePage
                ? `<a class="btn btn--ghost" href="${homeHref}" data-nav="all-games">${tShared(lang, 'allGames')}</a>`
                : ''
            }
            <label class="sr-only" for="theme-select">${tShared(lang, 'themeLabel')}</label>
            <select id="theme-select" class="select-control" aria-label="${tShared(lang, 'themeLabel')}">
              ${SUPPORTED_THEMES.map((th) => {
                const key =
                  th === 'light'
                    ? 'themeLight'
                    : th === 'dark'
                      ? 'themeDark'
                      : 'themeHighContrast';
                return `<option value="${th}" ${th === theme ? 'selected' : ''}>${tShared(lang, key)}</option>`;
              }).join('')}
            </select>
            <button
              type="button"
              id="lang-toggle"
              class="btn"
              aria-label="${tShared(lang, 'languageLabel')}"
            >
              ${lang === 'he' ? tShared(lang, 'switchToEnglish') : tShared(lang, 'switchToHebrew')}
            </button>
          </div>
        </div>
      `;

      const themeSelect = headerHost.querySelector('#theme-select');
      themeSelect?.addEventListener('change', (e) => {
        settingsStore.setTheme(e.target.value);
      });

      const langToggle = headerHost.querySelector('#lang-toggle');
      langToggle?.addEventListener('click', () => {
        settingsStore.toggleLanguage();
      });
    }

    if (footerHost) {
      footerHost.className = 'site-footer';
      footerHost.innerHTML = `
        <div class="container site-footer__inner">
          <span>${tShared(lang, 'siteName')}</span>
          <span>${tShared(lang, 'footerNote')}</span>
        </div>
      `;
    }

    if (typeof onLanguageChange === 'function') {
      onLanguageChange(current);
    }
  }

  renderShell(state);
  return settingsStore.subscribe((nextState) => {
    renderShell(nextState);
  });
}
