import type { RankResult, SearchCard } from "./types";

export function normalizeAsin(value: string): string {
  return value.trim().toUpperCase();
}

export function parseAsinList(raw: string): string[] {
  const asins = raw
    .split(/[\s,，;；]+/)
    .map(normalizeAsin)
    .filter(Boolean);
  return [...new Set(asins)];
}

export function parseKeywordList(raw: string): string[] {
  const keywords = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return [...new Set(keywords)];
}

export function findOrganicRank(
  pages: SearchCard[][],
  targetAsin: string,
): Pick<RankResult, "rankText" | "status" | "page" | "position"> {
  const target = normalizeAsin(targetAsin);

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    let organic = 0;
    for (const card of pages[pageIndex]) {
      if (card.sponsored) continue;
      organic += 1;
      if (normalizeAsin(card.asin) === target) {
        return {
          rankText: `第${pageIndex + 1}页第${organic}位`,
          status: "found",
          page: pageIndex + 1,
          position: organic,
        };
      }
    }
  }

  return {
    rankText: "无",
    status: "missing",
    page: null,
    position: null,
  };
}
