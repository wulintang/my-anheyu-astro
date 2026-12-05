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
- 环境变量（按需）：
  - `PUBLIC_ANHEYU_API_BASE`：后端 API 地址，默认 `https://blog.dao.js.cn/api`
  - `PUBLIC_ANHEYU_ORIGIN`：后端源站地址（评论/登录提交反代用）

不填环境变量时，SSR 数据读取与浏览器反代都会指向默认地址。反代必须在控制台配置正确的后端源站，否则评论/登录无法提交。

## 说明

- 未在本地安装依赖或构建，构建交由 EdgeOne 完成。
- 验证码按后端 `/public/captcha/config` 自动识别（none / 图片 / Turnstile / 极验）；每个页面只渲染一个验证码实例。
