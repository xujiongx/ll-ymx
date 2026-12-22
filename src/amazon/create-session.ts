import { CurlAmazonSession } from "./session-curl";
import type { AmazonSession } from "./types";

export async function createAmazonSession(): Promise<AmazonSession> {
  return CurlAmazonSession.create();
}