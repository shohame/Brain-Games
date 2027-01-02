import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  LEVEL_DEFS,
  countCratesOnGoals,
  getDeadlockedCrates,
  createInitialState,
  movePlayer,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '043';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);
const TOTAL_LEVELS =
  LEVEL_DEFS.easy.length + LEVEL_DEFS.medium.length + LEVEL_DEFS.hard.length;

const CRATE_SVG = (onGoal) => `<svg class="skn-svg" viewBox="0 0 32 32" aria-hidden="true">
  <rect x="3" y="3" width="26" height="26" rx="4" fill="${onGoal ? '#16a34a' : '#d97706'}" stroke="${onGoal ? '#14532d' : '#78350f'}" stroke-width="2.2" />
  <line x1="6" y1="6" x2="26" y2="26" stroke="${onGoal ? '#bbf7d0' : '#fde68a'}" stroke-width="2.2" />
  <line x1="26" y1="6" x2="6" y2="26" stroke="${onGoal ? '#bbf7d0' : '#fde68a'}" stroke-width="2.2" />
</svg>`;

const KEEPER_SVG = `<svg class="skn-svg" viewBox="0 0 32 32" aria-hidden="true">
  <circle cx="16" cy="16" r="11" fill="#2563eb" stroke="#1e3a8a" stroke-width="2" />
  <circle cx="12.5" cy="13.5" r="2" fill="#ffffff" />
  <circle cx="19.5" cy="13.5" r="2" fill="#ffffff" />
  <path d="M11 20 Q16 24 21 20" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" />
</svg>`;

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    Number.isInteger(val.levelIndex) &&
    Array.isArray(val.cleared)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      difficulty: 'easy',
      levelIndex: 0,
      cleared: [],
    },
    isValidPersisted,
  );
}

