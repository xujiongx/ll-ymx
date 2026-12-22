import type { AmazonSession } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

class CookieJar {
  private cookies = new Map<string, string>();

  absorb(response: Response) {
    const lines =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];
    for (const line of lines) {
      const piece = line.split(";")[0]?.trim();
      if (!piece || !piece.includes("=")) continue;
      const eq = piece.indexOf("=");
      const name = piece.slice(0, eq);
      const value = piece.slice(eq + 1);
      if (value === "" || value.toLowerCase() === "deleted") {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
  }

  header(): string {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

export class FetchAmazonSession implements AmazonSession {
  private jar = new CookieJar();

  static async create(): Promise<FetchAmazonSession> {
    return new FetchAmazonSession();
  }

  async dispose() {}

  private async request(
    url: string,
    init: RequestInit = {},
  ): Promise<{ status: number; body: string }> {
    const headers = new Headers(init.headers);
    headers.set("User-Agent", USER_AGENT);
    headers.set("Accept-Language", "en-US,en;q=0.9");
    const cookie = this.jar.header();
    if (cookie) headers.set("Cookie", cookie);

    const response = await fetch(url, { ...init, headers, redirect: "follow" });
    this.jar.absorb(response);
    const body = await response.text();
    return { status: response.status, body };
  }

  async getHtml(url: string): Promise<string> {
    const { status, body } = await this.request(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (status < 200 || status >= 300) {
      throw new Error(`亚马逊请求失败（HTTP ${status}）`);
    }
    return body;
  }

  async postJson(url: string, body: string, extra: Record<string, string> = {}) {
    const { status, body: text } = await this.request(url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json,text/javascript,*/*;q=0.01",
        ...extra,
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