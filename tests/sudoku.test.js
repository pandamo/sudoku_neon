import { describe, expect, it, vi } from 'vitest';
import { FIXED_LEVELS, getFixedLevel } from '../src/core/levelsData.js';
import {
  computeAllCandidates,
  countSolutions,
  generatePuzzleForStar,
  getValidCandidates,
  isBoardSolved,
} from '../src/core/sudokuEngine.js';
import { createGameStore, computeGameProgress, STORAGE_KEY } from '../src/store/gameStore.js';
import { createAuthStore, TOKEN_STORAGE_KEY } from '../src/store/authStore.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

describe('Fixed 45 levels verification', () => {
  it('contains 5 stars x 9 levels, each with a strict unique solution', () => {
    const avgCluesByStar = {};

    for (let star = 1; star <= 5; star++) {
      const list = FIXED_LEVELS[star];
      expect(list).toHaveLength(9);
      let totalClues = 0;

      for (let level = 1; level <= 9; level++) {
        const item = getFixedLevel(star, level);
        expect(item).not.toBeNull();
        expect(item.givens).toHaveLength(9);
        expect(item.solution).toHaveLength(9);
        expect(isBoardSolved(item.solution)).toBe(true);

        let clues = 0;
        for (let r = 0; r < 9; r++) {
          for (let c = 0; c < 9; c++) {
            const g = item.givens[r][c];
            if (g !== 0) {
              clues++;
              expect(g).toBe(item.solution[r][c]);
            }
          }
        }
        totalClues += clues;
        expect(countSolutions(item.givens, 2)).toBe(1);
      }

      avgCluesByStar[star] = totalClues / 9;
    }

    // Difficulty strictly increases (fewer clues) from 1-star to 5-star
    expect(avgCluesByStar[1]).toBeGreaterThan(avgCluesByStar[2]);
    expect(avgCluesByStar[2]).toBeGreaterThan(avgCluesByStar[3]);
    expect(avgCluesByStar[3]).toBeGreaterThan(avgCluesByStar[4]);
    expect(avgCluesByStar[4]).toBeGreaterThan(avgCluesByStar[5]);
  });
});

describe('Sudoku engine helpers and random generator', () => {
  it('generates valid unique-solution random puzzles for stars 1..5', () => {
    for (let star = 1; star <= 5; star++) {
      const generated = generatePuzzleForStar(star);
      expect(generated.star).toBe(star);
      expect(isBoardSolved(generated.solution)).toBe(true);
      expect(countSolutions(generated.givens, 2)).toBe(1);
    }
  });

  it('computes valid candidates accurately for unconfirmed cells', () => {
    const level1 = getFixedLevel(1, 1);
    const allCands = computeAllCandidates(level1.givens);

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (level1.givens[r][c] !== 0) {
          expect(allCands[r][c]).toEqual([]);
        } else {
          const validSet = getValidCandidates(level1.givens, r, c);
          expect(allCands[r][c]).toEqual(Array.from(validSet));
          // True solution digit must always be a valid candidate on an uncorrupted board
          expect(validSet.has(level1.solution[r][c])).toBe(true);
        }
      }
    }
  });
});

