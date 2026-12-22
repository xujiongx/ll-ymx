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

CREATE INDEX IF NOT EXISTS idx_results_job_id ON results(job_id);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at);