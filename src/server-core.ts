import { join } from "node:path";
import { resumeInterruptedJobs, type AppContext } from "./app";
import { ensureProxyEnv } from "./env";
import { pumpQueue } from "./jobs";
import { getWebDir } from "./paths";
import { handleApiRequest } from "./routes";
import { createSqliteStorage } from "./storage/sqlite";

export type ServerHandle = {
  port: number;
  url: string;
  stop: () => void;
};

export async function startServer(options?: {
  port?: number;
  webDir?: string;
}): Promise<ServerHandle> {
  await ensureProxyEnv();
  const webDir = options?.webDir ?? getWebDir();
  const fixedPort = options?.port ?? (process.env.PORT ? Number(process.env.PORT) : undefined);
  let port = fixedPort ?? 3780;
  const storage = createSqliteStorage();

  const appCtx: AppContext = {
    storage,
    scheduleJob: () => {
      void pumpQueue(appCtx);
    },
  };

  await resumeInterruptedJobs(appCtx);
  void pumpQueue(appCtx);

  async function serveStatic(pathname: string) {
    const relative = pathname === "/" ? "/index.html" : pathname;
    const file = Bun.file(join(webDir, relative));
    if (await file.exists()) {
      const headers =
        relative === "/index.html"
          ? { "Cache-Control": "no-cache" }
          : undefined;
      return new Response(file, { headers });
    }
    return new Response("Not found", { status: 404 });
  }

  const fetchHandler = async (req: Request) => {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApiRequest(req, appCtx);
    }
    if (req.method === "GET") {
      return serveStatic(url.pathname);
    }
    return new Response("Method not allowed", { status: 405 });
  };

  let server: ReturnType<typeof Bun.serve> | undefined;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      server = Bun.serve({
        port,
        hostname: "127.0.0.1",
        fetch: fetchHandler,
      });
      break;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EADDRINUSE" && fixedPort === undefined) {
        port += 1;
        continue;
      }
      throw error;
    }
  }
  if (!server) {
    throw new Error("无法绑定本地端口，请关闭占用 3780 附近的进程或设置 PORT。");
  }

  const url = `http://127.0.0.1:${server.port}`;
  return {
    port: server.port!,
    url,
    stop: () => server.stop(),
  };
}