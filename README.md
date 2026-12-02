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

## 本地预览

无需构建，直接启动任意静态服务器：

```bash
python3 -m http.server 4173
# 打开 http://127.0.0.1:4173/
```

## 目录

```text
.
├── index.html
└── assets
    ├── css/styles.css
    ├── js/main.js
    ├── fonts/            # 自托管 Space Grotesk / JetBrains Mono
    └── img/              # Logo、favicon、社交分享图
```

## 验证记录

- 响应式检查：390 / 768 / 1440 宽度，无横向滚动
- 交互检查：移动菜单开合与 Esc、产品弹窗打开 / 关闭 / 焦点恢复
- 资源检查：全部本地资源返回 200，控制台无报错
- 代码检查：`node --check assets/js/main.js` 通过；`html-validate` 在关闭 `no-inline-style` 规则后通过（内联变量用于揭示延迟与进度条宽度）

## 说明

本站为设计概念与前端实现演示，不替代 aiXcoder 官方发布站点。公司与产品信息、指标及资质来自 aiXcoder 官方公开页面；正式上线前请由品牌与法务团队复核文案、数据口径与备案信息。

---

© 2026 北京硅心科技有限公司
