import {
  createAmazonSession,
  detectAmazonBlock,
  searchUrl,
  setDeliveryZip,
} from "./amazon-client";
import type { AmazonSession } from "./amazon/types";
import type { CrawlOptions, CrawlProgress } from "./crawler-types";
import { parseSearchHtml } from "./parse-search-html";
import { findOrganicRank } from "./rank";
import type { RankResult, SearchCard } from "./types";

export type { CrawlProgress };

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

async function loadSearchPage(
  session: AmazonSession,
  keyword: string,
  pageNo: number,
): Promise<SearchCard[]> {
  const url = searchUrl(keyword, pageNo);
  const html = await session.getHtml(url);
  const blocked = detectAmazonBlock(html, url);
  if (blocked) throw new Error(blocked);

  const cards = parseSearchHtml(html);
  if (cards.length === 0) {
    const blockedAgain = detectAmazonBlock(html, url);
    if (blockedAgain) throw new Error(blockedAgain);
  }
  return cards;
}

export async function crawlRanks(options: CrawlOptions): Promise<RankResult[]> {
  const total = options.asins.length * options.keywords.length;
  let current = 0;
  const results: RankResult[] = [];
  const session = await createAmazonSession();

  try {
    options.onProgress?.({
      current,
      total,
      message: `正在连接亚马逊并设置邮编 ${options.zipCode}`,
    });
    await setDeliveryZip(session, options.zipCode);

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
          const cards = await loadSearchPage(session, keyword, pageNo);
          pages.push(cards);

          const allFound = options.asins.every((asin) => {
            const rank = findOrganicRank(pages, asin);
            return rank.status === "found";
          });
          if (allFound) break;
          if (pageNo < options.maxPages) await sleep(jitter(800, 1500));
        }
      } catch (error) {
        keywordError = error instanceof Error ? error.message : "检索失败";
      }

      for (const asin of options.asins) {
        current += 1;
        const collectedAt = new Date().toISOString();
        const result: RankResult = keywordError
          ? {
              asin,
              keyword,
              rankText: "检索失败",
              status: "error",
              page: null,
              position: null,
              note: keywordError,
              collectedAt,
            }
          : {
              asin,
              keyword,
              ...findOrganicRank(pages, asin),
              note: null,
              collectedAt,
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

      if (options.keywords.indexOf(keyword) < options.keywords.length - 1) {
        await sleep(jitter(1000, 2000));
      }
    }

    return results;
  } finally {
    await session.dispose();
  }
}