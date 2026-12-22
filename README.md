# 自然位台账

亚马逊美国站关键词自然排名检索 MVP。按 ASIN 在搜索前 3 页中查找自然位（排除 Sponsored），页面上可开启任务、查看结果并导出 Excel。

## 启动

```bash
bun install
bun run dev
```

浏览器打开 [http://localhost:3780](http://localhost:3780)。

服务在后台拉取亚马逊搜索结果并解析自然位，本机无需安装 Chrome。

## 使用

1. 填写产品 ASIN、关键词（每行一个），邮编默认 `10010`。
2. 点击「开始检索」。
3. 右侧表格会逐条出现 `第X页第Y位` 或 `无`。
4. 点击「导出 Excel」，表头为：产品ASIN、关键词、自然位表现、采集时间。

同一时间只跑一个任务。遇到亚马逊验证页时，任务会停止并提示稍后重试。

## 部署到 Cloudflare

线上使用 **Workers + D1 + Queues**：页面走静态资源，API 走 Worker，检索任务在 Queue 里异步执行（Workers 上用 `fetch` 访问亚马逊，不依赖本机 `curl`）。

### 前置

- [Cloudflare 账号](https://dash.cloudflare.com/)（Workers 付费版或试用需能使用 **Queues**，检索任务要跑几十秒到数分钟）
- [Bun](https://bun.sh)（本地 `bun run dev`）与 **Node.js ≥ 22.19**（跑 `wrangler`；项目根目录有 `.nvmrc`，可 `nvm use`）
- 依赖安装走国内镜像时，根目录 `bunfig.toml` 已指向 npmmirror；网络不稳可开代理后再 `bun install`

### 一次性配置

```bash
bun install
npx wrangler login

# 创建 D1 数据库（记下输出的 database_id）
npx wrangler d1 create ll-ymx-rank

# 创建 Queue
npx wrangler queues create ll-ymx-crawl
```

把 `wrangler.toml` 里 `database_id = "REPLACE_WITH_D1_DATABASE_ID"` 换成上一步的 **database_id**。

应用数据库结构：

```bash
bun run db:migrate:local   # wrangler dev 用
bun run db:migrate:remote  # 线上
```

### 发布

```bash
bun run deploy:cf
```

终端会给出 `*.workers.dev` 地址，浏览器打开即可。更新后重复执行 `bun run deploy:cf`。

### 本地模拟 Cloudflare 环境

```bash
bun run db:migrate:local
bun run dev:cf
```

### 说明

- **本地开发**仍可用 `bun run dev`（SQLite + 本机 `curl`，可配代理环境变量）。
- **Cloudflare 上**无法使用你本机的 Clash 代理；若亚马逊对数据中心 IP 拦截较多，可能出现验证页，需重试或换网络策略。
