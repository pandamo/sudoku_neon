<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import SudokuBoard from '../components/SudokuBoard.vue';
import DualKeypad from '../components/DualKeypad.vue';
import GameToolbar from '../components/GameToolbar.vue';
import VictoryModal from '../components/VictoryModal.vue';
import {
  cloneBoard,
  computeAllCandidates,
  getValidCandidates,
  isBoardSolved,
  solveBoard,
} from '../core/sudokuEngine.js';
import { LEVELS_PER_STAR, MAX_STAR } from '../core/constants.js';
import { formatTime } from '../store/gameStore.js';
import { authStore } from '../store/authStore.js';

const props = defineProps({
  store: {
    type: Object,
    required: true,
  },
  isPaused: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['open-settings', 'go-home']);

const game = computed(() => props.store.state.activeGame);

const MAX_HISTORY_STEPS = 200;

const values = ref([]);
const notes = ref([]);
const secondsElapsed = ref(0);
const selected = ref(null);
const highlightedDigit = ref(0);
const undoStack = ref([]);
const redoStack = ref([]);
const errorCells = ref(new Set());
const checkOkFlash = ref(false);
const isStartingNext = ref(false);
const victoryOpen = ref(false);
const victoryMeta = ref({
  mode: 'level',
  star: 1,
  level: 1,
  elapsedSeconds: 0,
  result: { isNewBest: false, unlockedRandom: false, unlockedNextStar: null },
});

let checkFlashTimer = null;

function clearCheckFeedback() {
  if (checkFlashTimer !== null) {
    window.clearTimeout(checkFlashTimer);
    checkFlashTimer = null;
  }
  checkOkFlash.value = false;
  if (errorCells.value.size > 0) {
    errorCells.value = new Set();
  }
}

function clearCellError(r, c) {
  const key = `${r}-${c}`;
  if (errorCells.value.has(key)) {
    const next = new Set(errorCells.value);
    next.delete(key);
    errorCells.value = next;
  }
}

const checkState = computed(() => {
  if (errorCells.value.size > 0) return 'error';
  if (checkOkFlash.value) return 'ok';
  return 'idle';
});

function loadFromActiveGame() {
  const g = game.value;
  if (!g) return;
  values.value = cloneBoard(g.values);
  notes.value = g.notes.map((row) => row.map((cell) => [...cell]));
  secondsElapsed.value = g.elapsedSeconds || 0;
  selected.value = null;
  highlightedDigit.value = 0;
  undoStack.value = [];
  redoStack.value = [];
  clearCheckFeedback();
  victoryOpen.value = false;
}

watch(
  [() => game.value?.id, () => props.store.cloudAppliedCount?.value],
  ([newId, newCloudCount], [oldId, oldCloudCount]) => {
    if (game.value && ((newId && newId !== oldId) || newCloudCount !== oldCloudCount)) {
      loadFromActiveGame();
    }
  }
);

loadFromActiveGame();

function syncToStore(syncCloud = true) {
  if (victoryOpen.value) return;
  props.store.saveActiveGameState(values.value, notes.value, secondsElapsed.value, { syncCloud });
}

function makeSnapshot() {
  return {
    values: cloneBoard(values.value),
    notes: notes.value.map((row) => row.map((cell) => [...cell])),
  };
}

function pushHistory() {
  undoStack.value.push(makeSnapshot());
  if (undoStack.value.length > MAX_HISTORY_STEPS) {
    undoStack.value.shift();
  }
  redoStack.value = [];
}

function restoreSnapshot(snap) {
  values.value = cloneBoard(snap.values);
  notes.value = snap.notes.map((row) => row.map((cell) => [...cell]));
  clearCheckFeedback();
  syncToStore();
}

const hudInfo = computed(() => {
  if (victoryOpen.value) {
    return {
      prefix: victoryMeta.value.mode === 'random' ? '随机关 ·' : '关卡模式 ·',
      star: victoryMeta.value.star,
      suffix: victoryMeta.value.mode === 'random' ? '' : `(${victoryMeta.value.level})`,
    };
  }
  const g = game.value;
  if (!g) return { prefix: '', star: 0, suffix: '' };
  return {
    prefix: g.mode === 'random' ? '随机关 ·' : '关卡模式 ·',
    star: g.star,
    suffix: g.mode === 'random' ? '' : `(${g.level})`,
  };
});

const isEditableSelected = computed(() => {
  if (!selected.value || !game.value) return false;
  const { r, c } = selected.value;
  return game.value.givens[r][c] === 0;
});

const selectedCellValue = computed(() => {
  if (!selected.value || !values.value.length) return 0;
  return values.value[selected.value.r][selected.value.c];
});

const selectedCellNotes = computed(() => {
  if (!selected.value || !notes.value.length) return [];
  return notes.value[selected.value.r][selected.value.c] || [];
});

const activeHighlightDigit = computed(() => {
  if (selected.value && values.value.length) {
    const val = values.value[selected.value.r][selected.value.c];
    if (val !== 0) return val;
  }
  return highlightedDigit.value;
});

const validCandidatesForSelected = computed(() => {
  if (!isEditableSelected.value || !selected.value || !values.value.length) return null;
  return getValidCandidates(values.value, selected.value.r, selected.value.c);
});

const remainingCounts = computed(() => {
  const counts = Array(10).fill(9);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = values.value[r]?.[c] || 0;
      if (v >= 1 && v <= 9) counts[v]--;
    }
  }
  return counts;
});

