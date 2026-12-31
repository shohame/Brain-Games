export const ITEMS = Object.freeze(['wolf', 'sheep', 'carrot']);
export const BANKS = Object.freeze(['left', 'right']);
export const OPTIMAL_TRIPS = 7;

export function oppositeBank(bank) {
  return bank === 'left' ? 'right' : 'left';
}

export function createInitialState() {
  return {
    positions: {
      farmer: 'left',
      wolf: 'left',
      sheep: 'left',
      carrot: 'left',
    },
    boatPassenger: null,
    moveCount: 0,
    optimalTrips: OPTIMAL_TRIPS,
    status: 'playing',
    history: [],
  };
}

export function checkBankHazard(positions) {
  if (!positions || typeof positions !== 'object') {
    return { safe: false, hazard: 'invalid_positions', bank: null };
  }
  const { farmer, wolf, sheep, carrot } = positions;
  if (
    !BANKS.includes(farmer) ||
    !BANKS.includes(wolf) ||
    !BANKS.includes(sheep) ||
    !BANKS.includes(carrot)
  ) {
    return { safe: false, hazard: 'invalid_positions', bank: null };
  }

  if (wolf === sheep && farmer !== wolf) {
    return { safe: false, hazard: 'wolf_eats_sheep', bank: wolf };
  }
  if (sheep === carrot && farmer !== sheep) {
    return { safe: false, hazard: 'sheep_eats_carrot', bank: sheep };
  }
  return { safe: true, hazard: null, bank: null };
}

export function isValidState(state) {
  if (!state || typeof state !== 'object' || !state.positions) return false;
  const hazardCheck = checkBankHazard(state.positions);
  if (!hazardCheck.safe) return false;
  if (state.boatPassenger !== null) {
    if (!ITEMS.includes(state.boatPassenger)) return false;
    if (state.positions[state.boatPassenger] !== state.positions.farmer) return false;
  }
  return true;
}

export function isSolved(state) {
  if (!isValidState(state)) return false;
  const { farmer, wolf, sheep, carrot } = state.positions;
  return farmer === 'right' && wolf === 'right' && sheep === 'right' && carrot === 'right';
}

export function selectPassenger(state, item) {
  if (!isValidState(state) || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (item === null) {
    return {
      ok: true,
      state: { ...state, boatPassenger: null },
    };
  }
  if (!ITEMS.includes(item)) {
    return { ok: false, state, reason: 'invalid_item' };
  }
  if (state.positions[item] !== state.positions.farmer) {
    return { ok: false, state, reason: 'wrong_bank' };
  }
  const nextPassenger = state.boatPassenger === item ? null : item;
  return {
    ok: true,
    state: {
      ...state,
      boatPassenger: nextPassenger,
    },
  };
}

export function applyTrip(state, passenger = state?.boatPassenger ?? null) {
  if (!isValidState(state)) {
    return { ok: false, state, reason: 'invalid_state' };
  }
  if (state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (passenger !== null) {
    if (!ITEMS.includes(passenger)) {
      return { ok: false, state, reason: 'invalid_item' };
    }
    if (state.positions[passenger] !== state.positions.farmer) {
      return { ok: false, state, reason: 'wrong_bank' };
    }
  }

  const from = state.positions.farmer;
  const to = oppositeBank(from);
  const nextPositions = {
    ...state.positions,
    farmer: to,
  };
  if (passenger !== null) {
    nextPositions[passenger] = to;
  }

  const hazardCheck = checkBankHazard(nextPositions);
  if (!hazardCheck.safe) {
    return {
      ok: false,
      state,
      reason: hazardCheck.hazard,
      hazardBank: hazardCheck.bank,
    };
  }

  const trip = { passenger, from, to };
  const candidate = {
    ...state,
    positions: nextPositions,
    boatPassenger: null,
    moveCount: state.moveCount + 1,
    history: [...state.history, trip],
  };

  const solved = isSolved(candidate);
  return {
    ok: true,
    state: {
      ...candidate,
      status: solved ? 'won' : 'playing',
    },
    trip,
  };
}

export function getLegalTrips(state) {
  if (!isValidState(state) || state.status !== 'playing') return [];
  const options = [null, ...ITEMS];
  const trips = [];
  for (const passenger of options) {
    const res = applyTrip(state, passenger);
    if (res.ok) {
      trips.push(res.trip);
    }
  }
  return trips;
}

export function undoTrip(state) {
  if (!state || !Array.isArray(state.history) || state.history.length === 0) {
    return { ok: false, state, reason: 'no_history' };
  }
  const last = state.history[state.history.length - 1];
  const prevPositions = {
    ...state.positions,
    farmer: last.from,
  };
  if (last.passenger !== null) {
    prevPositions[last.passenger] = last.from;
  }
  if (!checkBankHazard(prevPositions).safe) {
    return { ok: false, state, reason: 'corrupt_history' };
  }
  return {
    ok: true,
    state: {
      ...state,
      positions: prevPositions,
      boatPassenger: null,
      moveCount: Math.max(0, state.moveCount - 1),
      status: 'playing',
      history: state.history.slice(0, -1),
    },
  };
}

function encodePositions(pos) {
  return `${pos.farmer[0]}${pos.wolf[0]}${pos.sheep[0]}${pos.carrot[0]}`;
}

/**
 * Breadth-first search returning the shortest safe crossing sequence from `state` to the goal.
 */
export function solveShortestPath(startState = createInitialState()) {
  if (!isValidState(startState)) return null;
  if (isSolved(startState)) return [];

  const cleanStart = {
    ...startState,
    boatPassenger: null,
    status: 'playing',
  };

  const queue = [{ state: cleanStart, path: [] }];
  const visited = new Set([encodePositions(cleanStart.positions)]);

  while (queue.length > 0) {
    const { state, path } = queue.shift();
    for (const passenger of [null, ...ITEMS]) {
      const res = applyTrip(state, passenger);
      if (!res.ok) continue;
      const key = encodePositions(res.state.positions);
      if (visited.has(key)) continue;
      visited.add(key);
      const nextPath = [...path, res.trip];
      if (isSolved(res.state)) {
        return nextPath;
      }
      queue.push({ state: res.state, path: nextPath });
    }
  }
  return null;
}
