import { enqueueJob, removeJob, retryJob } from "./app";
import type { AppContext } from "./app";
import { buildJobWorkbook } from "./excel";
import { parseAsinList, parseKeywordList } from "./rank";

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function badRequest(message: string) {
  return json({ error: message }, 400);
}

export async function handleApiRequest(req: Request, ctx: AppContext): Promise<Response> {
  const url = new URL(req.url);

  if (url.pathname === "/api/jobs" && req.method === "GET") {
    return json({ jobs: await ctx.storage.listJobs() });
  }

  if (url.pathname === "/api/jobs" && req.method === "POST") {
    const body = (await req.json().catch(() => null)) as
      | {
          asins?: string;
          keywords?: string;
          zipCode?: string;
          maxPages?: number;
        }
      | null;

    if (!body) return badRequest("请求体无效");

    const asins = parseAsinList(body.asins || "");
    const keywords = parseKeywordList(body.keywords || "");
    const zipCode = (body.zipCode || "10010").trim();
    const maxPages = Number(body.maxPages || 3);

    if (asins.length === 0) return badRequest("请填写至少一个产品 ASIN");
    if (keywords.length === 0) return badRequest("请填写至少一个关键词");
    if (!/^\d{5}$/.test(zipCode)) return badRequest("邮编需为 5 位数字");
    if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 3) {
      return badRequest("检索页数需在 1 到 3 之间");
    }
    if (asins.some((asin) => !/^[A-Z0-9]{10}$/.test(asin))) {
      return badRequest("ASIN 格式不正确，应为 10 位字母或数字");
    }

    try {
      const job = await enqueueJob(ctx, { asins, keywords, zipCode, maxPages });
      return json({ job }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "无法创建任务";
      return badRequest(message);
    }
  }

  const jobMatch = url.pathname.match(/^\/api\/jobs\/([^/]+)$/);
  if (jobMatch && req.method === "GET") {
    const job = await ctx.storage.getJob(jobMatch[1]);
    if (!job) return json({ error: "任务不存在" }, 404);
    return json({ job });
  }

  const retryMatch = url.pathname.match(/^\/api\/jobs\/([^/]+)\/retry$/);
  if (retryMatch && req.method === "POST") {
    try {
      const job = await retryJob(ctx, retryMatch[1]);
      return json({ job }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "无法重试";
      return badRequest(message);
    }
  }

  if (jobMatch && req.method === "DELETE") {
    try {
      await removeJob(ctx, jobMatch[1]);
      return json({ ok: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "无法删除";
      return badRequest(message);
    }
  }

  const exportMatch = url.pathname.match(/^\/api\/jobs\/([^/]+)\/export$/);
  if (exportMatch && req.method === "GET") {
    const job = await ctx.storage.getJob(exportMatch[1]);
    if (!job) return json({ error: "任务不存在" }, 404);
    if (job.results.length === 0) return badRequest("还没有可导出的结果");

    const buffer = await buildJobWorkbook(job);
      const filename = `AmazonBox-${job.asins[0]}-${job.createdAt.slice(0, 10)}.xlsx`;
    return new Response(buffer, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  }

  return new Response("Not found", { status: 404 });
}