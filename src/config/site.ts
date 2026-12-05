import type { Locale } from './i18n';

export const siteConfig = {
  name: '我的博客',
  shortName: '我的博客',
  description: '好奇心化作代码的地方',
  author: {
    name: '博主',
    title: { en: 'Writing', 'zh-cn': '' },
    description: { en: 'Notes and essays.', 'zh-cn': '' },
    avatar: '/favicon.svg',
    social: [] as { name: string; url: string; icon: string }[]
  },
  contentWidth: '56rem',
  ui: { dock: { enabled: true }, toc: { defaultPin: false } },
  nav: [
    'posts',
    'archives',
    { label: { en: 'Links', 'zh-cn': '友链' }, href: '/links/', icon: 'lucide:link' },
    { label: { en: 'Albums', 'zh-cn': '相册' }, href: '/albums/', icon: 'lucide:image' },
    { label: { en: 'About', 'zh-cn': '关于' }, href: '/about/', icon: 'lucide:info' },
    { label: { en: 'Login', 'zh-cn': '登录' }, href: '/login/', icon: 'lucide:log-in' }
  ] as Array<string | { label: string | Record<Locale, string>; href: string; icon?: string }>,
  home: { recentPosts: { enabled: true, limit: 5 } },
  list: { pageSize: 10 },
  comments: { enabled: true, provider: 'anheyu' },
  analytics: { enabled: false, provider: 'umami', umami: { src: '', websiteId: '', domains: '' } },
  gallery: {
    enabled: true,
    defaultLayout: 'justified',
    gap: 10,
    targetRowHeight: 220,
    lastRowBehavior: 'center',
    columnWidth: 220,
    columns: 'auto'
  },
  lightbox: { enabled: true },
  post: {
    relatedCount: 3,
    license: { enabled: false, name: '', url: '', description: '' }
  }
};
