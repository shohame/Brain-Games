import { initSiteShell } from './shell.js';
import { settingsStore } from './settings.js';
import { tShared } from './i18n.js';
import { applyOptionalImage } from './artwork.js';

const CATEGORIES = [
  'Board strategy',
  'Logic grids',
  'Spatial puzzles',
  'Math and deduction',
  'Cards and memory',
  'Additional classics',
];

function categorySvg(category, gameId) {
  const accent = 'currentColor';
  switch (category) {
    case 'Board strategy':
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <rect x="25" y="10" width="110" height="70" rx="8" fill="none" stroke="${accent}" stroke-width="3" opacity="0.35"/>
        <line x1="62" y1="10" x2="62" y2="80" stroke="${accent}" stroke-width="2" opacity="0.35"/>
        <line x1="98" y1="10" x2="98" y2="80" stroke="${accent}" stroke-width="2" opacity="0.35"/>
        <line x1="25" y1="33" x2="135" y2="33" stroke="${accent}" stroke-width="2" opacity="0.35"/>
        <line x1="25" y1="57" x2="135" y2="57" stroke="${accent}" stroke-width="2" opacity="0.35"/>
        <circle cx="43" cy="22" r="7" fill="${accent}"/>
        <circle cx="116" cy="68" r="7" fill="none" stroke="${accent}" stroke-width="3"/>
        <text x="80" y="50" text-anchor="middle" font-size="14" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
    case 'Logic grids':
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <rect x="35" y="12" width="90" height="66" rx="6" fill="none" stroke="${accent}" stroke-width="3" opacity="0.4"/>
        <rect x="43" y="20" width="22" height="22" rx="3" fill="${accent}" opacity="0.25"/>
        <rect x="95" y="48" width="22" height="22" rx="3" fill="${accent}" opacity="0.25"/>
        <text x="80" y="51" text-anchor="middle" font-size="15" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
    case 'Spatial puzzles':
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <polygon points="40,70 72,18 104,70" fill="none" stroke="${accent}" stroke-width="3" opacity="0.45"/>
        <rect x="88" y="26" width="34" height="34" rx="4" fill="${accent}" opacity="0.2"/>
        <text x="80" y="54" text-anchor="middle" font-size="14" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
    case 'Math and deduction':
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <circle cx="52" cy="45" r="24" fill="none" stroke="${accent}" stroke-width="3" opacity="0.35"/>
        <circle cx="108" cy="45" r="24" fill="none" stroke="${accent}" stroke-width="3" opacity="0.35"/>
        <text x="80" y="50" text-anchor="middle" font-size="15" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
    case 'Cards and memory':
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <rect x="40" y="16" width="42" height="58" rx="6" fill="none" stroke="${accent}" stroke-width="3" opacity="0.45"/>
        <rect x="78" y="16" width="42" height="58" rx="6" fill="${accent}" opacity="0.16" stroke="${accent}" stroke-width="3"/>
        <text x="99" y="50" text-anchor="middle" font-size="13" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
    default:
      return `<svg viewBox="0 0 160 90" width="120" height="68" aria-hidden="true">
        <rect x="30" y="14" width="100" height="62" rx="12" fill="none" stroke="${accent}" stroke-width="3" opacity="0.4"/>
        <text x="80" y="50" text-anchor="middle" font-size="15" font-weight="700" fill="${accent}">#${gameId}</text>
      </svg>`;
  }
}

