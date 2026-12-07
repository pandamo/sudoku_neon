<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  hueRotate: {
    type: Number,
    default: 0,
  },
  theme: {
    type: String,
    default: 'light',
  },
  inGame: {
    type: Boolean,
    default: false,
  },
  user: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close', 'update:hueRotate', 'update:theme', 'restart', 'logout']);

const panelRef = ref(null);

function handleKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    emit('close');
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (typeof window === 'undefined') return;
    if (isOpen) {
      window.addEventListener('keydown', handleKeydown);
      await nextTick();
      panelRef.value?.focus({ preventScroll: true });
    } else {
      window.removeEventListener('keydown', handleKeydown);
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown);
});

const presets = [
  { label: '暖棕', deg: 0 },
  { label: '雅绿', deg: 90 },
  { label: '海蓝', deg: 195 },
  { label: '靛紫', deg: 265 },
];
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
    <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-md sm:p-lg bg-scrim backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="settings-title" @click.self="emit('close')">
      <div ref="panelRef" tabindex="-1" class="modal-panel w-full max-w-sm max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain focus:outline-none bg-light-surface-container-lowest rounded-xl p-lg border border-border-default shadow-modal flex flex-col gap-md sm:gap-lg">
        <header class="flex items-center justify-between">
          <div class="flex flex-col gap-0.5">
            <h2 id="settings-title" class="font-title text-title-md text-light-on-surface">界面样式设置</h2>
            <p class="font-body text-label-sm text-light-on-surface-variant">切换外观模式与全局色调并自动保存</p>
          </div>
          <button type="button" aria-label="关闭设置" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('close')">
            <AppIcon name="close" size-class="w-4 h-4" />
          </button>
        </header>

        <!-- Theme Mode Toggle (Light / Dark) -->
        <section class="flex flex-col gap-sm">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-lg text-light-on-surface">外观模式</span>
          </div>
          <div class="grid grid-cols-2 gap-xs p-xs rounded-full bg-light-surface-container border border-border-default" role="radiogroup" aria-label="外观模式选择">
            <button
              id="btn-theme-light"
              type="button"
              role="radio"
              :aria-checked="theme !== 'dark'"
              class="inline-flex items-center justify-center gap-xs py-xs px-md rounded-full font-label text-label-lg transition-all duration-mode-switch ease-mode-switch active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              :class="theme !== 'dark'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'"
              @click="emit('update:theme', 'light')"
            >
              <AppIcon name="sun" size-class="w-4 h-4" />
              <span>浅色</span>
            </button>
            <button
              id="btn-theme-dark"
              type="button"
              role="radio"
              :aria-checked="theme === 'dark'"
              class="inline-flex items-center justify-center gap-xs py-xs px-md rounded-full font-label text-label-lg transition-all duration-mode-switch ease-mode-switch active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
              :class="theme === 'dark'
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'"
              @click="emit('update:theme', 'dark')"
            >
              <AppIcon name="moon" size-class="w-4 h-4" />
              <span>深色</span>
            </button>
          </div>
        </section>

        <!-- Hue Rotate Presets -->
        <section class="flex flex-col gap-sm">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-lg text-light-on-surface">主题色调</span>
          </div>

          <div class="flex items-center justify-around gap-sm py-xs">
            <button v-for="preset in presets" :key="preset.deg" type="button" :aria-label="`${preset.label}色调`" :aria-pressed="Math.round(hueRotate) === preset.deg" :title="preset.label" class="group inline-flex items-center justify-center rounded-full p-1 transition-all duration-tap-feedback active:scale-95 focus-visible:outline-none" @click="emit('update:hueRotate', preset.deg)">
              <span class="w-9 h-9 rounded-full border border-border-swatch shadow-sm transition-opacity duration-tap-feedback" :class="Math.round(hueRotate) === preset.deg
                ? 'opacity-100 ring-2 ring-light-primary ring-offset-2 ring-offset-light-surface-container-lowest'
                : 'opacity-50 hover:opacity-80 group-focus-visible:opacity-90 group-focus-visible:ring-2 group-focus-visible:ring-light-outline group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-light-surface-container-lowest'
                " :style="{
                  backgroundColor: theme === 'dark'
                    ? `hsl(${18 + preset.deg}, 52%, 64%)`
                    : `hsl(${16 + preset.deg}, 29%, 53%)`,
                }" />
            </button>
          </div>
        </section>

        <!-- Continuous Hue Slider -->
        <section class="flex flex-col gap-xs">
          <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant">
            <span>自由调色</span>
          </div>
          <input type="range" min="0" max="265" step="1" :value="Math.min(265, Math.max(0, hueRotate))" aria-label="界面色调角度" class="w-full accent-light-primary cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline focus-visible:ring-offset-4 focus-visible:ring-offset-light-surface-container-lowest" @input="emit('update:hueRotate', Number($event.target.value))" />
        </section>

        <!-- In-Game Actions -->
        <section v-if="inGame" class="pt-sm flex flex-col gap-sm">
          <button type="button" class="w-full inline-flex items-center justify-center gap-xs py-sm px-lg rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 transition duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('restart')">
            <AppIcon name="refresh" size-class="w-4 h-4" />
            <span class="font-label text-label-lg">重新开始本局</span>
          </button>
        </section>

        <!-- Account Actions -->
        <section v-if="user" class="flex flex-col gap-sm">
          <button id="btn-settings-logout" type="button" class="w-full inline-flex items-center justify-center gap-xs py-sm px-lg rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 transition duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('logout')">
            <AppIcon name="logout" size-class="w-4 h-4" />
            <span class="font-label text-label-lg">退出登录</span>
          </button>
        </section>

        <footer class="flex justify-end">
          <button id="btn-settings-done" type="button" class="w-full py-sm px-xl rounded-full bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 active:scale-95 transition duration-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-lowest" @click="emit('close')">
            完成
          </button>
        </footer>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>
