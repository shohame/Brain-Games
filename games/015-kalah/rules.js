import { createRng } from '../../shared/js/rng.js';

export const HOUSE_COUNT = 14;
export const SOUTH_STORE = 6;
export const NORTH_STORE = 13;
export const VALID_SEEDS_PER_PIT = Object.freeze([4, 6]);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function otherPlayer(player) {
  return player === 'S' ? 'N' : 'S';
}

export function ownStore(player) {
  return player === 'S' ? SOUTH_STORE : NORTH_STORE;
}

export function oppStore(player) {
  return player === 'S' ? NORTH_STORE : SOUTH_STORE;
}

export function ownsPit(player, pit) {
  return player === 'S' ? pit >= 0 && pit <= 5 : pit >= 7 && pit <= 12;
}

export function oppositePit(pit) {
  if ((pit >= 0 && pit <= 5) || (pit >= 7 && pit <= 12)) {
    return 12 - pit;
  }
  return -1;
}

export function getSideSeeds(houses, player) {
  const start = player === 'S' ? 0 : 7;
  let sum = 0;
  for (let i = start; i < start + 6; i += 1) sum += houses[i];
  return sum;
}

export function getLegalPits(state) {
  if (!state || state.status !== 'playing') return [];
  const start = state.currentPlayer === 'S' ? 0 : 7;
  const legal = [];
  for (let i = start; i < start + 6; i += 1) {
    if (state.houses[i] > 0) legal.push(i);
  }
  return legal;
}

function finalizeSweepIfNeeded(state) {
  const southRem = getSideSeeds(state.houses, 'S');
  const northRem = getSideSeeds(state.houses, 'N');
  if (southRem > 0 && northRem > 0) return state;

  const finalHouses = state.houses.slice();
  finalHouses[SOUTH_STORE] += southRem;
  finalHouses[NORTH_STORE] += northRem;
  for (let i = 0; i < 6; i += 1) finalHouses[i] = 0;
  for (let i = 7; i < 13; i += 1) finalHouses[i] = 0;

  let status = 'draw';
  let winner = null;
  if (finalHouses[SOUTH_STORE] > finalHouses[NORTH_STORE]) {
    status = 'won';
    winner = 'S';
  } else if (finalHouses[NORTH_STORE] > finalHouses[SOUTH_STORE]) {
    status = 'won';
    winner = 'N';
  }

  return {
    ...state,
    houses: finalHouses,
    status,
    winner,
  };
}

export function createCustomState(houses, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const seedsPerPit = VALID_SEEDS_PER_PIT.includes(options.seedsPerPit) ? options.seedsPerPit : 4;
  const currentPlayer = options.currentPlayer === 'N' ? 'N' : 'S';
  const humanSymbol = options.humanSymbol === 'N' ? 'N' : 'S';

  const base = {
    houses: houses.slice(),
    seedsPerPit,
    currentPlayer,
    status: 'playing',
    winner: null,
    lastMove: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
  return finalizeSweepIfNeeded(base);
}

export function createInitialState(options = {}) {
  const seedsPerPit = VALID_SEEDS_PER_PIT.includes(options.seedsPerPit) ? options.seedsPerPit : 4;
  const houses = Array(HOUSE_COUNT).fill(seedsPerPit);
  houses[SOUTH_STORE] = 0;
  houses[NORTH_STORE] = 0;
  return createCustomState(houses, {
    ...options,
    seedsPerPit,
    currentPlayer: options.startingPlayer === 'N' ? 'N' : 'S',
  });
}

export function applyMove(state, pit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Number.isInteger(pit) || pit < 0 || pit >= HOUSE_COUNT) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (pit === SOUTH_STORE || pit === NORTH_STORE) {
    return { ok: false, state, reason: 'store_not_playable' };
  }
  const player = state.currentPlayer;
  if (!ownsPit(player, pit)) {
    return { ok: false, state, reason: 'wrong_side' };
  }
  if (state.houses[pit] <= 0) {
    return { ok: false, state, reason: 'empty_pit' };
  }

  const nextHouses = state.houses.slice();
  const myStore = ownStore(player);
  const skipStore = oppStore(player);
  let hand = nextHouses[pit];
  nextHouses[pit] = 0;
  let idx = pit;

  while (hand > 0) {
    idx = (idx + 1) % HOUSE_COUNT;
    if (idx === skipStore) continue;
    nextHouses[idx] += 1;
    hand -= 1;
  }

  let captured = 0;
  const extraTurn = idx === myStore;

  if (!extraTurn && ownsPit(player, idx) && nextHouses[idx] === 1) {
    const opp = oppositePit(idx);
    if (nextHouses[opp] > 0) {
      captured = nextHouses[opp] + 1;
      nextHouses[myStore] += captured;
      nextHouses[opp] = 0;
      nextHouses[idx] = 0;
    }
  }

  const nextPlayer = extraTurn ? player : otherPlayer(player);
  const lastMove = {
    pit,
    player,
    extraTurn,
    captured,
    landedAt: idx,
  };

  const candidate = {
    ...state,
    houses: nextHouses,
    currentPlayer: nextPlayer,
    lastMove,
    moveCount: state.moveCount + 1,
  };

  return {
    ok: true,
    move: lastMove,
    state: finalizeSweepIfNeeded(candidate),
  };
}

function evaluateHeuristic(state, perspective) {
  const myStore = ownStore(perspective);
  const theirStore = oppStore(perspective);
  if (state.status === 'won') {
    return state.winner === perspective ? 10_000 : -10_000;
  }
  if (state.status === 'draw') return 0;

  const opp = otherPlayer(perspective);
  const storeDiff = (state.houses[myStore] - state.houses[theirStore]) * 24;
  const sideDiff = (getSideSeeds(state.houses, perspective) - getSideSeeds(state.houses, opp)) * 3;
  const tempo = state.currentPlayer === perspective ? 6 : -6;
  return storeDiff + sideDiff + tempo;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    const diff = state.houses[ownStore(perspective)] - state.houses[oppStore(perspective)];
    return (state.winner === perspective ? 10_000 : -10_000) + diff * 10 + (state.winner === perspective ? depth * 5 : -depth * 5);
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const pits = getLegalPits(state);
  if (pits.length === 0) return evaluateHeuristic(state, perspective);

  // Order pits closer to own store first (extra-turn moves often live near the right end)
  const ordered = pits.slice().reverse();
  const opp = otherPlayer(perspective);
  let best = -Infinity;

  for (const pit of ordered) {
    const res = applyMove(state, pit);
    if (!res.ok) continue;
    const sameTurn = res.state.status === 'playing' && res.state.currentPlayer === perspective;
    const score = sameTurn
      ? negamax(res.state, depth - 1, alpha, beta, perspective)
      : -negamax(res.state, depth - 1, -beta, -alpha, opp);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalPits(state);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  if (state.difficulty === 'easy') {
    return rng.pick(legal);
  }

  const depth = state.difficulty === 'hard' ? 6 : 3;
  const perspective = state.currentPlayer;
  const opp = otherPlayer(perspective);
  let bestScore = -Infinity;
  let bestPits = [];

  for (const pit of legal) {
    const res = applyMove(state, pit);
    if (!res.ok) continue;
    const sameTurn = res.state.status === 'playing' && res.state.currentPlayer === perspective;
    const score = sameTurn
      ? negamax(res.state, depth - 1, -Infinity, Infinity, perspective)
      : -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestPits = [pit];
    } else if (score === bestScore) {
      bestPits.push(pit);
    }
  }
  return rng.pick(bestPits);
}
