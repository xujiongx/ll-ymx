import type { AppContext } from "./app";
import { crawlRanks } from "./crawler";

let pumping = false;

export async function runJob(ctx: AppContext, jobId: string) {
  const job = await ctx.storage.getJob(jobId);
  if (!job) return;

  await ctx.storage.updateJobProgress(jobId, {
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
        void ctx.storage.updateJobProgress(jobId, {
          progressCurrent: progress.current,
          progressMessage: progress.message,
        });
      },
      onResult: (result) => {
        void ctx.storage.insertResult(jobId, result);
      },
    });

    await ctx.storage.updateJobProgress(jobId, {
      status: "done",
      progressCurrent: job.progressTotal,
      progressMessage: "检索完成",
      finishedAt: new Date().toISOString(),
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "任务失败";
    const message = raw.split("\n")[0] || "任务失败";
    await ctx.storage.updateJobProgress(jobId, {
      status: "failed",
      progressMessage: message,
      error: message,
      finishedAt: new Date().toISOString(),
    });
  }
}

export async function pumpQueue(ctx: AppContext) {
  if (pumping) return;
  pumping = true;

  try {
    while (true) {
      const next = await ctx.storage.getActiveJob();
      if (!next) break;
      if (next.status === "running") break;
      await runJob(ctx, next.id);
    }
  } finally {
    pumping = false;
  }
}

export async function scheduleJobLocal(ctx: AppContext, jobId: string) {
  await runJob(ctx, jobId);
  void pumpQueue(ctx);
}