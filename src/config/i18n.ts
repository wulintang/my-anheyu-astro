export const defaultLocale = 'zh-cn';
export const locales = ['zh-cn'] as const;

export type Locale = (typeof locales)[number];

export const localeMeta: Record<Locale, { label: string; htmlLang: string; dateLocale: string }> = {
  'zh-cn': {
    label: '简体中文',
    htmlLang: 'zh-CN',
    dateLocale: 'zh-CN'
  }
};

export function getLocalePath(locale: Locale, path = '/') {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const localized =
    locale === defaultLocale ? normalized : `/${locale}${normalized === '/' ? '/' : normalized}`;
  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') return localized;
  return `${base.replace(/\/$/, '')}${localized}`.replace(/\/+/g, '/');
}
