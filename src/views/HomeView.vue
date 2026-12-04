<script setup>
import { computed, ref, watch } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import { computeGameProgress, formatTime } from '../store/gameStore.js';

const props = defineProps({
  store: {
    type: Object,
    required: true,
  },
  authStore: {
    type: Object,
    default: null,
  },
  generatingRandom: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['open-settings', 'continue-game', 'start-level', 'start-random']);

const activeStar = ref(props.store.getDefaultSelectedStar());
const avatarLoadError = ref(false);

const authUser = computed(() => props.authStore?.state?.user || null);
const isAuthLoading = computed(() => Boolean(props.authStore?.state?.isLoading && !authUser.value));

watch(
  () => props.store.cloudAppliedCount?.value,
  () => {
    activeStar.value = props.store.getDefaultSelectedStar();
  }
);

watch(
  () => authUser.value?.avatar_url,
  () => {
    avatarLoadError.value = false;
  }
);

watch(
  [activeStar, () => props.store.isRandomUnlocked(activeStar.value)],
  ([star, unlocked]) => {
    if (!unlocked || typeof props.store.prefetchRandomPuzzle !== 'function') return;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => props.store.prefetchRandomPuzzle(star));
    } else {
      setTimeout(() => props.store.prefetchRandomPuzzle(star), 150);
    }
  },
  { immediate: true }
);

const activeGame = computed(() => props.store.state.activeGame);
const recommended = computed(() => props.store.getNextRecommendedLevel());

const heroInfo = computed(() => {
  if (activeGame.value) {
    const g = activeGame.value;
    const prefix = g.mode === 'random' ? '随机关 ·' : '关卡模式 ·';
    const suffix = g.mode === 'random' ? '' : `(${g.level})`;
    const time = formatTime(g.elapsedSeconds);
    const progress = computeGameProgress(g);
    return {
      hasActive: true,
      badge: '进行中',
      prefix,
      star: g.star,
      suffix,
      time,
      progress,
      meta: `${time} · ${progress}%`,
      buttonText: '继续',
    };
  }
  const rec = recommended.value;
  return {
    hasActive: false,
    badge: '待挑战',
    prefix: '关卡模式 ·',
    star: rec.star,
    suffix: `(${rec.level})`,
    time: '',
    progress: 0,
    meta: '按星级递进解锁 · 点击立即开始',
    buttonText: '开始挑战',
  };
});

const currentStarProgress = computed(() => props.store.state.progress[activeStar.value]);
const completedCount = computed(() => currentStarProgress.value.completedLevels.length);
const isRandomUnlocked = computed(() => props.store.isRandomUnlocked(activeStar.value));
const randomStats = computed(() => props.store.state.randomStats[activeStar.value]);

const levelItems = computed(() => {
  const star = activeStar.value;
  const p = currentStarProgress.value;
  const list = [];

  for (let i = 1; i <= 9; i++) {
    const isDone = p.completedLevels.includes(i);
    const isUnlocked = props.store.isLevelUnlocked(star, i);
    const isInProgress =
      activeGame.value &&
      activeGame.value.mode === 'level' &&
      activeGame.value.star === star &&
      activeGame.value.level === i;

    const isCurrent = isInProgress || (!isDone && isUnlocked && i === p.unlockedLevel);

    let subText = '未开启';
    if (isInProgress) {
      subText = '进行中';
    } else if (isDone) {
      const best = p.bestTimes[i];
      subText = best !== undefined ? formatTime(best) : '已完成';
    } else if (isCurrent) {
      subText = '可挑战';
    }

    list.push({
      level: i,
      isDone,
      isUnlocked,
      isCurrent,
      isInProgress,
      subText,
    });
  }
  return list;
});

function handleHeroAction() {
  if (activeGame.value) {
    emit('continue-game');
  } else {
    emit('start-level', recommended.value.star, recommended.value.level);
  }
}

function handleLevelClick(item) {
  if (!item.isUnlocked) return;
  if (item.isInProgress) {
    emit('continue-game');
  } else {
    emit('start-level', activeStar.value, item.level);
  }
}

function handleRandomClick() {
  if (!isRandomUnlocked.value || props.generatingRandom) return;
  emit('start-random', activeStar.value);
}
</script>

