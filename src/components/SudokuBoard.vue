<script setup>
import { computed } from 'vue';
import { CIRCLED_DIGITS } from '../core/constants.js';

const props = defineProps({
  givens: {
    type: Array,
    required: true,
  },
  values: {
    type: Array,
    required: true,
  },
  notes: {
    type: Array,
    required: true,
  },
  selected: {
    type: Object,
    default: null,
  },
  activeHighlightDigit: {
    type: Number,
    default: 0,
  },
  errorCells: {
    type: Object,
    default: () => new Set(),
  },
});

const emit = defineEmits(['select-cell']);

const selBr = computed(() => (props.selected ? Math.floor(props.selected.r / 3) : -1));
const selBc = computed(() => (props.selected ? Math.floor(props.selected.c / 3) : -1));
const isSelectedEmpty = computed(() =>
  Boolean(props.selected && props.values[props.selected.r][props.selected.c] === 0)
);

const boardBlocks = computed(() => {
  const errSet = props.errorCells;
  const blocks = [];
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const cells = [];
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const r = br * 3 + dr;
          const c = bc * 3 + dc;
          const isGiven = props.givens[r][c] !== 0;
          const val = props.values[r][c];
          const cellNotes = props.notes[r][c] || [];
          let notesMask = 0;
          for (let i = 0; i < cellNotes.length; i++) {
            notesMask |= 1 << cellNotes[i];
          }

          const isSelected = Boolean(
            props.selected && props.selected.r === r && props.selected.c === c
          );
          const isPeer = Boolean(
            isSelectedEmpty.value &&
            !isSelected &&
            (props.selected.r === r ||
              props.selected.c === c ||
              (selBr.value === br && selBc.value === bc))
          );
          const isSameVal = props.activeHighlightDigit !== 0 && val === props.activeHighlightDigit;
          const isError = Boolean(!isGiven && val !== 0 && errSet && errSet.has(`${r}-${c}`));

          let bgClass = 'bg-light-surface-container-lowest';
          if (isError) bgClass = isSelected ? 'bg-error-container z-10' : 'bg-error-container';
          else if (isSelected) bgClass = 'bg-light-primary-container/70 z-10';
          else if (isSameVal) bgClass = 'bg-accent-container';
          else if (isPeer) bgClass = 'bg-peer-cell';

          cells.push({
            r,
            c,
            dr,
            dc,
            isGiven,
            val,
            notesMask,
            hasNotes: notesMask !== 0,
            isSelected,
            isError,
            bgClass,
          });
        }
      }
      blocks.push(cells);
    }
  }
  return blocks;
});
</script>

<template>
  <section aria-label="数独棋盘" class="sudoku-board-container bg-light-surface-container p-xs rounded-md border border-border-default shadow-card">
    <div id="sudoku-board" class="grid grid-cols-3 gap-xs" role="grid" aria-label="9乘9数独网格">
      <div v-for="(block, bIdx) in boardBlocks" :key="`block-${bIdx}`" class="grid grid-cols-3 bg-light-surface-container-lowest rounded-sm overflow-hidden border border-border-block">
        <button v-for="cell in block" :key="`cell-${cell.r}-${cell.c}`" type="button" role="gridcell" :data-row="cell.r" :data-col="cell.c" :aria-selected="cell.isSelected" :aria-invalid="cell.isError || undefined" :aria-label="`第${cell.r + 1}行第${cell.c + 1}列${cell.val ? '，数字' + cell.val : '，空格'}${cell.isError ? '，填写有误' : ''}`" class="aspect-square w-full flex items-center justify-center relative select-none transition-colors duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-outline focus-visible:z-20" :class="[
          cell.bgClass,
          cell.dc < 2 ? 'border-r border-border-cell' : '',
          cell.dr < 2 ? 'border-b border-border-cell' : '',
        ]" @click="emit('select-cell', { r: cell.r, c: cell.c })">
          <!-- Rounded inset border overlay so cell background fills square corners without white gaps -->
          <span v-if="cell.isSelected" class="pointer-events-none absolute inset-0 cell-selected-ring rounded-cell ring-2 ring-inset" :class="cell.isError ? 'ring-error' : 'ring-light-primary'" aria-hidden="true" />

          <!-- Confirmed digit -->
          <span v-if="cell.val !== 0" class="font-headline cell-confirmed-digit font-bold leading-none tabular-nums relative z-10" :class="cell.isError ? 'text-on-error-container' : cell.isGiven ? 'text-light-on-surface' : 'text-user-digit'">
            {{ cell.val }}
          </span>

          <!-- 3x3 candidate notes -->
          <div v-else-if="cell.hasNotes" class="cell-note-grid grid grid-cols-3 grid-rows-3 w-full h-full p-[2px] place-items-center relative z-10">
            <span v-for="n in 9" :key="n" class="font-mono cell-note-digit font-normal leading-none flex items-center justify-center" :class="(cell.notesMask & (1 << n)) !== 0
              ? activeHighlightDigit === n
                ? 'text-light-primary cell-note-digit-active'
                : 'text-light-on-surface-variant'
              : 'text-transparent'
              ">
              {{ (cell.notesMask & (1 << n)) !== 0 ? (activeHighlightDigit === n ? CIRCLED_DIGITS[n - 1] : n) : '' }} </span>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>
