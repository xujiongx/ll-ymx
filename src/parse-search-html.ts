import type { SearchCard } from "./types";

const OPENING_DIV =
  /<div[^>]*\bdata-asin="([A-Z0-9]{10})"[^>]*\bdata-component-type="s-search-result"[^>]*>/gi;

function isSponsoredChunk(chunk: string): boolean {
  return (
    /\bAdHolder\b/.test(chunk) ||
    /puis-sponsored-label-text/.test(chunk) ||
    /s-sponsored-label-info-icon/.test(chunk) ||
    /\/sspa\/click/.test(chunk) ||
    />\s*Sponsored\s*</i.test(chunk)
  );
}

export function parseSearchHtml(html: string): SearchCard[] {
  const cards: SearchCard[] = [];
  const markers: { index: number; asin: string }[] = [];

  for (const match of html.matchAll(OPENING_DIV)) {
    const asin = match[1];
    const index = match.index ?? 0;
    if (asin) markers.push({ index, asin });
  }

  for (let i = 0; i < markers.length; i += 1) {
    const start = markers[i].index;
    const end = i + 1 < markers.length ? markers[i + 1].index : start + 20000;
    const chunk = html.slice(start, end);
    cards.push({
      asin: markers[i].asin,
      sponsored: isSponsoredChunk(chunk),
    });
  }

  return cards;
}