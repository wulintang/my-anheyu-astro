# my-anheyu-narrow

基于 [astro-narrow](https://github.com/tom2almighty/astro-narrow) 视觉设计、直连 anheyu 后端 API 的中文博客前端。SSR 部署到腾讯云 EdgeOne。

## 与上游的区别

- 上游是静态 Markdown 博客；本项目改为 SSR，文章、站点配置、菜单、友链、相册、评论全部来自 anheyu 后端。
- 保留 astro-narrow 的视觉系统：自适应 Dock、主题配色、深浅色、目录面板、阅读进度。
- 文章正文直接用后端 `content_html` 渲染。

## 页面

- `/` 首页（作者信息 + 最近文章，均来自后端）
- `/posts/`、`/posts/page/N/` 文章列表与分页
- `/posts/xxx/` 文章详情 + 评论
- `/archives/` 归档与标签筛选
- 后台单页：`/about/` 等（catch-all 路由，含自定义 CSS/JS）
- `/links/` 友链（含申请）、`/albums/` 相册
- `/login/`、`/activate/`、`/reset-password/` 登录注册全链路
- `/api/*` 同源反代后端 API（绕开跨域）
- `/api/search.json` 搜索索引

## 部署

EdgeOne 控制台：

- Node 版本：22.x 或更高
- 环境变量（**必须配置**，代码中不含任何硬编码域名）：
  - `PUBLIC_ANHEYU_ORIGIN`：anheyu 后端源站地址，例如 `https://api.example.com` 或 `http://服务器IP:端口`。SSR 数据读取与浏览器 `/api/*` 反代都依赖它。
  - `ASTRO_SITE`：本站对外域名，例如 `https://blog.example.com`，用于 canonical/sitemap。

`PUBLIC_ANHEYU_ORIGIN` 不能填本站域名——本站 `/api/*` 是反代端点，填自己会造成请求循环（502）。未配置时页面数据为空并明确报错，不会回退到任何猜测的地址。

## 说明

- 未在本地安装依赖或构建，构建交由 EdgeOne 完成。
- 验证码按后端 `/public/captcha/config` 自动识别（none / 图片 / Turnstile / 极验）；每个页面只渲染一个验证码实例。
