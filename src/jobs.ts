import { crawlRanks } from "./crawler";
import {
  createJob,
  getActiveJob,
  getJob,
  insertResult,
  updateJobProgress,
} from "./db";
import type { JobInput, JobRecord } from "./types";

let pumping = false;

export function enqueueJob(input: JobInput): JobRecord {
  const job = createJob(input);
  void pumpQueue();
  return job;
}

async function pumpQueue() {
  if (pumping) return;
  pumping = true;

  try {
    while (true) {
      const next = getActiveJob();
      if (!next) break;
      if (next.status === "running") break;
      await runJob(next.id);
    }
  } finally {
    pumping = false;
  }
}

async function runJob(jobId: string) {
  const job = getJob(jobId);
  if (!job) return;

  updateJobProgress(jobId, {
    status: "running",
    progressMessage: "任务开始",
  });

  try {
    await crawlRanks({
      asins: job.asins,
      keywords: job.keywords,
      zipCode: job.zipCode,
      maxPages: job.maxPages,
      onProgress: (progress) => {
        updateJobProgress(jobId, {
          progressCurrent: progress.current,
          progressMessage: progress.message,
        });
      },
      onResult: (result) => {
        insertResult(jobId, result);
      },
    });

    updateJobProgress(jobId, {
      status: "done",
      progressCurrent: job.progressTotal,
      progressMessage: "检索完成",
      finishedAt: new Date().toISOString(),
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "任务失败";
    const message = raw.split("\n")[0] || "任务失败";
    updateJobProgress(jobId, {
      status: "failed",
      progressMessage: message,
      error: message,
      finishedAt: new Date().toISOString(),
    });
  }
}

export function resumeQueue() {
  const active = getActiveJob();
  if (active?.status === "running") {
    updateJobProgress(active.id, {
      status: "failed",
      error: "服务重启，任务中断",
      progressMessage: "服务重启，任务中断",
      finishedAt: new Date().toISOString(),
    });
  }
  void pumpQueue();
}
