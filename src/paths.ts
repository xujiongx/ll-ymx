import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

function runningFromBunCli(): boolean {
  const bin = process.execPath.split(/[/\\]/).pop()?.toLowerCase() ?? "";
  return bin === "bun" || bin === "bun.exe";
}

function macAppResources(execPath: string): string | null {
  const marker = ".app/Contents/MacOS/";
  const idx = execPath.indexOf(marker);
  if (idx === -1) return null;
  return join(execPath.slice(0, idx + ".app/Contents".length), "Resources");
}

function hasEmbeddedWeb(): boolean {
  try {
    return existsSync(join(import.meta.dir, "dist", "index.html"));
  } catch {
    return false;
  }
}

function windowsLocalDataDir(): string {
  const base = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
  return join(base, "AmazonBox", "data");
}

export function getAppRoot(): string {
  if (process.env.AMAZONBOX_ROOT) {
    return process.env.AMAZONBOX_ROOT;
  }
  if (runningFromBunCli()) {
    return join(import.meta.dir, "..");
  }

  const execPath = process.execPath;
  const bundleResources = macAppResources(execPath);
  if (bundleResources) {
    return bundleResources;
  }

  return dirname(execPath);
}

export function getWebDir(root = getAppRoot()) {
  if (runningFromBunCli()) {
    return join(root, "frontend", "dist");
  }
  if (hasEmbeddedWeb()) {
    return join(import.meta.dir, "dist");
  }
  return join(root, "web");
}

export function getDataDir(root = getAppRoot()) {
  if (runningFromBunCli()) {
    return join(root, "data");
  }
  if (hasEmbeddedWeb()) {
    return windowsLocalDataDir();
  }
  return join(root, "data");
}