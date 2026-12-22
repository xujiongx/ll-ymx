import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AmazonSession } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function proxyArgs(): string[] {
  const proxy =
    process.env.https_proxy ||
    process.env.HTTPS_PROXY ||
    process.env.http_proxy ||
    process.env.HTTP_PROXY;
  return proxy ? ["-x", proxy] : [];
}

let curlCompressedFlag: boolean | undefined;

/** Windows 自带 curl 有时未链接 libz，`--compressed` 会直接失败。 */
async function curlSupportsCompressed(): Promise<boolean> {
  if (curlCompressedFlag !== undefined) return curlCompressedFlag;
  const proc = Bun.spawn(["curl", "-V"], { stdout: "pipe", stderr: "pipe" });
  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  await proc.exited;
  const versionText = `${stdout}\n${stderr}`;
  curlCompressedFlag = /\blibz\b/i.test(versionText);
  return curlCompressedFlag;
}

export class CurlAmazonSession implements AmazonSession {
  private constructor(readonly cookieJar: string) {}

  static async create(): Promise<CurlAmazonSession> {
    const dir = join(tmpdir(), "amazonbox-amazon");
    await mkdir(dir, { recursive: true });
    const cookieJar = join(dir, `cookies-${crypto.randomUUID()}.txt`);
    await Bun.write(cookieJar, "");
    return new CurlAmazonSession(cookieJar);
  }

  async dispose() {
    await Bun.file(this.cookieJar).delete().catch(() => undefined);
  }

  private async curl(
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string } = {},
    useCompressed = true,
  ): Promise<{ status: number; body: string }> {
    const compressed =
      useCompressed && (await curlSupportsCompressed()) ? (["--compressed"] as const) : [];
    const args = [
      "-fsS",
      "--http1.1",
      "--ipv4",
      ...compressed,
      "-A",
      USER_AGENT,
      "-c",
      this.cookieJar,
      "-b",
      this.cookieJar,
      "-w",
      "\n%{http_code}",
      ...proxyArgs(),
    ];

    if (init.method && init.method !== "GET") {
      args.push("-X", init.method);
    }
    for (const [key, value] of Object.entries(init.headers || {})) {
      args.push("-H", `${key}: ${value}`);
    }
    if (init.body) {
      args.push("--data-binary", init.body);
    }
    args.push(url);

    const proc = Bun.spawn(["curl", ...args], { stdout: "pipe", stderr: "pipe" });
    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();
    const code = await proc.exited;
    if (code !== 0) {
      if (useCompressed && /--compressed/.test(stderr)) {
        curlCompressedFlag = false;
        return this.curl(url, init, false);
      }
      const detail = stderr.trim() || `curl 退出码 ${code}`;
      if (/SSL_connect|SSL_ERROR_SYSCALL/.test(detail)) {
        const hint = proxyArgs().length
          ? "请检查系统代理或 .env 中的代理是否可用。"
          : "浏览器能打开但本程序失败时，可在 .env 中设置 http_proxy；若你用 Clash，请打开「系统代理」与浏览器保持一致。";
        throw new Error(`${detail} ${hint}`);
      }
      throw new Error(detail);
    }

    const lastNewline = stdout.lastIndexOf("\n");
    const status = Number(stdout.slice(lastNewline + 1).trim());
    const body = stdout.slice(0, lastNewline);
    return { status, body };
  }

  async getHtml(url: string): Promise<string> {
    const { status, body } = await this.curl(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (status < 200 || status >= 300) {
      throw new Error(`亚马逊请求失败（HTTP ${status}）`);
    }
    return body;
  }

  async postJson(url: string, body: string, headers: Record<string, string> = {}) {
    const { status, body: text } = await this.curl(url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json,text/javascript,*/*;q=0.01",
        "Accept-Language": "en-US,en;q=0.9",
        ...headers,
      },
      body,
    });
    if (status < 200 || status >= 300) {
      throw new Error(`亚马逊请求失败（HTTP ${status}）`);
    }
    try {
      return JSON.parse(text) as { isAddressUpdated?: number; successful?: number };
    } catch {
      throw new Error("亚马逊返回了无法解析的配送地址响应。");
    }
  }
}