import { reactive, ref } from 'vue';
import { LEVELS_PER_STAR, MAX_STAR } from '../core/constants.js';
import { getFixedLevel } from '../core/levelsData.js';
import { cloneBoard, generatePuzzleForStar } from '../core/sudokuEngine.js';

export const STORAGE_KEY = 'sudoku_app_v1';

function generateGameId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

let puzzleWorkerInstance = null;
let puzzleJobCounter = 0;
const prefetchedPuzzles = new Map();
const prefetchInFlight = new Map();

function resetPuzzleWorker() {
  if (puzzleWorkerInstance) {
    try {
      puzzleWorkerInstance.terminate();
    } catch {
      // Ignore worker termination errors
    }
    puzzleWorkerInstance = null;
  }
}

function generatePuzzleAsync(star) {
  if (typeof Worker === 'undefined') {
    return Promise.resolve(generatePuzzleForStar(star));
  }
  try {
    if (!puzzleWorkerInstance) {
      puzzleWorkerInstance = new Worker(new URL('../workers/puzzleWorker.js', import.meta.url), {
        type: 'module',
      });
    }
    const worker = puzzleWorkerInstance;
    const id = ++puzzleJobCounter;
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
      };
      const handleMessage = (event) => {
        if (!event.data || event.data.id !== id) return;
        cleanup();
        if (event.data.ok) {
          resolve(event.data.puzzle);
        } else {
          reject(new Error(event.data.error || 'Puzzle generation failed'));
        }
      };
      const handleError = () => {
        cleanup();
        if (puzzleWorkerInstance === worker) {
          resetPuzzleWorker();
        }
        resolve(generatePuzzleForStar(star));
      };
      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage({ id, star });
    });
  } catch {
    resetPuzzleWorker();
    return Promise.resolve(generatePuzzleForStar(star));
  }
}

function prefetchPuzzleForStar(star) {
  if (typeof Worker === 'undefined') return;
  if (prefetchedPuzzles.has(star) || prefetchInFlight.has(star)) return;
  const promise = generatePuzzleAsync(star)
    .then((puzzle) => {
      if (puzzle && !prefetchedPuzzles.has(star)) {
        prefetchedPuzzles.set(star, puzzle);
      }
      return puzzle;
    })
    .catch(() => null)
    .finally(() => {
      prefetchInFlight.delete(star);
    });
  prefetchInFlight.set(star, promise);
}

async function consumeOrGeneratePuzzle(star) {
  if (prefetchedPuzzles.has(star)) {
    const cached = prefetchedPuzzles.get(star);
    prefetchedPuzzles.delete(star);
    return cached;
  }
  if (prefetchInFlight.has(star)) {
    const awaited = await prefetchInFlight.get(star);
    if (prefetchedPuzzles.has(star)) {
      const cached = prefetchedPuzzles.get(star);
      prefetchedPuzzles.delete(star);
      return cached;
    }
    if (awaited) return awaited;
  }
  return generatePuzzleAsync(star);
}

export function createEmptyNotes() {
  return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));
}

export function createDefaultState() {
  const progress = {};
  const randomStats = {};
  for (let s = 1; s <= MAX_STAR; s++) {
    progress[s] = {
      completedLevels: [],
      unlockedLevel: s === 1 ? 1 : 0,
      bestTimes: {},
      randomUnlocked: false,
    };
    randomStats[s] = { completed: 0, bestTime: null };
  }
  return {
    settings: {
      hueRotate: 0,
      theme: 'light',
    },
    progress,
    randomStats,
    activeGame: null,
    updatedAt: 0,
  };
}

function getSafeStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function mergeLoadedState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  if (raw.settings && typeof raw.settings.hueRotate === 'number') {
    const deg = ((raw.settings.hueRotate % 360) + 360) % 360;
    base.settings.hueRotate = deg;
  }
  if (raw.settings && raw.settings.theme === 'dark') {
    base.settings.theme = 'dark';
  }

  if (raw.progress && typeof raw.progress === 'object') {
    for (let s = 1; s <= MAX_STAR; s++) {
      const src = raw.progress[s];
      if (!src || typeof src !== 'object') continue;
      base.progress[s] = {
        completedLevels: Array.isArray(src.completedLevels)
          ? [...new Set(src.completedLevels.filter((n) => n >= 1 && n <= LEVELS_PER_STAR))].sort((a, b) => a - b)
          : [],
        unlockedLevel:
          typeof src.unlockedLevel === 'number'
            ? Math.max(s === 1 ? 1 : 0, Math.min(LEVELS_PER_STAR, src.unlockedLevel))
            : s === 1
              ? 1
              : 0,
        bestTimes: src.bestTimes && typeof src.bestTimes === 'object' ? { ...src.bestTimes } : {},
        randomUnlocked: Boolean(src.randomUnlocked),
      };
    }
  }

  // Upgrade compatibility: auto-unlock next star's level 1 if previous star is already 9/9 completed
  for (let s = 1; s < MAX_STAR; s++) {
    if (
      base.progress[s].completedLevels.length >= LEVELS_PER_STAR &&
      base.progress[s + 1].unlockedLevel < 1
    ) {
      base.progress[s + 1].unlockedLevel = 1;
    }
  }

  if (raw.randomStats && typeof raw.randomStats === 'object') {
    for (let s = 1; s <= MAX_STAR; s++) {
      const src = raw.randomStats[s];
      if (!src || typeof src !== 'object') continue;
      base.randomStats[s] = {
        completed: typeof src.completed === 'number' ? Math.max(0, src.completed) : 0,
        bestTime: typeof src.bestTime === 'number' ? src.bestTime : null,
      };
    }
  }

  if (
    raw.activeGame &&
    typeof raw.activeGame === 'object' &&
    Array.isArray(raw.activeGame.givens) &&
    raw.activeGame.givens.length === 9 &&
    Array.isArray(raw.activeGame.values) &&
    raw.activeGame.values.length === 9
  ) {
    base.activeGame = {
      id: typeof raw.activeGame.id === 'string' && raw.activeGame.id ? raw.activeGame.id : generateGameId(),
      mode: raw.activeGame.mode === 'random' ? 'random' : 'level',
      star: Number(raw.activeGame.star) || 1,
      level: raw.activeGame.mode === 'random' ? null : Number(raw.activeGame.level) || 1,
      givens: cloneBoard(raw.activeGame.givens),
      solution: Array.isArray(raw.activeGame.solution) ? cloneBoard(raw.activeGame.solution) : [],
      values: cloneBoard(raw.activeGame.values),
      notes: Array.isArray(raw.activeGame.notes)
        ? raw.activeGame.notes.map((row) =>
            Array.isArray(row) ? row.map((cell) => (Array.isArray(cell) ? [...cell] : [])) : []
          )
        : createEmptyNotes(),
      elapsedSeconds: Math.max(0, Number(raw.activeGame.elapsedSeconds) || 0),
      updatedAt: Number(raw.activeGame.updatedAt) || Date.now(),
    };
  }

  base.updatedAt = Math.max(
    Number(raw.updatedAt) || 0,
    base.activeGame ? base.activeGame.updatedAt : 0
  );

  return base;
}

export function formatTime(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function computeGameProgress(game) {
  if (!game || !game.givens || !game.values) return 0;
  let toFill = 0;
  let filled = 0;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (game.givens[r][c] === 0) {
        toFill++;
        if (game.values[r][c] !== 0) filled++;
      }
    }
  }
  if (toFill === 0) return 100;
  return Math.round((filled / toFill) * 100);
}

