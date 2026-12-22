import ExcelJS from "exceljs";
import type { JobRecord } from "./types";

function formatCollectedAt(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  return new Date(ms).toLocaleString("zh-CN", {
    hour12: false,
    timeZone: "Asia/Shanghai",
  });
}

export async function buildJobWorkbook(job: JobRecord): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AmazonBox";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("自然位表现");
  sheet.columns = [
    { header: "产品ASIN", key: "asin", width: 18 },
    { header: "关键词", key: "keyword", width: 36 },
    { header: "自然位表现", key: "rankText", width: 18 },
    { header: "采集时间", key: "collectedAt", width: 22 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: "middle" };

  for (const result of job.results) {
    sheet.addRow({
      asin: result.asin,
      keyword: result.keyword,
      rankText: result.rankText,
      collectedAt: formatCollectedAt(result.collectedAt),
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