function handleSelectCell(pos) {
  selected.value = pos;
  highlightedDigit.value = 0;
}

function clearPeerNotes(r, c, digit) {
  for (let i = 0; i < 9; i++) {
    notes.value[r][i] = notes.value[r][i].filter((d) => d !== digit);
    notes.value[i][c] = notes.value[i][c].filter((d) => d !== digit);
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      const rr = br + dr;
      const cc = bc + dc;
      notes.value[rr][cc] = notes.value[rr][cc].filter((d) => d !== digit);
    }
  }
}

function checkAndHandleVictory() {
  if (!isBoardSolved(values.value)) return;
  const g = game.value;
  if (!g) return;

  clearCheckFeedback();
  const meta = {
    mode: g.mode,
    star: g.star,
    level: g.level,
    elapsedSeconds: secondsElapsed.value,
    result: props.store.completeActiveGame(secondsElapsed.value),
  };
  victoryMeta.value = meta;
  victoryOpen.value = true;
}

function handlePressNormal(n) {
  if (!game.value || victoryOpen.value) return;

  if (isEditableSelected.value && selected.value) {
    const { r, c } = selected.value;
    const valid = getValidCandidates(values.value, r, c);
    const current = values.value[r][c];

    if (current !== n && !valid.has(n)) return;

    pushHistory();
    clearCellError(r, c);
    if (current === n) {
      values.value[r][c] = 0;
    } else {
      values.value[r][c] = n;
      notes.value[r][c] = [];
      clearPeerNotes(r, c, n);
    }
    syncToStore();
    checkAndHandleVictory();
    return;
  }

  // Highlight mode when no cell or a given fixed cell is selected
  const currentHighlight = activeHighlightDigit.value;
  selected.value = null;
  highlightedDigit.value = currentHighlight === n ? 0 : n;
}

function handlePressNote(n) {
  if (!game.value || victoryOpen.value || !isEditableSelected.value || !selected.value) return;
  const { r, c } = selected.value;
  const valid = getValidCandidates(values.value, r, c);
  if (!valid.has(n)) return;

  pushHistory();
  clearCellError(r, c);
  values.value[r][c] = 0;
  const currentNotes = notes.value[r][c];
  if (currentNotes.includes(n)) {
    notes.value[r][c] = currentNotes.filter((d) => d !== n);
  } else {
    notes.value[r][c] = [...currentNotes, n].sort((a, b) => a - b);
  }
  syncToStore();
}

