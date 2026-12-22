import { chromium, type Browser, type Page } from "playwright";
import { findOrganicRank } from "./rank";
import type { RankResult, SearchCard } from "./types";

const AMAZON_HOME = "https://www.amazon.com/";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

async function detectBlock(page: Page): Promise<string | null> {
  const url = page.url();
  const title = await page.title();
  const bodyText = await page.locator("body").innerText().catch(() => "");

  if (
    url.includes("validateCaptcha") ||
    /robot check|enter the characters you see|sorry, we just need to make sure/i.test(
      `${title}\n${bodyText.slice(0, 2000)}`,
    )
  ) {
    return "亚马逊出现验证页，本次检索已停止。请稍后再试。";
  }

  if (/click the button below to continue shopping/i.test(bodyText)) {
    const button = page.getByRole("button", { name: /continue shopping/i });
    if (await button.count()) {
      await button.first().click();
      await page.waitForLoadState("domcontentloaded");
    }
  }

  return null;
}

async function dismissCookieBanner(page: Page) {
  const accept = page.locator("#sp-cc-accept, input#sp-cc-accept");
  if (await accept.count()) {
    await accept.first().click().catch(() => undefined);
  }
}

async function waitForLocationWidget(page: Page) {
  await page.waitForSelector("#glow-ingress-block, #nav-global-location-popover-link", {
    timeout: 25000,
  });
  await page.waitForFunction(
    () => {
      const text = `${document.querySelector("#glow-ingress-line1")?.textContent || ""} ${
        document.querySelector("#glow-ingress-line2")?.textContent || ""
      }`;
      return text.trim().length > 0;
    },
    { timeout: 15000 },
  );
}

async function readZipLabel(page: Page): Promise<string> {
  const line1 = page.locator("#glow-ingress-line1");
  const line2 = page.locator("#glow-ingress-line2");
  const parts = [
    (await line1.count()) ? await line1.first().innerText() : "",
    (await line2.count()) ? await line2.first().innerText() : "",
  ];
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

async function applyZipByGlowApi(page: Page, zipCode: string) {
  const token = await page.locator("#glowValidationToken").inputValue().catch(() => "");
  const result = await page.evaluate(
    async ({ zipCode, token }) => {
      const body = new URLSearchParams({
        locationType: "LOCATION_INPUT",
        zipCode,
        deviceType: "web",
        storeContext: "generic",
        pageType: "Gateway",
        actionSource: "glow",
      });
      const response = await fetch("/gp/delivery/ajax/address-change.html", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
          "anti-csrftoken-a2z": token,
        },
        body,
      });
      const text = await response.text();
      try {
        return { ok: response.ok, json: JSON.parse(text) as { isAddressUpdated?: number; successful?: number } };
      } catch {
        return { ok: false, json: null };
      }
    },
    { zipCode, token },
  );

  return Boolean(result.json?.isAddressUpdated || result.json?.successful);
}

async function applyZipByModal(page: Page, zipCode: string) {
  const locationTrigger = page.locator("#nav-global-location-popover-link, #glow-ingress-block");
  await locationTrigger.first().click({ timeout: 10000 });

  const zipInput = page.locator("#GLUXZipUpdateInput");
  const visible = await zipInput.first().isVisible().catch(() => false);
  if (!visible) {
    await page.keyboard.press("Escape").catch(() => undefined);
    return false;
  }

  await zipInput.first().fill(zipCode);
  await page.locator("#GLUXZipUpdate, #GLUXZipUpdate-announce").first().click();
  await sleep(1200);

  const confirm = page.locator("button[name='glowDoneButton']");
  if (await confirm.count()) {
    await confirm.first().click().catch(() => undefined);
  }
  return true;
}

export async function setDeliveryZip(page: Page, zipCode: string) {
  await page.goto(AMAZON_HOME, { waitUntil: "domcontentloaded", timeout: 45000 });
  await dismissCookieBanner(page);
  await waitForLocationWidget(page);

  const blocked = await detectBlock(page);
  if (blocked) throw new Error(blocked);

  const current = await readZipLabel(page);
  if (current.includes(zipCode)) return;

  const modalApplied = await applyZipByModal(page, zipCode).catch(() => false);
  if (!modalApplied) {
    const apiApplied = await applyZipByGlowApi(page, zipCode);
    if (!apiApplied) {
      throw new Error(`邮编未能设为 ${zipCode}。当前页面显示：${current || "未知"}`);
    }
  }

  await page.goto(AMAZON_HOME, { waitUntil: "domcontentloaded", timeout: 45000 });
  await waitForLocationWidget(page);
  const after = await readZipLabel(page);
  if (!after.includes(zipCode)) {
    throw new Error(`邮编未能设为 ${zipCode}，当前显示：${after || "未知"}`);
  }
}

