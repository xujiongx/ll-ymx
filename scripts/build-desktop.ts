import { mkdir, cp, rm, writeFile, access } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const icnsPath = join(root, "assets/AmazonBox.icns");
const icoPath = join(root, "assets/AmazonBox.ico");
const dist = join(root, "dist");
const appName = "AmazonBox";
const macApp = `${appName}.app`;

const targets: { bunTarget: string; outDir: string; binName: string }[] = [];

if (process.arch === "arm64") {
  targets.push({
    bunTarget: "bun-darwin-arm64",
    outDir: join(dist, "mac-arm64"),
    binName: appName,
  });
}
if (process.arch === "x64") {
  targets.push({
    bunTarget: "bun-darwin-x64",
    outDir: join(dist, "mac-x64"),
    binName: appName,
  });
}
if (targets.length === 0) {
  targets.push({
    bunTarget: `bun-darwin-${process.arch === "arm64" ? "arm64" : "x64"}`,
    outDir: join(dist, `mac-${process.arch}`),
    binName: appName,
  });
}

async function copyWebAndData(base: string) {
  await cp(join(root, "frontend", "dist"), join(base, "web"), { recursive: true });
  await mkdir(join(base, "data"), { recursive: true });
}

async function buildWindowsExe(outfile: string) {
  const webDist = join(root, "frontend/dist");
  const winArgs = [
    "bun",
    "build",
    "--compile",
    `--target=bun-windows-x64`,
    `--asset=${webDist}`,
    join(root, "src/launcher.ts"),
    "--outfile",
    outfile,
  ];
  if (process.platform === "win32") {
    try {
      await access(icoPath);
      winArgs.splice(winArgs.length - 2, 0, `--windows-icon=${icoPath}`);
    } catch {
      console.warn("Warning: assets/AmazonBox.ico missing — run: bun run icons");
    }
  }
  const proc = Bun.spawn(winArgs, { cwd: root, stdout: "inherit", stderr: "inherit" });
  const code = await proc.exited;
  if (code !== 0) {
    console.error(
      "Windows 编译失败：Mac 上可开代理后重跑 build:desktop，或在 Windows 上执行 bun run build:desktop:win",
    );
    return false;
  }
  console.log(`\n✅ Windows: ${outfile}`);
  console.log("   只需分发该 exe；界面已内嵌，数据在 %LOCALAPPDATA%\\AmazonBox\\data");
  return true;
}

async function buildMacBundle(outDir: string, binName: string, bunTarget: string) {
  const contents = join(outDir, macApp, "Contents");
  const macos = join(contents, "MacOS");
  const resources = join(contents, "Resources");
  await mkdir(macos, { recursive: true });
  await mkdir(resources, { recursive: true });

  const binary = join(macos, binName);
  const compileArgs = [
    "bun",
    "build",
    "--compile",
    `--target=${bunTarget}`,
    join(root, "src/launcher.ts"),
    "--outfile",
    binary,
  ];
  const proc = Bun.spawn(compileArgs, { cwd: root, stdout: "inherit", stderr: "inherit" });
  const code = await proc.exited;
  if (code !== 0) process.exit(code);

  await copyWebAndData(resources);

  try {
    await access(icnsPath);
    await cp(icnsPath, join(resources, "AmazonBox.icns"));
  } catch {
    console.warn("Warning: assets/AmazonBox.icns missing — run: bun run icons");
  }

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${appName}</string>
  <key>CFBundleDisplayName</key><string>${appName}</string>
  <key>CFBundleIdentifier</key><string>com.amazonbox.app</string>
  <key>CFBundleVersion</key><string>0.1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>${binName}</string>
  <key>CFBundleIconFile</key><string>AmazonBox</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>`;
  await writeFile(join(contents, "Info.plist"), plist);
  console.log(`\n✅ Mac 应用: ${join(outDir, macApp)}`);
}

const winOnly = process.argv.includes("--win-only");

if (!winOnly) {
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const t of targets) {
  await rm(join(t.outDir), { recursive: true, force: true });
  await mkdir(t.outDir, { recursive: true });
  await buildMacBundle(t.outDir, t.binName, t.bunTarget);
}
}

if (process.platform === "darwin" || process.platform === "win32" || winOnly) {
  await mkdir(dist, { recursive: true });
  const ok = await buildWindowsExe(join(dist, `${appName}.exe`));
  if (winOnly) process.exit(ok ? 0 : 1);
}

console.log("\n打包完成。Mac 双击 .app；Windows 只需分发 dist/AmazonBox.exe。");