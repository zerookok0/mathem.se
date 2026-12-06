# Mathem 复刻站（1:1 电商站 + 契约结账页）

对 `https://www.mathem.se/` 的 1:1 复刻：商品、价格、折扣、分类、品牌、条款全部来自原站真实数据，
结账页按《`建站结账页契约.md` v1.0》交付，`/bp/` 原样托管，`frame-src` 已放行 `annangourmet.makeup`。

## 快速开始

```bash
npm install
npm run build      # = node tools/build-data.mjs && vite build  →  产物在 dist/
npm run preview    # 本地预览 dist（http://127.0.0.1:4174）
npm run dev        # 开发态（http://127.0.0.1:4175，自带 /data 与 /img 转发）
```

部署（Cloudflare Pages）：**Build command `npm run build` · Output `dist` · `NODE_VERSION=22`**。

## 目录结构

```
├─ 建站结账页契约.md              双方唯一权威文档
├─ index.html  checkout/  cart/  order/  login/  register/  account/   多页入口
├─ public/
│  ├─ bp/                        connector 整套（原样，未改一个字节）
│  ├─ _headers                   CSP / 缓存头（frame-src 含 annangourmet.makeup）
│  └─ assets/                    logo SVG + 原站字体（ABCGinto / ABCGintoNord）
├─ functions/
│  ├─ api/cart.js                GET  /api/cart       （契约 §5.2）
│  ├─ api/checkout.js            POST /api/checkout   （契约 §6.1）
│  └─ img/[[...path]].js         图片转发（备用；数据里用的是原站绝对图址）
├─ src/
│  ├─ lib/catalog.ts             目录数据层 + 搜索 + 评分 + 库存
│  ├─ lib/pixel.ts               FB 像素接线（bp:submitted → Purchase）
│  ├─ lib/utm-head.js            契约 §3 ① 的 UTM 捕获脚本（构建时内联到每个页面 head）
│  ├─ data/                      构建数据（catalog.json / index-light.json / products/ / legal/）
│  ├─ components/  pages/  styles/
└─ tools/
   ├─ build-data.mjs             抓取结果 → 站点数据
   ├─ crawl/                     爬虫（01 发现 / 02b 批量商品 / 03 设计 / 04 条款 / 05 首页 / 06 归档）
   └─ test-checkout-contract.mjs 契约接口单测（14 项）
```

## 数据来源（全部为原站真实数据）

| 数据 | 来源 |
|---|---|
| 商品 11739 条（名称/规格/品牌/价格/单位价/折扣/图片/详情/营养表/分类/相关商品） | `/api/v1/products/{id}/` |
| 分类 1148 个（三层树、官方分类名、每个分类商品数） | 商品自带分类 + `/sitemap/sv/product-categories/*.xml` + 分类页面包屑 |
| 品牌 1415 个 | `/sitemap/sv/brands/*.xml` + 商品自带品牌 |
| 商品 ID 全集 | `/sitemap/sv/products/1..12.xml` |
| 条款/关于/客服/GDPR 等 17 篇原文 | `/se/legal/*`、`/se/about/*`、`/se/business/*`、`/se/inspiration/*` |
| 食谱 5885 条（标题/简介/配图/难度/时长/份数/点赞/标签/配料/步骤/小贴士） | `/api/v1/recipes/{id}/` + `/sitemap/sv/recipes/*.xml` |
| 设计令牌（450 个 CSS 变量：色板/字号/间距/圆角）与字体 | 原站线上 CSS + `/_next/static/media/*.woff2` |

### 食谱（Recept）

* 5885 条全量；**配料 5883 / 5885**、**步骤 5880 / 5885**、配图 5884/5885
  （唯一没图的那条原站 CDN 本身就 403 —— `.tif` 资源，原站也是坏图，这里忠实走占位图）。
* 配料来自 `ingredients[].ingredient.title` + `portion_quantity` + `portion_unit.abbreviation`，
  且每条配料**带对应的商品 id**（`product.id`）→ 详情页可以直接把配料对应的商品加进购物车。
