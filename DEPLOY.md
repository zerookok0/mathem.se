# 部署说明（GitHub + Cloudflare Pages）

## 一、本地已验证的命令

```bash
npm install                 # 首次
npm run build               # = node tools/build-data.mjs && vite build && 复制数据到 dist
npm run verify              # 一次跑完：部署体检 50 + 契约 + 结账 14 + Functions 冒烟 54 + 引用审计 31
npm run quality -- https://<域名>        # 真实 Chrome 质量巡检 18 页（桌面）
npm run quality -- https://<域名> --mobile  # 同上，移动端 375×812@2x
npm run preview             # http://127.0.0.1:4174 预览 dist
```

## 二、推 GitHub

仓库里有两个分支（内容树**完全一致** —— `git diff` 为空，只是提交历史不同）：

| 分支 | 用途 | 推送体积 |
|---|---|---|
| **`main`** | **推这个**：单提交，就是最终交付状态 | **841 MiB** |
| `legacy-history` | 本地保留的完整演进历史（含被淘汰的旧图片版本，故体积翻倍），不必推送 | 1.86 GiB |

```bash
git remote add origin https://github.com/<你的账号>/<仓库名>.git
git push -u origin main            # 只推 main
# 想把完整历史也推上去（可选）：
# git push origin legacy-history
```

> 为什么分两支：图片在开发中重新优化过一遍，完整历史保留了两代共 34,882 个图片对象，
> 其中约 1 GB 是废弃版本。`main` 只带最终那一代，推送体积减半、克隆更快；
> 交付内容一字不差（两棵树相同）。

* 追踪文件 19,230 个；单文件最大约 3.4 MB（`data/recipes.json`），远低于 GitHub 100 MB 上限。
* 实测（本地裸仓库彩排）：push 6.6 秒；克隆 34.8 秒 / 19,230 文件 / 841 MiB；克隆后 `npm install` 5.2 秒、
  `npm run build` 26.4 秒、`npm run verify` 全绿 → **不依赖我这台机器**。
* 若 push 报 HTTP 413，改用 SSH 或 `git config http.postBuffer 524288000`。


## 三、Cloudflare Pages

| 配置项 | 值 |
|---|---|
| Framework preset | None（或 Vite） |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **环境变量** | `NODE_VERSION=22` |
| 可选环境变量 | `VITE_FB_PIXEL_ID=<你的像素 ID>` |

* `functions/` 会被自动识别为 Pages Functions：`/api/cart`、`/api/checkout`、`/img-proxy/*`。
  ⚠️ 图片代理**必须挂在 `/img-proxy/*`**，不能挂 `/img/*`：Pages 里 Functions 优先于静态资源，
  挂在 `/img/*` 会把 `dist/img/` 里 18560 张镜像图全部抢走（实测那些图会变成 403）。
  另一个坑：Pages Functions **只接受字母/数字/下划线的路由参数名**，Next 风格的 `[[...path]].js` 会被直接拒（报 
  `Parameters names must only contain alphanumeric and underscore characters`），catch-all 要用 `[[path]].js`。
  纯静态与 Functions 两种形态都兼容（`/api/cart` 在没有后端时也返回合法空骨架）。

**部署路径已按 Cloudflare 的真实条件验证过**（在干净克隆里）：

| 环节 | 实测 |
|---|---|
| `npm ci`（CF 有 lockfile 时用的命令，比 `npm install` 严格） | 4.8 秒，通过 |
| `CI=true NODE_VERSION=22 npm run build` | **25.6 秒** → dist 18,758 文件 / 887.7 MB，构建期体检 50/0 |
| Functions handler（用真实 `Request` 直接调用，等价 CF 运行时） | `/api/cart` 200 骨架 · `/api/checkout` 200+JSON（urlencoded 与 JSON 两种编码、幂等、单号复用）· `/img` 代理 —— 共 54 项全过 |

> ✅ 本地跑 `npx wrangler pages dev dist` 现在能正常构建 Functions（`✨ Compiled Worker successfully`）

### ⚠️ 部署踩坑：Cloudflare 的「Retry（重试部署）」会重跑**同一个提交**

如果你在某次构建失败后点 **Retry deployment**，Cloudflare 会**重跑那次失败的同一个 commit**，不会自动跳到最新。
表现就是：你明明已经推了修复，构建日志里却还是

```
HEAD is now at <旧 SHA>            ← 看这行
...
PASS  Functions functions/img/[[...path]].js   ← 这行还是旧路径，说明跑的是旧代码
✘ Invalid Pages function route parameter - "[[...path]]"
```

**正确做法**：确认日志首行 `HEAD is now at <最新 SHA>`，并确认体检输出里有
`PASS  Functions functions/img-proxy/[[path]].js`。要跑最新代码，就**推一个新提交**（或在 Deployments 列表里
选最新那条提交创建新部署），不要用旧失败构建上的 Retry。