export function initSokoban() {
  const saved = loadSavedData();
  const clearedSet = new Set(saved.cleared);
  let state = createInitialState({
    difficulty: saved.difficulty,
    levelIndex: saved.levelIndex,
  });

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const levelLabelEl = document.getElementById('level-label');
  const levelSelectEl = document.getElementById('level-select');
  const nextLevelBtn = document.getElementById('next-level-btn');
  const restartBtn = document.getElementById('restart-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const movesLabelEl = document.getElementById('moves-label');
  const movesValEl = document.getElementById('moves-val');
  const pushesLabelEl = document.getElementById('pushes-label');
  const pushesValEl = document.getElementById('pushes-val');
  const goalsBadgeEl = document.getElementById('goals-badge');
  const clearedBadgeEl = document.getElementById('cleared-badge');
  const boardEl = document.getElementById('skn-board');
  const dpadEl = document.getElementById('skn-dpad');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      difficulty: state.difficulty,
      levelIndex: state.levelIndex,
      cleared: [...clearedSet],
    });
  }

  function maybeRecordWin(prevStatus, nextState) {
    if (prevStatus !== 'won' && nextState.status === 'won') {
      clearedSet.add(nextState.levelId);
      persist();
    }
  }

  function handleMove(dir) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const res = movePlayer(state, dir);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function loadLevel(difficulty, levelIndex) {
    state = createInitialState({ difficulty, levelIndex });
    persist();
    render();
  }

  function advanceNextLevel() {
    const list = LEVEL_DEFS[state.difficulty];
    if (state.levelIndex + 1 < list.length) {
      loadLevel(state.difficulty, state.levelIndex + 1);
    } else {
      const nextDiffIdx = (VALID_DIFFICULTIES.indexOf(state.difficulty) + 1) % VALID_DIFFICULTIES.length;
      loadLevel(VALID_DIFFICULTIES[nextDiffIdx], 0);
    }
  }

  function renderBoard(lang, deadlocked) {
    if (!boardEl) return;
    boardEl.style.setProperty('--skn-cols', String(state.cols));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
    boardEl.innerHTML = '';

    const crateSet = new Set(state.crates.map(([r, c]) => `${r},${c}`));
    const [pr, pc] = state.player;

    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        const key = `${r},${c}`;
        const isWall = state.walls[r][c];
        const isGoal = state.goals[r][c];
        const hasCrate = crateSet.has(key);
        const isPlayer = r === pr && c === pc;
        const dr = r - pr;
        const dc = c - pc;
        const isAdj = !isWall && Math.abs(dr) + Math.abs(dc) === 1;

        const el = document.createElement(isAdj ? 'button' : 'div');
        if (isAdj) el.type = 'button';
        el.className = 'skn-cell';
        el.dataset.row = String(r);
        el.dataset.col = String(c);
        if (isWall) el.classList.add('skn-cell--wall');
        if (isGoal) el.classList.add('skn-cell--goal');
        if (isAdj) el.classList.add('skn-cell--adj');
        if (deadlocked.has(key)) el.classList.add('skn-cell--dead');

        let html = '';
        if (isGoal) html += '<span class="skn-goal-dot" aria-hidden="true"></span>';
        if (hasCrate) {
          el.dataset.crate = 'true';
          html += CRATE_SVG(isGoal);
        } else if (isPlayer) {
          el.dataset.player = 'true';
          html += KEEPER_SVG;
        }
        el.innerHTML = html;

        if (isAdj) {
          const dir = dr === -1 ? 'U' : dr === 1 ? 'D' : dc === -1 ? 'L' : 'R';
          el.setAttribute(
            'aria-label',
            t(lang, dir === 'U' ? 'dirUp' : dir === 'D' ? 'dirDown' : dir === 'L' ? 'dirLeft' : 'dirRight'),
          );
          el.addEventListener('click', () => handleMove(dir));
        }

        boardEl.appendChild(el);
      }
    }
  }

  function render() {
    const { lang } = settingsStore.getState();
    const onGoals = countCratesOnGoals(state.goals, state.crates);
    const deadlocked = getDeadlockedCrates(state.walls, state.goals, state.crates);

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `difficulties.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }
    if (levelLabelEl) levelLabelEl.textContent = t(lang, 'levelLabel');
    if (levelSelectEl) {
      const list = LEVEL_DEFS[state.difficulty];
      levelSelectEl.innerHTML = list
        .map(
          (lvl, idx) =>
            `<option value="${idx}">${t(lang, 'levelOption', { num: idx + 1 })}${clearedSet.has(lvl.id) ? ' ✓' : ''}</option>`,
        )
        .join('');
      levelSelectEl.value = String(state.levelIndex);
    }

    if (nextLevelBtn) nextLevelBtn.textContent = t(lang, 'nextLevel');
    if (restartBtn) restartBtn.textContent = t(lang, 'restart');
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won' || deadlocked.size > 0;
    }

    if (movesLabelEl) movesLabelEl.textContent = t(lang, 'movesLabel');
    if (movesValEl) movesValEl.textContent = String(state.moves);
    if (pushesLabelEl) pushesLabelEl.textContent = t(lang, 'pushesLabel');
    if (pushesValEl) pushesValEl.textContent = String(state.pushes);
    if (goalsBadgeEl) {
      goalsBadgeEl.textContent = t(lang, 'goalsBadge', { on: onGoals, total: state.crates.length });
      goalsBadgeEl.className = `skn-pill ${onGoals === state.crates.length ? 'skn-pill--ok' : ''}`;
    }
    if (clearedBadgeEl) {
      clearedBadgeEl.textContent = t(lang, 'clearedBadge', { done: clearedSet.size, all: TOTAL_LEVELS });
    }

    if (dpadEl) {
      dpadEl.setAttribute('aria-label', t(lang, 'dpadAria'));
      dpadEl.querySelector('[data-dir="U"]')?.setAttribute('aria-label', t(lang, 'dirUp'));
      dpadEl.querySelector('[data-dir="D"]')?.setAttribute('aria-label', t(lang, 'dirDown'));
      dpadEl.querySelector('[data-dir="L"]')?.setAttribute('aria-label', t(lang, 'dirLeft'));
      dpadEl.querySelector('[data-dir="R"]')?.setAttribute('aria-label', t(lang, 'dirRight'));
    }

    if (statusEl) {
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        statusEl.textContent = t(lang, 'statusWon', { moves: state.moves, pushes: state.pushes });
        statusEl.classList.add('game-status--win');
      } else if (deadlocked.size > 0) {
        statusEl.textContent = t(lang, 'statusDeadlock');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    renderBoard(lang, deadlocked);
  }

  difficultySelectEl?.addEventListener('change', (e) => loadLevel(e.target.value, 0));
  levelSelectEl?.addEventListener('change', (e) => loadLevel(state.difficulty, Number(e.target.value)));
  nextLevelBtn?.addEventListener('click', () => advanceNextLevel());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  undoBtn?.addEventListener('click', () => {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      render();
    }
  });
  hintBtn?.addEventListener('click', () => {
    const prevStatus = state.status;
    const res = applyHint(state);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  });

  dpadEl?.querySelectorAll('[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => handleMove(btn.dataset.dir));
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const map = {
      ArrowUp: 'U',
      w: 'U',
      W: 'U',
      ArrowDown: 'D',
      s: 'D',
      S: 'D',
      ArrowLeft: 'L',
      a: 'L',
      A: 'L',
      ArrowRight: 'R',
      d: 'R',
      D: 'R',
    };
    if (map[e.key]) {
      e.preventDefault();
      handleMove(map[e.key]);
    } else if (e.key === 'z' || e.key === 'Z') {
      const res = undoMove(state);
      if (res.ok) {
        state = res.state;
        render();
      }
    } else if (e.key === 'r' || e.key === 'R') {
      state = restartCurrentPuzzle(state);
      render();
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
