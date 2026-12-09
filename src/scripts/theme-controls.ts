import {
  defaultScheme,
  seedLimits,
  skinSeed,
  type SeedRecipe
} from '../config/theme';

type ColorMode = 'light' | 'auto' | 'dark';
type AppliedColorMode = 'light' | 'dark';

const root = document.documentElement;
const codeThemes = {
  light: 'github-light',
  dark: 'github-dark'
};

const SEED_KEY = 'seed';
const GLASS_KEY = 'glass-blur';
const GRAIN_KEY = 'grain';
const SCHEME_KEY = 'scheme';
const DEFAULT_GLASS = 16;

/* 后台定时深浅模式：默认模式与亮/暗开始时间由 BaseLayout 写在 <html> 上 */
const AUTO_THEME_KEY = 'anheyu-theme-auto-managed';
const backendDefaultMode: ColorMode = root.dataset.defaultThemeMode === 'dark' || root.dataset.defaultThemeMode === 'light'
  ? root.dataset.defaultThemeMode as ColorMode
  : 'auto';
const lightStart = root.dataset.themeLightStart || '08:00';
const darkStart = root.dataset.themeDarkStart || '20:00';

function toMinutes(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 与 BaseLayout 内联脚本同一套规则：按本地时钟判断当前该亮还是暗。 */
function scheduledDark(): boolean {
  const lm = toMinutes(lightStart);
  const dm = toMinutes(darkStart);
  if (lm === null || dm === null || lm === dm) return false;
  const nowDate = new Date();
  const now = nowDate.getHours() * 60 + nowDate.getMinutes();
  return lm < dm ? (now >= dm || now < lm) : (now >= dm && now < lm);
}

function nextScheduleDelay(): number {
  const lm = toMinutes(lightStart);
  const dm = toMinutes(darkStart);
  if (lm === null || dm === null || lm === dm) return 0;
  const nowDate = new Date();
  const now = nowDate.getHours() * 60 + nowDate.getMinutes();
  const boundaries = [lm, dm].map((minute) => {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), Math.floor(minute / 60), minute % 60, 0, 0);
    if (d.getTime() <= nowDate.getTime()) d.setDate(d.getDate() + 1);
    return d.getTime();
  });
  return Math.min(...boundaries) - nowDate.getTime();
}

function currentColorMode(): AppliedColorMode {
  return root.classList.contains('dark') ? 'dark' : 'light';
}

function storedMode(): ColorMode {
  const value = localStorage.getItem('color-mode');
  // 用户手动选过 light/dark 就一直优先；否则交给后台默认模式（含 auto 定时）。
  return value === 'light' || value === 'dark' ? value : backendDefaultMode;
}

function isAutoManaged(): boolean {
  return localStorage.getItem(AUTO_THEME_KEY) === 'true';
}

function syncCodeTheme() {
  const theme = codeThemes[currentColorMode()];
  document.querySelectorAll<HTMLElement>('.expressive-code').forEach((block) => {
    block.dataset.theme = theme;
  });
}

/* Seed color ------------------------------------------------------------- */

function readStoredSeed(): SeedRecipe | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SEED_KEY) ?? 'null');
    if (value && typeof value === 'object') {
      const seed = value as Record<string, unknown>;
      if (typeof seed.l === 'number' && typeof seed.c === 'number' && typeof seed.h === 'number') {
        return { l: seed.l, c: seed.c, h: seed.h };
      }
    }
  } catch {
    // Corrupt storage — fall through to the default.
  }
  return null;
}

function writeStoredSeed(seed: SeedRecipe | null) {
  if (seed) localStorage.setItem(SEED_KEY, JSON.stringify(seed));
  else localStorage.removeItem(SEED_KEY);
}

/* 后台默认皮肤 id；无用户自定义 seed 时按当前深浅取该皮肤的 recipe。 */
const backendSkin = root.dataset.appearanceSkin || 'brand_blue';