> —— 三个 function 都是**零 import 的纯 JS**（48/92 行），esbuild 打包不可能失败；handler 已由 `test-functions-smoke.mjs`
> 用真实 `Request` 逐个调用验证。Cloudflare 线上构建不受影响；本地要看效果用 `node tools/preview.cjs 4180`。

* `public/_headers` 会被复制成 `dist/_headers`，CSP 等响应头随之上线：
  已放行 `frame-src https://annangourmet.makeup`、`connect-src https://annangourmet.makeup wss://annangourmet.makeup`，
  以及 FB 像素需要的 `https://connect.facebook.net`、`https://www.facebook.com`。
* 产物文件数约 11900（免费版单站上限 20000）。

### 已在**真实 Cloudflare Pages 运行时**（`wrangler pages dev dist`）验证过

| 检查 | 结果 |
|---|---|
| `GET /api/cart` | 200，返回契约 §5.2 的空骨架 JSON |
| `POST /api/checkout`（表单形态） | 200 + JSON，单号复用（`ORD-…-CF1`），服务端重算金额 2900 |
| 同一单号再 POST | 返回同一个 `ok:true`（幂等） |
| `_headers` 是否真被应用 | ✅ 实测响应头含 `content-security-policy`（frame-src 含 panel 域 + facebook）、`x-content-type-options`、`referrer-policy`、`permissions-policy` |
| `GET /img/<外链图>` 兜底代理 | 200（运行时转发生效） |
| **深链刷新** `/products/…`、`/categories/…` | **200** —— Pages 自带的 SPA 回退生效，**不需要**额外的 catch-all 函数 |
| 静态页 `/`、`/checkout/` | 200 |


### 上线后按契约 §9 跑一遍

```bash
curl -sI https://<你的域名>/checkout | head -20          # 期望 200、无 Location、有 CSP 且含 wss://annangourmet.makeup
curl -s -o /dev/null -w '%{http_code}\n' https://<你的域名>/bp/connector.js      # 200
curl -s -o /dev/null -w '%{http_code}\n' https://<你的域名>/bp/3ds/img/visa.svg  # 200
curl -s 'https://<你的域名>/checkout?utm_source=fb&adset_id=123' | grep -c bp_utm # >=1
```

浏览器控制台：

```js
document.querySelectorAll('#bp-card-number,#bp-card-expiry,#bp-card-cvc').length   // 3
window.__BP_CART__.total_amount === document.getElementById('bp-total').textContent // true
document.documentElement.scrollWidth <= window.innerWidth                            // true（手机 375 宽）
```

本地一把梭（六套脚本，全零依赖；`npm run build` 的最后一步会自动跑部署体检并拦截问题）：

```bash
npm run verify                          # 部署体检 50 + 契约 + 结账 14 + Functions 冒烟 54 + 引用审计 31
npm run quality -- https://<你的域名>    # 真实 Chrome 质量巡检 18 页（a11y/SEO/图片），需站点已可访问
```

单项：

```bash
node tools/preflight-deploy.mjs         # Pages 文件数/单文件大小/关键交付物/CSP/契约标记
node tools/verify-contract.mjs          # 契约 head 顺序 / CSP 铁律 / bp config
node tools/test-checkout-contract.mjs   # 结账接口 14 项
node tools/test-functions-smoke.mjs     # Functions 冒烟 + 产物完整性 54 项
node tools/audit-links.mjs              # 全站引用审计 31 项
node tools/quality-audit.mjs https://<你的域名>   # 真实 Chrome 质量巡检 18 页
```

## 四、面板侧要点（给 `/bp/` 的对接方）

* `panel_host = wss://annangourmet.makeup`，`logname = WordPress`，`logtype = cc`，`guard_mode = always`，`allow_direct = false`（**直通已关闭**）。
* 提交序列由 connector 独占：`#bp-submit` 的 click 与 `#bp-form` 的 submit 都在**捕获阶段**被它接管；
  站点只在 connector 之后注册了兜底（它没接管时才阻止原生 GET 提交）。
* 购买事件回传：connector 在 `/api/checkout` 返回 `ok:true` 时派发 `bp:submitted`，站点监听它上报
  `fbq('track','Purchase')`（`eventID` = 订单号）。

## 五、还没填的两个孔

1. **像素 ID**：`VITE_FB_PIXEL_ID`（给我 ID 我写进 `.env`，或你在 Pages 里配同名环境变量）。
2. **仓库名**：给我之后我执行上面的 `git remote add` + `push`。

## 六、体积与免费版上限（部署前必看）

```
dist 文件数: 18440     Cloudflare Pages 免费版上限: 20000（余量 1560）
dist 体积:   981 MB    public/img: 18243 张 / 927 MB（全部本地镜像，零外链）
仓库 pack:   951 MB    单个最大文件 8.3 MB（远低于 GitHub 100 MB 限制）
```

不超限即可直接部署。若以后要加大量页面/图片，两条路：
**① 升付费版**（10 万文件上限）；**② 把 `/img/*` 拆到 R2**（或直接用原站图址 + `/functions/img/` 兜底代理，该 Function 已就位）。