function handleUndo() {
  if (undoStack.value.length === 0 || victoryOpen.value) return;
  redoStack.value.push(makeSnapshot());
  restoreSnapshot(undoStack.value.pop());
}

function handleRedo() {
  if (redoStack.value.length === 0 || victoryOpen.value) return;
  undoStack.value.push(makeSnapshot());
  restoreSnapshot(redoStack.value.pop());
}

/**
 * Hint button: auto-fills valid possible candidate numbers into every unconfirmed cell.
 */
function handleHint() {
  if (!game.value || victoryOpen.value) return;
  const allCandidates = computeAllCandidates(values.value);

  // Check if anything would actually change
  let changed = false;
  for (let r = 0; r < 9 && !changed; r++) {
    for (let c = 0; c < 9 && !changed; c++) {
      if (values.value[r][c] === 0) {
        const nextArr = allCandidates[r][c];
        const prevArr = notes.value[r][c];
        if (
          nextArr.length !== prevArr.length ||
          nextArr.some((val, idx) => val !== prevArr[idx])
        ) {
          changed = true;
        }
      }
    }
  }
  if (!changed) return;

  pushHistory();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (values.value[r][c] === 0) {
        notes.value[r][c] = allCandidates[r][c];
      }
    }
  }
  syncToStore();
}

function handleCheckErrors() {
  if (!game.value || victoryOpen.value) return;
  const g = game.value;
  const solution =
    Array.isArray(g.solution) && g.solution.length === 9 ? g.solution : solveBoard(g.givens);
  if (!solution) return;

  const wrong = new Set();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (g.givens[r][c] === 0 && values.value[r][c] !== 0 && values.value[r][c] !== solution[r][c]) {
        wrong.add(`${r}-${c}`);
      }
    }
  }

  if (checkFlashTimer !== null) {
    window.clearTimeout(checkFlashTimer);
    checkFlashTimer = null;
  }

  errorCells.value = wrong;
  if (wrong.size === 0) {
    checkOkFlash.value = true;
    checkFlashTimer = window.setTimeout(() => {
      checkOkFlash.value = false;
      checkFlashTimer = null;
    }, 1200);
  } else {
    checkOkFlash.value = false;
  }
}

function handleGoHome() {
  syncToStore();
  emit('go-home');
}

async function handleVictoryNext() {
  if (isStartingNext.value) return;
  const meta = victoryMeta.value;
  isStartingNext.value = true;
  try {
    let started = null;
    if (meta.mode === 'random') {
      started = await props.store.startRandomLevel(meta.star);
    } else if (meta.level < LEVELS_PER_STAR) {
      started = props.store.startFixedLevel(meta.star, meta.level + 1);
    } else if (meta.star < MAX_STAR) {
      started = props.store.startFixedLevel(meta.star + 1, 1);
    } else {
      started = await props.store.startRandomLevel(meta.star);
    }
    if (started) {
      loadFromActiveGame();
    }
  } finally {
    isStartingNext.value = false;
  }
}

function handleVictoryHome() {
  victoryOpen.value = false;
  emit('go-home');
}

function resetLocalGame() {
  props.store.restartActiveGame();
  loadFromActiveGame();
}

defineExpose({
  resetLocalGame,
});

// Keyboard support for desktop play
function handleKeydown(e) {
  if (props.isPaused || victoryOpen.value) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) handleRedo();
    else handleUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    handleRedo();
    return;
  }

  const digitMatch = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
  if (digitMatch) {
    const digit = Number(digitMatch[1]);
    if (e.shiftKey) handlePressNote(digit);
    else handlePressNormal(digit);
    return;
  }

  if ((e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') && isEditableSelected.value && selected.value) {
    const { r, c } = selected.value;
    if (values.value[r][c] !== 0 || notes.value[r][c].length > 0) {
      pushHistory();
      clearCellError(r, c);
      values.value[r][c] = 0;
      notes.value[r][c] = [];
      syncToStore();
    }
    return;
  }

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const cur = selected.value || { r: 0, c: 0 };
    let { r, c } = cur;
    if (e.key === 'ArrowUp') r = (r + 8) % 9;
    if (e.key === 'ArrowDown') r = (r + 1) % 9;
    if (e.key === 'ArrowLeft') c = (c + 8) % 9;
    if (e.key === 'ArrowRight') c = (c + 1) % 9;
    handleSelectCell({ r, c });
  }
}

