import type { RankResult } from "./types";

export type CrawlProgress = {
  current: number;
  total: number;
  message: string;
};

export type CrawlOptions = {
  asins: string[];
  keywords: string[];
  zipCode: string;
  maxPages: number;
  onProgress?: (progress: CrawlProgress) => void;
  onResult?: (result: RankResult) => void;
};