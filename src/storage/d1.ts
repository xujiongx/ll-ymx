import type { JobInput, JobRecord, JobStatus, RankResult } from "../types";
import type { Storage } from "./types";

type JobRow = {
  id: string;
  status: JobStatus;
  asins: string;
  keywords: string;
  zip_code: string;
  max_pages: number;
  progress_current: number;
  progress_total: number;
  progress_message: string;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};

type ResultRow = {
  asin: string;
  keyword: string;
  rank_text: string;
  status: RankResult["status"];
  page: number | null;
  position: number | null;
  note: string | null;
  collected_at: string;
};

function mapResult(row: ResultRow): RankResult {
  return {
    asin: row.asin,
    keyword: row.keyword,
    rankText: row.rank_text,
    status: row.status,
    page: row.page,
    position: row.position,
    note: row.note,
    collectedAt: row.collected_at || "",
  };
}

function mapJob(row: JobRow, results: RankResult[] = []): JobRecord {
  return {
    id: row.id,
    status: row.status,
    asins: JSON.parse(row.asins) as string[],
    keywords: JSON.parse(row.keywords) as string[],
    zipCode: row.zip_code,
    maxPages: row.max_pages,
    progressCurrent: row.progress_current,
    progressTotal: row.progress_total,
    progressMessage: row.progress_message,
    error: row.error,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
    results,
  };
}

export class D1Storage implements Storage {
  constructor(private db: D1Database) {}

  async createJob(input: JobInput): Promise<JobRecord> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const total = input.asins.length * input.keywords.length;

    await this.db
      .prepare(
        `INSERT INTO jobs (
          id, status, asins, keywords, zip_code, max_pages,
          progress_current, progress_total, progress_message, created_at
        ) VALUES (?, 'queued', ?, ?, ?, ?, 0, ?, '排队中', ?)`,
      )
      .bind(
        id,
        JSON.stringify(input.asins),
        JSON.stringify(input.keywords),
        input.zipCode,
        input.maxPages,
        total,
        createdAt,
      )
      .run();

    return (await this.getJob(id))!;
  }

  async getJob(id: string): Promise<JobRecord | null> {
    const row = await this.db.prepare("SELECT * FROM jobs WHERE id = ?").bind(id).first<JobRow>();
    if (!row) return null;
    const { results } = await this.db
      .prepare(
        "SELECT asin, keyword, rank_text, status, page, position, note, collected_at FROM results WHERE job_id = ? ORDER BY id ASC",
      )
      .bind(id)
      .all<ResultRow>();
    return mapJob(row, (results || []).map(mapResult));
  }

  async listJobs(limit = 20): Promise<JobRecord[]> {
    const { results: rows } = await this.db
      .prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?")
      .bind(limit)
      .all<JobRow>();
    return (rows || []).map((row) => mapJob(row));
  }

  async updateJobProgress(
    id: string,
    patch: {
      status?: JobStatus;
      progressCurrent?: number;
      progressMessage?: string;
      error?: string | null;
      finishedAt?: string | null;
    },
  ) {
    const current = await this.db.prepare("SELECT * FROM jobs WHERE id = ?").bind(id).first<JobRow>();
    if (!current) return;

    await this.db
      .prepare(
        `UPDATE jobs SET
          status = ?,
          progress_current = ?,
          progress_message = ?,
          error = ?,
          finished_at = ?
        WHERE id = ?`,
      )
      .bind(
        patch.status ?? current.status,
        patch.progressCurrent ?? current.progress_current,
        patch.progressMessage ?? current.progress_message,
        patch.error === undefined ? current.error : patch.error,
        patch.finishedAt === undefined ? current.finished_at : patch.finishedAt,
        id,
      )
      .run();
  }

  async insertResult(jobId: string, result: RankResult) {
    await this.db
      .prepare(
        `INSERT INTO results (job_id, asin, keyword, rank_text, status, page, position, note, collected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        jobId,
        result.asin,
        result.keyword,
        result.rankText,
        result.status,
        result.page,
        result.position,
        result.note,
        result.collectedAt,
      )
      .run();
  }

  async getActiveJob(): Promise<JobRecord | null> {
    const row = await this.db
      .prepare(
        "SELECT * FROM jobs WHERE status IN ('queued', 'running') ORDER BY created_at ASC LIMIT 1",
      )
      .first<JobRow>();
    return row ? mapJob(row) : null;
  }
}