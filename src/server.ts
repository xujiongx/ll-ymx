import { join } from "node:path";
import { resumeInterruptedJobs, type AppContext } from "./app";
import { pumpQueue, runJob } from "./jobs";
import { handleApiRequest } from "./routes";
import { sqliteStorage } from "./storage/sqlite";

const webDir = join(import.meta.dir, "..", "web");
const port = Number(process.env.PORT || 3780);

const appCtx: AppContext = {
  storage: sqliteStorage,
  scheduleJob: async (jobId) => {
    await runJob(appCtx, jobId);
    void pumpQueue(appCtx);
  },
};

void resumeInterruptedJobs(appCtx).then(() => pumpQueue(appCtx));

async function serveStatic(pathname: string) {
  const relative = pathname === "/" ? "/index.html" : pathname;
  const file = Bun.file(join(webDir, relative));
  if (await file.exists()) {
    return new Response(file);
  }
  return new Response("Not found", { status: 404 });
}

Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(req, appCtx);
    }
    if (req.method === "GET") {
      return serveStatic(url.pathname);
    }
    return new Response("Method not allowed", { status: 405 });
  },
});

console.log(`自然位台账已启动: http://localhost:${port}`);