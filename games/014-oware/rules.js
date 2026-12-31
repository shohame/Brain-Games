import { createRng } from '../../shared/js/rng.js';

export const PIT_COUNT = 12;
export const SEEDS_PER_PIT = 4;
export const TOTAL_SEEDS = 48;
export const WIN_THRESHOLD = 25;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function otherPlayer(player) {
  return player === 'S' ? 'N' : 'S';
}

export function ownsPit(player, pit) {
  return player === 'S' ? pit >= 0 && pit < 6 : pit >= 6 && pit < 12;
}

export function getSideSeeds(pits, player) {
  const start = player === 'S' ? 0 : 6;
  let sum = 0;
  for (let i = start; i < start + 6; i += 1) sum += pits[i];
  return sum;
}

function encodePos(pits, currentPlayer) {
  return `${currentPlayer}:${pits.join(',')}`;
}

function simulateSowOnly(pits, pit) {
  const nextPits = pits.slice();
  let hand = nextPits[pit];
  nextPits[pit] = 0;
  let idx = pit;
  while (hand > 0) {
    idx = (idx + 1) % PIT_COUNT;
    if (idx === pit) continue; // Skip starting pit on 12+ seeds
    nextPits[idx] += 1;
    hand -= 1;
  }
  return { nextPits, lastPit: idx };
}

function resolveScoreOutcome(stores) {
  if (stores.S > stores.N) return { status: 'won', winner: 'S' };
  if (stores.N > stores.S) return { status: 'won', winner: 'N' };
  return { status: 'draw', winner: null };
}

export function getLegalPits(state) {
  if (!state || state.status !== 'playing') return [];
  const player = state.currentPlayer;
  const opp = otherPlayer(player);
  const start = player === 'S' ? 0 : 6;
  const nonEmpty = [];
  for (let i = start; i < start + 6; i += 1) {
    if (state.pits[i] > 0) nonEmpty.push(i);
  }
  if (nonEmpty.length === 0) return [];

  // Mandatory feeding rule: if opponent has 0 seeds, must choose a move that sows into opponent's side
  if (getSideSeeds(state.pits, opp) === 0) {
    const feeding = nonEmpty.filter((pit) => {
      const { nextPits } = simulateSowOnly(state.pits, pit);
      return getSideSeeds(nextPits, opp) > 0;
    });
    return feeding;
  }

  return nonEmpty;
}

function finalizeTurnState(state, endReasonOverride = null) {
  // Check immediate majority win (25+ seeds)
  if (state.stores.S >= WIN_THRESHOLD) {
    return { ...state, status: 'won', winner: 'S', endReason: endReasonOverride || 'majority' };
  }
  if (state.stores.N >= WIN_THRESHOLD) {
    return { ...state, status: 'won', winner: 'N', endReason: endReasonOverride || 'majority' };
  }

  // Check repetition cycle (3 occurrences -> split remaining seeds by side)
  const key = encodePos(state.pits, state.currentPlayer);
  if ((state.positionCounts[key] || 0) >= 3) {
    const finalStores = {
      S: state.stores.S + getSideSeeds(state.pits, 'S'),
      N: state.stores.N + getSideSeeds(state.pits, 'N'),
    };
    const outcome = resolveScoreOutcome(finalStores);
    return {
      ...state,
      pits: Array(PIT_COUNT).fill(0),
      stores: finalStores,
      status: outcome.status,
      winner: outcome.winner,
      endReason: 'cycle',
    };
  }

  // Check if next player has zero legal moves (either empty side or cannot feed an empty opponent)
  const legal = getLegalPits({ ...state, status: 'playing' });
  if (legal.length === 0) {
    const finalStores = {
      S: state.stores.S + getSideSeeds(state.pits, 'S'),
      N: state.stores.N + getSideSeeds(state.pits, 'N'),
    };
    const outcome = resolveScoreOutcome(finalStores);
    return {
      ...state,
      pits: Array(PIT_COUNT).fill(0),
      stores: finalStores,
      status: outcome.status,
      winner: outcome.winner,
      endReason: 'unfeedable',
    };
  }

  return state;
}

