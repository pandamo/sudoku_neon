<script setup>
import { onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { gameStore } from './store/gameStore.js';
import { authStore } from './store/authStore.js';
import HomeView from './views/HomeView.vue';
import GameView from './views/GameView.vue';
import SettingsModal from './components/SettingsModal.vue';

const currentView = ref('home');
const settingsOpen = ref(false);
const isGeneratingRandom = ref(false);
const gameViewRef = ref(null);

function handleGlobalVisibilityChange() {
  if (!authStore.isLoggedIn()) return;
  if (document.hidden) {
    if (currentView.value !== 'game' && authStore.state.pendingSync) {
      authStore.flushCloudSave({ keepalive: true });
    }
  } else {
    authStore.pullLatestFromCloud();
  }
}

function handleGlobalBeforeUnload() {
  if (currentView.value === 'game') return;
  if (authStore.isLoggedIn() && authStore.state.pendingSync) {
    authStore.flushCloudSave({ keepalive: true });
  }
}

onMounted(() => {
  authStore.initAuthAndSync();
  document.addEventListener('visibilitychange', handleGlobalVisibilityChange);
  window.addEventListener('beforeunload', handleGlobalBeforeUnload);
});

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', handleGlobalVisibilityChange);
  window.removeEventListener('beforeunload', handleGlobalBeforeUnload);
});

watchEffect(() => {
  if (typeof document !== 'undefined') {
    const isDark = gameStore.state.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.setProperty(
      '--theme-hue',
      String(gameStore.state.settings.hueRotate || 0)
    );
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDark ? '#0B0C0E' : '#FAF7F5');
    }
  }
});

function handleContinueGame() {
  if (!gameStore.state.activeGame) return;
  currentView.value = 'game';
}

function handleStartLevel(star, level) {
  const started = gameStore.startFixedLevel(star, level);
  if (started) {
    currentView.value = 'game';
  }
}

async function handleStartRandom(star) {
  if (isGeneratingRandom.value) return;
  isGeneratingRandom.value = true;
  try {
    const started = await gameStore.startRandomLevel(star);
    if (started) {
      currentView.value = 'game';
    }
  } finally {
    isGeneratingRandom.value = false;
  }
}

function handleRestartGame() {
  settingsOpen.value = false;
  if (gameViewRef.value) {
    gameViewRef.value.resetLocalGame();
  }
}

function handleLogout() {
  authStore.logout();
  settingsOpen.value = false;
}
</script>

<template>
  <div class="min-h-[100dvh] w-full bg-light-surface text-light-on-surface relative">
    <HomeView
      v-if="currentView === 'home'"
      :store="gameStore"
      :auth-store="authStore"
      :generating-random="isGeneratingRandom"
      @open-settings="settingsOpen = true"
      @continue-game="handleContinueGame"
      @start-level="handleStartLevel"
      @start-random="handleStartRandom"
    />

    <GameView
      v-else
      ref="gameViewRef"
      :store="gameStore"
      :is-paused="settingsOpen"
      @open-settings="settingsOpen = true"
      @go-home="currentView = 'home'"
    />

    <SettingsModal
      :open="settingsOpen"
      :hue-rotate="gameStore.state.settings.hueRotate"
      :theme="gameStore.state.settings.theme"
      :in-game="currentView === 'game'"
      :user="authStore.state.user"
      @close="settingsOpen = false"
      @update:hue-rotate="gameStore.setHueRotate"
      @update:theme="gameStore.setTheme"
      @restart="handleRestartGame"
      @logout="handleLogout"
    />
  </div>
</template>
