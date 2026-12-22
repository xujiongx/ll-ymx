import type { AmazonSession } from "./types";

export const AMAZON_HOME = "https://www.amazon.com/";

export function detectAmazonBlock(html: string, pageUrl = ""): string | null {
  const sample = html.slice(0, 8000);
  if (
    pageUrl.includes("validateCaptcha") ||
    /robot check|enter the characters you see|sorry, we just need to make sure/i.test(
      sample,
    )
  ) {
    return "亚马逊出现验证页，本次检索已停止。请稍后再试。";
  }
  return null;
}

function readGlowToken(html: string): string {
  const match = html.match(/id="glowValidationToken"\s+value="([^"]*)"/);
  return match?.[1] ?? "";
}

function zipVisibleInHome(html: string, zipCode: string): boolean {
  const ingress = html.match(/id="glow-ingress-line[12]"[^>]*>([^<]*)</g) ?? [];
  const text = ingress.join(" ");
  return text.includes(zipCode);
}

export async function setDeliveryZip(session: AmazonSession, zipCode: string) {
  let home = await session.getHtml(AMAZON_HOME);
  let blocked = detectAmazonBlock(home, AMAZON_HOME);
  if (blocked) throw new Error(blocked);
  if (zipVisibleInHome(home, zipCode)) return;

  const token = readGlowToken(home);
  const body = new URLSearchParams({
    locationType: "LOCATION_INPUT",
    zipCode,
    deviceType: "web",
    storeContext: "generic",
    pageType: "Gateway",
    actionSource: "glow",
  }).toString();

  const headers: Record<string, string> = {
    Referer: AMAZON_HOME,
  };
  if (token) headers["anti-csrftoken-a2z"] = token;

  const payload = await session.postJson(
    "https://www.amazon.com/gp/delivery/ajax/address-change.html",
    body,
    headers,
  );

  if (!payload.isAddressUpdated && !payload.successful) {
    throw new Error(`邮编未能设为 ${zipCode}。`);
  }

  home = await session.getHtml(AMAZON_HOME);
  blocked = detectAmazonBlock(home, AMAZON_HOME);
  if (blocked) throw new Error(blocked);
  if (!zipVisibleInHome(home, zipCode)) {
    throw new Error(`邮编未能设为 ${zipCode}，请确认邮编有效。`);
  }
}

export function searchUrl(keyword: string, pageNo: number): string {
  const url = new URL("https://www.amazon.com/s");
  url.searchParams.set("k", keyword);
  if (pageNo > 1) url.searchParams.set("page", String(pageNo));
  return url.toString();
}