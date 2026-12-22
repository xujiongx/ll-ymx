import type { Storage } from "./storage/types";
import type { JobInput } from "./types";

export type AppContext = {
  storage: Storage;
  scheduleJob(jobId: string): void;
};

export async function resumeInterruptedJobs(ctx: AppContext) {
  const active = await ctx.storage.getActiveJob();
  if (active?.status === "running") {
    await ctx.storage.updateJobProgress(active.id, {
      status: "failed",
      error: "服务重启，任务中断",
      progressMessage: "服务重启，任务中断",
      finishedAt: new Date().toISOString(),
    });
  }
}

export async function enqueueJob(ctx: AppContext, input: JobInput) {
  const active = await ctx.storage.getActiveJob();
  if (active) {
    throw new Error("已有任务在排队或执行中，请稍后再试。");
  }
  const job = await ctx.storage.createJob(input);
  ctx.scheduleJob(job.id);
  return job;
}

export async function retryJob(ctx: AppContext, jobId: string) {
  const active = await ctx.storage.getActiveJob();
  if (active) {
    throw new Error("已有任务在排队或执行中，请稍后再试。");
  }
  const job = await ctx.storage.resetJobForRetry(jobId);
  if (!job) {
    throw new Error("只能重试失败的任务。");
  }
  ctx.scheduleJob(job.id);
  return job;
}

export async function removeJob(ctx: AppContext, jobId: string) {
  const job = await ctx.storage.getJob(jobId);
  if (!job) throw new Error("任务不存在");
  if (job.status === "queued" || job.status === "running") {
    throw new Error("进行中的任务不能删除。");
  }
  const ok = await ctx.storage.deleteJob(jobId);
  if (!ok) throw new Error("删除失败");
}