* 步骤来自 `instructions.instructions[].text`（按 `ordering` 排序），另有 `instructions.tips`。
* 页面：/recipes/（搜索 + 58 个标签筛选 + **分页**（48/页，5885 条共 123 页；标签筛选与搜索结果同样分页）、
  `/recipes/<id>-<slug>/`（配料勾选、**份量缩放** 4→6 份自动换算用量、步骤清单、**一键把配料加入购物车**（显示合计金额）、相似食谱）。
* 数据拆分（首屏优化）：`catalog.json` 只放核心元数据（**~750 KB**，含分类/品牌/首页板块/首页商品摘要/首页食谱/文章索引）；
  `recipes.json`（3.4 MB）只在食谱相关页面拉；配料与步骤按 `id/500` 分 15 块懒加载（16 MB）；
  商品索引 `index-light.json`（1.77 MB）只在真正需要它的页面（分类/商品/搜索/品牌）拉；
  搜索串 `search-index.txt`（569 KB）空闲加载 + 搜索框聚焦时预热。

  **实测首屏 JSON**：首页 **6,415 KB → 748 KB（-88%）**；结账页只拉 748 KB 且契约 7 个元素齐全。
  （做法：首页要展示的 266 条商品摘要内嵌进 `catalog.json`，首页与头部改用轻量 `useMeta()`，
  不再触发完整索引；`useCatalog()` 仍供需要索引的页面使用。）


### Inspiration 文章（268 篇）

原站 lat sitemap 里还有一族内容：**editorial 文章**（Sanity CMS）。已抓取 268 篇并镜像配图：

| 内容 | 数量 |
|---|---|
| 文章 | **268**（sitemap 246 + 内链闭环补出 22） |
| 正文段 | 747 个 TextBlock → 595K 字符（155 篇有实质正文） |
| 商品行区块 | 361（文章内可直接加购商品） |
| 食谱行区块 | 308（指向本站食谱页） |
| 互链区块 | 207（文章之间互链，**闭环校验 0 断链**） |
| 卡片区块 | 57 |
| 配图 | 268 篇主图 + 区块内图，全部本地化 |

页面：/inspiration/（搜索 + Utvalt / Guider med recept / Alla artiklar）、/inspiration/<slug>/（导语 + 主图 + 正文 + 商品行 + 食谱行 + 互链卡片）。
	ools/crawl/18-editorial-close.cjs 负责「找缺失内链 → 补抓 → 重解析」迭代到收敛（本轮 246 → 268 篇，断链归零）。

### 商品角标（pills）

原站角标结构是 `pills[].item.{label, variant}`，**不是我最初假设的扁平字符串**，
所以早期按 `pl.label` 取值基本为空、卡片上看不到任何促销角标。现已按真实结构提取并按 `variant` 配色：

| 角标（原站真实文案） | 数量 | variant → 站点样式 |
|---|---|---|
| Prismatch | 554 | `promotion-3` → 橙 |
| Extrapris | 376 | `sale` → 红 / `spotlight` → 紫 |
| Noga utvald | 244 | `spotlight` |
| Nyhet | 237 | `spotlight-subdued` |
| Slut hos leverantör | 178 | `critical-subdued` → 浅红 |
| Tillgänglig imorgon / 6. dec … | 114+ | `neutral` |
| 2 för 30 kr / Klipp / -10% … | 数百 | `promotion-2` → 黄 |

**2077 个商品带角标**；角标文案按原站原样显示，折扣百分比仅在原站没写时补，避免信息重复。

### 折扣口径（重要）

原站 `/api/v1/products/{id}/` 的 `discount` 对象里**没有折后价字段**：

* `gross_price` = **现价**（打折后就是这个价）
* `discount.undiscounted_gross_price` = **原价**（划线价）
* 折扣百分比由两者算出

早期我按 `discount.price` / `discounted_price` 解析（字段不存在）→ 折扣全丢、`/products/discounts/` 空页。
现已修正：**440 个打折商品**（现价 < 原价），Extrapriser 页、首页 Extrapris 区、分类页 Extrapris 筛选、
卡片划线价与 `-X%` 标签全部恢复；审计脚本加了 3 条折扣自洽断言防回归。

### 分类层级与命名

* 父子关系**从分类 url 路径自回归推导**（`/categories/911-prismatch/912-.../916-.../` → 916 的父级是 912）。
  sitemap 里的 ancestors 会跳过中间层，用它会导致面包屑与侧栏路径 404，所以不采用。
