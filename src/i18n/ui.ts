import { defaultLocale, type Locale } from '../config/i18n';

export const languages: Record<Locale, string> = {
  'zh-cn': '简体中文'
};

export const defaultLang: Locale = defaultLocale;

export const ui = {
  'zh-cn': {
    'archive.description': '按发布日期排列的全部文章。',
    'archive.filter.all': '全部',
    'archive.filter.empty': '没有符合筛选条件的文章。',
    'archive.title': '全部文章',
    'categories.title': '分类列表',
    'categories.description': '按主题分类浏览博客内容。',
    'categories.empty': '暂无分类',
    'tags.title': '标签列表',
    'tags.description': '按标签浏览博客内容。',
    'tags.empty': '暂无标签',
    'colorMode.auto': '自动',
    'colorMode.dark': '暗色',
    'colorMode.light': '亮色',
    'dock.back': '返回上一页',
    'dock.comments': '留言',
    'dock.display': '显示设置',
    'dock.display.close': '关闭显示设置',
    'dock.display.reset': '恢复默认页面宽度',
    'dock.display.width': '页面宽度',
    'dock.glass': '磨砂强度',
    'dock.grain': '背景颗粒',
    'dock.home': '首页',
    'dock.scheme': '配色方案',
    'dock.seedChroma': '彩度',
    'dock.seedHue': '色相',
    'dock.seedLightness': '明度',
    'dock.seedWheel': '色轮（拖动选择色相与彩度）',
    'dock.top': '返回顶部',
    'home.recentPosts': '最近文章',
    'home.viewAll': '查看全部',
    'nav.breadcrumb': '面包屑导航',
    'nav.colorMode': '明暗模式',
    'nav.home': '首页',
    'nav.menu': '菜单',
    'nav.search': '搜索',
    'nav.theme': '主题色',
    'notFound.action': '返回首页',
    'notFound.description': '你访问的页面不存在。',
    'notFound.title': '页面未找到',
    'externalWarning.title': '请注意您的账号和财产安全',
    'pagination.label': '分页导航',
    'pagination.next': '下一页',
    'pagination.previous': '上一页',
    'posts.description': '笔记、随笔和技术写作。',
    'posts.title': '文章',
    'postNav.next': '下一篇',
    'postNav.navigation': '文章导航',
    'postNav.previous': '上一篇',
    'related.title': '相关文章',
    'search.close': '关闭搜索',
    'search.empty': '输入关键词开始搜索',
    'search.label': '搜索',
    'search.loading': '正在加载索引',
    'search.noResults': '没有找到结果',
    'search.placeholder': '搜索内容',
    'subpost.label': '子文章',
    'subpost.navigation': '子文章导航',
    'subpost.nextChapter': '下一篇',
    'subpost.previousChapter': '上一篇',
    'toc.close': '关闭目录',
    'toc.label': '目录',
    'toc.pin': '固定显示目录',
    'toc.unpin': '取消固定显示目录'
  }
} as const satisfies Record<Locale, Record<string, string>>;

export type UiKey = keyof (typeof ui)[typeof defaultLang];
