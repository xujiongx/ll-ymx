export type JobStatus = "queued" | "running" | "done" | "failed";
export type ResultStatus = "found" | "missing" | "error";

export type JobInput = {
  asins: string[];
  keywords: string[];
  zipCode: string;
  maxPages: number;
};

export type RankResult = {
  asin: string;
  keyword: string;
  rankText: string;
  status: ResultStatus;
  page: number | null;
  position: number | null;
  note: string | null;
  collectedAt: string;
};

export type JobRecord = {
  id: string;
  status: JobStatus;
  asins: string[];
  keywords: string[];
  zipCode: string;
  maxPages: number;
  progressCurrent: number;
  progressTotal: number;
  progressMessage: string;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  results: RankResult[];
};

export type SearchCard = {
  asin: string;
  sponsored: boolean;
};
