const form = document.querySelector("#job-form");
const startBtn = document.querySelector("#start-btn");
const exportBtn = document.querySelector("#export-btn");
const formError = document.querySelector("#form-error");
const statusLine = document.querySelector("#status-line");
const resultBody = document.querySelector("#result-body");
const jobList = document.querySelector("#job-list");
const meterBar = document.querySelector("#meter-bar");

let currentJobId = null;
let pollTimer = null;

function setError(message) {
  formError.hidden = !message;
  formError.textContent = message || "";
}

function rankClass(status) {
  if (status === "found") return "rank-found";
  if (status === "error") return "rank-error";
  return "rank-missing";
}

function renderResults(job) {
  if (!job || job.results.length === 0) {
    resultBody.innerHTML = `<tr class="empty"><td colspan="4">${
      job?.status === "running" || job?.status === "queued"
        ? "正在检索，结果出来后会逐条出现。"
        : "结果会显示在这里，完成后可导出 Excel。"
    }</td></tr>`;
    return;
  }

  resultBody.innerHTML = job.results
    .map(
      (row) => `
        <tr>
          <td class="asin">${row.asin}</td>
          <td>${escapeHtml(row.keyword)}</td>
          <td class="${rankClass(row.status)}" title="${escapeHtml(row.note || "")}">${escapeHtml(row.rankText)}</td>
          <td class="collected-at">${escapeHtml(formatCollectedAt(row.collectedAt))}</td>
        </tr>
      `,
    )
    .join("");
}

function formatCollectedAt(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  return new Date(ms).toLocaleString("zh-CN", {
    hour12: false,
    timeZone: "Asia/Shanghai",
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderStatus(job) {
  if (!job) {
    statusLine.textContent = "还没有任务。填好左侧信息后开始检索。";
    meterBar.style.width = "0%";
    exportBtn.disabled = true;
    startBtn.disabled = false;
    return;
  }

  const total = job.progressTotal || 1;
  const ratio = Math.min(100, Math.round((job.progressCurrent / total) * 100));
  meterBar.style.width = `${job.status === "done" ? 100 : ratio}%`;

  if (job.status === "queued") {
    statusLine.textContent = "任务已排队，即将开始。";
  } else if (job.status === "running") {
    statusLine.textContent = `${job.progressMessage}（${job.progressCurrent}/${job.progressTotal}）`;
  } else if (job.status === "done") {
    statusLine.textContent = `检索完成，共 ${job.results.length} 条。`;
  } else {
    statusLine.textContent = friendlyError(job.error || job.progressMessage);
  }

  exportBtn.disabled = job.results.length === 0;
  startBtn.disabled = job.status === "queued" || job.status === "running";
}

function renderHistory(jobs) {
  if (!jobs.length) {
    jobList.innerHTML = "<li>暂无历史任务</li>";
    return;
  }

  jobList.innerHTML = jobs
    .map((job) => {
      const time = new Date(job.createdAt).toLocaleString("zh-CN", { hour12: false });
      return `
        <li>
          <button type="button" data-id="${job.id}" ${job.id === currentJobId ? 'aria-current="true"' : ""}>
            ${job.asins.join(", ")}
            <small>${time} · ${statusLabel(job.status)}</small>
          </button>
        </li>
      `;
    })
    .join("");
}

function statusLabel(status) {
  return { queued: "排队中", running: "检索中", done: "已完成", failed: "失败" }[status] || status;
}

function friendlyError(message) {
  if (!message) return "任务失败。";
  if (/GLUXZipUpdateInput|Timeout/i.test(message)) {
    return "设置配送邮编失败，请稍后重试。";
  }
  return message.split("\n")[0];
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

async function refreshHistory() {
  const data = await fetchJson("/api/jobs");
  renderHistory(data.jobs || []);
}

async function loadJob(id) {
  const data = await fetchJson(`/api/jobs/${id}`);
  currentJobId = id;
  renderStatus(data.job);
  renderResults(data.job);
  await refreshHistory();
  return data.job;
}

function stopPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

function startPolling(id) {
  stopPolling();
  const tick = async () => {
    try {
      const job = await loadJob(id);
      if (job.status === "queued" || job.status === "running") {
        pollTimer = setTimeout(tick, 1200);
      }
    } catch (error) {
      statusLine.textContent = error.message;
      startBtn.disabled = false;
    }
  };
  tick();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setError("");
  startBtn.disabled = true;

  try {
    const data = await fetchJson("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        asins: document.querySelector("#asins").value,
        keywords: document.querySelector("#keywords").value,
        zipCode: document.querySelector("#zip").value,
        maxPages: Number(document.querySelector("#pages").value),
      }),
    });
    startPolling(data.job.id);
  } catch (error) {
    setError(error.message);
    startBtn.disabled = false;
  }
});

jobList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  startPolling(button.dataset.id);
});

exportBtn.addEventListener("click", () => {
  if (!currentJobId) return;
  window.location.href = `/api/jobs/${currentJobId}/export`;
});

refreshHistory()
  .then(async () => {
    const data = await fetchJson("/api/jobs");
    const latest = data.jobs?.[0];
    if (latest) startPolling(latest.id);
  })
  .catch((error) => {
    statusLine.textContent = error.message;
  });
