const SCRIPT_ID = 'air-conditioner-script-tag';
const SCRIPT_URL = 'https://npm.elemecdn.com/anzhiyu-air-conditioner@1.0.1/index.3f125bc6.js';

const CSS_VARIABLES_TO_MANAGE = [
  '--el-color-primary',
  '--el-color-primary-dark-1',
  '--el-color-primary-dark-2',
  '--el-color-primary-light-1',
  '--el-color-primary-light-2',
  '--el-color-primary-light-3',
  '--el-color-primary-light-4',
  '--el-color-primary-light-5',
  '--el-color-primary-light-6',
  '--el-color-primary-light-7',
  '--el-color-primary-light-8',
  '--el-color-primary-light-9',
  '--anzhiyu-main',
  '--anzhiyu-main-op-deep',
  '--anzhiyu-main-op-light',
] as const;

interface SnapshotValue {
  exists: boolean;
  value: string;
}

type Snapshot = Record<string, SnapshotValue>;

function snapshotCssVariables(names: readonly string[], reader: CSSStyleDeclaration): Snapshot {
  return names.reduce<Snapshot>((snapshot, name) => {
    const value = reader.getPropertyValue(name).trim();
    snapshot[name] = { exists: value.length > 0, value };
    return snapshot;
  }, {});
}

function restoreCssVariables(snapshot: Snapshot, writer: CSSStyleDeclaration) {
  Object.entries(snapshot).forEach(([name, saved]) => {
    if (saved.exists) writer.setProperty(name, saved.value);
    else writer.removeProperty(name);
  });
}

let cleanup: (() => void) | undefined;

function mount() {
  if (!document.getElementById('air-conditioner-vue')) return;

  const root = document.documentElement;
  const snapshot = snapshotCssVariables(CSS_VARIABLES_TO_MANAGE, getComputedStyle(root));

  let tag = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (!tag) {
    tag = document.createElement('script');
    tag.id = SCRIPT_ID;
    tag.src = SCRIPT_URL;
    tag.defer = true;
    document.body.appendChild(tag);
  }

  cleanup = () => {
    (window as any).anzhiyu_air_conditioner?.destroy?.();
    delete (window as any).anzhiyu_air_conditioner;
    document.getElementById(SCRIPT_ID)?.remove();
    restoreCssVariables(snapshot, root.style);
  };
}

document.addEventListener('astro:page-load', () => {
  cleanup?.();
  cleanup = undefined;
  mount();
});

document.addEventListener('astro:before-swap', () => {
  cleanup?.();
  cleanup = undefined;
});
