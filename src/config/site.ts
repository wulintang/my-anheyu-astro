export const siteConfig = {
  name: '我的博客',
  shortName: '我的博客',
  description: '好奇心化作代码的地方',
  author: {
    name: '博主',
    title: '',
    description: '',
    avatar: '/favicon.svg',
    social: [] as { name: string; url: string; icon: string }[]
  },
  contentWidth: '56rem',
  ui: { dock: { enabled: true }, toc: { defaultPin: false } },
  nav: [
    'posts',
    'archives',
    { label: '友链', href: '/links/', icon: 'lucide:link' },
    { label: '相册', href: '/albums/', icon: 'lucide:image' },
    { label: '关于', href: '/about/', icon: 'lucide:info' },
    { label: '登录', href: '/login/', icon: 'lucide:log-in' }
  ] as Array<string | { label: string; href: string; icon?: string }>,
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