export function createCustomState(pits, stores = { S: 0, N: 0 }, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'N' ? 'N' : 'S';
  const humanSymbol = options.humanSymbol === 'N' ? 'N' : 'S';
  const pitsCopy = pits.slice();
  const storesCopy = { S: stores.S ?? 0, N: stores.N ?? 0 };
  const key = encodePos(pitsCopy, currentPlayer);

  const base = {
    pits: pitsCopy,
    stores: storesCopy,
    currentPlayer,
    status: 'playing',
    winner: null,
    endReason: null,
    positionCounts: { [key]: 1 },
    lastMove: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
  return finalizeTurnState(base);
}

export function createInitialState(options = {}) {
  return createCustomState(
    Array(PIT_COUNT).fill(SEEDS_PER_PIT),
    { S: 0, N: 0 },
    {
      ...options,
      currentPlayer: options.startingPlayer === 'N' ? 'N' : 'S',
    },
  );
}

export function applyMove(state, pit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Number.isInteger(pit) || pit < 0 || pit >= PIT_COUNT) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  const player = state.currentPlayer;
  if (!ownsPit(player, pit)) {
    return { ok: false, state, reason: 'wrong_side' };
  }
  if (state.pits[pit] <= 0) {
    return { ok: false, state, reason: 'empty_pit' };
  }
  const legal = getLegalPits(state);
  if (!legal.includes(pit)) {
    return { ok: false, state, reason: 'must_feed_opponent' };
  }

  const opp = otherPlayer(player);
  const { nextPits, lastPit } = simulateSowOnly(state.pits, pit);

  // Attempt chain capture backward from lastPit if it landed on opponent's side
  let captured = 0;
  let grandSlamForgiven = false;
  const afterCapturePits = nextPits.slice();

  if (ownsPit(opp, lastPit)) {
    let idx = lastPit;
    while (ownsPit(opp, idx) && (afterCapturePits[idx] === 2 || afterCapturePits[idx] === 3)) {
      captured += afterCapturePits[idx];
      afterCapturePits[idx] = 0;
      idx = (idx + PIT_COUNT - 1) % PIT_COUNT;
    }

    // Grand Slam rule (Abapa): if capture would leave opponent with 0 seeds, play move with 0 capture!
    if (captured > 0 && getSideSeeds(afterCapturePits, opp) === 0) {
      captured = 0;
      grandSlamForgiven = true;
    }
  }

  const finalPits = grandSlamForgiven ? nextPits : afterCapturePits;
  const nextStores = {
    ...state.stores,
    [player]: state.stores[player] + captured,
  };
  const nextPlayer = opp;
  const key = encodePos(finalPits, nextPlayer);
  const nextCounts = {
    ...state.positionCounts,
    [key]: (state.positionCounts[key] || 0) + 1,
  };
  const lastMove = { pit, player, captured, grandSlamForgiven };

  const candidate = {
    ...state,
    pits: finalPits,
    stores: nextStores,
    currentPlayer: nextPlayer,
    positionCounts: nextCounts,
    lastMove,
    moveCount: state.moveCount + 1,
  };

  return {
    ok: true,
    move: lastMove,
    state: finalizeTurnState(candidate),
  };
}

function evaluateHeuristic(state, perspective) {
  const opp = otherPlayer(perspective);
  if (state.status === 'won') {
    return state.winner === perspective ? 10_000 : -10_000;
  }
  if (state.status === 'draw') return 0;

  const storeDiff = (state.stores[perspective] - state.stores[opp]) * 40;
  const ownStart = perspective === 'S' ? 0 : 6;
  const oppStart = opp === 'S' ? 0 : 6;

  let ownSafe = 0;
  let oppVuln = 0;
  for (let i = ownStart; i < ownStart + 6; i += 1) {
    if (state.pits[i] > 0) ownSafe += 4;
    if (state.pits[i] === 1 || state.pits[i] === 2) ownSafe -= 6;
  }
  for (let i = oppStart; i < oppStart + 6; i += 1) {
    if (state.pits[i] === 1 || state.pits[i] === 2) oppVuln += 5;
  }

  return storeDiff + ownSafe + oppVuln;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === perspective ? 10_000 + depth * 10 : -10_000 - depth * 10;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const pits = getLegalPits(state);
  if (pits.length === 0) return evaluateHeuristic(state, perspective);

  const opp = otherPlayer(perspective);
  let best = -Infinity;
  for (const pit of pits) {
    const res = applyMove(state, pit);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -beta, -alpha, opp);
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
  const opp = otherPlayer(state.currentPlayer);
  let bestScore = -Infinity;
  let bestPits = [];

  for (const pit of legal) {
    const res = applyMove(state, pit);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestPits = [pit];
    } else if (score === bestScore) {
      bestPits.push(pit);
    }
  }
  return rng.pick(bestPits);
}
