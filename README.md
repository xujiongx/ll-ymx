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
| `native/win/` | Windows 外壳：`amazonbox-shell`（WebView2 主程序）、`amazonbox-bootstrap`（单文件分发） |
| `native/mac/AmazonBoxShell/` | Mac 外壳（Swift） |

前端技术栈：React + [Mantine](https://mantine.dev/) + [Lucide](https://lucide.dev/)。单独调试 UI 可用 `bun run dev:ui`（Vite 代理 API 到 3780）。

浏览器打开 [http://127.0.0.1:3780](http://127.0.0.1:3780)。

检索用本机 **curl** 访问亚马逊。代理行为与浏览器一致（macOS 读系统代理）；强制代理可在 `.env` 写 `http_proxy`。

## 桌面应用（推荐给同事）

**Mac / Windows 均为原生应用窗口**（不打开系统浏览器）。无需安装 Bun。

| 平台 | 技术 | 产出 |
|------|------|------|
| Mac | Swift + WKWebView | `dist/mac-arm64/AmazonBox.app` |
| Windows | Rust + WebView2 | `dist/AmazonBox.exe`（单文件） |

### Mac 打包

```bash
bun install
bun run build:desktop
```

仅需 Xcode Command Line Tools（`swiftc`）。

### Windows 打包

**推荐：在 Windows 本机打包**（不必在 Mac 上折腾 MinGW / 链接器）：

```bash
bun install
rustup target add x86_64-pc-windows-gnu   # 若尚未添加
bun run build:desktop:win
```

产出单个 **`dist/AmazonBox.exe`**（内嵌主程序与 WebView2 加载器；首次运行解压到 `%LOCALAPPDATA%\AmazonBox\bin` 再打开窗口）。目标机还需 **WebView2 运行时**（Win11 一般已有）。

---

### （可选）在 Mac 上交叉出 Windows exe

需本机已装（脚本不会自动安装）：

| 用途 | 工具 |
|------|------|
| Rust 交叉目标 | `bun run setup:win-build` 或 `rustup target add x86_64-pc-windows-gnu` |
| 链接 | [cargo-zigbuild](https://github.com/rust-cross/cargo-zigbuild) + **zig**（`brew install zig` 或解压到 `~/zig-macos-aarch64-0.13.0`；不要依赖仓库里的 zig 目录，已忽略且会清理） |
| exe 图标 | **llvm-mingw** 的 `x86_64-w64-mingw32-windres`（解压到例如 `~/llvm-mingw-20261215-ucrt-macos-universal`，`export LLVM_MINGW=...`） |

缺 zigbuild 或 zig 时会提示改在 Windows 本机打包。`bun run build:desktop` 会先打 Mac `.app` 再打 Windows；无 cargo-zigbuild 时 Mac 仍可成功，Windows 步会报错退出。

应用图标：`assets/icon.svg` → `bun run icons`（`build:desktop` 会自动执行）。

### 分发注意

- 未签名：Mac 首次被拦可右键 → 打开。
- 在 **Intel Mac** 上可改 `scripts/build-desktop.ts` 增加 `bun-darwin-x64`。

## 使用

1. 填写产品 ASIN、关键词（每行一个），邮编默认 `10010`。
2. 点击「开始检索」。
3. 右侧出现 `第X页第Y位` 或 `无`，含采集时间列。
4. 「导出 Excel」表头：产品ASIN、关键词、自然位表现、采集时间。

同一时间只跑一个任务。遇亚马逊验证页会停止并提示稍后重试。