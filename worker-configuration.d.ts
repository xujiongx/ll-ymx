interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  CRAWL_QUEUE: Queue<{ jobId: string }>;
}