/* 当前皮肤 id：后台默认 + 用户选中的覆盖。tokens 覆盖从 html data 带过来。 */
const SKIN_KEY = 'appearance-skin';
let appearanceTokens: unknown = {};
try { appearanceTokens = JSON.parse(root.dataset.appearanceTokens || '{}'); } catch { /* 保持空覆盖 */ }
function activeSkin(): string {
  return localStorage.getItem(SKIN_KEY) || backendSkin;
}
function skinRecipe(id: string, isDark: boolean): SeedRecipe {
  return skinSeed(id, appearanceTokens, isDark);
}

/* Apply a recipe inline. 空值表示回到当前皮肤（而不是硬编码的 ink）。 */
function applySeed(seed: SeedRecipe | null) {
  const recipe = seed ?? skinRecipe(activeSkin(), currentColorMode() === 'dark');
  root.dataset.theme = seed ? 'custom' : 'skin';
  root.style.setProperty('--seed-recipe-l', String(recipe.l));
  root.style.setProperty('--seed-recipe-c', String(recipe.c));
  root.style.setProperty('--seed-recipe-h', String(recipe.h));
}

function currentSeed(): SeedRecipe {
  return readStoredSeed() ?? skinRecipe(activeSkin(), currentColorMode() === 'dark');
}

function syncSeedControls(seed: SeedRecipe) {
  // Wheel thumb: hue is the clockwise angle from 3 o'clock (matching the
  // conic-gradient in global.css), chroma the distance from center.
  const wheel = document.querySelector<HTMLElement>('[data-seed-wheel]');
  if (wheel) {
    const angle = (seed.h * Math.PI) / 180;
    const radius = Math.min(seed.c / seedLimits.chroma.max, 1) * 50;
    wheel.style.setProperty('--wheel-x', `${50 + radius * Math.cos(angle)}%`);
    wheel.style.setProperty('--wheel-y', `${50 + radius * Math.sin(angle)}%`);
    wheel.setAttribute('aria-valuenow', String(Math.round(seed.h)));
    wheel.setAttribute('aria-valuetext', `${Math.round(seed.h)}° ${seed.c.toFixed(2)}`);
  }

  const lightness = document.querySelector<HTMLInputElement>('[data-seed-l]');
  if (lightness) lightness.value = String(seed.l);

  const outputs = {
    '[data-seed-h-output]': `${Math.round(seed.h)}°`,
    '[data-seed-c-output]': seed.c.toFixed(2),
    '[data-seed-l-output]': `${Math.round(seed.l * 100)}%`
  };
  for (const [selector, text] of Object.entries(outputs)) {
    const output = document.querySelector<HTMLElement>(selector);
    if (output) output.textContent = text;
  }

  // 皮肤预设按选中的 skin id 高亮；轮盘自定义（无 skin 选中）时不高亮任何预设。
  const chosenSkin = localStorage.getItem(SKIN_KEY);
  document.querySelectorAll<HTMLElement>('[data-skin-preset]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.skinPreset === chosenSkin));
  });
}

function syncDisplayState() {
  const mode = storedMode();
  document.querySelectorAll<HTMLElement>('[data-color-mode]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.colorMode === mode));
  });

  syncSeedControls(currentSeed());

  const glass = localStorage.getItem(GLASS_KEY);
  document.querySelectorAll<HTMLInputElement>('[data-glass-blur]').forEach((input) => {
    input.value = glass !== null ? glass : String(DEFAULT_GLASS);
  });
  const grain = localStorage.getItem(GRAIN_KEY);
  document.querySelectorAll<HTMLInputElement>('[data-grain]').forEach((input) => {
    input.value = grain !== null ? grain : '0';
  });
  const activeScheme = localStorage.getItem(SCHEME_KEY) ?? defaultScheme;
  document.querySelectorAll<HTMLElement>('[data-scheme-preset]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.schemePreset === activeScheme));
  });
}

function notifyColorModeChange() {
  document.dispatchEvent(
    new CustomEvent('astro-narrow:color-mode-change', {
      detail: { mode: currentColorMode() }
    })
  );
}

let scheduleTimer = 0;

function clearSchedule() {
  if (scheduleTimer) { window.clearTimeout(scheduleTimer); scheduleTimer = 0; }
}

