import { ensureProxyEnv } from "./env";
import { startServer } from "./server-core";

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
const handle = await startServer();
await ensureCurl();

console.log(`AMAZONBOX_READY ${handle.url}`);

function shutdown() {
  handle.stop();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);