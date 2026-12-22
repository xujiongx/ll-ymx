import toIco from "to-ico";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const root = join(import.meta.dir, "..");
const svgPath = join(root, "assets/icon.svg");
const source = join(root, "assets/icon-1024.png");
const iconsetDir = join(root, "assets/AppIcon.iconset");
const icnsPath = join(root, "assets/AmazonBox.icns");
const icoPath = join(root, "assets/AmazonBox.ico");

const icoSizes = [16, 24, 32, 48, 64, 128, 256];

async function run(cmd: string[]): Promise<void> {
  const proc = Bun.spawn(cmd, { stdout: "inherit", stderr: "inherit" });
  if ((await proc.exited) !== 0) {
    throw new Error(`Command failed: ${cmd.join(" ")}`);
  }
}

async function rasterizeSvg() {
  if (!(await Bun.file(svgPath).exists())) {
    console.error(`Missing ${svgPath}`);
    process.exit(1);
  }
  const svg = await readFile(svgPath);
  await sharp(svg, { density: 384 }).resize(1024, 1024).png().toFile(source);
  console.log(`Wrote ${source} from icon.svg`);
}

const iconset: { name: string; size: number }[] = [
  { name: "icon_16x16.png", size: 16 },
  { name: "icon_16x16@2x.png", size: 32 },
  { name: "icon_32x32.png", size: 32 },
  { name: "icon_32x32@2x.png", size: 64 },
  { name: "icon_128x128.png", size: 128 },
  { name: "icon_128x128@2x.png", size: 256 },
  { name: "icon_256x256.png", size: 256 },
  { name: "icon_256x256@2x.png", size: 512 },
  { name: "icon_512x512.png", size: 512 },
  { name: "icon_512x512@2x.png", size: 1024 },
];

async function buildIcns() {
  if (process.platform !== "darwin") {
    console.log("Skip .icns (macOS only); keep existing assets/AmazonBox.icns if present.");
    return;
  }
  await rm(iconsetDir, { recursive: true, force: true });
  await mkdir(iconsetDir, { recursive: true });
  for (const { name, size } of iconset) {
    await sharp(source).resize(size, size).png().toFile(join(iconsetDir, name));
  }
  await run(["iconutil", "-c", "icns", iconsetDir, "-o", icnsPath]);
  await rm(iconsetDir, { recursive: true, force: true });
  console.log(`Wrote ${icnsPath}`);
}

async function buildIco() {
  const master = await readFile(source);
  const ico = await toIco([master], { resize: true, sizes: icoSizes });
  await writeFile(icoPath, ico);
  console.log(`Wrote ${icoPath} (${icoSizes.join(", ")}px)`);
}

await rasterizeSvg();
await buildIcns();
await buildIco();
console.log("App icons ready.");