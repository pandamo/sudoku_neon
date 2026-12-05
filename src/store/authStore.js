import { reactive } from 'vue';
import { gameStore as defaultGameStore } from './gameStore.js';

export const TOKEN_STORAGE_KEY = 'sudoku_token';
const CLOUD_SAVE_DEBOUNCE_MS = 2000;

export function getApiOrigin() {
  if (typeof window !== 'undefined' && window.location) {
    const host = window.location.hostname || '';
    if (host === '30cm.com' || host.endsWith('.30cm.com')) {
      return '';
    }
  }
  return 'https://30cm.com';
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

export function parseTimestampMs(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      return num < 1e12 ? num * 1000 : num;
    }
    const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(trimmed)
      ? `${trimmed.replace(' ', 'T')}Z`
      : trimmed;
    const parsed = Date.parse(isoCandidate);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    const fallback = Date.parse(trimmed);
    if (!Number.isNaN(fallback) && fallback > 0) return fallback;
  }
  return 0;
}

export function extractSavesList(body) {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object') {
    if (Array.isArray(body.saves)) return body.saves;
    if (Array.isArray(body.data)) return body.data;
    if (Array.isArray(body.items)) return body.items;
  }
  return [];
}

export function parseCloudSave(item) {
  if (!item || typeof item !== 'object') return null;

  let snapshot = item.puzzle;
  if (typeof snapshot === 'string') {
    try {
      snapshot = JSON.parse(snapshot);
    } catch {
      return null;
    }
  }
  if (!snapshot || typeof snapshot !== 'object') return null;

  const hasKnownKeys =
    'activeGame' in snapshot || 'progress' in snapshot || 'randomStats' in snapshot;
  if (!hasKnownKeys) return null;

  const serverMs = parseTimestampMs(
    item.updated_at ?? item.updatedAt ?? item.created_at ?? item.createdAt
  );
  const clientMs =
    parseTimestampMs(snapshot.updatedAt) ||
    parseTimestampMs(snapshot.activeGame?.updatedAt);
  const updatedAt = serverMs || clientMs;

  return {
    id: item.id ?? null,
    updatedAt,
    snapshot,
  };
}

export function pickLatestCloudSave(body) {
  const list = extractSavesList(body)
    .map(parseCloudSave)
    .filter(Boolean)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return list.length > 0 ? list[0] : null;
}