<template>
  <div class="min-h-[100dvh] w-full max-w-md mx-auto px-lg py-md flex flex-col justify-between gap-md">
    <!-- Top Header -->
    <header class="flex items-center justify-between gap-md">
      <div class="flex flex-col gap-xs">
        <h1 class="font-display text-display-lg-mobile text-light-on-surface leading-none">数独</h1>
        <p class="font-body text-body-md text-light-on-surface-variant">每日专注一刻</p>
      </div>

      <button id="home-settings" type="button" aria-label="设置" class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 transition-transform duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-outline" @click="emit('open-settings')">
        <AppIcon name="settings" size-class="w-5 h-5" />
      </button>
    </header>

    <!-- Main Content -->
    <main class="flex-1 flex flex-col justify-start gap-md">


      <!-- Continue Current / Next Recommended Game Card -->
      <article class="bg-light-surface-container-lowest rounded-xl p-md border border-border-default shadow-card flex flex-col gap-sm">
        <div class="flex flex-col gap-xs">
          <span role="status" class="self-start inline-flex items-center px-md py-xs rounded-full bg-light-primary-container text-light-on-primary-container">
            <span class="font-label text-label-sm">{{ heroInfo.badge }}</span>
          </span>
          <h2 class="font-title text-title-md text-light-on-surface mt-xs inline-flex items-center gap-1">
            <span>{{ heroInfo.prefix }}</span>
            <span class="inline-flex items-center gap-0.5">
              <AppIcon v-for="s in heroInfo.star" :key="s" name="star" size-class="w-4 h-4" />
            </span>
            <span v-if="heroInfo.suffix">{{ heroInfo.suffix }}</span>
          </h2>
          <div v-if="heroInfo.hasActive" class="font-mono text-mono-md text-light-on-surface-variant tabular-nums flex items-center gap-xs">
            <span class="inline-flex items-center gap-1" title="用时" aria-label="用时">
              <AppIcon name="timer" size-class="w-4 h-4 text-light-on-surface-variant" />
              <span>{{ heroInfo.time }}</span>
            </span>
            <span class="opacity-40">·</span>
            <span class="inline-flex items-center gap-1" title="进度" aria-label="进度">
              <AppIcon name="chart-pie" size-class="w-4 h-4 text-light-on-surface-variant" />
              <span>{{ heroInfo.progress }}%</span>
            </span>
          </div>
          <p v-else class="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
            {{ heroInfo.meta }}
          </p>
        </div>

        <footer class="flex items-center gap-sm">
          <button id="btn-continue-game" type="button" class="flex-1 inline-flex items-center justify-center gap-xs px-xl py-sm rounded-full bg-light-primary text-light-on-primary shadow-sm hover:opacity-95 active:scale-95 transition-transform duration-tap-feedback ease-tap-feedback focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary" @click="handleHeroAction">
            <AppIcon name="play" size-class="w-4 h-4" />
            <span class="font-label text-label-lg">{{ heroInfo.buttonText }}</span>
          </button>
        </footer>
      </article>

      <!-- Level Selection Section -->
      <section aria-label="关卡选择" class="bg-light-surface-container-lowest rounded-xl p-md border border-border-default shadow-card flex flex-col gap-md">
        <div class="flex items-center justify-between gap-sm">
          <h2 class="font-title text-title-md text-light-on-surface">关卡模式</h2>
        </div>

        <!-- Star Difficulty Tabs -->
        <div id="star-tablist" role="tablist" aria-label="难度星级" class="grid grid-cols-5 gap-xs p-xs rounded-full bg-light-surface-container border border-border-default">
          <button v-for="star in 5" :key="star" role="tab" type="button" :data-star="star" :aria-selected="activeStar === star" class="py-xs rounded-full transition-colors duration-mode-switch ease-mode-switch inline-flex items-center justify-center" :class="activeStar === star
            ? 'bg-light-primary text-light-on-primary shadow-sm'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
            " @click="activeStar = star">
            <span class="font-label text-label-sm inline-flex items-center justify-center">
              <AppIcon v-for="s in star" :key="s" name="star" size-class="w-2 h-4" />
            </span>
          </button>
        </div>

        <!-- 3x3 Level Grid -->
        <div id="level-grid" class="grid grid-cols-3 gap-sm" role="list" aria-label="关卡列表">
          <button v-for="item in levelItems" :key="item.level" type="button" role="listitem" :disabled="!item.isUnlocked" :aria-label="`第 ${item.level} 关，${item.subText}`" class="flex flex-col items-center justify-center py-sm rounded-md transition-transform duration-tap-feedback ease-tap-feedback focus-visible:outline-none" :class="item.isInProgress
            ? 'bg-light-primary-container border border-light-primary text-light-on-primary-container active:scale-95 focus-visible:ring-2 focus-visible:ring-light-primary'
            : item.isUnlocked
              ? 'bg-light-surface-container-low border border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 focus-visible:ring-2 focus-visible:ring-light-outline'
              : 'bg-light-surface-container-lowest border border-dashed border-light-outline-variant text-light-on-surface-variant opacity-65 cursor-not-allowed'
            " @click="handleLevelClick(item)">
            <span class="font-headline text-headline-md leading-none tabular-nums">
              {{ item.level }}
            </span>
            <span class="font-mono text-[11px] leading-none font-bold tabular-nums mt-xs inline-flex items-center justify-center gap-0.5">
              <AppIcon v-if="item.isDone" name="timer" size-class="w-3 h-3 shrink-0" />
              <span class="leading-none">{{ item.subText }}</span>
            </span>
          </button>
        </div>

        <!-- Random Level Button -->
        <button id="btn-random-level" type="button" :disabled="!isRandomUnlocked || generatingRandom" class="w-full inline-flex items-center justify-center gap-xs py-sm px-lg rounded-full border transition-transform duration-tap-feedback ease-tap-feedback focus-visible:outline-none" :class="isRandomUnlocked && !generatingRandom
          ? 'bg-light-surface-container-low border-border-default text-light-on-surface hover:bg-light-surface-container active:scale-95 focus-visible:ring-2 focus-visible:ring-light-outline'
          : 'bg-light-surface-container-lowest border-dashed border-light-outline-variant text-light-on-surface-variant opacity-70 cursor-not-allowed'
          " @click="handleRandomClick">
          <AppIcon :name="isRandomUnlocked ? 'shuffle' : 'lock'" size-class="w-4 h-4 text-light-on-surface-variant" />
          <span class="font-label text-label-lg">
            {{
              generatingRandom
                ? `正在生成${activeStar}星随机关...`
                : isRandomUnlocked
                  ? `随机关（${activeStar}星）`
                  : `完成${activeStar}星全部9关后开启随机关`
            }}
          </span>
        </button>

        <p v-if="isRandomUnlocked && randomStats.completed > 0" class="text-center font-mono text-mono-xs text-light-on-surface-variant tabular-nums">
          {{ activeStar }}星随机关已通关 {{ randomStats.completed }} 局
          <template v-if="randomStats.bestTime !== null">
            · 最佳 {{ formatTime(randomStats.bestTime) }}
          </template>
        </p>
      </section>
      <!-- Account / Cloud Sync Bar -->
      <section v-if="authStore" aria-label="账号与云存档" class="flex flex-col gap-lg mt-lg">
        <div v-if="authUser" class="bg-light-surface-container-lowest rounded-full px-md py-xs border border-border-default shadow-sm flex items-center justify-between gap-sm">
          <div class="flex items-center gap-sm min-w-0">
            <img v-if="authUser.avatar_url && !avatarLoadError" :src="authUser.avatar_url" :alt="authUser.name || '用户头像'" class="w-8 h-8 rounded-full object-cover border border-border-default shrink-0" referrerpolicy="no-referrer" @error="avatarLoadError = true" />
            <span v-else class="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md inline-flex items-center justify-center shrink-0">
              {{ (authUser.name || authUser.email || 'U').slice(0, 1).toUpperCase() }}
            </span>
            <div class="flex flex-col min-w-0">
              <span class="font-label text-label-md text-light-on-surface truncate">
                {{ authUser.name || authUser.email || '已登录用户' }}
              </span>
              <span class="font-body text-[11px] leading-tight text-light-on-surface-variant">
                {{ authStore.state.isSyncing ? '正在同步云存档...' : '已开启云存档同步' }}
              </span>
            </div>
          </div>

          <button id="btn-logout" type="button" class="inline-flex items-center gap-1 px-md py-xs rounded-full bg-light-surface-container-low border border-border-default text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface active:scale-95 transition-transform duration-tap-feedback shrink-0" @click="authStore.logout()">
            <AppIcon name="logout" size-class="w-3.5 h-3.5" />
            <span class="font-label text-label-sm">退出</span>
          </button>
        </div>

        <div v-else-if="isAuthLoading" class="flex items-center justify-center py-xs">
          <span class="font-body text-label-sm text-light-on-surface-variant">正在同步云端账号...</span>
        </div>

        <template v-else>
          <div class="flex items-center gap-sm">
            <span class="flex-1 h-px bg-border-default" aria-hidden="true" />
            <span class="font-body text-label-sm text-light-on-surface-variant shrink-0">登录同步关卡进度</span>
            <span class="flex-1 h-px bg-border-default" aria-hidden="true" />
          </div>

          <div class="grid grid-cols-2 gap-sm">
            <button id="btn-login-google" type="button" class="inline-flex items-center justify-center gap-xs py-sm px-md rounded-full bg-light-surface-container-lowest border border-border-default shadow-sm text-light-on-surface hover:bg-light-surface-container-low active:scale-95 transition-transform duration-tap-feedback" @click="authStore.loginWithGoogle()">
              <AppIcon name="google" size-class="w-4 h-4 shrink-0" />
              <span class="font-label text-label-md truncate">Google 登录</span>
            </button>

            <button id="btn-login-github" type="button" class="inline-flex items-center justify-center gap-xs py-sm px-md rounded-full bg-light-surface-container-lowest border border-border-default shadow-sm text-light-on-surface hover:bg-light-surface-container-low active:scale-95 transition-transform duration-tap-feedback" @click="authStore.loginWithGithub()">
              <AppIcon name="github" size-class="w-4 h-4 shrink-0" />
              <span class="font-label text-label-md truncate">GitHub 登录</span>
            </button>
          </div>
        </template>
      </section>
    </main>
  </div>
</template>