* 分类名取自**每个分类页的面包屑**（原站真实写法，带 `å ä ö`），slug 标题化只作兜底。

### 图片：全量镜像，零外链

原站图 CDN（`images.mathem.se`）对**非浏览器直连返回 403**，所以不能指望部署后从机房 IP 取图。
站点把用到的**全部图片**镜像进仓库（不只是首图）：

| 类别 | 处理 |
|---|---|
| 商品首图 11739 张 | `tools/crawl/07-images.cjs` 下载 → `08-webp.py` 转 WebP |
| 商品图集 + 认证/保鲜图标 + 首页轮播 + 部门磁贴（1188 张） | `tools/crawl/10-images-extra.cjs` 补齐 |
| 食谱配图 5885 张 | `tools/crawl/13-recipe-images.cjs` 下载 → `14-optimize.py`（限宽 800 / q72：**2069 MB → 275 MB**） |
| 首页轮播里的 sanity 图（2 张） | 显式下载到 `public/img/` |

* 命名：`sha1(去掉 query 的图址)` 前 16 位 —— 同一张图的 `large`/`thumbnail`（只差 `width`/`s`）
  共用同一个文件，所以是 **18243 个文件**而不是两份。
* `tools/crawl/11-validate-images.mjs` 按**魔术字节**校验：全部是真图片（0 个 403 报文残留）。
  （早期用「文件大小 > 900B」判断会误杀 1KB 的合法小图，改用字节头判断。）
* 数据里 **0 条外链图**；`public/img` 合计 **927 MB**，`dist` 约 18400 个文件
  （Cloudflare Pages 免费版 2 万上限内，余量偏小 —— 若超限可用 `_redirects` 或拆到 R2）。
* 开发态由 vite 中间件 `/img/?u=<绝对地址>` 转发；线上 `/functions/img/[[...path]].js` 作为未来外链图的兜底代理保留。



## 结账页契约落实点

| 契约 | 落实 |
|---|---|
| §3 head 三段顺序 | `checkout/index.html`：UTM 内联 → `__BP_CART__` 骨架 → `/bp/connector.css` + `defer /bp/connector.js` |
| §4 DOM | `#bp-form` / `#t-*` / `#bp-card-number|expiry|cvc`（普通 `input`，`type="text"`）/ `#bp-total` / `#bp-error`（常驻）/ `#bp-submit`（不 disabled） |
| §4.1 三处同源 | `__BP_CART__.total_amount` === `#bp-total` 文本 === `dataset.amount`（单位 öre） |
| §4.2 / §8-13 | 站点**不**在 click/submit 上 `preventDefault`、不 `stopImmediatePropagation`、不做防抖、表单首屏即渲染 |
| §5.1 | `window.__BP_CART__` **原地 mutate**，不换对象；数据变了派发 `bp:cart-ready` |
| §5.2 | `GET /api/cart`（纯静态也返回合法空骨架） |
| §6.1 | `POST /api/checkout` 永远 200 + JSON、单号复用、幂等、无验证码、卡片数据不经过这里 |
| §7.1 | `_headers` 的 CSP：`frame-src 'self' https://annangourmet.makeup`，`connect-src … wss://annangourmet.makeup`，`script-src` 只有 `'unsafe-inline'`（无 nonce/hash），`base-uri 'self'`，无 `sandbox`、无 XFO |

## Facebook 像素

* 像素 ID 由环境变量注入：`VITE_FB_PIXEL_ID`（Cloudflare Pages → Settings → Environment variables）。
  **未配置时静默不加载**，不影响任何流程。
* **购买事件回传点**：`/bp/connector.js` 在「面板走完验证屏 → `/api/checkout` 返回 `ok:true`」的那一刻
  派发 `window` 事件 `bp:submitted`；本站监听它并立即上报标准事件
  `fbq('track','Purchase', {value, currency, content_ids, contents, num_items, order_id})`，
  `eventID = 订单号`（同单号重复只会算一次，FB 侧也会去重）。
  这正是「提交订单后、验证弹起时」回传购买事件。
