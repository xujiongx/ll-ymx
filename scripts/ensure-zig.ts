import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

const defaultZigVersion = "0.13.0";

function candidateZigPaths(repoRoot: string): string[] {
  const home = process.env.HOME ?? "";
  const fromPath = Bun.which("zig");
  const list = [
    process.env.ZIG,
    fromPath ?? undefined,
    join(repoRoot, `zig-macos-aarch64-${defaultZigVersion}`, "zig"),
    join(home, `zig-macos-aarch64-${defaultZigVersion}`, "zig"),
    "/opt/homebrew/bin/zig",
    "/opt/homebrew/opt/zig/bin/zig",
    "/usr/local/bin/zig",
  ];
  return list.filter((p): p is string => typeof p === "string" && p.length > 0 && existsSync(p));
}

/** Mac 交叉编译 Windows 外壳需要 zig（cargo-zigbuild 用）。不把 SDK 放进 git 仓库，请本机安装。 */
export function resolveZig(repoRoot: string): string | null {
  const found = candidateZigPaths(repoRoot);
  return found[0] ?? null;
}

export function requireZig(repoRoot: string): string {
  const zig = resolveZig(repoRoot);
  if (zig) return zig;

  const home = process.env.HOME ?? "$HOME";
  console.error(
    "未找到 zig（Mac 上交叉编译 Windows 外壳需要）。\n\n" +
      "说明：项目里的 zig 解压包已从仓库清掉（体积大、且已在 .gitignore），请在本机任选一个目录安装，并保证能执行 zig version：\n\n" +
      "  brew install zig\n\n" +
      "或下载官方包（不要放回仓库根目录也可以）：\n" +
      `  curl -# -L -o ${home}/zig.tar.xz https://ziglang.org/download/${defaultZigVersion}/zig-macos-aarch64-${defaultZigVersion}.tar.xz\n` +
      `  tar -xf ${home}/zig.tar.xz -C ${home}\n` +
      `  export PATH="${home}/zig-macos-aarch64-${defaultZigVersion}:$PATH"\n\n` +
      "也可设置环境变量 ZIG=/path/to/zig 指向可执行文件。\n",
  );
  process.exit(1);
}

export function zigBinDir(zigExe: string): string {
  return dirname(zigExe);
}