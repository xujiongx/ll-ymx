import { existsSync } from "node:fs";
import { join } from "node:path";

const winTarget = "x86_64-pc-windows-gnu";

export function cargoEnv(): Record<string, string> {
  const home = process.env.HOME ?? "";
  const cargoBin = join(home, ".cargo", "bin");
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
    PATH: `${cargoBin}:${process.env.PATH ?? ""}`,
  };
}

function rustupPath(): string {
  return join(process.env.HOME ?? "", ".cargo", "bin", "rustup");
}

function cargoPath(): string {
  return join(process.env.HOME ?? "", ".cargo", "bin", "cargo");
}

/** 仅检查本机是否已按 README 装好环境；不在构建时下载或安装任何东西。 */
export async function requireRustWindowsToolchain(): Promise<{ rustup: string; cargo: string }> {
  const rustup = existsSync(rustupPath()) ? rustupPath() : Bun.which("rustup");
  const cargo = existsSync(cargoPath()) ? cargoPath() : Bun.which("cargo");

  if (!rustup || !cargo) {
    console.error(
      "未找到 rustup / cargo（需要 ~/.cargo/bin，不能用 Homebrew 自带的单机 rust）。\n" +
        "请按 README「Windows 打包环境」在本机安装后再打包。\n",
    );
    process.exit(1);
  }

  const list = Bun.spawn([rustup, "target", "list", "--installed"], {
    stdout: "pipe",
    stderr: "inherit",
    env: cargoEnv(),
  });
  const installed = await new Response(list.stdout).text();
  if ((await list.exited) !== 0 || !installed.includes(winTarget)) {
    console.error(
      `缺少 Rust 交叉目标 ${winTarget}。\n` +
        "在本机终端执行：\n" +
        `  rustup target add ${winTarget}\n`,
    );
    process.exit(1);
  }

  return { rustup, cargo };
}