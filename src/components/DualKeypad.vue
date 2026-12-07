<script setup>
import { CIRCLED_DIGITS } from '../core/constants.js';

const props = defineProps({
  remainingCounts: {
    type: Array,
    required: true,
  },
  validCandidates: {
    type: Object,
    default: null,
  },
  selectedCellNotes: {
    type: Array,
    default: () => [],
  },
  selectedCellValue: {
    type: Number,
    default: 0,
  },
  isEditableSelected: {
    type: Boolean,
    default: false,
  },
  activeHighlightDigit: {
    type: Number,
    default: 0,
  },
});

const emit = defineEmits(['press-normal', 'press-note']);

function isNormalEnabled(n) {
  if (props.isEditableSelected) {
    const canPlace = props.validCandidates ? props.validCandidates.has(n) : true;
    const isCurrentVal = props.selectedCellValue === n;
    const hasRemaining = props.remainingCounts[n] > 0;
    return isCurrentVal || (canPlace && hasRemaining);
  }
  // When no editable cell is selected, allow clicking 1..9 to highlight matching digits/notes
  return true;
}

function isNoteEnabled(n) {
  if (!props.isEditableSelected) return false;
  return props.validCandidates ? props.validCandidates.has(n) : true;
}

function hasNote(n) {
  return props.isEditableSelected && props.selectedCellNotes.includes(n);
}

function triggerHaptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
  }
}

function handlePressNormal(n, event) {

  triggerHaptic();
  emit('press-normal', n);
  if (event?.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur();
  }
}

function handlePressNote(n, event) {

  triggerHaptic();
  emit('press-note', n);
  if (event?.currentTarget instanceof HTMLElement) {
    event.currentTarget.blur();
  }
}

function getNormalButtonClass(n) {
  const isCompletedDigit = props.remainingCounts[n] <= 0;
  const isActive =
    (props.isEditableSelected && props.selectedCellValue === n) ||
    (!props.isEditableSelected && props.activeHighlightDigit === n);

  if (isActive) {
    return 'bg-light-primary-container border-light-primary text-light-on-primary-container active:scale-95 shadow-sm';
  }
  if (!isNormalEnabled(n)) {
    return isCompletedDigit
      ? 'bg-light-surface-container border-border-disabled text-completed-digit cursor-not-allowed'
      : 'bg-light-surface-container-lowest border-border-disabled text-light-outline/50 opacity-55 cursor-not-allowed';
  }
  if (isCompletedDigit) {
    return 'bg-light-surface-container border-border-default text-completed-digit active:scale-95';
  }
  return 'bg-light-surface-container-lowest border-border-default text-light-on-surface keypad-btn-hover active:bg-light-surface-container active:scale-95';
}
</script>

<template>
  <div class="grid grid-cols-2 gap-sm" role="group" aria-label="数字与笔记双键盘">
    <!-- Left 3x3: Confirm number keypad -->
    <div class="bg-light-surface-container-low rounded-md p-xs border border-border-default flex flex-col gap-xs">
      <div class="keypad-section-label px-xs pt-0.5 text-center font-label text-label-sm text-light-on-surface-variant">
        填数
      </div>
      <div id="numpad-normal" class="grid grid-cols-3 gap-xs" role="group" aria-label="填数键盘 1 到 9">
        <button v-for="n in 9" :key="`normal-${n}`" type="button" :disabled="!isNormalEnabled(n)" :aria-label="`填入或高亮数字 ${n}`" class="dual-keypad-btn aspect-square w-full flex items-center justify-center rounded-sm border transition-all duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" :class="getNormalButtonClass(n)" @click="handlePressNormal(n, $event)">
          <span class="dual-keypad-digit font-headline text-headline-md leading-none tabular-nums">{{ n }}</span>
        </button>
      </div>
    </div>

    <!-- Right 3x3: Candidate note keypad -->
    <div class="bg-light-surface-container-low rounded-md p-xs border border-border-default flex flex-col gap-xs">
      <div class="keypad-section-label px-xs pt-0.5 text-center font-label text-label-sm text-light-on-surface-variant">
        笔记
      </div>
      <div id="numpad-notes" class="grid grid-cols-3 gap-xs" role="group" aria-label="笔记键盘 1 到 9">
        <button v-for="n in 9" :key="`note-${n}`" type="button" :disabled="!isNoteEnabled(n)" :aria-label="`标记候选数字 ${n}`" :aria-pressed="hasNote(n)" class="dual-keypad-btn aspect-square w-full flex items-center justify-center rounded-sm border transition-all duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" :class="[
          !isNoteEnabled(n)
            ? 'bg-light-surface-container-lowest border-border-disabled text-light-outline/50 opacity-45 cursor-not-allowed'
            : hasNote(n)
              ? 'bg-accent-container/80 border-accent/60 text-on-accent-container active:scale-95'
              : 'bg-light-surface-container-lowest border-border-default text-on-accent-container keypad-note-hover active:bg-accent-container/40 active:scale-95',
        ]" @click="handlePressNote(n, $event)">
          <span class="dual-keypad-digit font-sudoku text-headline-md leading-none tabular-nums">{{ CIRCLED_DIGITS[n - 1] }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