let timerId = null;

function handleVisibilityChange() {
  if (document.hidden) {
    syncToStore(false);
    if (authStore.isLoggedIn()) {
      authStore.flushCloudSave({ keepalive: true });
    }
  }
}

function handleBeforeUnload() {
  syncToStore(false);
  if (authStore.isLoggedIn()) {
    authStore.flushCloudSave({ keepalive: true });
  }
}

function handleBackgroundClick(e) {
  if (props.isPaused || victoryOpen.value) return;
  if (!(e.target instanceof Element)) return;
  if (
    e.target.closest('[aria-label="数独棋盘"]') ||
    e.target.closest('[aria-label="操作控制区"]') ||
    e.target.closest('[role="dialog"]')
  ) {
    return;
  }
  selected.value = null;
  highlightedDigit.value = 0;
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('beforeunload', handleBeforeUnload);
  document.addEventListener('click', handleBackgroundClick);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  timerId = window.setInterval(() => {
    if (!props.isPaused && !victoryOpen.value && !document.hidden && game.value) {
      secondsElapsed.value += 1;
      if (typeof props.store.updateActiveElapsedSeconds === 'function') {
        props.store.updateActiveElapsedSeconds(secondsElapsed.value, {
          persistNow: secondsElapsed.value % 15 === 0,
        });
      } else if (secondsElapsed.value % 15 === 0) {
        syncToStore(false);
      }
    }
  }, 1000);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('beforeunload', handleBeforeUnload);
  document.removeEventListener('click', handleBackgroundClick);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  if (timerId !== null) window.clearInterval(timerId);
  if (checkFlashTimer !== null) window.clearTimeout(checkFlashTimer);
  syncToStore(false);
});
</script>

