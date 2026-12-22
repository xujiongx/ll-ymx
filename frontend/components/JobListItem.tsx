import { ActionIcon, Group, Text, UnstyledButton } from "@mantine/core";
import { RotateCcw, Trash2 } from "lucide-react";
import type { JobRecord, JobStatus } from "../types";
import { statusLabel } from "../utils";

type Props = {
  job: JobRecord;
  selected: boolean;
  onSelect: () => void;
  onRetry: () => void;
  onDelete: () => void;
};

function statusClass(status: JobStatus): string {
  if (status === "done") return "job-status--done";
  if (status === "failed") return "job-status--failed";
  if (status === "running" || status === "queued") return "job-status--running";
  return "";
}

export function JobListItem({ job, selected, onSelect, onRetry, onDelete }: Props) {
  const time = new Date(job.createdAt).toLocaleString("zh-CN", { hour12: false });
  const canDelete = job.status !== "queued" && job.status !== "running";
  const canRetry = job.status === "failed";

  return (
    <Group className="job-item" wrap="nowrap" gap={4} align="center">
      <UnstyledButton
        className="job-open"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        style={{ flex: 1, minWidth: 0 }}
      >
        <Text className="job-title" size="xs" ff="IBM Plex Mono, monospace" truncate>
          {job.asins.join(", ")}
        </Text>
        <Text size="xs" mt={2} className="job-meta">
          <span>{time}</span>
          <span> · </span>
          <span className={statusClass(job.status)}>{statusLabel(job.status)}</span>
        </Text>
      </UnstyledButton>
      <Group gap={2} wrap="nowrap" className="job-actions">
        {canDelete ? (
          <ActionIcon
            className="job-delete-btn"
            variant="subtle"
            color="red"
            size="sm"
            title="删除"
            aria-label="删除"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <Trash2 size={15} strokeWidth={2} />
          </ActionIcon>
        ) : null}
        {canRetry ? (
          <ActionIcon
            variant="subtle"
            color="amber"
            size="sm"
            title="重试"
            aria-label="重试"
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
          >
            <RotateCcw size={15} strokeWidth={2} />
          </ActionIcon>
        ) : null}
      </Group>
    </Group>
  );
}