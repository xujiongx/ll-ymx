import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { getDataDir } from "../paths";
import type { JobInput, JobRecord, JobStatus, RankResult } from "../types";
import type { Storage } from "./types";

let storageSingleton: Storage | null = null;

function initSchema(db: Database) {
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      asins TEXT NOT NULL,
      keywords TEXT NOT NULL,
      zip_code TEXT NOT NULL,
      max_pages INTEGER NOT NULL,
      progress_current INTEGER NOT NULL DEFAULT 0,
      progress_total INTEGER NOT NULL DEFAULT 0,
      progress_message TEXT NOT NULL DEFAULT '',
      error TEXT,
      created_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id TEXT NOT NULL,
      asin TEXT NOT NULL,
      keyword TEXT NOT NULL,
      rank_text TEXT NOT NULL,
      status TEXT NOT NULL,
      page INTEGER,
      position INTEGER,
      note TEXT,
      collected_at TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (job_id) REFERENCES jobs(id)
    );
  `);

  const resultCols = db.query("PRAGMA table_info(results)").all() as { name: string }[];
  if (!resultCols.some((c) => c.name === "collected_at")) {
    db.exec("ALTER TABLE results ADD COLUMN collected_at TEXT NOT NULL DEFAULT ''");
  }
}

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

export function createSqliteStorage(): Storage {
  if (storageSingleton) return storageSingleton;

  const dataDir = getDataDir();
  mkdirSync(dataDir, { recursive: true });
  const db = new Database(join(dataDir, "rank.db"), { create: true });
  initSchema(db);

  storageSingleton = {
    async createJob(input: JobInput): Promise<JobRecord> {
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const total = input.asins.length * input.keywords.length;

      db.query(
        `INSERT INTO jobs (
          id, status, asins, keywords, zip_code, max_pages,
          progress_current, progress_total, progress_message, created_at
        ) VALUES (?, 'queued', ?, ?, ?, ?, 0, ?, '排队中', ?)`,
      ).run(
        id,
        JSON.stringify(input.asins),
        JSON.stringify(input.keywords),
        input.zipCode,
        input.maxPages,
        total,
        createdAt,
      );

      return (await storageSingleton!.getJob(id))!;
    },

    async getJob(id: string): Promise<JobRecord | null> {
      const row = db.query("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | null;
      if (!row) return null;
      const results = db
        .query(
          "SELECT asin, keyword, rank_text, status, page, position, note, collected_at FROM results WHERE job_id = ? ORDER BY id ASC",
        )
        .all(id) as ResultRow[];
      return mapJob(row, results.map(mapResult));
    },

    async listJobs(limit = 50): Promise<JobRecord[]> {
      const rows = db
        .query("SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?")
        .all(limit) as JobRow[];
      return rows.map((row) => mapJob(row));
    },

    async updateJobProgress(id, patch) {
      const current = db.query("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | null;
      if (!current) return;

      db.query(
        `UPDATE jobs SET
          status = ?,
          progress_current = ?,
          progress_message = ?,
          error = ?,
          finished_at = ?
        WHERE id = ?`,
      ).run(
        patch.status ?? current.status,
        patch.progressCurrent ?? current.progress_current,
        patch.progressMessage ?? current.progress_message,
        patch.error === undefined ? current.error : patch.error,
        patch.finishedAt === undefined ? current.finished_at : patch.finishedAt,
        id,
      );
    },

    async insertResult(jobId: string, result: RankResult) {
      db.query(
        `INSERT INTO results (job_id, asin, keyword, rank_text, status, page, position, note, collected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        jobId,
        result.asin,
        result.keyword,
        result.rankText,
        result.status,
        result.page,
        result.position,
        result.note,
        result.collectedAt,
      );
    },

    async getActiveJob(): Promise<JobRecord | null> {
      const row = db
        .query(
          "SELECT * FROM jobs WHERE status IN ('queued', 'running') ORDER BY created_at ASC LIMIT 1",
        )
        .get() as JobRow | null;
      return row ? mapJob(row) : null;
    },

    async resetJobForRetry(id: string): Promise<JobRecord | null> {
      const row = db.query("SELECT * FROM jobs WHERE id = ?").get(id) as JobRow | null;
      if (!row || row.status !== "failed") return null;

      db.query("DELETE FROM results WHERE job_id = ?").run(id);
      db.query(
        `UPDATE jobs SET
          status = 'queued',
          progress_current = 0,
          progress_message = '排队中',
          error = NULL,
          finished_at = NULL
        WHERE id = ?`,
      ).run(id);

      return storageSingleton!.getJob(id);
    },

    async deleteJob(id: string): Promise<boolean> {
      const row = db.query("SELECT status FROM jobs WHERE id = ?").get(id) as
        | { status: JobStatus }
        | null;
      if (!row || row.status === "queued" || row.status === "running") return false;

      db.query("DELETE FROM results WHERE job_id = ?").run(id);
      db.query("DELETE FROM jobs WHERE id = ?").run(id);
      return true;
    },
  };

  return storageSingleton;
}