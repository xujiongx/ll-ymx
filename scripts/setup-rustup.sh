#!/bin/sh
# 本机一次性安装（构建脚本不会调用）。需要代理见 README。
set -e

# 已装 Homebrew rust 时必须加，否则会卡在交互提示 Continue? (y/N)
export RUSTUP_INIT_SKIP_PATH_CHECK=yes

# 国内网络慢可先取消下面两行注释，用镜像（不必开代理）：
# export RUSTUP_DIST_SERVER=https://rsproxy.cn
# export RUSTUP_UPDATE_ROOT=https://rsproxy.cn/rustup
# RUSTUP_INIT_URL="https://rsproxy.cn/rustup-init.sh"

RUSTUP_INIT_URL="${RUSTUP_INIT_URL:-https://sh.rustup.rs}"

if command -v rustup >/dev/null 2>&1 || [ -x "$HOME/.cargo/bin/rustup" ]; then
  echo "rustup 已安装，跳过安装步骤。"
else
  echo "安装 rustup（-y 非交互，跳过 Homebrew rust 路径检查）…"
  curl --proto '=https' --tlsv1.2 -sSf "$RUSTUP_INIT_URL" | sh -s -- -y --default-toolchain stable
fi

# shellcheck disable=SC1091
if [ -f "$HOME/.cargo/env" ]; then
  . "$HOME/.cargo/env"
fi
export PATH="$HOME/.cargo/bin:$PATH"

if ! command -v rustup >/dev/null 2>&1; then
  echo "rustup 仍未在 PATH 中，请执行: export PATH=\"\$HOME/.cargo/bin:\$PATH\""
  exit 1
fi

echo "添加 Windows 交叉目标（此处会显示下载百分比）…"
rustup target add x86_64-pc-windows-gnu

echo ""
echo "完成。Mac 交叉打 Windows 包还需本机安装 zig、cargo-zigbuild；嵌入 exe 图标需 llvm-mingw 的 windres（见 README）。"