export function createAuthStore(options = {}) {
  const storage = getSafeStorage(options.storage);
  const fetchFn =
    options.fetch || (typeof globalThis !== 'undefined' ? globalThis.fetch?.bind(globalThis) : null);
  const targetGameStore = options.gameStore || defaultGameStore;

  const state = reactive({
    token: null,
    user: null,
    isLoading: false,
    isSyncing: false,
    hasSyncedCloud: false,
    pendingSync: false,
  });

  let cloudSaveTimer = null;
  let isFlushing = false;
  let lastFlushedSignature = '';
  let lastFlushedAt = 0;
  let lastPullAt = 0;
  let isPulling = false;

  function clearDebounceTimer() {
    if (cloudSaveTimer !== null) {
      clearTimeout(cloudSaveTimer);
      cloudSaveTimer = null;
    }
  }

  function getStoredToken() {
    if (!storage) return null;
    try {
      return storage.getItem(TOKEN_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  }

  function saveToken(token) {
    if (!storage) return;
    try {
      if (token) {
        storage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        storage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function clearAuthState() {
    clearDebounceTimer();
    lastFlushedSignature = '';
    lastFlushedAt = 0;
    lastPullAt = 0;
    isPulling = false;
    saveToken(null);
    state.token = null;
    state.user = null;
    state.isLoading = false;
    state.isSyncing = false;
    state.hasSyncedCloud = false;
    state.pendingSync = false;
  }

  function consumeUrlToken() {
    if (typeof window === 'undefined' || !window.location) {
      return { token: getStoredToken(), justLoggedIn: false };
    }
    try {
      const url = new URL(window.location.href);
      const tokenParam = url.searchParams.get('token');
      if (tokenParam && tokenParam.trim()) {
        const cleanToken = tokenParam.trim();
        saveToken(cleanToken);
        url.searchParams.delete('token');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        if (window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState({}, '', nextUrl);
        }
        return { token: cleanToken, justLoggedIn: true };
      }
    } catch {
      // Ignore URL parsing errors
    }
    return { token: getStoredToken(), justLoggedIn: false };
  }

  function isLoggedIn() {
    return Boolean(state.token && state.user);
  }

  async function apiFetch(path, init = {}) {
    if (!fetchFn || !state.token) return null;
    try {
      const headers = {
        Authorization: `Bearer ${state.token}`,
        ...(init.headers || {}),
      };
      const res = await fetchFn(`${getApiOrigin()}${path}`, {
        ...init,
        headers,
      });
      const dateHeader = res?.headers?.get?.('Date');
      if (dateHeader) {
        const serverDateMs = Date.parse(dateHeader);
        if (!Number.isNaN(serverDateMs) && serverDateMs > 0) {
          targetGameStore.calibrateServerClock(serverDateMs);
        }
      }
      if (res.status === 401) {
        clearAuthState();
        return null;
      }
      return res;
    } catch {
      return null;
    }
  }

  async function fetchMe() {
    const res = await apiFetch('/api/auth/me', { method: 'GET' });
    if (!res || !res.ok) return null;
    try {
      const data = await res.json();
      if (data && typeof data === 'object') {
        return data;
      }
    } catch {
      return null;
    }
    return null;
  }

  async function fetchSaves() {
    const res = await apiFetch('/api/saves', { method: 'GET' });
    if (!res || !res.ok) return null;
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  async function getSaveById(id) {
    const res = await apiFetch(`/api/saves/${encodeURIComponent(id)}`, { method: 'GET' });
    if (!res || !res.ok) return null;
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  async function deleteSaveById(id) {
    const res = await apiFetch(`/api/saves/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return Boolean(res && res.ok);
  }

  async function flushCloudSave({ keepalive = false } = {}) {
    clearDebounceTimer();
    if (!isLoggedIn()) return false;
    if (isFlushing && !keepalive) return false;

    const payload = targetGameStore.exportCloudPayload();
    const bodyStr = JSON.stringify({
      puzzle: payload.puzzle,
      difficulty: payload.difficulty,
      elapsed_seconds: payload.elapsed_seconds,
    });
    const now = Date.now();
    if (keepalive && bodyStr === lastFlushedSignature && now - lastFlushedAt < 1000) {
      return true;
    }

    lastFlushedSignature = bodyStr;
    lastFlushedAt = now;
    isFlushing = true;
    state.isSyncing = true;
    try {
      const res = await apiFetch('/api/saves', {
        method: 'POST',
        keepalive,
        headers: {
          'Content-Type': 'application/json',
        },
        body: bodyStr,
      });
      if (res && res.ok) {
        state.pendingSync = false;
        try {
          const saved = await res.json();
          const savedMs = parseTimestampMs(
            saved?.updated_at ?? saved?.updatedAt ?? saved?.save?.updated_at ?? saved?.save?.updatedAt
          );
          if (savedMs > 0) {
            targetGameStore.acknowledgeCloudSync(savedMs, payload.updatedAt);
          }
        } catch {
          // Ignore non-JSON save responses
        }
        return true;
      }
      lastFlushedSignature = '';
      state.pendingSync = true;
      return false;
    } finally {
      isFlushing = false;
      state.isSyncing = false;
    }
  }

  function scheduleCloudSave() {
    if (!isLoggedIn()) return;
    state.pendingSync = true;
    clearDebounceTimer();
    cloudSaveTimer = setTimeout(() => {
      cloudSaveTimer = null;
      flushCloudSave();
    }, CLOUD_SAVE_DEBOUNCE_MS);
  }

  targetGameStore.setMutationHandler((immediate) => {
    if (!isLoggedIn()) return;
    if (immediate) {
      flushCloudSave();
    } else {
      scheduleCloudSave();
    }
  });

  function getComparableLocalUpdatedAt() {
    const rawLocal = targetGameStore.getLocalUpdatedAt();
    if (
      targetGameStore.isClockCalibrated() &&
      rawLocal > targetGameStore.getTrustedNowMs() + 5000
    ) {
      return 0;
    }
    return rawLocal;
  }

  async function initAuthAndSync() {
    const { token, justLoggedIn } = consumeUrlToken();
    if (!token) {
      clearAuthState();
      return false;
    }

    state.token = token;
    state.isLoading = true;

    try {
      const user = await fetchMe();
      if (!user || !state.token) {
        return false;
      }
      state.user = user;

      const savesBody = await fetchSaves();
      if (!state.token) {
        return false;
      }

      if (savesBody !== null) {
        const latestCloud = pickLatestCloudSave(savesBody);
        const localUpdatedAt = getComparableLocalUpdatedAt();

        if (!latestCloud) {
          if (targetGameStore.hasAnyLocalData()) {
            await flushCloudSave();
          }
        } else if (justLoggedIn) {
          targetGameStore.applyCloudState(latestCloud.snapshot, latestCloud.updatedAt);
          state.pendingSync = false;
        } else if (latestCloud.updatedAt > localUpdatedAt) {
          targetGameStore.applyCloudState(latestCloud.snapshot, latestCloud.updatedAt);
          state.pendingSync = false;
        } else if (localUpdatedAt > latestCloud.updatedAt) {
          await flushCloudSave();
        }
      }

      state.hasSyncedCloud = true;
      lastPullAt = Date.now();
      return true;
    } finally {
      state.isLoading = false;
    }
  }

  async function pullLatestFromCloud({ force = false } = {}) {
    if (!isLoggedIn() || isFlushing || isPulling || state.pendingSync) return false;
    const now = Date.now();
    if (!force && now - lastPullAt < 3000) return false;

    isPulling = true;
    lastPullAt = now;
    try {
      const savesBody = await fetchSaves();
      if (!state.token || savesBody === null) return false;

      const latestCloud = pickLatestCloudSave(savesBody);
      if (!latestCloud) return false;

      const localUpdatedAt = getComparableLocalUpdatedAt();
      if (latestCloud.updatedAt > localUpdatedAt) {
        targetGameStore.applyCloudState(latestCloud.snapshot, latestCloud.updatedAt);
        state.pendingSync = false;
        return true;
      }
      if (localUpdatedAt > latestCloud.updatedAt) {
        await flushCloudSave();
      }
      return false;
    } finally {
      isPulling = false;
    }
  }

  function loginWithGoogle() {
    if (typeof window !== 'undefined' && window.location) {
      window.location.href = `${getApiOrigin()}/api/auth/google`;
    }
  }

  function loginWithGithub() {
    if (typeof window !== 'undefined' && window.location) {
      window.location.href = `${getApiOrigin()}/api/auth/github`;
    }
  }

  function logout() {
    clearAuthState();
  }

  return {
    state,
    isLoggedIn,
    initAuthAndSync,
    loginWithGoogle,
    loginWithGithub,
    logout,
    fetchMe,
    fetchSaves,
    getSaveById,
    deleteSaveById,
    scheduleCloudSave,
    flushCloudSave,
    pullLatestFromCloud,
  };
}

export const authStore = createAuthStore();
