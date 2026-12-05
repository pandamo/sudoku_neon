<script setup>
import AppIcon from './AppIcon.vue';

defineProps({
  canUndo: {
    type: Boolean,
    default: false,
  },
  canRedo: {
    type: Boolean,
    default: false,
  },
  checkState: {
    type: String,
    default: 'idle',
  },
});

const emit = defineEmits(['undo', 'redo', 'hint', 'check', 'settings', 'home']);
</script>

<template>
  <div class="grid grid-cols-6 gap-xs pt-xs" role="toolbar" aria-label="游戏工具栏">
    <!-- Undo -->
    <button id="btn-undo" type="button" aria-label="撤销" title="撤销" :disabled="!canUndo" class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline disabled:opacity-35 disabled:pointer-events-none" @click="emit('undo')">
      <AppIcon name="undo" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">撤销</span>
    </button>

    <!-- Redo -->
    <button id="btn-redo" type="button" aria-label="重做" title="重做" :disabled="!canRedo" class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline disabled:opacity-35 disabled:pointer-events-none" @click="emit('redo')">
      <AppIcon name="redo" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">重做</span>
    </button>

    <!-- Hint: auto-fill all possible candidate numbers for unconfirmed cells -->
    <button id="btn-hint" type="button" aria-label="提示" title="自动填充所有空格的可能数字" class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('hint')">
      <AppIcon name="lightbulb" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">提示</span>
    </button>

    <!-- Check: highlight incorrect filled numbers in red -->
    <button
      id="btn-check"
      type="button"
      aria-label="检查错误"
      title="检查已填数字是否有误"
      class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline"
      :class="
        checkState === 'error'
          ? 'bg-error-container text-on-error-container'
          : checkState === 'ok'
            ? 'bg-light-primary-container text-success'
            : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
      "
      @click="emit('check')"
    >
      <AppIcon name="check-circle" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">检查</span>
    </button>

    <!-- Settings -->
    <button id="btn-settings" type="button" aria-label="设置" title="设置" class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('settings')">
      <AppIcon name="settings" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">设置</span>
    </button>

    <!-- Home -->
    <button id="btn-home" type="button" aria-label="首页" title="首页" class="game-toolbar-btn inline-flex flex-col items-center justify-center gap-0.5 py-sm rounded bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-colors duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('home')">
      <AppIcon name="home" size-class="w-5 h-5" />
      <span class="toolbar-btn-label font-label text-label-sm leading-none whitespace-nowrap">首页</span>
    </button>
  </div>
</template>
