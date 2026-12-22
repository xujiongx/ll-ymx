import { existsSync } from "node:fs";
import { access, cp, mkdir, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { cargoEnv, requireRustWindowsToolchain } from "./ensure-rustup";
import { requireZig, resolveZig, zigBinDir } from "./ensure-zig";
import { mingwBinWithWindres } from "./ensure-mingw";

const root = join(import.meta.dir, "..");
const shellCrate = join(root, "native/win/amazonbox-shell");
const bootstrapCrate = join(root, "native/win/amazonbox-bootstrap");
const winTarget = "x86_64-pc-windows-gnu";
const iconPath = join(root, "assets/AmazonBox.ico");

/** 分发用单 exe 内嵌 AmazonBoxCore + WebView2Loader，首次运行解压到 %LOCALAPPDATA%\\AmazonBox\\bin。 */
async function resolveWebView2LoaderDll(targetTriplet: string | null): Promise<string | null> {
  if (targetTriplet) {
    const buildRoot = join(shellCrate, "target", targetTriplet, "release", "build");
    try {
      for (const dir of await readdir(buildRoot)) {
        if (!dir.startsWith("webview2-com-sys")) continue;
        const dll = join(buildRoot, dir, "out", "x64", "WebView2Loader.dll");
        if (existsSync(dll)) return dll;
      }
    } catch {
      /* empty build dir */
    }
  } else {
    const buildRoot = join(shellCrate, "target", "release", "build");
    try {
      for (const dir of await readdir(buildRoot)) {
        if (!dir.startsWith("webview2-com-sys")) continue;
        const dll = join(buildRoot, dir, "out", "x64", "WebView2Loader.dll");
        if (existsSync(dll)) return dll;
      }
    } catch {
      /* empty */
    }
  }
  const home = process.env.HOME ?? process.env.USERPROFILE ?? "";
  const registry = join(
    home,
    ".cargo/registry/src/index.crates.io-1949cf8c6b5b557f/webview2-com-sys-0.33.0/x64/WebView2Loader.dll",
  );
  return existsSync(registry) ? registry : null;
}

function cargoZigbuild(): string | null {
  const installed = join(process.env.HOME ?? "", ".cargo", "bin", "cargo-zigbuild");
  if (existsSync(installed)) return installed;
  return Bun.which("cargo-zigbuild");
}

function releaseDir(crate: string): string {
  return process.platform === "win32"
    ? join(crate, "target", "release")
    : join(crate, "target", winTarget, "release");
}

function cargoSpawnEnv(extra: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = { ...cargoEnv(), ...extra };
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("CARGO_TARGET_") && key.endsWith("_RUSTFLAGS")) continue;
    if (key.startsWith("CARGO_TARGET_") && key.endsWith("_LINKER")) continue;
    if (key === "RUSTFLAGS" || key === "RUSTC_WRAPPER") continue;
    env[key] = process.env[key]!;
  }
  if (process.platform === "darwin") {
    const zig = resolveZig(root);
    if (zig) {
      env.PATH = `${zigBinDir(zig)}:${env.PATH ?? ""}`;
      env.ZIG = zig;
    }
  }
  return env;
}

async function cargoRelease(
  cargo: string,
  cwd: string,
  env: Record<string, string>,
): Promise<void> {
  const spawnEnv = cargoSpawnEnv(env);
  if (process.platform === "win32") {
    const proc = Bun.spawn([cargo, "build", "--release"], {
      cwd,
      env: spawnEnv,
      stdout: "inherit",
      stderr: "inherit",
    });
    if ((await proc.exited) !== 0) process.exit(1);
    return;
  }
  if (process.platform === "darwin") {
    const zigbuild = cargoZigbuild();
    if (!zigbuild) {
      console.error(
        "Mac 上不能用普通 cargo 可靠地链接出 Windows 版 Rust 外壳（你会看到 -lgcc / dlltool / linker 报错）。\n\n" +
          "请二选一：\n" +
          "  1. 推荐：在 Windows 电脑上打开本项目，装好 rustup 目标后执行  bun run build:desktop:win\n" +
          "  2. 若坚持在 Mac 交叉编译：本机自行安装一次 cargo-zigbuild（我们不会自动安装）：\n" +
          "       cargo install cargo-zigbuild\n" +
          "     并保证 zig 在 PATH 里，再重新打包。\n\n" +
          "Mac 同事用程序只需  bun run build:desktop  产出 .app，不必打 Windows exe。\n",
      );
      process.exit(1);
    }
    requireZig(root);
    const proc = Bun.spawn([zigbuild, "zigbuild", "--release", "--target", winTarget], {
      cwd,
      env: spawnEnv,
      stdout: "inherit",
      stderr: "inherit",
    });
    if ((await proc.exited) !== 0) process.exit(1);
    return;
  }
  console.error("请在本机 Windows 上打包 AmazonBox.exe。");
  process.exit(1);
}

export async function buildWindowsShell(serverExe: string, outfile: string): Promise<void> {
  const { cargo } = await requireRustWindowsToolchain();
  const targetTriplet = process.platform === "win32" ? null : winTarget;

  if (!existsSync(iconPath)) {
    console.error("缺少 assets/AmazonBox.ico，请先执行: bun run icons");
    process.exit(1);
  }

  const winresBin = mingwBinWithWindres();
  if (process.platform === "darwin" && !winresBin) {
    console.error(
      "Mac 上要把图标写进 exe，需要 llvm-mingw 里的 x86_64-w64-mingw32-windres。\n" +
        "请解压 README 中的 llvm-mingw 并设置 LLVM_MINGW / PATH，或 export AMAZONBOX_WINRES_BIN=<其 bin 目录>。",
    );
    process.exit(1);
  }

  const shellEnv: Record<string, string> = {
    ...cargoEnv(),
    AMAZONBOX_SERVER_EXE: serverExe,
    AMAZONBOX_ICON_PATH: iconPath,
  };
  if (winresBin) {
    shellEnv.AMAZONBOX_WINRES_BIN = winresBin;
  }

  console.log("编译 WebView2 主程序（AmazonBoxCore）…");
  await cargoRelease(cargo, shellCrate, shellEnv);

  const coreExe = join(releaseDir(shellCrate), "AmazonBoxCore.exe");
  await access(coreExe);

  const loaderDll = await resolveWebView2LoaderDll(targetTriplet);
  if (!loaderDll) {
    console.error(
      "未找到 WebView2Loader.dll（先完成 Core 编译，或确认 ~/.cargo/registry 中有 webview2-com-sys）。",
    );
    process.exit(1);
  }

  const bootstrapEnv: Record<string, string> = {
    ...cargoEnv(),
    AMAZONBOX_CORE_EXE: coreExe,
    AMAZONBOX_WEBVIEW2_LOADER_DLL: loaderDll,
    AMAZONBOX_ICON_PATH: iconPath,
    ...(winresBin ? { AMAZONBOX_WINRES_BIN: winresBin } : {}),
  };

  console.log("编译单文件外壳（内嵌 Core + WebView2Loader）…");
  await cargoRelease(cargo, bootstrapCrate, bootstrapEnv);

  const artifact = join(releaseDir(bootstrapCrate), "AmazonBox.exe");
  await access(artifact);
  await mkdir(dirname(outfile), { recursive: true });
  await cp(artifact, outfile);

  console.log(
    "   仅需分发 AmazonBox.exe；首次运行解压到本机 %LOCALAPPDATA%\\AmazonBox\\bin 再启动窗口。",
  );
}