/** 后台默认是 auto 且用户没手动选过时，到下一个亮/暗边界自动切换。 */
function armSchedule() {
  clearSchedule();
  if (backendDefaultMode !== 'auto' || isAutoManaged()) return;
  const effective = storedMode();
  if (effective !== 'auto') return;
  scheduleTimer = window.setTimeout(() => {
    scheduleTimer = 0;
    applyMode('auto');
    armSchedule();
  }, nextScheduleDelay() + 1000);
}

function applyMode(mode: ColorMode) {
  const dark = mode === 'dark' || (mode === 'auto' && (backendDefaultMode === 'dark' ? true : backendDefaultMode === 'light' ? false : scheduledDark()));
  const changed = root.classList.contains('dark') !== dark;
  root.classList.toggle('dark', dark);
  // 皮肤模式下（无轮盘自定义 seed）深浅切换要换用该皮肤的 light/dark 两份色。
  if (!readStoredSeed()) applySeed(null);
  syncDisplayState();
  if (changed) {
    syncCodeTheme();
    notifyColorModeChange();
  }
}

function setMode(mode: ColorMode) {
  if (mode === 'auto') {
    localStorage.removeItem('color-mode');
    localStorage.removeItem(AUTO_THEME_KEY);
  } else {
    localStorage.setItem('color-mode', mode);
    // 用户明确手动选择后，后台 auto 定时不再接管。
    localStorage.setItem(AUTO_THEME_KEY, 'true');
  }
  applyMode(mode);
  armSchedule();
}

// 后台 auto 按本地时钟定时，不再跟随系统偏好；手动模式也不受系统影响。

function setExpanded(button: HTMLElement | null, expanded: boolean) {
  button?.setAttribute('aria-expanded', String(expanded));
}

function setPanel(panel: HTMLElement | null, button: HTMLElement | null, open: boolean) {
  panel?.classList.toggle('hidden', !open);
  setExpanded(button, open);
}

// 用户面板（登录/注册悬浮 + 已登录面板）与 dock 其他面板共用同一套互斥：
// 打开任一面板前先关掉用户面板；用户面板自己打开时会关掉其余 dock 面板。
function closeUserPanels() {
  document.querySelectorAll<HTMLElement>('[data-user-guest-panel], [data-user-auth-panel]')
    .forEach((p) => p.classList.add('hidden'));
  setExpanded(document.querySelector<HTMLElement>('[data-user-menu-trigger]'), false);
}
// 供 UserMenu.astro 打开自身时调用：关掉其余全部 dock 面板（点 A 只开 A）。
function closeDockPanels() {
  document.querySelectorAll<HTMLElement>('[data-menu-panel], [data-toc-panel], [data-display-panel], [data-player-panel]')
    .forEach((p) => p.classList.add('hidden'));
  setExpanded(document.querySelector<HTMLElement>('[data-menu-toggle]'), false);
  setExpanded(document.querySelector<HTMLElement>('[data-display-menu]'), false);
  setExpanded(document.querySelector<HTMLElement>('[data-music-btn]'), false);
}

// 即刻卡片投稿后由 Dock 主动展开播放器；沿用同一套面板互斥，不新增第二套开关逻辑。
// 不做时间窗抑制：是否关闭面板一律由 click 处理器按点击目标确定性判定。
document.addEventListener('dock:open-player', () => {
  const playerPanel = document.querySelector<HTMLElement>('[data-player-panel]');
  if (!playerPanel) return;
  setPanel(playerPanel, document.querySelector<HTMLElement>('[data-music-btn]'), true);
  setPanel(document.querySelector<HTMLElement>('[data-menu-panel]'), document.querySelector<HTMLElement>('[data-menu-toggle]'), false);
  setPanel(document.querySelector<HTMLElement>('[data-display-panel]'), document.querySelector<HTMLElement>('[data-display-menu]'), false);
  closeUserPanels();
});

