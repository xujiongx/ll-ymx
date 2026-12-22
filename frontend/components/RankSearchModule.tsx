import {
  Alert,
  Button,
  Card,
  Grid,
  Group,
  NumberInput,
  Progress,
  ScrollArea,
  Stack,
  Table,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "../api";
import type { JobRecord } from "../types";
import { formatCollectedAt, friendlyError, rankClass } from "../utils";
import { DeleteJobModal } from "./DeleteJobModal";
import { JobListItem } from "./JobListItem";

const DEFAULT_FORM = {
  asins: "B0F1BSVS17",
  keywords: `dance mat
dance mat for kids ages 4-8
dance mat for kids
dance mats for girls 8-12
kids dance mat
dance mat for girls`,
  zipCode: "10010",
  maxPages: 3,
};

export function RankSearchModule() {
  const [form, setForm] = useState(DEFAULT_FORM);
  const [formError, setFormError] = useState("");
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [currentJob, setCurrentJob] = useState<JobRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteOpen, deleteHandlers] = useDisclosure(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshHistory = useCallback(async () => {
    const list = await api.listJobs();
    setJobs(list);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const loadJob = useCallback(async (id: string, refreshList = false) => {
    const job = await api.getJob(id);
    setCurrentJob(job);
    if (refreshList) await refreshHistory();
    return job;
  }, [refreshHistory]);

  const startPolling = useCallback(
    (id: string) => {
      stopPolling();
      const tick = async () => {
        try {
          const job = await loadJob(id);
          if (job.status === "queued" || job.status === "running") {
            pollRef.current = setTimeout(tick, 1500);
          } else {
            await refreshHistory();
          }
        } catch (err) {
          setFormError(err instanceof Error ? err.message : "加载失败");
        }
      };
      void tick();
    },
    [loadJob, refreshHistory, stopPolling],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refreshHistory();
        const list = await api.listJobs();
        const latest = list[0];
        if (!cancelled && latest) startPolling(latest.id);
      } catch (err) {
        if (!cancelled) {
          setFormError(err instanceof Error ? err.message : "加载失败");
        }
      }
    })();
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [refreshHistory, startPolling, stopPolling]);

  const busy = currentJob?.status === "queued" || currentJob?.status === "running";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    try {
      const job = await api.createJob({
        asins: form.asins,
        keywords: form.keywords,
        zipCode: form.zipCode,
        maxPages: Number(form.maxPages),
      });
      setCurrentJob(job);
      await refreshHistory();
      startPolling(job.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "提交失败");
    }
  }

  async function handleRetry(id: string) {
    setFormError("");
    try {
      const job = await api.retryJob(id);
      startPolling(job.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "重试失败");
    }
  }

  function requestDelete(id: string) {
    setDeleteId(id);
    deleteHandlers.open();
  }

  async function confirmDelete() {
    if (!deleteId) return;
    try {
      await api.deleteJob(deleteId);
      if (currentJob?.id === deleteId) {
        setCurrentJob(null);
      }
      await refreshHistory();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "删除失败");
    } finally {
      deleteHandlers.close();
      setDeleteId(null);
    }
  }

  function statusText(job: JobRecord | null): string {
    if (!job) return "";
    if (job.status === "queued") return "任务已排队，即将开始。";
    if (job.status === "running") {
      return `${job.progressMessage}（${job.progressCurrent}/${job.progressTotal}）`;
    }
    if (job.status === "done") return `检索完成，共 ${job.results.length} 条。`;
    return friendlyError(job.error || job.progressMessage);
  }

  const total = currentJob?.progressTotal || 1;
  const ratio = currentJob
    ? Math.min(100, Math.round((currentJob.progressCurrent / total) * 100))
    : 0;
  const meterValue =
    currentJob?.status === "done" ? 100 : currentJob?.status === "failed" ? ratio : ratio;

  const emptyPlaceholder =
    currentJob?.status === "running" || currentJob?.status === "queued" ? "…" : "—";

  return (
    <Stack gap="sm" className="rank-module" h="100%" style={{ flex: 1, minHeight: 0 }}>
      <Title order={1} size="h2">
        自然位检索
      </Title>

      <div className="rank-workspace">
          <Card
            padding="md"
            radius="sm"
            className="form-panel-card"
            component="section"
            styles={{ root: { overflow: "hidden", height: "100%", display: "flex", flexDirection: "column" } }}
          >
            <Title order={2} size="h4" c="white" mb="sm" style={{ flexShrink: 0 }}>
              新建任务
            </Title>
            <form onSubmit={handleSubmit}>
              <Stack gap="sm">
                <TextInput
                  label="产品 ASIN"
                  name="asins"
                  autoComplete="off"
                  placeholder="B0F1BSVS17"
                  value={form.asins}
                  onChange={(e) => setForm((f) => ({ ...f, asins: e.target.value }))}
                  required
                  classNames={{ label: "form-panel-label" }}
                  styles={{ input: { fontFamily: "IBM Plex Mono, monospace" } }}
                />
                <Textarea
                  label="关键词"
                  name="keywords"
                  rows={6}
                  placeholder="每行一个关键词"
                  value={form.keywords}
                  onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
                  required
                  classNames={{ label: "form-panel-label" }}
                />
                <Grid gutter="sm">
                  <Grid.Col span={6}>
                    <TextInput
                      label="邮编"
                      name="zipCode"
                      inputMode="numeric"
                      maxLength={5}
                      value={form.zipCode}
                      onChange={(e) => setForm((f) => ({ ...f, zipCode: e.target.value }))}
                      classNames={{ label: "form-panel-label" }}
                    />
                  </Grid.Col>
                  <Grid.Col span={6}>
                    <NumberInput
                      label="检索页数"
                      name="maxPages"
                      min={1}
                      max={3}
                      value={form.maxPages}
                      onChange={(v) =>
                        setForm((f) => ({ ...f, maxPages: typeof v === "number" ? v : 3 }))
                      }
                      classNames={{ label: "form-panel-label" }}
                    />
                  </Grid.Col>
                </Grid>
                <Button
                  type="submit"
                  variant="filled"
                  fullWidth
                  disabled={busy}
                  className="start-submit-btn"
                >
                  开始检索
                </Button>
                {formError ? (
                  <Alert color="red" variant="light" p="xs">
                    {formError}
                  </Alert>
                ) : null}
              </Stack>
            </form>

            <Stack gap="xs" mt="lg" className="history" style={{ flex: 1, minHeight: 0 }}>
              <Title order={3} size="sm" c="white">
                任务记录
              </Title>
              <ScrollArea
                className="job-scroll"
                type="auto"
                offsetScrollbars
                scrollbarSize={8}
                styles={{ root: { flex: 1, minHeight: 0 } }}
              >
                <Stack gap={6} p={4}>
                  {jobs.length === 0 ? (
                    <Text size="sm" className="job-empty-hint" py="md" px="xs">
                      暂无任务
                    </Text>
                  ) : (
                    jobs.map((job) => (
                      <JobListItem
                        key={job.id}
                        job={job}
                        selected={currentJob?.id === job.id}
                        onSelect={() => startPolling(job.id)}
                        onRetry={() => void handleRetry(job.id)}
                        onDelete={() => requestDelete(job.id)}
                      />
                    ))
                  )}
                </Stack>
              </ScrollArea>
            </Stack>
          </Card>

          <Card
            padding="md"
            radius="sm"
            shadow="sm"
            className="result-panel-card"
            component="section"
            styles={{ root: { overflow: "hidden", height: "100%", display: "flex", flexDirection: "column" } }}
          >
            <Group justify="space-between" align="flex-start" wrap="nowrap" mb="sm" style={{ flexShrink: 0 }}>
              <div>
                <Title order={2} size="h4">
                  检索结果
                </Title>
                <Text size="sm" className="result-status" mt={4}>
                  {statusText(currentJob)}
                </Text>
              </div>
              <Button
                className="export-btn"
                disabled={!currentJob || currentJob.results.length === 0}
                onClick={() => {
                  if (currentJob) window.location.href = `/api/jobs/${currentJob.id}/export`;
                }}
              >
                导出 Excel
              </Button>
            </Group>

            <Progress
              value={meterValue}
              color="amber"
              size="xs"
              mb="md"
              aria-hidden
              style={{ flexShrink: 0 }}
            />

            <ScrollArea
              className="table-scroll"
              type="auto"
              offsetScrollbars
              scrollbarSize={8}
              styles={{ root: { flex: 1, minHeight: 0 } }}
            >
              <Table highlightOnHover stickyHeader verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>产品ASIN</Table.Th>
                    <Table.Th>关键词</Table.Th>
                    <Table.Th>自然位表现</Table.Th>
                    <Table.Th>采集时间</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {!currentJob || currentJob.results.length === 0 ? (
                    <Table.Tr>
                      <Table.Td colSpan={4} c="dimmed" py="xl">
                        {emptyPlaceholder}
                      </Table.Td>
                    </Table.Tr>
                  ) : (
                    currentJob.results.map((row) => (
                      <Table.Tr key={`${row.asin}-${row.keyword}`}>
                        <Table.Td ff="IBM Plex Mono, monospace" size="xs">
                          {row.asin}
                        </Table.Td>
                        <Table.Td>{row.keyword}</Table.Td>
                        <Table.Td className={rankClass(row.status)} title={row.note || undefined}>
                          {row.rankText}
                        </Table.Td>
                        <Table.Td>{formatCollectedAt(row.collectedAt)}</Table.Td>
                      </Table.Tr>
                    ))
                  )}
                </Table.Tbody>
              </Table>
            </ScrollArea>
          </Card>
      </div>

      <DeleteJobModal
        opened={deleteOpen}
        onClose={deleteHandlers.close}
        onConfirm={() => void confirmDelete()}
      />
    </Stack>
  );
}