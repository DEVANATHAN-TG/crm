import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { AuthContext } from "@/server/auth/withAuth";
import {
  getReportExportData,
  ReportFilters,
  ReportType,
} from "@/server/services/report.service";
import { writeAuditLog } from "@/server/utils/audit";

export type ExportFormat = "csv" | "xlsx" | "pdf";

function escapeFormulaCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = escapeFormulaCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildCsvBuffer(
  columns: { header: string; key: string }[],
  rows: Record<string, unknown>[]
): Buffer {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(",")
  );
  return Buffer.from([headerLine, ...dataLines].join("\r\n"), "utf8");
}

async function buildXlsxBuffer(
  reportType: string,
  columns: { header: string; key: string }[],
  rows: Record<string, unknown>[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(reportType);

  sheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: 22,
  }));

  for (const row of rows) {
    const sanitizedRow: Record<string, unknown> = {};
    for (const col of columns) {
      const val = row[col.key];
      sanitizedRow[col.key] =
        typeof val === "number" ? val : escapeFormulaCell(val);
    }
    sheet.addRow(sanitizedRow);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function buildPdfBuffer(
  reportType: string,
  columns: { header: string; key: string }[],
  rows: Record<string, unknown>[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4", layout: "landscape" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err: Error) => reject(err));

    doc.fontSize(16).text(`CRM Report: ${reportType}`, { align: "left" });
    doc.moveDown(0.5);
    doc.fontSize(9).text(`Generated: ${new Date().toISOString()} | Rows: ${rows.length}`);
    doc.moveDown(1);

    const headerText = columns.map((c) => c.header).join(" | ");
    doc.fontSize(8).text(headerText);
    doc.moveDown(0.3);

    for (const row of rows) {
      const line = columns
        .map((c) => escapeFormulaCell(row[c.key]))
        .join(" | ");
      doc.fontSize(8).text(line);
    }

    doc.end();
  });
}

export async function exportReport(
  ctx: AuthContext,
  type: ReportType,
  format: ExportFormat,
  filters: ReportFilters
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const { columns, rows } = await getReportExportData(ctx, type, filters);

  let buffer: Buffer;
  let contentType: string;

  if (format === "csv") {
    buffer = buildCsvBuffer(columns, rows);
    contentType = "text/csv; charset=utf-8";
  } else if (format === "xlsx") {
    buffer = await buildXlsxBuffer(type, columns, rows);
    contentType =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  } else {
    buffer = await buildPdfBuffer(type, columns, rows);
    contentType = "application/pdf";
  }

  await writeAuditLog({
    ctx,
    action: "REPORT_EXPORTED",
    targetCollection: "reports",
    newValue: {
      reportType: type,
      format,
      filters,
      rowCount: rows.length,
    },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    contentType,
    filename: `crm-${type}-${dateStamp}.${format}`,
  };
}