document.addEventListener('input', (event) => {
  const target = event.target as HTMLElement;

  const seedInput = target.closest<HTMLInputElement>('[data-seed-l]');
  if (seedInput) {
    const seed = { ...currentSeed(), l: Number(seedInput.value) };
    writeStoredSeed(seed);
    applySeed(seed);
    syncSeedControls(seed);
    return;
  }

  const glassInput = target.closest<HTMLInputElement>('[data-glass-blur]');
  if (glassInput) {
    localStorage.setItem(GLASS_KEY, glassInput.value);
    root.style.setProperty('--glass', glassInput.value);
    return;
  }

  const grainInput = target.closest<HTMLInputElement>('[data-grain]');
  if (grainInput) {
    localStorage.setItem(GRAIN_KEY, grainInput.value);
    root.style.setProperty('--grain', String(Number(grainInput.value) / 100));
  }
});
/* Seed wheel: angle = hue (clockwise from 3 o'clock), radius = chroma. */

function setSeed(seed: SeedRecipe) {
  // 轮盘自定义色优先于后台皮肤：清掉皮肤选中标记，预设不再高亮。
  localStorage.removeItem(SKIN_KEY);
  writeStoredSeed(seed);
  applySeed(seed);
  syncSeedControls(seed);
}

function seedFromWheelPoint(wheel: HTMLElement, clientX: number, clientY: number): SeedRecipe {
  const rect = wheel.getBoundingClientRect();
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  const h = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360);
  const c = Math.min(Math.hypot(dx, dy) / (rect.width / 2), 1) * seedLimits.chroma.max;
  return { ...currentSeed(), h, c: Math.round(c * 100) / 100 };
}

document.addEventListener('pointerdown', (event) => {
  const wheel = (event.target as HTMLElement).closest<HTMLElement>('[data-seed-wheel]');
  if (!wheel) return;
  event.preventDefault();
  wheel.focus();
  wheel.setPointerCapture(event.pointerId);
  setSeed(seedFromWheelPoint(wheel, event.clientX, event.clientY));

  const move = (moveEvent: PointerEvent) =>
    setSeed(seedFromWheelPoint(wheel, moveEvent.clientX, moveEvent.clientY));
  const stop = () => {
    wheel.removeEventListener('pointermove', move);
    wheel.removeEventListener('pointerup', stop);
    wheel.removeEventListener('pointercancel', stop);
  };
  wheel.addEventListener('pointermove', move);
  wheel.addEventListener('pointerup', stop);
  wheel.addEventListener('pointercancel', stop);
});

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;

  const displayButton = target.closest<HTMLElement>('[data-display-menu]');
  const menuButton = target.closest<HTMLElement>('[data-menu-toggle]');
  const musicButton = target.closest<HTMLElement>('[data-music-btn]');
  const userTrigger = target.closest<HTMLElement>('[data-user-menu-trigger]');
  const displayPanel = document.querySelector<HTMLElement>('[data-display-panel]');
  const menuPanel = document.querySelector<HTMLElement>('[data-menu-panel]');
  const playerPanel = document.querySelector<HTMLElement>('[data-player-panel]');

  if (displayButton) {
    const willOpen = displayPanel?.classList.contains('hidden') ?? false;
    setPanel(displayPanel, displayButton, willOpen);
    setPanel(menuPanel, document.querySelector('[data-menu-toggle]'), false);
    setPanel(playerPanel, document.querySelector('[data-music-btn]'), false);
    closeUserPanels();
    return;
  }

  if (target.closest('[data-display-close]')) {
    setPanel(displayPanel, document.querySelector('[data-display-menu]'), false);
    return;
  }

  if (menuButton) {
    const willOpen = menuPanel?.classList.contains('hidden') ?? false;
    setPanel(menuPanel, menuButton, willOpen);
    setPanel(displayPanel, document.querySelector('[data-display-menu]'), false);
    setPanel(playerPanel, document.querySelector('[data-music-btn]'), false);
    closeUserPanels();
    return;
  }

  if (musicButton) {
    const willOpen = playerPanel?.classList.contains('hidden') ?? false;
    setPanel(playerPanel, musicButton, willOpen);
    setPanel(menuPanel, document.querySelector('[data-menu-toggle]'), false);
    setPanel(displayPanel, document.querySelector('[data-display-menu]'), false);
    closeUserPanels();
    return;
  }

  if (userTrigger) {
    // 用户面板自身开关由 UserMenu.astro 处理（冒泡到这里），这里只负责关掉其余 dock 面板。
    closeDockPanels();
    return;
  }

  const skinButton = target.closest<HTMLElement>('[data-skin-preset]');
  if (skinButton?.dataset.skinPreset) {
    const id = skinButton.dataset.skinPreset;
    // 选中后台皮肤：清掉轮盘自定义 seed，按当前深浅应用该皮肤，并记录 skin id 供切模式跟随。
    writeStoredSeed(null);
    if (id === backendSkin) localStorage.removeItem(SKIN_KEY);
    else localStorage.setItem(SKIN_KEY, id);
    applySeed(null);
    syncDisplayState();
    return;
  }

  const schemePresetButton = target.closest<HTMLElement>('[data-scheme-preset]');
  if (schemePresetButton?.dataset.schemePreset) {
    const id = schemePresetButton.dataset.schemePreset;
    if (id === defaultScheme) localStorage.removeItem(SCHEME_KEY);
    else localStorage.setItem(SCHEME_KEY, id);
    root.dataset.scheme = id;
    syncDisplayState();
    return;
  }

  const modeButton = target.closest<HTMLElement>('[data-color-mode]');
  if (modeButton?.dataset.colorMode) {
    setMode(modeButton.dataset.colorMode as ColorMode);
    return;
  }

  // 整个 dock 内的交互（播放/上一首/下一首/列表项/iconify 图标等）都算「面板内部」，
  // 不能当成点外部而把面板关掉。否则点击播放键时一旦 closest 判定落空，面板就被误关。
  const insideDock = !!target.closest('[data-dock]');
  if (insideDock) return;
  // 音乐卡片是 Dock 播放器的远程控制端，点它们的播放/进度/音量不算「点外部」。
  // 否则卡片刚触发 dock:open-player 展开面板，同一次点击冒泡到这里又会被关掉。
  // 用目标归属直接判定，不依赖时间窗，音乐按钮本身的开合也不受影响。
  const insideMusicCard = !!target.closest('[data-essay-music], .essay-music-player, .markdown-music-player');
  if (insideMusicCard) return;
  if (!target.closest('[data-display-panel]'))
    setPanel(displayPanel, document.querySelector('[data-display-menu]'), false);
  if (!target.closest('[data-menu-panel]'))
    setPanel(menuPanel, document.querySelector('[data-menu-toggle]'), false);
  if (!target.closest('[data-player-panel]'))
    setPanel(playerPanel, document.querySelector('[data-music-btn]'), false);
  // 点 dock 外部时一并关闭用户面板（点 A 只留 A，这里 A 都不在则全关）
  if (!target.closest('[data-user-menu]')) closeUserPanels();
});

