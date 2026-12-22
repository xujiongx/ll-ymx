import type { JobInput, JobRecord, JobStatus, RankResult } from "../types";

export interface Storage {
  createJob(input: JobInput): Promise<JobRecord>;
  getJob(id: string): Promise<JobRecord | null>;
  listJobs(limit?: number): Promise<JobRecord[]>;
  updateJobProgress(
    id: string,
    patch: {
      status?: JobStatus;
      progressCurrent?: number;
      progressMessage?: string;
      error?: string | null;
      finishedAt?: string | null;
    },
  ): Promise<void>;
  insertResult(jobId: string, result: RankResult): Promise<void>;
  getActiveJob(): Promise<JobRecord | null>;
  resetJobForRetry(id: string): Promise<JobRecord | null>;
  deleteJob(id: string): Promise<boolean>;
}