export function initCatalogPage() {
  let games = [];
  let loadError = false;
  let searchQuery = '';
  let selectedCategory = 'all';
  let favoritesOnly = false;

  const heroTitle = document.getElementById('hero-title');
  const heroSubtitle = document.getElementById('hero-subtitle');
  const searchLabel = document.getElementById('search-label');
  const searchInput = document.getElementById('search-input');
  const categoryLabel = document.getElementById('category-label');
  const categorySelect = document.getElementById('category-select');
  const favToggle = document.getElementById('favorites-filter');
  const countEl = document.getElementById('catalog-count');
  const gridEl = document.getElementById('games-grid');
  const emptyEl = document.getElementById('catalog-empty');

  function getFilteredGames(state) {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((game) => {
      if (selectedCategory !== 'all' && game.category !== selectedCategory) return false;
      if (favoritesOnly && !state.favorites.has(game.id)) return false;
      if (!q) return true;
      const fields = [
        game.id,
        game.slug,
        game.title?.en || '',
        game.title?.he || '',
        game.description?.en || '',
        game.description?.he || '',
        tShared(state.lang, `categories.${game.category}`),
      ];
      return fields.some((f) => String(f).toLowerCase().includes(q));
    });
  }

  function renderControls(lang) {
    document.title = tShared(lang, 'siteName');
    if (heroTitle) heroTitle.textContent = tShared(lang, 'siteName');
    if (heroSubtitle) heroSubtitle.textContent = tShared(lang, 'siteTagline');
    if (searchLabel) searchLabel.textContent = tShared(lang, 'searchLabel');
    if (searchInput) searchInput.placeholder = tShared(lang, 'searchPlaceholder');
    if (categoryLabel) categoryLabel.textContent = tShared(lang, 'categoryLabel');

    if (categorySelect) {
      const currentVal = selectedCategory;
      categorySelect.innerHTML = [
        `<option value="all">${tShared(lang, 'allCategories')}</option>`,
        ...CATEGORIES.map(
          (cat) => `<option value="${cat}">${tShared(lang, `categories.${cat}`)}</option>`,
        ),
      ].join('');
      categorySelect.value = currentVal;
    }

    if (favToggle) {
      favToggle.textContent = tShared(lang, 'favoritesOnly');
      favToggle.setAttribute('aria-pressed', String(favoritesOnly));
      favToggle.classList.toggle('btn--primary', favoritesOnly);
    }
  }

  function renderGrid(state) {
    const { lang } = state;
    if (!gridEl || !emptyEl || !countEl) return;

    if (loadError) {
      countEl.textContent = '';
      gridEl.innerHTML = '';
      gridEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = `
        <h2 class="empty-state__title">${tShared(lang, 'catalogErrorTitle')}</h2>
        <p class="empty-state__body">${tShared(lang, 'catalogErrorBody')}</p>
      `;
      return;
    }

    const filtered = getFilteredGames(state);
    countEl.textContent =
      filtered.length === 1
        ? tShared(lang, 'gamesCountSingle')
        : tShared(lang, 'gamesCountPlural', { count: filtered.length });

    if (games.length === 0) {
      gridEl.innerHTML = '';
      gridEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = `
        <h2 class="empty-state__title">${tShared(lang, 'emptyCatalogTitle')}</h2>
        <p class="empty-state__body">${tShared(lang, 'emptyCatalogBody')}</p>
      `;
      return;
    }

    if (filtered.length === 0) {
      gridEl.innerHTML = '';
      gridEl.hidden = true;
      emptyEl.hidden = false;
      emptyEl.innerHTML = `
        <h2 class="empty-state__title">${tShared(lang, 'emptyFilterTitle')}</h2>
        <p class="empty-state__body">${tShared(lang, 'emptyFilterBody')}</p>
        <button type="button" class="btn" id="clear-filters-btn">${tShared(lang, 'clearFilters')}</button>
      `;
      emptyEl.querySelector('#clear-filters-btn')?.addEventListener('click', () => {
        searchQuery = '';
        selectedCategory = 'all';
        favoritesOnly = false;
        if (searchInput) searchInput.value = '';
        render(settingsStore.getState());
      });
      return;
    }

    emptyEl.hidden = true;
    gridEl.hidden = false;
    gridEl.innerHTML = '';

    for (const game of filtered) {
      const title = game.title?.[lang] || game.title?.en || game.slug;
      const desc = game.description?.[lang] || game.description?.en || '';
      const isFav = state.favorites.has(game.id);
      const favLabel = tShared(lang, isFav ? 'favoriteRemove' : 'favoriteAdd', { title });
      const catLabel = tShared(lang, `categories.${game.category}`);

      const card = document.createElement('article');
      card.className = 'game-card';
      card.dataset.gameId = game.id;

      const media = document.createElement('div');
      media.className = 'game-card__media';

      const fallback = document.createElement('div');
      fallback.className = 'game-card__fallback';
      fallback.innerHTML = categorySvg(game.category, game.id);
      media.appendChild(fallback);

      if (game.thumbnail) {
        const img = document.createElement('img');
        img.alt = title;
        img.loading = 'lazy';
        img.hidden = true;
        media.appendChild(img);
        applyOptionalImage(img, `./${game.thumbnail}`, fallback);
      }

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = 'game-card__fav';
      favBtn.setAttribute('aria-pressed', String(isFav));
      favBtn.setAttribute('aria-label', favLabel);
      favBtn.title = favLabel;
      favBtn.textContent = isFav ? '★' : '☆';
      favBtn.addEventListener('click', () => {
        settingsStore.toggleFavorite(game.id);
      });
      media.appendChild(favBtn);

      const body = document.createElement('div');
      body.className = 'game-card__body';

      const badges = document.createElement('div');
      badges.className = 'game-card__badges';
      const catBadge = document.createElement('span');
      catBadge.className = 'badge';
      catBadge.textContent = catLabel;
      badges.appendChild(catBadge);

      for (const mode of game.modes || []) {
        const modeBadge = document.createElement('span');
        modeBadge.className = 'badge';
        modeBadge.textContent = tShared(lang, `modes.${mode}`);
        badges.appendChild(modeBadge);
      }

      const h2 = document.createElement('h2');
      h2.className = 'game-card__title';
      h2.textContent = title;

      const p = document.createElement('p');
      p.className = 'game-card__desc';
      p.textContent = desc;

      const footer = document.createElement('div');
      footer.className = 'game-card__footer';

      const playLink = document.createElement('a');
      playLink.className = 'btn btn--primary';
      playLink.href = `./${game.path}`;
      playLink.textContent = tShared(lang, 'play');

      const idTag = document.createElement('span');
      idTag.className = 'badge';
      idTag.textContent = `#${game.id}`;

      footer.appendChild(playLink);
      footer.appendChild(idTag);

      body.appendChild(badges);
      body.appendChild(h2);
      body.appendChild(p);
      body.appendChild(footer);

      card.appendChild(media);
      card.appendChild(body);
      gridEl.appendChild(card);
    }
  }

  function render(state) {
    renderControls(state.lang);
    renderGrid(state);
  }

  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderGrid(settingsStore.getState());
  });

  categorySelect?.addEventListener('change', (e) => {
    selectedCategory = e.target.value;
    renderGrid(settingsStore.getState());
  });

  favToggle?.addEventListener('click', () => {
    favoritesOnly = !favoritesOnly;
    render(settingsStore.getState());
  });

  initSiteShell({
    rootPrefix: './',
    isGamePage: false,
    onLanguageChange: (state) => render(state),
  });

  fetch('./games.json')
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      games = Array.isArray(data) ? data.filter((g) => g && g.status === 'complete') : [];
      loadError = false;
      render(settingsStore.getState());
    })
    .catch(() => {
      loadError = true;
      render(settingsStore.getState());
    });
}
