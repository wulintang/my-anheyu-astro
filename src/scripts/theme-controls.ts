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

const GLASS_KEY = 'glass-blur';
const GRAIN_KEY = 'grain';
const SCHEME_KEY = 'scheme';
const DEFAULT_GLASS = 16;



let sessionSeed: SeedRecipe | null = null;
let sessionSkin: string | null = null;

try {
  localStorage.removeItem('seed');
  localStorage.removeItem('appearance-skin');
} catch {   }

 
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

 

function readStoredSeed(): SeedRecipe | null {
  return sessionSeed;
}

function writeStoredSeed(seed: SeedRecipe | null) {
  sessionSeed = seed;
}

 
const backendSkin = root.dataset.appearanceSkin || 'brand_blue';

 
let appearanceTokens: unknown = {};
try { appearanceTokens = JSON.parse(root.dataset.appearanceTokens || '{}'); } catch {   }
function activeSkin(): string {
  return sessionSkin || backendSkin;
}
function skinRecipe(id: string, isDark: boolean): SeedRecipe {
  return skinSeed(id, appearanceTokens, isDark);
}

 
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

  
  const chosenSkin = sessionSkin || backendSkin;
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
    
    localStorage.setItem(AUTO_THEME_KEY, 'true');
  }
  applyMode(mode);
  armSchedule();
}



function setExpanded(button: HTMLElement | null, expanded: boolean) {
  button?.setAttribute('aria-expanded', String(expanded));
}

function setPanel(panel: HTMLElement | null, button: HTMLElement | null, open: boolean) {
  panel?.classList.toggle('hidden', !open);
  setExpanded(button, open);
}



function closeUserPanels() {
  document.querySelectorAll<HTMLElement>('[data-user-guest-panel], [data-user-auth-panel]')
    .forEach((p) => p.classList.add('hidden'));
  setExpanded(document.querySelector<HTMLElement>('[data-user-menu-trigger]'), false);
}

function closeDockPanels() {
  document.querySelectorAll<HTMLElement>('[data-menu-panel], [data-toc-panel], [data-display-panel], [data-player-panel]')
    .forEach((p) => p.classList.add('hidden'));
  setExpanded(document.querySelector<HTMLElement>('[data-menu-toggle]'), false);
  setExpanded(document.querySelector<HTMLElement>('[data-display-menu]'), false);
  setExpanded(document.querySelector<HTMLElement>('[data-music-btn]'), false);
}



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
 

function setSeed(seed: SeedRecipe) {
  
  sessionSkin = null;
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
    
    closeDockPanels();
    return;
  }

  const skinButton = target.closest<HTMLElement>('[data-skin-preset]');
  if (skinButton?.dataset.skinPreset) {
    const id = skinButton.dataset.skinPreset;
    
    writeStoredSeed(null);
    sessionSkin = id === backendSkin ? null : id;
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

  
  
  const insideDock = !!target.closest('[data-dock]');
  if (insideDock) return;
  
  
  
  const insideMusicCard = !!target.closest('[data-essay-music], .essay-music-player, .markdown-music-player');
  if (insideMusicCard) return;
  if (!target.closest('[data-display-panel]'))
    setPanel(displayPanel, document.querySelector('[data-display-menu]'), false);
  if (!target.closest('[data-menu-panel]'))
    setPanel(menuPanel, document.querySelector('[data-menu-toggle]'), false);
  if (!target.closest('[data-player-panel]'))
    setPanel(playerPanel, document.querySelector('[data-music-btn]'), false);
  
  if (!target.closest('[data-user-menu]')) closeUserPanels();
});

document.addEventListener('keydown', (event) => {
  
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


document.addEventListener('astro:page-load', () => {
  applyMode(storedMode());
  syncCodeTheme();
  syncDisplayState();
  armSchedule();
});
