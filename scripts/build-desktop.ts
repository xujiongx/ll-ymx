import { mkdir, cp, rm, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { buildWindowsShell } from "./build-windows-shell";

const root = join(import.meta.dir, "..");
const icnsPath = join(root, "assets/AmazonBox.icns");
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
  const buildDir = join(root, ".build-desktop");
  await mkdir(buildDir, { recursive: true });
  const serverOut = join(buildDir, "AmazonBoxServer.exe");
  const webDist = join(root, "frontend/dist");
  const proc = Bun.spawn(
    [
      "bun",
      "build",
      "--compile",
      `--target=bun-windows-x64`,
      `--asset=${webDist}`,
      join(root, "src/server-runner.ts"),
      "--outfile",
      serverOut,
    ],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  if ((await proc.exited) !== 0) return false;
  await buildWindowsShell(serverOut, outfile);
  console.log(`\n✅ Windows: ${outfile}`);
  console.log("   单文件分发；Rust + WebView2 原生窗口。");
  return true;
}

async function buildMacBundle(outDir: string, binName: string, bunTarget: string) {
  const contents = join(outDir, macApp, "Contents");
  const macos = join(contents, "MacOS");
  const resources = join(contents, "Resources");
  await mkdir(macos, { recursive: true });
  await mkdir(resources, { recursive: true });

  const serverBinary = join(macos, `${appName}Server`);
  const compileServer = [
    "bun",
    "build",
    "--compile",
    `--target=${bunTarget}`,
    join(root, "src/server-runner.ts"),
    "--outfile",
    serverBinary,
  ];
  let proc = Bun.spawn(compileServer, { cwd: root, stdout: "inherit", stderr: "inherit" });
  let code = await proc.exited;
  if (code !== 0) process.exit(code);

  const binary = join(macos, binName);
  const swiftMain = join(root, "native/mac/AmazonBoxShell/main.swift");
  proc = Bun.spawn(
    ["swiftc", "-O", "-o", binary, swiftMain, "-framework", "Cocoa", "-framework", "WebKit"],
    { cwd: root, stdout: "inherit", stderr: "inherit" },
  );
  code = await proc.exited;
  if (code !== 0) {
    console.error("Swift 外壳编译失败：需要 Xcode Command Line Tools（xcode-select --install）");
    process.exit(code);
  }

  for (const bin of [binary, serverBinary]) {
    const sign = Bun.spawn(["codesign", "-s", "-", "-f", bin], { cwd: root, stdout: "ignore", stderr: "inherit" });
    code = await sign.exited;
    if (code !== 0) console.warn(`Warning: codesign ${bin} failed (${code})`);
  }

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
  <key>NSQuitAlwaysKeepsWindows</key><false/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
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