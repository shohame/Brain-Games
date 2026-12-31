import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  ITEMS,
  createInitialState,
  selectPassenger,
  applyTrip,
  undoTrip,
  solveShortestPath,
} from './rules.js';

const GAME_ID = '004';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    (val.bestTrips === null || (Number.isInteger(val.bestTrips) && val.bestTrips > 0))
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    { version: 1, bestTrips: null },
    isValidPersisted,
  );
}

function entitySvg(kind) {
  switch (kind) {
    case 'farmer':
      return `<svg class="rc-token__icon" viewBox="0 0 48 48" aria-hidden="true">
        <ellipse cx="24" cy="14" rx="16" ry="5" fill="#d97706"/>
        <path d="M14 14 Q24 4 34 14 Z" fill="#f59e0b"/>
        <circle cx="24" cy="23" r="7" fill="#fcd34d"/>
        <circle cx="21.5" cy="22" r="1.2" fill="#1f2937"/>
        <circle cx="26.5" cy="22" r="1.2" fill="#1f2937"/>
        <path d="M14 42 C14 33 34 33 34 42 Z" fill="#0f766e"/>
      </svg>`;
    case 'wolf':
      return `<svg class="rc-token__icon" viewBox="0 0 48 48" aria-hidden="true">
        <polygon points="11,18 16,7 22,16" fill="#4b5563"/>
        <polygon points="37,18 32,7 26,16" fill="#4b5563"/>
        <circle cx="24" cy="24" r="13" fill="#6b7280"/>
        <ellipse cx="24" cy="29" rx="7" ry="5" fill="#d1d5db"/>
        <circle cx="19" cy="22" r="2" fill="#111827"/>
        <circle cx="29" cy="22" r="2" fill="#111827"/>
        <polygon points="21,28 27,28 24,32" fill="#111827"/>
      </svg>`;
    case 'sheep':
      return `<svg class="rc-token__icon" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="16" cy="20" r="8" fill="#f3f4f6" stroke="#9ca3af" stroke-width="1.5"/>
        <circle cx="32" cy="20" r="8" fill="#f3f4f6" stroke="#9ca3af" stroke-width="1.5"/>
        <circle cx="24" cy="14" r="8" fill="#f9fafb" stroke="#9ca3af" stroke-width="1.5"/>
        <circle cx="24" cy="27" r="10" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1.5"/>
        <ellipse cx="24" cy="28" rx="7" ry="6" fill="#374151"/>
        <circle cx="21" cy="27" r="1.5" fill="#ffffff"/>
        <circle cx="27" cy="27" r="1.5" fill="#ffffff"/>
      </svg>`;
    case 'carrot':
      return `<svg class="rc-token__icon" viewBox="0 0 48 48" aria-hidden="true">
        <path d="M24 14 C18 6 14 8 18 15" stroke="#15803d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M24 14 C24 5 28 5 26 14" stroke="#16a34a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M24 14 C30 6 34 8 30 15" stroke="#15803d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M16 17 C16 14 32 14 32 17 L25.5 42 C24.8 44 23.2 44 22.5 42 Z" fill="#ea580c"/>
        <line x1="20" y1="22" x2="26" y2="22" stroke="#fed7aa" stroke-width="2" stroke-linecap="round"/>
        <line x1="21" y1="29" x2="26" y2="29" stroke="#fed7aa" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    default:
      return '';
  }
}

export function initRiverCrossing() {
  const saved = loadSavedData();
  let bestTrips = saved.bestTrips;
  let state = createInitialState();
  let feedback = null; // { kind: 'error'|'hint'|'info', key, params? }
  let hintPassenger = undefined; // undefined | null | 'wolf'|'sheep'|'carrot'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const restartBtn = document.getElementById('restart-btn');
  const tripsLabelEl = document.getElementById('trips-label');
  const tripsValEl = document.getElementById('trips-val');
  const optLabelEl = document.getElementById('opt-label');
  const optValEl = document.getElementById('opt-val');
  const bestLabelEl = document.getElementById('best-label');
  const bestValEl = document.getElementById('best-val');
  const statusEl = document.getElementById('game-status');
  const leftTitleEl = document.getElementById('left-bank-title');
  const rightTitleEl = document.getElementById('right-bank-title');
  const riverTitleEl = document.getElementById('river-title');
  const leftItemsEl = document.getElementById('left-bank-items');
  const rightItemsEl = document.getElementById('right-bank-items');
  const boatZoneEl = document.getElementById('boat-zone');
  const boatSlotsEl = document.getElementById('boat-slots');
  const rowBtn = document.getElementById('row-btn');
  const logTitleEl = document.getElementById('log-title');
  const logListEl = document.getElementById('log-list');

  function persist() {
    storage.writeJson(STORAGE_KEY, { version: 1, bestTrips });
  }

  function recordBestIfWon() {
    if (state.status !== 'won') return;
    if (bestTrips === null || state.moveCount < bestTrips) {
      bestTrips = state.moveCount;
      persist();
    }
  }

  function handleToggleItem(item) {
    if (state.status !== 'playing') return;
    hintPassenger = undefined;
    const res = selectPassenger(state, item);
    if (!res.ok) {
      if (res.reason === 'wrong_bank') {
        feedback = { kind: 'error', key: 'wrongBank', item };
      }
      render();
      return;
    }
    state = res.state;
    feedback = null;
    render();
  }

  function handleRowAcross() {
    if (state.status !== 'playing') return;
    hintPassenger = undefined;
    const res = applyTrip(state, state.boatPassenger);
    if (!res.ok) {
      if (res.reason === 'wolf_eats_sheep') {
        feedback = { kind: 'error', key: 'hazardWolfSheep' };
      } else if (res.reason === 'sheep_eats_carrot') {
        feedback = { kind: 'error', key: 'hazardSheepCarrot' };
      }
      render();
      return;
    }
    state = res.state;
    feedback = null;
    recordBestIfWon();
    render();
  }

  function handleUndo() {
    if (state.history.length === 0) return;
    const res = undoTrip(state);
    if (res.ok) {
      state = res.state;
      feedback = null;
      hintPassenger = undefined;
      render();
    }
  }

  function handleHint() {
    if (state.status !== 'playing') return;
    const path = solveShortestPath(state);
    if (!path || path.length === 0) return;
    const nextTrip = path[0];
    hintPassenger = nextTrip.passenger;
    feedback = { kind: 'hint', trip: nextTrip };
    render();
  }

  function restartGame() {
    state = createInitialState();
    feedback = null;
    hintPassenger = undefined;
    render();
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      if (state.moveCount === state.optimalTrips) {
        return t(lang, 'winOptimal', { trips: state.moveCount });
      }
      return t(lang, 'winSolved', { trips: state.moveCount, opt: state.optimalTrips });
    }
    if (feedback?.kind === 'error') {
      if (feedback.key === 'wrongBank') {
        return t(lang, 'wrongBank', { item: t(lang, feedback.item) });
      }
      return t(lang, feedback.key);
    }
    if (feedback?.kind === 'hint' && feedback.trip) {
      const dir = feedback.trip.to === 'right' ? t(lang, 'dirRight') : t(lang, 'dirLeft');
      if (feedback.trip.passenger === null) {
        return t(lang, 'hintAlone', { dir });
      }
      return t(lang, 'hintWithItem', {
        item: t(lang, feedback.trip.passenger),
        dir,
      });
    }
    if (state.boatPassenger !== null) {
      return t(lang, 'statusBoarded', { item: t(lang, state.boatPassenger) });
    }
    return t(lang, 'statusReady');
  }

  function createItemButton(item, lang, inBoat = false) {
    const onFarmerBank = state.positions[item] === state.positions.farmer;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rc-token';
    if (inBoat) btn.classList.add('rc-token--in-boat', 'rc-token--aboard');
    if (hintPassenger === item) btn.classList.add('rc-token--hint');
    btn.dataset.item = item;
    btn.dataset.location = inBoat ? 'boat' : state.positions[item];
    btn.disabled = state.status !== 'playing' || !onFarmerBank;
    btn.setAttribute(
      'aria-label',
      onFarmerBank
        ? t(lang, 'boardItemAria', { item: t(lang, item) })
        : t(lang, 'oppositeBankAria', { item: t(lang, item) }),
    );
    btn.innerHTML = `${entitySvg(item)}<span>${t(lang, item)}</span>`;
    btn.addEventListener('click', () => handleToggleItem(item));
    return btn;
  }

  function render() {
    const { lang } = settingsStore.getState();

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0;
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status !== 'playing';
    }
    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'won' ? t(lang, 'playAgain') : t(lang, 'restart');
    }

    if (tripsLabelEl) tripsLabelEl.textContent = t(lang, 'tripsStat');
    if (tripsValEl) tripsValEl.textContent = String(state.moveCount);
    if (optLabelEl) optLabelEl.textContent = t(lang, 'optimalStat');
    if (optValEl) optValEl.textContent = String(state.optimalTrips);
    if (bestLabelEl) bestLabelEl.textContent = t(lang, 'bestStat');
    if (bestValEl) bestValEl.textContent = bestTrips !== null ? String(bestTrips) : t(lang, 'bestNone');

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') statusEl.classList.add('game-status--win');
      else if (feedback?.kind === 'error') statusEl.classList.add('game-status--loss');
      statusEl.dataset.gameStatus = state.status;
    }

    if (leftTitleEl) leftTitleEl.textContent = t(lang, 'startBank');
    if (rightTitleEl) rightTitleEl.textContent = t(lang, 'goalBank');
    if (riverTitleEl) riverTitleEl.textContent = t(lang, 'riverLabel');

    if (leftItemsEl && rightItemsEl) {
      leftItemsEl.innerHTML = '';
      rightItemsEl.innerHTML = '';

      for (const item of ITEMS) {
        if (state.boatPassenger === item) continue;
        const container = state.positions[item] === 'left' ? leftItemsEl : rightItemsEl;
        container.appendChild(createItemButton(item, lang, false));
      }
    }

    if (boatZoneEl) {
      boatZoneEl.classList.toggle('rc-boat-zone--left', state.positions.farmer === 'left');
      boatZoneEl.classList.toggle('rc-boat-zone--right', state.positions.farmer === 'right');
      boatZoneEl.dataset.farmerBank = state.positions.farmer;
    }

    if (boatSlotsEl) {
      boatSlotsEl.innerHTML = '';

      const farmerSlot = document.createElement('div');
      farmerSlot.className = 'rc-boat__slot';
      farmerSlot.dataset.role = 'farmer';
      farmerSlot.innerHTML = `${entitySvg('farmer')}<span>${t(lang, 'farmer')}</span>`;
      boatSlotsEl.appendChild(farmerSlot);

      const passengerSlot = document.createElement('div');
      passengerSlot.className = 'rc-boat__slot';
      passengerSlot.dataset.role = 'passenger';
      if (state.boatPassenger !== null) {
        passengerSlot.appendChild(createItemButton(state.boatPassenger, lang, true));
      } else {
        passengerSlot.textContent = t(lang, 'boatEmptySlot');
      }
      boatSlotsEl.appendChild(passengerSlot);
    }

    if (rowBtn) {
      rowBtn.textContent =
        state.positions.farmer === 'left' ? t(lang, 'rowToRight') : t(lang, 'rowToLeft');
      rowBtn.disabled = state.status !== 'playing';
    }

    if (logTitleEl) logTitleEl.textContent = t(lang, 'logHeading');
    if (logListEl) {
      logListEl.innerHTML = '';
      if (state.history.length === 0) {
        const li = document.createElement('li');
        li.textContent = t(lang, 'logEmpty');
        logListEl.appendChild(li);
      } else {
        state.history.forEach((step, idx) => {
          const li = document.createElement('li');
          const dir = step.to === 'right' ? t(lang, 'dirRight') : t(lang, 'dirLeft');
          li.textContent =
            step.passenger === null
              ? t(lang, 'logStepAlone', { num: idx + 1, dir })
              : t(lang, 'logStepItem', { num: idx + 1, item: t(lang, step.passenger), dir });
          logListEl.appendChild(li);
        });
      }
    }
  }

  rowBtn?.addEventListener('click', handleRowAcross);
  undoBtn?.addEventListener('click', handleUndo);
  hintBtn?.addEventListener('click', handleHint);
  restartBtn?.addEventListener('click', restartGame);

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === '1') handleToggleItem('wolf');
    else if (e.key === '2') handleToggleItem('sheep');
    else if (e.key === '3') handleToggleItem('carrot');
    else if (e.key.toLowerCase() === 'c') handleRowAcross();
    else if (e.key.toLowerCase() === 'z') handleUndo();
    else if (e.key.toLowerCase() === 'h') handleHint();
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
