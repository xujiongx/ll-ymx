import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getAppRoot } from "./paths";

export function loadAppEnv() {
  const file = join(getAppRoot(), ".env");
  if (!existsSync(file)) return;

  for (const line of readFileSync(file, "utf8").split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

function hasProxyEnv(): boolean {
  return Boolean(
    process.env.https_proxy ||
      process.env.HTTPS_PROXY ||
      process.env.http_proxy ||
      process.env.HTTP_PROXY,
  );
}

function parseScutilProxy(text: string): string | null {
  const get = (key: string) => {
    const match = text.match(new RegExp(`${key}\\s*:\\s*([^\\n]+)`));
    return match?.[1]?.trim() ?? "";
  };

  const httpsEnable = get("HTTPSEnable") === "1";
  const httpEnable = get("HTTPEnable") === "1";
  if (!httpsEnable && !httpEnable) return null;

  const host = (httpsEnable ? get("HTTPSProxy") : "") || get("HTTPProxy");
  const port = (httpsEnable ? get("HTTPSPort") : "") || get("HTTPPort");
  if (!host || !port) return null;

  return `http://${host}:${port}`;
}

async function readDarwinSystemProxy(): Promise<string | null> {
  if (process.platform !== "darwin") return null;
  const proc = Bun.spawn(["scutil", "--proxy"], { stdout: "pipe", stderr: "ignore" });
  const text = await new Response(proc.stdout).text();
  const code = await proc.exited;
  if (code !== 0) return null;
  return parseScutilProxy(text);
}

/**
 * 与浏览器一致：仅在「系统设置里开了代理」或 .env 里写了代理时，才让 curl 走代理。
 * 不再探测 7897 端口，避免 Clash 未开系统代理时误走本地端口导致 SSL 失败。
 */
export async function ensureProxyEnv() {
  loadAppEnv();
  if (hasProxyEnv()) return;

  const systemProxy = await readDarwinSystemProxy();
  if (systemProxy) {
    process.env.http_proxy = systemProxy;
    process.env.https_proxy = systemProxy;
    console.log(`[AmazonBox] 使用系统代理 ${systemProxy}（与浏览器系统代理一致）。`);
  }
}