async function parseSearchCards(page: Page): Promise<SearchCard[]> {
  return page.evaluate(() => {
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>('[data-component-type="s-search-result"]'),
    );

    return cards
      .map((card) => {
        const asin = (card.getAttribute("data-asin") || "").trim().toUpperCase();
        const className = card.className || "";
        const sponsored = Boolean(
          className.includes("AdHolder") ||
            card.querySelector(".puis-sponsored-label-text") ||
            card.querySelector(".s-sponsored-label-info-icon") ||
            card.querySelector('a[href*="/sspa/click"]') ||
            Array.from(card.querySelectorAll("span.a-color-secondary, span.a-size-mini, a")).some(
              (el) => (el.textContent || "").trim() === "Sponsored",
            ),
        );
        return { asin, sponsored };
      })
      .filter((card) => card.asin.length > 0);
  });
}

async function loadSearchPage(page: Page, keyword: string, pageNo: number): Promise<SearchCard[]> {
  const url = new URL("https://www.amazon.com/s");
  url.searchParams.set("k", keyword);
  if (pageNo > 1) url.searchParams.set("page", String(pageNo));

  await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 45000 });
  const blocked = await detectBlock(page);
  if (blocked) throw new Error(blocked);

  await page
    .waitForSelector('[data-component-type="s-search-result"], .s-no-outline, .s-result-list', {
      timeout: 20000,
    })
    .catch(() => undefined);

  await page.mouse.wheel(0, 1800);
  await sleep(600);
  await page.mouse.wheel(0, 1800);
  await sleep(400);

  const cards = await parseSearchCards(page);
  if (cards.length === 0) {
    const blockedAgain = await detectBlock(page);
    if (blockedAgain) throw new Error(blockedAgain);
  }
  return cards;
}

export type CrawlProgress = {
  current: number;
  total: number;
  message: string;
};

export async function crawlRanks(options: {
  asins: string[];
  keywords: string[];
  zipCode: string;
  maxPages: number;
  onProgress?: (progress: CrawlProgress) => void;
  onResult?: (result: RankResult) => void;
}): Promise<RankResult[]> {
  const total = options.asins.length * options.keywords.length;
  let current = 0;
  const results: RankResult[] = [];

  let browser: Browser | null = null;

  try {
    const headless = process.env.HEADLESS === "1";
    try {
      browser = await chromium.launch({
        channel: "chrome",
        headless,
        args: ["--disable-blink-features=AutomationControlled"],
      });
    } catch {
      browser = await chromium.launch({
        headless,
        args: ["--disable-blink-features=AutomationControlled"],
      });
    }

    const context = await browser.newContext({
      locale: "en-US",
      timezoneId: "America/New_York",
      viewport: { width: 1440, height: 960 },
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    });
    const page = await context.newPage();

    options.onProgress?.({
      current,
      total,
      message: `正在打开亚马逊并设置邮编 ${options.zipCode}`,
    });
    await setDeliveryZip(page, options.zipCode);

    for (const keyword of options.keywords) {
      options.onProgress?.({
        current,
        total,
        message: `正在搜索「${keyword}」`,
      });

      const pages: SearchCard[][] = [];
      let keywordError: string | null = null;

      try {
        for (let pageNo = 1; pageNo <= options.maxPages; pageNo += 1) {
          options.onProgress?.({
            current,
            total,
            message: `「${keyword}」第 ${pageNo} 页`,
          });
          const cards = await loadSearchPage(page, keyword, pageNo);
          pages.push(cards);

          const allFound = options.asins.every((asin) => {
            const rank = findOrganicRank(pages, asin);
            return rank.status === "found";
          });
          if (allFound) break;
          if (pageNo < options.maxPages) await sleep(jitter(3500, 6500));
        }
      } catch (error) {
        keywordError = error instanceof Error ? error.message : "检索失败";
      }

      for (const asin of options.asins) {
        current += 1;
        const result: RankResult = keywordError
          ? {
              asin,
              keyword,
              rankText: "检索失败",
              status: "error",
              page: null,
              position: null,
              note: keywordError,
            }
          : {
              asin,
              keyword,
              ...findOrganicRank(pages, asin),
              note: null,
            };
        results.push(result);
        options.onResult?.(result);
        options.onProgress?.({
          current,
          total,
          message: keywordError
            ? `「${keyword}」失败：${keywordError}`
            : `已完成 ${asin} / ${keyword}`,
        });
      }

      if (keywordError?.includes("验证页")) {
        throw new Error(keywordError);
      }

      await sleep(jitter(2500, 4500));
    }

    await context.close();
    return results;
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