<template>
  <div class="game-shell">
    <!-- Portrait Top HUD (Mobile & Foldable/Tablet Portrait) -->
    <header class="game-top-hud">
      <span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface-variant">
        <span class="font-label text-label-sm inline-flex items-center gap-1 whitespace-nowrap">
          <span>{{ hudInfo.prefix }}</span>
          <span class="inline-flex items-center gap-0.5">
            <AppIcon v-for="s in hudInfo.star" :key="s" name="star" size-class="w-3 h-3" />
          </span>
          <span v-if="hudInfo.suffix">{{ hudInfo.suffix }}</span>
        </span>
      </span>

      <div class="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-low border border-border-default">
        <AppIcon name="timer" size-class="w-3 h-3 text-light-on-surface-variant" />
        <span id="game-timer" class="font-mono text-mono-md text-light-on-surface tabular-nums">
          {{ formatTime(secondsElapsed) }}
        </span>
      </div>
    </header>

    <!-- Adaptive Workspace: Vertical Stack on Portrait, Left-Board / Right-Controls Split on Landscape, Foldables & Desktop -->
    <div class="game-workspace">
      <!-- Primary Focal Point: Elevated 9x9 Sudoku Board -->
      <main class="game-board-stage">
        <SudokuBoard
          v-if="values.length"
          class="game-board-frame"
          :givens="game ? game.givens : values"
          :values="values"
          :notes="notes"
          :selected="selected"
          :active-highlight-digit="activeHighlightDigit"
          :error-cells="errorCells"
          @select-cell="handleSelectCell"
        />
      </main>

      <!-- Adaptive Right / Bottom Control Column -->
      <aside class="game-controls-panel">
        <!-- Side HUD for Landscape, Dual-Pane Foldable & Desktop -->
        <header class="game-side-hud">
          <span role="status" class="inline-flex items-center px-md py-xs rounded-full bg-light-surface-container-lowest border border-border-default text-light-on-surface-variant shadow-sm min-w-0">
            <span class="font-label text-label-sm inline-flex items-center gap-1 whitespace-nowrap truncate">
              <span>{{ hudInfo.prefix }}</span>
              <span class="inline-flex items-center gap-0.5 shrink-0">
                <AppIcon v-for="s in hudInfo.star" :key="`side-${s}`" name="star" size-class="w-3 h-3" />
              </span>
              <span v-if="hudInfo.suffix">{{ hudInfo.suffix }}</span>
            </span>
          </span>

          <div class="inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container-lowest border border-border-default shadow-sm shrink-0">
            <AppIcon name="timer" size-class="w-3.5 h-3.5 text-light-on-surface-variant" />
            <span class="font-mono text-mono-md text-light-on-surface tabular-nums">
              {{ formatTime(secondsElapsed) }}
            </span>
          </div>
        </header>

        <!-- Floating Modular Control Dock -->
        <section aria-label="操作控制区" class="game-dock-card bg-light-surface-container-lowest rounded-xl p-sm lg:p-md border border-border-default shadow-card flex flex-col gap-sm">
          <DualKeypad
            :remaining-counts="remainingCounts"
            :valid-candidates="validCandidatesForSelected"
            :selected-cell-notes="selectedCellNotes"
            :selected-cell-value="selectedCellValue"
            :is-editable-selected="isEditableSelected"
            :active-highlight-digit="activeHighlightDigit"
            @press-normal="handlePressNormal"
            @press-note="handlePressNote"
          />

          <GameToolbar
            :can-undo="undoStack.length > 0"
            :can-redo="redoStack.length > 0"
            :check-state="checkState"
            @undo="handleUndo"
            @redo="handleRedo"
            @hint="handleHint"
            @check="handleCheckErrors"
            @settings="emit('open-settings')"
            @home="handleGoHome"
          />
        </section>

        <!-- Quiet Desktop Keyboard Shortcut Guide -->
        <div class="game-shortcuts-card rounded-xl px-md py-sm bg-light-surface-container-low/80 border border-border-default text-light-on-surface-variant">
          <div class="grid grid-cols-2 gap-x-md gap-y-1 font-body text-label-sm">
            <div class="flex items-center justify-between gap-xs">
              <span>填数 / 高亮</span>
              <kbd class="font-mono text-mono-xs text-light-on-surface">1–9</kbd>
            </div>
            <div class="flex items-center justify-between gap-xs">
              <span>候选笔记</span>
              <kbd class="font-mono text-mono-xs text-light-on-surface">Shift+1–9</kbd>
            </div>
            <div class="flex items-center justify-between gap-xs">
              <span>移动格位</span>
              <kbd class="font-mono text-mono-xs text-light-on-surface">↑ ↓ ← →</kbd>
            </div>
            <div class="flex items-center justify-between gap-xs">
              <span>清除格子</span>
              <kbd class="font-mono text-mono-xs text-light-on-surface">Del / 0</kbd>
            </div>
            <div class="flex items-center justify-between gap-xs col-span-2 pt-0.5 border-t border-border-divider">
              <span>撤销 / 重做</span>
              <kbd class="font-mono text-mono-xs text-light-on-surface">Ctrl+Z / Ctrl+Y</kbd>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <VictoryModal
      :open="victoryOpen"
      :mode="victoryMeta.mode"
      :star="victoryMeta.star"
      :level="victoryMeta.level"
      :elapsed-seconds="victoryMeta.elapsedSeconds"
      :result="victoryMeta.result"
      :loading-next="isStartingNext"
      @next="handleVictoryNext"
      @home="handleVictoryHome"
    />
  </div>
</template>
