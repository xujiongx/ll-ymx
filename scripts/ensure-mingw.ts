import { existsSync } from "node:fs";
import { join } from "node:path";

const windresName = "x86_64-w64-mingw32-windres";

/** llvm-mingw / MinGW 的 windres，Mac 交叉编译时用来把 .ico 写进 exe。链接本身靠 cargo-zigbuild + zig。 */
export function mingwBinWithWindres(): string | null {
  const dirs: string[] = [];
  if (process.env.AMAZONBOX_WINRES_BIN) dirs.push(process.env.AMAZONBOX_WINRES_BIN);
  if (process.env.MINGW_BIN) dirs.push(process.env.MINGW_BIN);
  if (process.env.LLVM_MINGW) dirs.push(join(process.env.LLVM_MINGW, "bin"));

  const home = process.env.HOME ?? "";
  if (home) {
    dirs.push(join(home, "llvm-mingw-20261215-ucrt-macos-universal", "bin"));
  }

  for (const bin of dirs) {
    if (existsSync(join(bin, windresName))) return bin;
  }
  return null;
}