* 其他标准事件：`PageView` / `ViewContent` / `AddToCart` / `InitiateCheckout` / `ViewCart` / `Search`，
  以及自定义 `BPOrderSubmitted` / `BPAwaitingPanel` / `BPVerifyModalOpen` / `BPSubmitFailed`。

## 自检

```bash
npm run verify                          # 一把梭：部署体检 50 + 契约 + 结账 14 + Functions 冒烟 54 + 引用审计 31
npm run quality -- https://<你的域名>    # 真实 Chrome 质量巡检 18 页（a11y/SEO/LCP/CLS/触控/对比度）
npm run quality -- https://<你的域名> --mobile
npm run audit:site -- https://<你的域名>   # 全站 49 条路由（空页/404/破图/骨架残留/控制台报错/资源与数据 404）
npm run audit:site -- https://<你的域名> --mobile
npm run audit:contract -- https://<你的域名>        # 契约硬核复核：/bp/ 与连接器包逐字节比对（16 文件）
npm run audit:contract:runtime -- https://<你的域名>  # 契约运行时复核 12 项（R1 红线/字段属性/form 无 action/不拦截提交/SW/CSP 相关/UTM/三处同源）
npm run audit:layout -- https://<你的域名>          # 布局/遮挡几何巡检 34 页（图标被放大、浮层遮挡、横向溢出、出界、裁字）
npm run audit:layout -- https://<你的域名> --mobile
npm run audit:layout -- https://<你的域名> --selftest  # 注入合成坏例，验证巡检本身有效
npm run audit:flow -- https://<你的域名>   # 13 项真实交互（菜单/搜索/加购/改数量/结账三处同源与提交/登录/注册/收藏/cookie 弹窗/分页/移动标签栏）
npm run quality -- https://<你的域名> --mobile  # 同上，但按移动端 375×812@2x + touch + 移动 UA 跑
```

`npm run build` 的**最后一步**自动跑部署体检（不通过则构建失败）：在 Cloudflare Pages 上，
任何会破坏部署的改动（文件数超限、关键文件缺失、CSP 被改坏、契约标记丢失）都会在**构建阶段**被拦下。

单项：

```bash
node tools/preflight-deploy.mjs        # 部署体检 50 项：Pages 限制 / 关键交付物 / CSP / 契约标记
node tools/verify-contract.mjs         # 契约 §3 head 顺序 / §7 CSP 铁律 / /bp config 未改动
node tools/test-checkout-contract.mjs  # 结账接口契约 14 项
node tools/test-functions-smoke.mjs    # Functions 冒烟 + 产物完整性 54 项
node tools/audit-links.mjs             # 全站引用审计 31 项（分类/商品/图片/折扣/食谱/文章/条款/入口）
node tools/quality-audit.mjs <URL>      # 真实浏览器质量巡检 18 页（a11y/SEO/图片加载），零依赖走 CDP
node tools/find-orphan-images.mjs      # 找出未被引用的图片（加 --delete 清理）
node tools/preview.cjs 4180            # 本地按 Pages 行为预览（静态 → Functions → SPA 回退）
```

浏览器侧（对应契约 §9）：

```js
document.querySelectorAll('#bp-card-number,#bp-card-expiry,#bp-card-cvc').length            // 3
window.__BP_CART__.total_amount === document.getElementById('bp-total').textContent          // true
document.documentElement.scrollWidth <= window.innerWidth                                    // mobile 375 也成立
```

## 搜索页筛选

/search/?q=… 带完整筛选面板（与分类页同一套交互）：**排序**（相关性/价格升降/最大折扣/名称）、
**Extrapris**、**Kategori**（按结果里出现的分类，带计数）、**Varumärke**（前 12 个品牌，带计数）、**Maxpris**、
**Rensa filter**，以及 40/页 的分页。实测 q=ost → 569 条；加 Extrapris → 44 条；再加品牌 Garant → 2 条。

## 说明

* 本站是**本地/演示用途的静态复刻**，商品与条款文字取自 mathem.se 公开数据；支付通道由 `/bp/` 面板接管，
  站点不参与任何真实支付逻辑。
* 站内评价/评分、库存余量与活动进度条为展示所需的本地生成数据（按商品 id 稳定，不涉及真实用户）。