export function createGameStore(customStorage = null) {
  const storage = getSafeStorage(customStorage);

  let initial = createDefaultState();
  if (storage) {
    try {
      const saved = storage.getItem(STORAGE_KEY);
      if (saved) {
        initial = mergeLoadedState(JSON.parse(saved));
      }
    } catch {
      initial = createDefaultState();
    }
  }

  const state = reactive(initial);
  const cloudAppliedCount = ref(0);
  let mutationHandler = null;
  let huePersistTimer = null;
  let randomStartSeq = 0;
  let serverClockOffsetMs = 0;
  let clockCalibrated = false;

  function calibrateServerClock(serverTimeMs) {
    if (!Number.isFinite(serverTimeMs) || serverTimeMs <= 0) return;
    const diff = serverTimeMs - Date.now();
    serverClockOffsetMs = Math.abs(diff) >= 2000 ? diff : 0;
    clockCalibrated = true;
  }

  function getTrustedNowMs() {
    return Date.now() + serverClockOffsetMs;
  }

  function isClockCalibrated() {
    return clockCalibrated;
  }

  function setMutationHandler(fn) {
    mutationHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyMutation(immediate = false) {
    if (mutationHandler) {
      mutationHandler(immediate);
    }
  }

  function persist() {
    if (huePersistTimer !== null) {
      clearTimeout(huePersistTimer);
      huePersistTimer = null;
    }
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  function setHueRotate(deg) {
    const normalized = ((Number(deg) || 0) % 360 + 360) % 360;
    state.settings.hueRotate = normalized;
    state.updatedAt = getTrustedNowMs();
    if (huePersistTimer !== null) {
      clearTimeout(huePersistTimer);
    }
    huePersistTimer = setTimeout(() => {
      huePersistTimer = null;
      persist();
      notifyMutation(false);
    }, 300);
  }

  function setTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    if (state.settings.theme === normalized) return;
    state.settings.theme = normalized;
    state.updatedAt = getTrustedNowMs();
    persist();
    notifyMutation(false);
  }

  function isLevelUnlocked(star, level) {
    const p = state.progress[star];
    if (!p) return false;
    return level <= p.unlockedLevel || p.completedLevels.includes(level);
  }

  function isLevelCompleted(star, level) {
    const p = state.progress[star];
    return Boolean(p && p.completedLevels.includes(level));
  }

  function isRandomUnlocked(star) {
    const p = state.progress[star];
    return Boolean(p && p.randomUnlocked);
  }

  function startFixedLevel(star, level) {
    if (!isLevelUnlocked(star, level)) return null;
    const data = getFixedLevel(star, level);
    if (!data) return null;

    const now = getTrustedNowMs();
    state.activeGame = {
      id: generateGameId(),
      mode: 'level',
      star,
      level,
      givens: cloneBoard(data.givens),
      solution: cloneBoard(data.solution),
      values: cloneBoard(data.givens),
      notes: createEmptyNotes(),
      elapsedSeconds: 0,
      updatedAt: now,
    };
    state.updatedAt = now;
    persist();
    notifyMutation(false);
    return state.activeGame;
  }

  function prefetchRandomPuzzle(star) {
    if (!isRandomUnlocked(star)) return;
    prefetchPuzzleForStar(star);
  }

  async function startRandomLevel(star) {
    if (!isRandomUnlocked(star)) return null;
    const reqSeq = ++randomStartSeq;
    const data = await consumeOrGeneratePuzzle(star);
    if (reqSeq !== randomStartSeq || !data) return null;
    const now = getTrustedNowMs();
    state.activeGame = {
      id: generateGameId(),
      mode: 'random',
      star,
      level: null,
      givens: cloneBoard(data.givens),
      solution: cloneBoard(data.solution),
      values: cloneBoard(data.givens),
      notes: createEmptyNotes(),
      elapsedSeconds: 0,
      updatedAt: now,
    };
    state.updatedAt = now;
    persist();
    notifyMutation(false);
    // Warm up the next random puzzle for this star tier in the background
    prefetchPuzzleForStar(star);
    return state.activeGame;
  }

  function restartActiveGame() {
    if (!state.activeGame) return null;
    const now = getTrustedNowMs();
    state.activeGame.values = cloneBoard(state.activeGame.givens);
    state.activeGame.notes = createEmptyNotes();
    state.activeGame.elapsedSeconds = 0;
    state.activeGame.updatedAt = now;
    state.updatedAt = now;
    persist();
    notifyMutation(false);
    return state.activeGame;
  }

  function updateActiveElapsedSeconds(elapsedSeconds, { persistNow = false } = {}) {
    if (!state.activeGame) return;
    const nextSec = Math.max(0, Math.floor(elapsedSeconds));
    if (state.activeGame.elapsedSeconds === nextSec && !persistNow) return;
    state.activeGame.elapsedSeconds = nextSec;
    if (persistNow) {
      persist();
    }
  }

  function saveActiveGameState(values, notes, elapsedSeconds, { syncCloud = true } = {}) {
    if (!state.activeGame) return;
    state.activeGame.values = cloneBoard(values);
    state.activeGame.notes = notes.map((row) => row.map((cell) => [...cell]));
    state.activeGame.elapsedSeconds = Math.max(0, Math.floor(elapsedSeconds));
    if (syncCloud) {
      const now = getTrustedNowMs();
      state.activeGame.updatedAt = now;
      state.updatedAt = now;
    }
    persist();
    if (syncCloud) {
      notifyMutation(false);
    }
  }

  function completeActiveGame(elapsedSeconds) {
    const game = state.activeGame;
    if (!game) return { isNewBest: false, unlockedRandom: false, unlockedNextStar: null };

    const finalTime = Math.max(0, Math.floor(elapsedSeconds));
    let isNewBest = false;
    let unlockedRandom = false;
    let unlockedNextStar = null;

    if (game.mode === 'level') {
      const p = state.progress[game.star];
      if (!p.completedLevels.includes(game.level)) {
        p.completedLevels.push(game.level);
        p.completedLevels.sort((a, b) => a - b);
      }

      const prevBest = p.bestTimes[game.level];
      if (prevBest === undefined || finalTime < prevBest) {
        p.bestTimes[game.level] = finalTime;
        isNewBest = true;
      }

      if (game.level < LEVELS_PER_STAR && p.unlockedLevel < game.level + 1) {
        p.unlockedLevel = game.level + 1;
      }

      if (p.completedLevels.length >= LEVELS_PER_STAR) {
        if (!p.randomUnlocked) {
          p.randomUnlocked = true;
          unlockedRandom = true;
        }
        if (game.star < MAX_STAR && state.progress[game.star + 1].unlockedLevel < 1) {
          state.progress[game.star + 1].unlockedLevel = 1;
          unlockedNextStar = game.star + 1;
        }
      }
    } else {
      const rs = state.randomStats[game.star];
      rs.completed += 1;
      if (rs.bestTime === null || finalTime < rs.bestTime) {
        rs.bestTime = finalTime;
        isNewBest = true;
      }
    }

    state.activeGame = null;
    state.updatedAt = getTrustedNowMs();
    persist();
    notifyMutation(true);
    return { isNewBest, unlockedRandom, unlockedNextStar };
  }

  function getNextRecommendedLevel() {
    for (let s = 1; s <= MAX_STAR; s++) {
      const p = state.progress[s];
      if (p.unlockedLevel > 0) {
        for (let l = 1; l <= p.unlockedLevel; l++) {
          if (!p.completedLevels.includes(l)) {
            return { star: s, level: l };
          }
        }
      }
    }
    // If all fixed levels are completed, recommend max-star level 9
    return { star: MAX_STAR, level: LEVELS_PER_STAR };
  }

  function getDefaultSelectedStar() {
    if (state.activeGame) return state.activeGame.star;
    return getNextRecommendedLevel().star;
  }

  function getLocalUpdatedAt() {
    return Math.max(
      Number(state.updatedAt) || 0,
      Number(state.activeGame?.updatedAt) || 0
    );
  }

  function hasAnyLocalData() {
    if (state.activeGame) return true;
    if (state.updatedAt > 0) return true;
    for (let s = 1; s <= MAX_STAR; s++) {
      if (state.progress[s].completedLevels.length > 0) return true;
      if (state.randomStats[s].completed > 0) return true;
    }
    return false;
  }

  function exportCloudPayload() {
    const g = state.activeGame;
    const updatedAt = getLocalUpdatedAt() || getTrustedNowMs();
    return {
      puzzle: {
        version: 1,
        updatedAt,
        settings: JSON.parse(JSON.stringify(state.settings)),
        progress: JSON.parse(JSON.stringify(state.progress)),
        randomStats: JSON.parse(JSON.stringify(state.randomStats)),
        activeGame: state.activeGame ? JSON.parse(JSON.stringify(state.activeGame)) : null,
      },
      difficulty: g ? `${g.star}星` : 'progress',
      elapsed_seconds: g ? Math.max(0, Math.floor(g.elapsedSeconds || 0)) : 0,
      updatedAt,
    };
  }

  function acknowledgeCloudSync(serverSavedMs, sentUpdatedAt) {
    if (!Number.isFinite(serverSavedMs) || serverSavedMs <= 0) return;
    if (getLocalUpdatedAt() > sentUpdatedAt) return;
    state.updatedAt = serverSavedMs;
    if (state.activeGame) {
      state.activeGame.updatedAt = serverSavedMs;
    }
    persist();
  }

  function applyCloudState(rawSnapshot, cloudUpdatedAt = 0) {
    const merged = mergeLoadedState(rawSnapshot);
    const authoritativeUpdatedAt =
      Number(cloudUpdatedAt) > 0 ? Number(cloudUpdatedAt) : merged.updatedAt || 0;
    state.settings = merged.settings;
    state.progress = merged.progress;
    state.randomStats = merged.randomStats;
    state.activeGame = merged.activeGame;
    if (state.activeGame && authoritativeUpdatedAt > 0) {
      state.activeGame.updatedAt = authoritativeUpdatedAt;
    }
    state.updatedAt = authoritativeUpdatedAt;
    cloudAppliedCount.value += 1;
    persist();
  }

  return {
    state,
    cloudAppliedCount,
    persist,
    setMutationHandler,
    setHueRotate,
    setTheme,
    isLevelUnlocked,
    isLevelCompleted,
    isRandomUnlocked,
    startFixedLevel,
    prefetchRandomPuzzle,
    startRandomLevel,
    restartActiveGame,
    updateActiveElapsedSeconds,
    saveActiveGameState,
    completeActiveGame,
    getNextRecommendedLevel,
    getDefaultSelectedStar,
    getLocalUpdatedAt,
    hasAnyLocalData,
    calibrateServerClock,
    getTrustedNowMs,
    isClockCalibrated,
    acknowledgeCloudSync,
    exportCloudPayload,
    applyCloudState,
  };
}

export const gameStore = createGameStore();
