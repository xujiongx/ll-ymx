import { D1Storage } from "./storage/d1";
import type { AppContext } from "./app";
import { runJob } from "./jobs";
import { handleApiRequest } from "./routes";

function workerContext(env: Env): AppContext {
  const storage = new D1Storage(env.DB);
  return {
    storage,
    scheduleJob: async (jobId: string) => {
      await env.CRAWL_QUEUE.send({ jobId });
    },
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(request, workerContext(env));
    }
    return env.ASSETS.fetch(request);
  },

  async queue(batch: MessageBatch<{ jobId: string }>, env: Env): Promise<void> {
    const ctx = workerContext(env);
    for (const message of batch.messages) {
      await runJob(ctx, message.body.jobId);
      message.ack();
    }
  },
};