describe('Game store progression & localStorage persistence', () => {
  it('enforces sequential level unlocking and unlocks random + next star after 9 levels', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);

    expect(store.isLevelUnlocked(1, 1)).toBe(true);
    expect(store.isLevelUnlocked(1, 2)).toBe(false);
    expect(store.isLevelUnlocked(2, 1)).toBe(false);
    expect(store.isRandomUnlocked(1)).toBe(false);

    // Cannot start locked level or locked random level
    expect(store.startFixedLevel(1, 2)).toBeNull();
    expect(await store.startRandomLevel(1)).toBeNull();

    // Complete levels 1..8 of star 1
    for (let lvl = 1; lvl <= 8; lvl++) {
      const started = store.startFixedLevel(1, lvl);
      expect(started).not.toBeNull();
      const res = store.completeActiveGame(100 + lvl);
      expect(res.isNewBest).toBe(true);
      expect(store.isLevelCompleted(1, lvl)).toBe(true);
      expect(store.isLevelUnlocked(1, lvl + 1)).toBe(true);
      expect(store.isRandomUnlocked(1)).toBe(false);
      expect(store.isLevelUnlocked(2, 1)).toBe(false);
    }

    // Complete level 9 of star 1 -> unlocks star 1 random and star 2 level 1
    store.startFixedLevel(1, 9);
    const res9 = store.completeActiveGame(180);
    expect(res9.unlockedRandom).toBe(true);
    expect(res9.unlockedNextStar).toBe(2);
    expect(store.isRandomUnlocked(1)).toBe(true);
    expect(store.isLevelUnlocked(2, 1)).toBe(true);

    // Now star 1 random game can be started and completed
    const randomGame = await store.startRandomLevel(1);
    expect(randomGame).not.toBeNull();
    expect(randomGame.mode).toBe('random');
    store.completeActiveGame(210);
    expect(store.state.randomStats[1].completed).toBe(1);
    expect(store.state.randomStats[1].bestTime).toBe(210);

    // Reload from localStorage
    const reloaded = createGameStore(storage);
    expect(reloaded.isRandomUnlocked(1)).toBe(true);
    expect(reloaded.isLevelUnlocked(2, 1)).toBe(true);
    expect(reloaded.state.progress[1].bestTimes[1]).toBe(101);
  });

  it('persists hueRotate setting and activeGame state across reloads', () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);

    store.setHueRotate(195);
    const active = store.startFixedLevel(1, 1);
    const nextValues = active.values.map((r) => r.slice());
    // Fill first empty cell with solution value
    let target = null;
    for (let r = 0; r < 9 && !target; r++) {
      for (let c = 0; c < 9 && !target; c++) {
        if (active.givens[r][c] === 0) target = [r, c];
      }
    }
    nextValues[target[0]][target[1]] = active.solution[target[0]][target[1]];
    const nextNotes = active.notes.map((row) => row.map((cell) => [...cell]));
    store.saveActiveGameState(nextValues, nextNotes, 42);

    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();

    const reloaded = createGameStore(storage);
    expect(reloaded.state.settings.hueRotate).toBe(195);
    expect(reloaded.state.activeGame).not.toBeNull();
    expect(reloaded.state.activeGame.elapsedSeconds).toBe(42);
    expect(reloaded.state.activeGame.values[target[0]][target[1]]).toBe(
      active.solution[target[0]][target[1]]
    );
    expect(computeGameProgress(reloaded.state.activeGame)).toBeGreaterThan(0);
  });

  it('persists dark/light theme setting and defaults legacy saves to light', () => {
    const storage = createMemoryStorage();
    // Simulate legacy saved state without settings.theme
    storage.setItem(STORAGE_KEY, JSON.stringify({ settings: { hueRotate: 90 } }));
    const store = createGameStore(storage);
    expect(store.state.settings.hueRotate).toBe(90);
    expect(store.state.settings.theme).toBe('light');

    store.setTheme('dark');
    expect(store.state.settings.theme).toBe('dark');

    const reloaded = createGameStore(storage);
    expect(reloaded.state.settings.theme).toBe('dark');
    expect(reloaded.exportCloudPayload().puzzle.settings.theme).toBe('dark');

    reloaded.setTheme('light');
    expect(createGameStore(storage).state.settings.theme).toBe('light');
  });
});