document.addEventListener('keydown', (event) => {
  // Keyboard access for the seed wheel: ←/→ hue, ↑/↓ chroma.
  const wheel = (event.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-seed-wheel]');
  if (wheel && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault();
    const seed = { ...currentSeed() };
    if (event.key === 'ArrowLeft') seed.h = (seed.h + 355) % 360;
    if (event.key === 'ArrowRight') seed.h = (seed.h + 5) % 360;
    if (event.key === 'ArrowUp')
      seed.c = Math.min(Math.round((seed.c + 0.02) * 100) / 100, seedLimits.chroma.max);
    if (event.key === 'ArrowDown') seed.c = Math.max(Math.round((seed.c - 0.02) * 100) / 100, 0);
    setSeed(seed);
    return;
  }

  if (event.key !== 'Escape') return;
  setPanel(
    document.querySelector('[data-display-panel]'),
    document.querySelector('[data-display-menu]'),
    false
  );
  setPanel(
    document.querySelector('[data-menu-panel]'),
    document.querySelector('[data-menu-toggle]'),
    false
  );
});

syncCodeTheme();
syncDisplayState();
applyMode(storedMode());
armSchedule();
// SPA 切页后：重新应用深浅（消除一会儿深一会儿浅）、同步代码块与显示设置、重排定时。
// 事件均为 document 委托，只绑定一次，不会随切页重复叠加。
document.addEventListener('astro:page-load', () => {
  applyMode(storedMode());
  syncCodeTheme();
  syncDisplayState();
  armSchedule();
});
