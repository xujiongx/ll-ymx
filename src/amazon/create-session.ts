import type { AmazonSession } from "./types";

export async function createAmazonSession(): Promise<AmazonSession> {
  if (typeof Bun !== "undefined") {
    const { CurlAmazonSession } = await import("./session-curl");
    return CurlAmazonSession.create();
  }
  const { FetchAmazonSession } = await import("./session-fetch");
  return FetchAmazonSession.create();
}