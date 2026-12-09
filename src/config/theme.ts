




export interface AppearanceSkin {
  id: string;
  name: string;
  light: string;
  dark: string;
}

export const appearanceSkins: ReadonlyArray<AppearanceSkin> = [
  { id: 'brand_blue', name: '品牌蓝', light: '#163bf2', dark: '#f5b82a' },
  { id: 'emerald', name: '翡翠绿', light: '#059669', dark: '#34d399' },
  { id: 'violet', name: '紫罗兰', light: '#6d28d9', dark: '#c4b5fd' },
  { id: 'rose', name: '玫红', light: '#e11d48', dark: '#fb7185' },
  { id: 'amber', name: '琥珀', light: '#d97706', dark: '#fbbf24' },
  { id: 'cyan', name: '青蓝', light: '#0891b2', dark: '#22d3ee' },
  { id: 'slate', name: '板岩灰', light: '#334155', dark: '#94a3b8' },
  { id: 'crimson', name: '深红', light: '#b91c1c', dark: '#f87171' },
] as const;

export const DEFAULT_APPEARANCE_SKIN = 'brand_blue';

 
export function hexToSeed(hex: string): SeedRecipe {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim());
  if (!m) return { l: 0.3, c: 0.01, h: 285 }; 
  const h = m[1];
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const srgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const lin = srgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  const [r, g, b] = lin;
  const x = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b;
  const l_ = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m_ = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s_ = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
  const C = Math.sqrt(a * a + bb * bb);
  let hue = (Math.atan2(bb, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return { l: L, c: C, h: hue };
}





export function tokenPrimary(tokens: unknown, isDark: boolean): string {
  if (!tokens) return '';
  let obj: unknown = tokens;
  if (typeof tokens === 'string') {
    try { obj = JSON.parse(tokens); } catch { return ''; }
  }
  if (!obj || typeof obj !== 'object') return '';
  const branch = isDark ? (obj as any).dark : (obj as any).light;
  const primary = branch && typeof branch === 'object' ? branch.primary : '';
  return typeof primary === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(primary.trim()) ? primary.trim() : '';
}

 
export function skinSeed(skinId: string | undefined, tokens: unknown, isDark: boolean): SeedRecipe {
  const skin = appearanceSkins.find((s) => s.id === skinId) ?? appearanceSkins.find((s) => s.id === DEFAULT_APPEARANCE_SKIN)!;
  const override = tokenPrimary(tokens, isDark);
  return hexToSeed(override || (isDark ? skin.dark : skin.light));
}






export const defaultTheme = 'ink';







export interface SeedRecipe {
  l: number;
  c: number;
  h: number;
}



export const seedPresets: ReadonlyArray<SeedRecipe & { id: string; name: string }> =
  [
    { id: 'ink', name: '墨', l: 0.3, c: 0.01, h: 285 },
    { id: 'red', name: '红', l: 0.58, c: 0.22, h: 26 },
    { id: 'rose', name: '玫红', l: 0.69, c: 0.19, h: 352 },
    { id: 'amber', name: '琥珀', l: 0.67, c: 0.16, h: 58 },
    { id: 'grass', name: '草绿', l: 0.65, c: 0.15, h: 147 },
    { id: 'teal', name: '青', l: 0.65, c: 0.11, h: 182 },
    { id: 'blue', name: '蓝', l: 0.56, c: 0.21, h: 258 },
    { id: 'violet', name: '紫', l: 0.54, c: 0.18, h: 288 }
  ] as const;

 
export const inkSeed: SeedRecipe = seedPresets[0];






export const seedLimits = {
  hue: { min: 0, max: 359 },
  chroma: { min: 0, max: 0.34 },
  lightness: { min: 0.3, max: 0.7 }
} as const;







export const defaultScheme = 'plain';

export const schemes: ReadonlyArray<{ id: string; name: string }> = [
  { id: 'plain', name: '默认' },
  { id: 'tinted', name: '着色' },
  { id: 'vivid', name: '鲜明' },
  { id: 'soft', name: '柔和' }
];
