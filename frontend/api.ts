import type { JobRecord } from "./types";

export async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data as T;
}

export async function listJobs(): Promise<JobRecord[]> {
  const data = await fetchJson<{ jobs: JobRecord[] }>("/api/jobs");
  return data.jobs ?? [];
}

export async function getJob(id: string): Promise<JobRecord> {
  const data = await fetchJson<{ job: JobRecord }>(`/api/jobs/${id}`);
  return data.job;
}

export async function createJob(body: {
  asins: string;
  keywords: string;
  zipCode: string;
  maxPages: number;
}): Promise<JobRecord> {
  const data = await fetchJson<{ job: JobRecord }>("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return data.job;
}

export async function retryJob(id: string): Promise<JobRecord> {
  const data = await fetchJson<{ job: JobRecord }>(`/api/jobs/${id}/retry`, {
    method: "POST",
  });
  return data.job;
}

export async function deleteJob(id: string): Promise<void> {
  await fetchJson(`/api/jobs/${id}`, { method: "DELETE" });
}