import type { JobStatus } from "./types";

export function statusLabel(status: JobStatus): string {
  return (
    { queued: "排队中", running: "检索中", done: "已完成", failed: "失败" }[status] ||
    status
  );
}

export function formatCollectedAt(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  return new Date(ms).toLocaleString("zh-CN", {
    hour12: false,
    timeZone: "Asia/Shanghai",
  });
}

export function friendlyError(message: string | null | undefined): string {
  if (!message) return "任务失败。";
  if (/GLUXZipUpdateInput|Timeout/i.test(message)) {
    return "设置配送邮编失败，请稍后重试。";
  }
  return message.split("\n")[0];
}

export function rankClass(status: string): string {
  if (status === "found") return "rank-found";
  if (status === "error") return "rank-error";
  return "rank-missing";
}