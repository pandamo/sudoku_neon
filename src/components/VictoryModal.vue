<script setup>
import { nextTick, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import { LEVELS_PER_STAR, MAX_STAR } from '../core/constants.js';
import { formatTime } from '../store/gameStore.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  mode: {
    type: String,
    default: 'level',
  },
  star: {
    type: Number,
    default: 1,
  },
  level: {
    type: Number,
    default: 1,
  },
  elapsedSeconds: {
    type: Number,
    default: 0,
  },
  result: {
    type: Object,
    default: () => ({ isNewBest: false, unlockedRandom: false, unlockedNextStar: null }),
  },
  loadingNext: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['next', 'home']);

const nextBtnRef = ref(null);

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return;
    await nextTick();
    nextBtnRef.value?.focus({ preventScroll: true });
  }
);
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-md sm:p-lg bg-scrim backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div
        class="modal-panel w-full max-w-sm overscroll-contain max-h-[calc(100dvh-24px)] overflow-y-auto bg-light-surface-container-lowest rounded-xl p-lg sm:p-xl border border-border-default shadow-modal flex flex-col items-center text-center gap-md sm:gap-lg"
      >
      <div aria-hidden="true" class="w-14 h-14 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center">
        <AppIcon name="trophy" size-class="w-7 h-7" />
      </div>

      <div class="flex flex-col gap-xs">
        <span
          v-if="result.isNewBest"
          class="self-center inline-flex items-center gap-1 px-md py-0.5 rounded-full bg-accent-container text-on-accent-container font-label text-label-sm"
        >
          <AppIcon name="check" size-class="w-3 h-3" />
          <span>刷新最佳用时</span>
        </span>
        <h2 id="victory-title" class="font-headline text-headline-md text-light-on-surface">
          恭喜通关！
        </h2>
        <p class="font-body text-body-md text-light-on-surface-variant inline-flex items-center justify-center gap-1">
          <span>{{ mode === 'random' ? '随机关 ·' : '关卡模式 ·' }}</span>
          <span class="inline-flex items-center gap-0.5">
            <AppIcon v-for="s in star" :key="s" name="star" size-class="w-3.5 h-3.5" />
          </span>
          <span v-if="mode !== 'random'">({{ level }})</span>
        </p>
      </div>

      <div class="w-full py-md px-lg rounded-lg bg-light-surface-container-low border border-border-default flex items-center justify-between">
        <span class="font-label text-label-lg text-light-on-surface-variant">本局用时</span>
        <span class="font-mono text-headline-md text-light-on-surface tabular-nums">
          {{ formatTime(elapsedSeconds) }}
        </span>
      </div>

      <div
        v-if="result.unlockedRandom || result.unlockedNextStar"
        class="w-full py-sm px-md rounded-md bg-light-primary-container/70 text-light-on-primary-container font-label text-label-sm flex flex-col gap-0.5"
      >
        <span v-if="result.unlockedRandom">已解锁 {{ star }}星「随机关」模式</span>
        <span v-if="result.unlockedNextStar">已解锁 {{ result.unlockedNextStar }}星 第 1 关</span>
      </div>

      <div class="w-full flex flex-col gap-sm">
        <button
          id="btn-victory-next"
          ref="nextBtnRef"
          type="button"
          :disabled="loadingNext"
          class="w-full py-sm px-xl rounded-full border border-transparent bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 active:scale-95 transition duration-tap-feedback disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-lowest"
          @click="emit('next')"
        >
          {{
            loadingNext
              ? `正在生成${star}星随机关...`
              : mode === 'random'
                ? `再来一局（${star}星随机关）`
                : level < LEVELS_PER_STAR
                  ? '下一关'
                  : star < MAX_STAR
                    ? `进入 ${star + 1}星 第1关`
                    : `挑战 ${star}星随机关`
          }}
        </button>

        <button
          id="btn-victory-home"
          type="button"
          class="w-full py-sm px-xl rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface font-label text-label-lg hover:bg-light-surface-container active:scale-95 transition duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline"
          @click="emit('home')"
        >
          返回首页
        </button>
      </div>
    </div>
  </div>
    </Transition>
  </Teleport>
</template>
