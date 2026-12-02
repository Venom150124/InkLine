# aiXcoder 官网重设计 · Ink & Signal

面向 aiXcoder（北京硅心科技有限公司）的企业官网重设计。目标是把「企业级智能化软件研发」从抽象概念，变成一套可感知、可验证、可转化的品牌叙事。

![页面预览](assets/img/og-cover.png)

## 设计概念

**Ink & Signal（墨与信号）**：以纸张质感的暖米色与深墨色构成编辑级版面，用衬线中文标题建立可信度与分量感；品牌紫与珊瑚橙作为「信号色」，标记关键数字、状态与行动入口。整体更接近一本关于工程的刊物，而不是常见的深色 SaaS 落地页。

- **排版**：Noto Serif CJK 大标题 + Space Grotesk 拉丁文 + JetBrains Mono 数据标签
- **质感**：细网格、噪点、纸面层次、滚动进度与编辑式编号
- **叙事**：理念 → 模型 → 产品矩阵 → 管控平台 → 行业实践 → 公司与咨询
- **交互**：滚动揭示、数字计数、终端运行演示、产品详情弹窗、移动端全屏菜单
- **可访问性**：语义化结构、跳转链接、键盘可达、`prefers-reduced-motion` 降级

## 页面结构

| 区块 | 内容 |
| --- | --- |
| Hero | 品牌主张、智能体运行终端、核心数据 |
| Approach | 场景化智能体、大小模型协同、国产化适配 |
| Model | aiXapply-4B 开源模型与性能指标 |
| Products | 6 个研发智能体，点击查看能力详情 |
| Platform | Enterprise Hub 企业级 AI 管控平台 |
| Cases | 金融、航天、能源、通信行业实践 |
| About | 公司历程、资质与荣誉 |
| Contact | 企业咨询路径与联系方式 |

## 多语言（中文 / English）

- `/`：中文（`zh-CN`），默认语言，不自动跳转。
- `/en/`：英文（`en`）。
- 语言切换为普通链接，可被搜索引擎抓取；切换时保留 query string 与 hash。
- 所有页面文案来自 `content/zh-CN.json` 与 `content/en.json`，`index.html`、`en/index.html` 和语言包均为构建产物，请勿手改。

### 内容维护流程

1. 修改 `content/zh-CN.json` 或 `content/en.json`，保持两份文件键结构、数组长度一致。
2. 重新生成页面与语言包：

```bash
npm run build
```

3. 提交 `content/`、`src/index.template.html` 以及重新生成的 `index.html`、`en/index.html`、`assets/js/i18n/*.js`。
4. 构建会校验中英文键对齐、产品字段契约、英文页面中文残留（ICP 备案号与“中文”切换项除外）、资源与锚点存在性。CI 或提交前可运行：

```bash
npm run check
```

### 生产构建与 SEO

未配置站点域名时，构建会省略 canonical、hreflang、`og:url` 与 `sitemap.xml`，仅用于本地预览。生产发布必须显式传入域名：

```bash
SITE_ORIGIN=https://www.aixcoder.com SITE_BASE_PATH=/ npm run build -- --require-origin
```

- `SITE_ORIGIN`：站点协议 + 域名，用于 canonical、hreflang、Open Graph URL 和 sitemap。
- `SITE_BASE_PATH`：部署子路径，默认 `/`。
- `--require-origin`：缺少 `SITE_ORIGIN` 时直接构建失败，防止生产产物丢失 SEO 信息。

英文页面的社交分享图使用 `assets/img/og-cover-en.png`，中文页面使用 `assets/img/og-cover.png`。

## 本地预览

仓库已包含构建产物，可直接启动静态服务器：

```bash
python3 -m http.server 4173
# 中文：http://127.0.0.1:4173/
# 英文：http://127.0.0.1:4173/en/
```

## 测试

```bash
npm install
npm test            # 构建 + 单元测试 + E2E
npm run test:unit   # 内容契约、生成物、SEO、锚点与资源
npm run test:e2e    # Chromium 端到端：双语页面、切换、弹窗、移动菜单、无 JS、响应式
```

E2E 默认使用系统 Chromium（`/usr/bin/chromium-browser`），可通过 `CHROMIUM_PATH` 指定其他路径。

## 目录

```text
.
├── content/                 # 中英文内容源（单一事实来源）
│   ├── zh-CN.json
│   └── en.json
├── src/index.template.html  # 双语共用页面模板
├── scripts/build-i18n.mjs   # 静态生成、校验与 --check
├── index.html               # 生成物：中文首页
├── en/index.html            # 生成物：英文首页
├── tests/
│   ├── unit/
│   └── e2e/
└── assets
    ├── css/styles.css
    ├── js/main.js           # 语言无关交互
    ├── js/i18n/             # 生成物：zh-CN.js / en.js 语言包
    ├── fonts/               # 自托管 Space Grotesk / JetBrains Mono
    └── img/                 # Logo、favicon、社交分享图（含英文 OG 图）
```

## 验证记录

- 多语言：中英文页面内容、导航、文案、元信息与 JSON-LD 均来自对应语言内容源；英文页面无中文残留（备案号与语言切换项除外）
- 路由与切换：`/` ↔ `/en/` 双向切换、保留 query 与 hash、`aria-current` 与 `hreflang` 正确
- 响应式检查：390 / 768 / 1440 宽度，无横向滚动
- 交互检查：移动菜单开合与 Esc、产品弹窗打开 / 关闭 / 焦点恢复、语言包缺失时降级并记录错误
- 资源检查：全部本地资源返回 200
- 自动化：`npm test`（构建校验 + 8 项单元测试 + 15 项 E2E）

## 说明

本站为设计概念与前端实现演示，不替代 aiXcoder 官方发布站点。公司与产品信息、指标及资质来自 aiXcoder 官方公开页面；正式上线前请由品牌与法务团队复核文案、数据口径与备案信息。

---

© 2026 北京硅心科技有限公司
