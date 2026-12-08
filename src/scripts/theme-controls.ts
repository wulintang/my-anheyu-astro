import {
  defaultScheme,
  defaultTheme,
  inkSeed,
  seedLimits,
  seedPresets,
  type SeedRecipe
} from '../config/theme';

type ColorMode = 'light' | 'auto' | 'dark';
type AppliedColorMode = 'light' | 'dark';

const root = document.documentElement;
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const codeThemes = {
  light: 'github-light',
  dark: 'github-dark'
};

const SEED_KEY = 'seed';
const GLASS_KEY = 'glass-blur';
const GRAIN_KEY = 'grain';
const SCHEME_KEY = 'scheme';
const DEFAULT_GLASS = 16;

function currentColorMode(): AppliedColorMode {
  return root.classList.contains('dark') ? 'dark' : 'light';
}

function storedMode(): ColorMode {
  const value = localStorage.getItem('color-mode');
  return value === 'light' || value === 'dark' ? value : 'auto';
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

/* Apply a recipe inline, or restore the ink theme (no inline values). */
function applySeed(seed: SeedRecipe | null) {
  if (seed) {
    root.dataset.theme = 'custom';
    root.style.setProperty('--seed-recipe-l', String(seed.l));
    root.style.setProperty('--seed-recipe-c', String(seed.c));
    root.style.setProperty('--seed-recipe-h', String(seed.h));
  } else {
    root.dataset.theme = defaultTheme;
    root.style.removeProperty('--seed-recipe-l');
    root.style.removeProperty('--seed-recipe-c');
    root.style.removeProperty('--seed-recipe-h');
  }
}

const seedMatches = (a: SeedRecipe, b: SeedRecipe) =>
  Math.abs(a.l - b.l) < 1e-3 && Math.abs(a.c - b.c) < 1e-3 && Math.abs(a.h - b.h) < 1e-3;

function currentSeed(): SeedRecipe {
  return readStoredSeed() ?? inkSeed;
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

  document.querySelectorAll<HTMLElement>('[data-seed-preset]').forEach((button) => {
    const preset = seedPresets.find((item) => item.id === button.dataset.seedPreset);
    button.setAttribute('aria-pressed', String(!!preset && seedMatches(preset, seed)));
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

function applyMode(mode: ColorMode) {
  const dark = mode === 'dark' || (mode === 'auto' && systemDark.matches);
  const changed = root.classList.contains('dark') !== dark;
  root.classList.toggle('dark', dark);
  syncDisplayState();
  if (changed) {
    syncCodeTheme();
    notifyColorModeChange();
  }
}

function setMode(mode: ColorMode) {
  if (mode === 'auto') localStorage.removeItem('color-mode');
  else localStorage.setItem('color-mode', mode);
  applyMode(mode);
}

// Follow the OS while in auto mode.
systemDark.addEventListener('change', () => {
  if (storedMode() === 'auto') applyMode('auto');
});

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

  const presetButton = target.closest<HTMLElement>('[data-seed-preset]');
  if (presetButton?.dataset.seedPreset) {
    const preset = seedPresets.find((item) => item.id === presetButton.dataset.seedPreset);
    const seed = preset && preset.id !== 'ink' ? preset : null;
    writeStoredSeed(seed);
    applySeed(seed);
    syncSeedControls(seed ?? inkSeed);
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
// SPA 切页后重新同步新页面的代码块主题与显示设置（事件均为 document 委托，只绑定一次）
document.addEventListener('astro:page-load', () => {
  syncCodeTheme();
  syncDisplayState();
});
