<script setup>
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
  inGame: {
    type: Boolean,
    default: false,
  },
  user: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close', 'update:hueRotate', 'restart', 'logout']);

const presets = [
  { label: '暖棕', deg: 0 },
  { label: '雅绿', deg: 90 },
  { label: '海蓝', deg: 195 },
  { label: '靛紫', deg: 265 },
];
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-md sm:p-lg bg-light-on-surface/40 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="settings-title" @click.self="emit('close')">
      <div class="w-full max-w-sm max-h-[calc(100dvh-24px)] overflow-y-auto bg-light-surface-container-lowest rounded-xl p-lg border border-border-default shadow-modal flex flex-col gap-md sm:gap-lg">
        <header class="flex items-center justify-between">
          <div class="flex flex-col gap-0.5">
            <h2 id="settings-title" class="font-title text-title-md text-light-on-surface">界面样式设置</h2>
            <p class="font-body text-label-sm text-light-on-surface-variant">调整全局色调并自动保存</p>
          </div>
          <button type="button" aria-label="关闭设置" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-transform duration-tap-feedback" @click="emit('close')">
            <AppIcon name="close" size-class="w-4 h-4" />
          </button>
        </header>

        <!-- Hue Rotate Presets -->
        <section class="flex flex-col gap-sm">
          <div class="flex items-center justify-between">
            <span class="font-label text-label-lg text-light-on-surface">主题色调</span>
          </div>

          <div class="flex items-center justify-around gap-sm py-xs">
            <button v-for="preset in presets" :key="preset.deg" type="button" :aria-label="preset.label" :title="preset.label" class="inline-flex items-center justify-center rounded-full transition-all duration-tap-feedback active:scale-95 focus-visible:outline-none" @click="emit('update:hueRotate', preset.deg)">
              <span class="w-9 h-9 rounded-full border border-border-swatch shadow-sm transition-opacity duration-tap-feedback" :class="Math.round(hueRotate) === preset.deg
                ? 'opacity-100 ring-2 ring-light-primary ring-offset-2'
                : 'opacity-50 hover:opacity-80'
                " :style="{
                  backgroundColor: `hsl(${16 + preset.deg}, 29%, 53%)`,
                }" />
            </button>
          </div>
        </section>

        <!-- Continuous Hue Slider -->
        <section class="flex flex-col gap-xs">
          <div class="flex items-center justify-between text-label-sm text-light-on-surface-variant">
            <span>自由调色</span>
          </div>
          <input type="range" min="0" max="265" step="1" :value="Math.min(265, Math.max(0, hueRotate))" aria-label="界面色调角度" class="w-full accent-light-primary cursor-pointer" @input="emit('update:hueRotate', Number($event.target.value))" />
        </section>

        <!-- In-Game Actions -->
        <section v-if="inGame" class="pt-sm flex flex-col gap-sm">
          <button type="button" class="w-full inline-flex items-center justify-center gap-xs py-sm px-lg rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 transition-transform duration-tap-feedback" @click="emit('restart')">
            <AppIcon name="refresh" size-class="w-4 h-4" />
            <span class="font-label text-label-lg">重新开始本局</span>
          </button>
        </section>

        <!-- Account Actions -->
        <section v-if="user" class="flex flex-col gap-sm">
          <button id="btn-settings-logout" type="button" class="w-full inline-flex items-center justify-center gap-xs py-sm px-lg rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 transition-transform duration-tap-feedback" @click="emit('logout')">
            <AppIcon name="logout" size-class="w-4 h-4" />
            <span class="font-label text-label-lg">退出登录</span>
          </button>
        </section>

        <footer class="flex justify-end">
          <button type="button" class="w-full py-sm px-xl rounded-full bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95 active:scale-95 transition-transform duration-tap-feedback" @click="emit('close')">
            完成
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>
