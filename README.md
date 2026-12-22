# AmazonBox

亚马逊美国站关键词自然排名检索。按 ASIN 在搜索前 3 页中查找自然位（排除 Sponsored），可导出 Excel。

## 开发运行

```bash
bun install
bun dev
```

### 目录说明

| 目录 | 作用 |
|------|------|
| `docs/` | 产品需求与示例图 |
| `frontend/` | React 前端源码；`bun run build:web` 输出到 `frontend/dist/` |
| `src/` | 后端（API、爬虫、SQLite） |
| `data/` | 本地 SQLite 数据 |
| `dist/` | 桌面应用打包产出（`build:desktop` 生成，可删后重打） |

前端技术栈：React + [Mantine](https://mantine.dev/) + [Lucide](https://lucide.dev/)。单独调试 UI 可用 `bun run dev:ui`（Vite 代理 API 到 3780）。

浏览器打开 [http://127.0.0.1:3780](http://127.0.0.1:3780)。

检索用本机 **curl** 访问亚马逊（HTTPS 端口 443 是正常的）。**与浏览器一致**：系统设置里没开代理时程序也直连；开了「系统代理」（如 Clash）时程序自动读 macOS 系统代理。只有需要强行指定代理时，才在 `.env` 里写 `http_proxy`。

## 桌面应用（推荐给同事）

双击启动，会自动打开浏览器，无需安装 Bun。

### 在本机打包

应用图标编辑 `assets/icon.svg`，`bun run icons` 会生成 `icon-1024.png`、`AmazonBox.icns`、`AmazonBox.ico`（`build:desktop` 会自动执行）。在编辑器里预览 `.ico` 可能把多尺寸拼成一条，属正常现象，请看 `icon-1024.png` 或打包后的 `.app`。

```bash
bun install
bun run build:desktop
```

产出在 `dist/`：

| 平台 | 路径 | 用法 |
|------|------|------|
| **Mac** | `dist/mac-arm64/AmazonBox.app`（Apple Silicon） | 双击 `.app`；数据在包内 `Contents/Resources/data/` |
| **Windows** | `dist/AmazonBox.exe` | 双击即可；界面已内嵌，SQLite 在 `%LOCALAPPDATA%\AmazonBox\data` |

在 **Windows** 上本机打包（可写入 exe 图标）：

```bash
bun run build:desktop:win
```

在 **Intel Mac** 上可改 `scripts/build-desktop.ts` 增加 `bun-darwin-x64` 目标。

### 分发注意

- 未签名：Mac 首次打开若被拦截，「系统设置 → 隐私与安全性」里允许；或右键 `.app` → 打开。
- 代理：在启动前设置系统代理，或在终端用环境变量启动应用内服务（高级用户可将启动脚本写入 `.command`）。

## 使用

1. 填写产品 ASIN、关键词（每行一个），邮编默认 `10010`。
2. 点击「开始检索」。
3. 右侧出现 `第X页第Y位` 或 `无`，含采集时间列。
4. 「导出 Excel」表头：产品ASIN、关键词、自然位表现、采集时间。

同一时间只跑一个任务。遇亚马逊验证页会停止并提示稍后重试。