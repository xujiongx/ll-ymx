import { spawn } from "node:child_process";
import { ensureProxyEnv } from "./env";
import { startServer } from "./server-core";

function openBrowser(url: string) {
  if (process.env.AMAZONBOX_NO_OPEN === "1") return;

  const platform = process.platform;
  if (platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    return;
  }
  if (platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    return;
  }
  spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
}

async function ensureCurl() {
  if (process.platform === "win32") {
    const proc = Bun.spawn(["where", "curl"], { stdout: "pipe", stderr: "ignore" });
    const out = (await new Response(proc.stdout).text()).trim();
    if (!out) {
      console.error("未找到 curl。Windows 10/11 一般自带 curl；请安装或加入 PATH 后再启动。");
      process.exit(1);
    }
  }
}

await ensureProxyEnv();
const { url } = await startServer();
await ensureCurl();

console.log(`AmazonBox 已启动: ${url}`);
console.log("关闭此窗口即停止服务。");

openBrowser(url);

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));