describe('Auth & cloud save synchronization', () => {
  it('uploads guest sudoku_app_v1 progress on first login when cloud has no saves', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);

    storage.setItem(TOKEN_STORAGE_KEY, 'tok_123');
    const postedBodies = [];
    const mockFetch = async (url, init = {}) => {
      if (url.endsWith('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 1, name: 'Alice', avatar_url: 'https://example.com/a.png', provider: 'google' }),
        };
      }
      if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.endsWith('/api/saves') && init.method === 'POST') {
        postedBodies.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => ({ id: 10 }) };
      }
      return { ok: false, status: 404 };
    };

    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    const ok = await auth.initAuthAndSync();

    expect(ok).toBe(true);
    expect(auth.state.user.name).toBe('Alice');
    expect(postedBodies).toHaveLength(1);
    expect(postedBodies[0].difficulty).toBe('1星');
    expect(postedBodies[0].puzzle.activeGame.star).toBe(1);
  });

  it('always adopts existing cloud save on fresh login even when local guest data is newer', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    const newerLocalTs = Date.now() + 60000;
    store.state.updatedAt = newerLocalTs;
    store.state.activeGame.updatedAt = newerLocalTs;

    const cloudStore = createGameStore(createMemoryStorage());
    cloudStore.startFixedLevel(1, 1);
    cloudStore.completeActiveGame(50);
    cloudStore.startFixedLevel(1, 2);
    const cloudPayload = cloudStore.exportCloudPayload();
    const olderCloudTs = newerLocalTs - 120000;
    const cloudPuzzleObj = cloudPayload.puzzle;
    cloudPuzzleObj.updatedAt = olderCloudTs;
    cloudPuzzleObj.activeGame.updatedAt = olderCloudTs;

    const origWindow = globalThis.window;
    const replacedUrls = [];
    globalThis.window = {
      location: {
        href: 'https://30cm.com/games/sudoku/?token=tok_fresh',
        hostname: '30cm.com',
      },
      history: {
        replaceState: (_s, _t, url) => replacedUrls.push(url),
      },
    };

    try {
      let postCalled = false;
      const mockFetch = async (url, init = {}) => {
        if (url.endsWith('/api/auth/me')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: 2, name: 'Bob', provider: 'github' }),
          };
        }
        if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
          return {
            ok: true,
            status: 200,
            json: async () => [{ id: 99, puzzle: cloudPuzzleObj, updated_at: olderCloudTs }],
          };
        }
        if (url.endsWith('/api/saves') && init.method === 'POST') {
          postCalled = true;
          return { ok: true, status: 200, json: async () => ({}) };
        }
        return { ok: false, status: 404 };
      };

      const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
      await auth.initAuthAndSync();

      expect(replacedUrls).toEqual(['/games/sudoku/']);
      expect(storage.getItem(TOKEN_STORAGE_KEY)).toBe('tok_fresh');
      expect(postCalled).toBe(false);
      expect(store.state.activeGame.level).toBe(2);
      expect(store.getLocalUpdatedAt()).toBe(olderCloudTs);
    } finally {
      if (origWindow === undefined) {
        delete globalThis.window;
      } else {
        globalThis.window = origWindow;
      }
    }
  });

  it('uses newer cloud save without overwriting it with older local data', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    const olderUpdatedAt = store.getLocalUpdatedAt() - 10000;
    store.state.updatedAt = olderUpdatedAt;
    store.state.activeGame.updatedAt = olderUpdatedAt;

    const cloudStore = createGameStore(createMemoryStorage());
    cloudStore.startFixedLevel(1, 1);
    cloudStore.completeActiveGame(50);
    cloudStore.startFixedLevel(1, 2);
    const cloudPayload = cloudStore.exportCloudPayload();
    const newerCloudTs = olderUpdatedAt + 50000;
    const cloudPuzzleObj = cloudPayload.puzzle;
    cloudPuzzleObj.updatedAt = newerCloudTs;
    cloudPuzzleObj.activeGame.updatedAt = newerCloudTs;

    storage.setItem(TOKEN_STORAGE_KEY, 'tok_abc');
    let postCalled = false;
    const mockFetch = async (url, init = {}) => {
      if (url.endsWith('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 2, name: 'Bob', provider: 'github' }),
        };
      }
      if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: 99, puzzle: cloudPuzzleObj, updated_at: newerCloudTs }],
        };
      }
      if (url.endsWith('/api/saves') && init.method === 'POST') {
        postCalled = true;
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: false, status: 404 };
    };

    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    await auth.initAuthAndSync();

    expect(postCalled).toBe(false);
    expect(store.state.activeGame.level).toBe(2);
    expect(store.getLocalUpdatedAt()).toBe(newerCloudTs);
  });

  it('clears token and keeps guest sudoku_app_v1 intact on 401 response', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    storage.setItem(TOKEN_STORAGE_KEY, 'expired_tok');

    const mockFetch = async () => ({ ok: false, status: 401 });
    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    const ok = await auth.initAuthAndSync();

    expect(ok).toBe(false);
    expect(storage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(auth.isLoggedIn()).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();
    expect(store.state.activeGame).not.toBeNull();
  });

  it('debounces cloud auto-save by 2s and keeps pendingSync on network errors', async () => {
    vi.useFakeTimers();
    try {
      const storage = createMemoryStorage();
      const store = createGameStore(storage);
      storage.setItem(TOKEN_STORAGE_KEY, 'tok_live');

      let postCount = 0;
      let shouldFail = true;
      const mockFetch = async (url, init = {}) => {
        if (url.endsWith('/api/auth/me')) {
          return { ok: true, status: 200, json: async () => ({ id: 3, name: 'Carol' }) };
        }
        if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (url.endsWith('/api/saves') && init.method === 'POST') {
          if (shouldFail) throw new Error('Network offline');
          postCount++;
          return { ok: true, status: 200, json: async () => ({}) };
        }
        return { ok: false, status: 500 };
      };

      const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
      await auth.initAuthAndSync();

      const active = store.startFixedLevel(1, 1);
      // 2s debounce should not have fired yet
      expect(postCount).toBe(0);
      expect(auth.state.pendingSync).toBe(true);

      await vi.advanceTimersByTimeAsync(2000);
      // First attempt failed silently, pendingSync remains true
      expect(postCount).toBe(0);
      expect(auth.state.pendingSync).toBe(true);

      // Next change recovers when network is back
      shouldFail = false;
      store.saveActiveGameState(active.values, active.notes, 12);
      await vi.advanceTimersByTimeAsync(2000);
      expect(postCount).toBe(1);
      expect(auth.state.pendingSync).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('deduplicates rapid identical keepalive cloud save flushes', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    storage.setItem(TOKEN_STORAGE_KEY, 'tok_keepalive');

    let postCount = 0;
    const mockFetch = async (url, init = {}) => {
      if (url.endsWith('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ id: 4, name: 'Dave' }) };
      }
      if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.endsWith('/api/saves') && init.method === 'POST') {
        postCount++;
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: false, status: 404 };
    };

    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    await auth.initAuthAndSync();
    postCount = 0;

    store.updateActiveElapsedSeconds(15, { persistNow: true });
    await Promise.all([
      auth.flushCloudSave({ keepalive: true }),
      auth.flushCloudSave({ keepalive: true }),
    ]);

    expect(postCount).toBe(1);
    expect(store.state.activeGame.elapsedSeconds).toBe(15);
  });

  it('does not bump updatedAt on timer persist and pulls newer cloud save on foreground resume', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    const initialUpdatedAt = store.getLocalUpdatedAt();

    // Timer persist should save elapsedSeconds without bumping updatedAt
    store.updateActiveElapsedSeconds(99, { persistNow: true });
    expect(store.state.activeGame.elapsedSeconds).toBe(99);
    expect(store.getLocalUpdatedAt()).toBe(initialUpdatedAt);

    // Simulate newer cloud progress from another device
    const cloudStore = createGameStore(createMemoryStorage());
    cloudStore.startFixedLevel(1, 1);
    cloudStore.completeActiveGame(45);
    cloudStore.startFixedLevel(1, 2);
    const cloudPayload = cloudStore.exportCloudPayload();
    const newerCloudTs = initialUpdatedAt + 60000;
    cloudPayload.puzzle.updatedAt = newerCloudTs;
    cloudPayload.puzzle.activeGame.updatedAt = newerCloudTs;

    let cloudPullCount = 0;
    storage.setItem(TOKEN_STORAGE_KEY, 'tok_resume');
    const mockFetch = async (url, init = {}) => {
      if (url.endsWith('/api/auth/me')) {
        return { ok: true, status: 200, json: async () => ({ id: 5, name: 'Eve' }) };
      }
      if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
        cloudPullCount++;
        return {
          ok: true,
          status: 200,
          json: async () =>
            cloudPullCount === 1
              ? []
              : [{ id: 101, puzzle: cloudPayload.puzzle, updated_at: newerCloudTs }],
        };
      }
      if (url.endsWith('/api/saves') && init.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      return { ok: false, status: 404 };
    };

    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    await auth.initAuthAndSync();

    const pulled = await auth.pullLatestFromCloud({ force: true });
    expect(pulled).toBe(true);
    expect(store.state.activeGame.level).toBe(2);
    expect(store.getLocalUpdatedAt()).toBe(newerCloudTs);
  });

  it('calibrates skewed client clock from HTTP Date header and prioritizes server updated_at', async () => {
    const storage = createMemoryStorage();
    const store = createGameStore(storage);
    store.startFixedLevel(1, 1);
    // Simulate tampered future local timestamp (+10 days ahead)
    const realNow = Date.now();
    const tamperedFuture = realNow + 10 * 24 * 3600 * 1000;
    store.state.updatedAt = tamperedFuture;
    store.state.activeGame.updatedAt = tamperedFuture;

    const cloudStore = createGameStore(createMemoryStorage());
    cloudStore.startFixedLevel(1, 1);
    cloudStore.completeActiveGame(40);
    cloudStore.startFixedLevel(1, 2);
    const cloudPayload = cloudStore.exportCloudPayload();
    // Server timestamp is current real time, while puzzle JSON had a tampered date
    const serverSavedSec = Math.floor(realNow / 1000);
    cloudPayload.puzzle.updatedAt = tamperedFuture + 999999;

    storage.setItem(TOKEN_STORAGE_KEY, 'tok_clock');
    const mockHeaders = new Headers({ Date: new Date(realNow).toUTCString() });
    const mockFetch = async (url, init = {}) => {
      if (url.endsWith('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          headers: mockHeaders,
          json: async () => ({ id: 6, name: 'Frank' }),
        };
      }
      if (url.endsWith('/api/saves') && (!init.method || init.method === 'GET')) {
        return {
          ok: true,
          status: 200,
          headers: mockHeaders,
          json: async () => [{ id: 102, puzzle: cloudPayload.puzzle, updated_at: serverSavedSec }],
        };
      }
      if (url.endsWith('/api/saves') && init.method === 'POST') {
        return {
          ok: true,
          status: 200,
          headers: mockHeaders,
          json: async () => ({ id: 102, updated_at: serverSavedSec + 5 }),
        };
      }
      return { ok: false, status: 404, headers: mockHeaders };
    };

    const auth = createAuthStore({ storage, fetch: mockFetch, gameStore: store });
    await auth.initAuthAndSync();

    // Tampered local future timestamp should NOT block adopting server's save
    expect(store.state.activeGame.level).toBe(2);
    expect(store.getLocalUpdatedAt()).toBe(serverSavedSec * 1000);

    // Subsequent save acknowledges authoritative server updated_at from POST response
    const active = store.state.activeGame;
    store.saveActiveGameState(active.values, active.notes, 20);
    await auth.flushCloudSave();
    expect(store.getLocalUpdatedAt()).toBe((serverSavedSec + 5) * 1000);
  });
});
