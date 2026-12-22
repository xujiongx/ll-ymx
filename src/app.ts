import type { Storage } from "./storage/types";
import type { JobInput } from "./types";

export type AppContext = {
  storage: Storage;
  scheduleJob(jobId: string): Promise<void>;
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
  await ctx.scheduleJob(job.id);
  return job;
}