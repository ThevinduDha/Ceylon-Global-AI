import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import type { Report } from "./contract";
import { lotusMarkPaths } from "@/components/shared/lotus-mark";
import { loadReportMessages, reportDate, reportLabels } from "./localization";
import { pdfFailure, pdfRuntime } from "./pdf-runtime";

const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const logo = '<svg viewBox="0 0 48 48" width="52" height="52" xmlns="http://www.w3.org/2000/svg" fill="#D4AF37">' +
  lotusMarkPaths.map(path => `<path d="${path}"/>`).join("") + "</svg>";

async function font(family: string, path: string) {
  const bytes = await readFile(join(process.cwd(), "node_modules", path), { signal: AbortSignal.timeout(5000) });
  return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${bytes.toString("base64")}) format('woff2');font-weight:100 900;}`;
}

export async function generatePdf(report: Report, context?: { business: string; product: string; image?: Uint8Array }) {
  const runtime = pdfRuntime();
  const now = new Date();
  const reference = "CGA-" + randomUUID().toUpperCase();
  const shortReference = reference.slice(0, 17);
  const messages = await loadReportMessages(report.locale);
  const t = reportLabels(report.locale, messages);
  const badge = report.kind === "order-confirmation" ? messages.Marketplace.confirmation : t(report.kind === "pricing" ? "pricingBadge" : report.kind === "readiness" ? "readinessBadge" : "qualityBadge");
  const generatedAt = reportDate(now.toISOString(), messages);
  const fonts = await Promise.all([
    font("Geist", "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"),
    font("Sinhala", "@fontsource-variable/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-wght-normal.woff2"),
    font("Tamil", "@fontsource-variable/noto-sans-tamil/files/noto-sans-tamil-tamil-wght-normal.woff2"),
  ]).catch(error => { pdfFailure("fonts", report.kind, report.locale, runtime); throw error; });
  const html = `<!doctype html><html lang="${report.locale}"><head><meta charset="utf-8"><style>
    ${fonts.join("")}
    @page{size:A4;margin:14mm 14mm 15mm;
      @top-left{content:"Ceylon Global AI · Lotus Bloom";font:9px Geist,Sinhala,Tamil,sans-serif;color:#475569}
      @bottom-left{content:${JSON.stringify(shortReference + " · " + t("recipientFooter"))};font:9px Geist,Sinhala,Tamil,sans-serif;color:#475569}
      @bottom-right{content:counter(page) " / " counter(pages);font:9px Geist,Sinhala,Tamil,sans-serif;color:#475569}
    }
    *{box-sizing:border-box}body{margin:0;color:#192438;font:12px/1.45 Geist,Sinhala,Tamil,sans-serif;overflow-wrap:anywhere}
    header{background:#080F1E;color:white;border-bottom:4px solid #D4AF37;padding:14px 18px;display:flex;gap:13px;align-items:center;break-inside:avoid}
    header svg{flex-shrink:0}header strong{font-size:20px}header p{margin:0;color:#E4CF87;font-size:11px}
    .badge{margin-left:auto;max-width:31%;border:1px solid #D4AF37;color:#F4E2A6;background:#0B1426;border-radius:5px;padding:6px 9px;font-size:10px;font-weight:600;text-align:center}
    h1{font-size:24px;line-height:1.28;color:#080F1E;margin:13px 0 4px;break-after:avoid}h2{font-size:15px;line-height:1.35;color:#0B1426;border-bottom:2px solid #D4AF37;padding-bottom:4px;margin:15px 0 7px;break-after:avoid}
    p{margin:4px 0}.meta{font-size:10px;color:#475569}.identity{display:flex;flex-wrap:wrap;gap:5px 20px;align-items:baseline}
    .product{display:flex;align-items:center;gap:12px;margin:8px 0;break-inside:avoid}.product-info{flex:1;min-width:0}
    .photo{max-width:145px;max-height:103px;object-fit:contain;border:1px solid #D6DEE9;border-radius:5px}
    .fictional{display:inline-block;margin:6px 0;padding:4px 8px;border:1px solid #CBAA60;border-radius:4px;background:#FFF9E9;color:#72500F;font-size:10px;font-weight:600;break-inside:avoid}
    .metrics{display:grid;grid-template-columns:repeat(${report.metrics.length === 3 ? 3 : 2},minmax(0,1fr));gap:7px;margin:11px 0;break-inside:avoid}
    .metric{min-width:0;padding:9px;border:1px solid #D6DEE9;border-left:3px solid #3B82F6;border-radius:5px;background:#F6F8FB;break-inside:avoid;font-size:11px}
    .metric strong{display:block;margin-top:3px;font-size:16px;line-height:1.3;color:#0B1426}.metric strong .status{font-size:14px}
    .status{display:inline-block;max-width:100%;padding:2px 5px;border-radius:3px;font-weight:600}
    .status-success{background:#E6F5EB;color:#14532D}.status-warning{background:#FFF2D3;color:#7A4A06}
    .status-critical{background:#FBE7E7;color:#8D2424}.status-neutral{background:#EFF2F6;color:#475569}.status-info{background:#E5EEFA;color:#1E4A86}
    table{border-collapse:collapse;width:100%;table-layout:fixed;margin-bottom:8px;font-size:11.5px;line-height:1.42}
    thead{display:table-header-group;break-inside:avoid;break-after:avoid}th{background:#0B1426;color:white;text-align:left;font-weight:600}
    td,th{border:1px solid #D6DEE9;padding:5px 6px;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}tbody tr:nth-child(even){background:#F6F8FB}
    body[data-kind="readiness"] td,body[data-kind="readiness"] th{padding-block:3.5px}
    body[data-kind="readiness"] h2{margin-top:11px;margin-bottom:6px}
    body[data-kind="readiness"] table{margin-bottom:6px}
    body[data-kind="readiness"] .metrics{margin-block:8px}
    body[data-kind="readiness"] .product{margin-block:6px}
    body[data-kind="readiness"] section:last-of-type{break-after:avoid}
    .short-section{break-inside:avoid}
    .barrow{display:grid;grid-template-columns:42% 1fr 45px;align-items:center;gap:8px;margin:4px 0;break-inside:avoid;font-size:11px}
    .track{height:8px;background:#E2E8F0;border-radius:4px;overflow:hidden}.bar{height:100%;background:#10B981}
    .action-number{display:inline-block;color:#1E4A86;font-weight:700;margin-right:4px}.actions{padding-left:20px;margin:6px 0}.actions li{margin:5px 0;break-inside:avoid}
    .note{margin:4px 0;break-inside:avoid}footer{border-top:1px solid #D4AF37;margin-top:11px;padding-top:6px;color:#475569;font-size:10.5px;break-inside:avoid}
    body[data-kind="readiness"] footer{margin-top:6px;padding-top:4px}body[data-kind="readiness"] .note{margin-block:2px}
  </style></head><body data-kind="${report.kind}"><header>${logo}<div><strong>Ceylon Global AI</strong><p>Lotus Bloom · Sri Lankan Crafts to Global Markets</p></div><span class="badge">${escape(badge)}</span></header>
  <h1>${escape(report.title)}</h1><p>${escape(report.subtitle)}</p>
  <div class="identity meta"><span><strong>${escape(t("reportReference"))}</strong> ${shortReference}</span><span><strong>${escape(t("generatedAt"))}</strong> ${escape(generatedAt)}</span></div>
  <p class="meta">${escape(t("fullReference"))} ${reference}</p>
  ${report.fictionalEvidence ? `<p class="fictional">${escape(t("fictionalEvidence"))}</p>` : ""}
  ${context || report.productId ? `<div class="product"><div class="product-info">
    ${context ? `<p><strong>${escape(context.business)}</strong><br>${escape(context.product)}</p>` : ""}
    ${report.productId ? `<p class="meta">${escape(report.productId)}</p>` : ""}
    </div>${context?.image ? `<img class="photo" src="data:image/webp;base64,${Buffer.from(context.image).toString("base64")}">` : ""}</div>` : ""}
  ${report.metrics.length ? `<div class="metrics">${report.metrics.map(({ label, value, tone }) => `<div class="metric">${escape(label)}<strong>${tone ? `<span class="status status-${tone}">${escape(value)}</span>` : escape(value)}</strong></div>`).join("")}</div>` : ""}
  ${report.sections.map(section => `<section${section.rows.length <= 5 && !section.bars?.length && section.rows.flat().join("").length < 1500 ? ' class="short-section"' : ""}><h2>${escape(section.title)}</h2>${section.bars?.map(bar => `<div class="barrow"><span>${escape(bar.label)}</span><div class="track"><div class="bar" style="width:${bar.value}%"></div></div><span>${new Intl.NumberFormat(report.locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bar.value / 100)}</span></div>`).join("") ?? ""}
  <table>${section.widths ? `<colgroup>${section.widths.map(width => `<col style="width:${width}%">`).join("")}</colgroup>` : ""}<thead><tr>${section.headers.map(cell => `<th>${escape(cell)}</th>`).join("")}</tr></thead><tbody>${section.rows.map((row, rowIndex) => `<tr>${row.map((cell, column) => {
    const tone = column === section.statusColumn ? section.statusTones?.[rowIndex] : null;
    const number = column === 0 && rowIndex < (section.numberedRows ?? 0) ? `<span class="action-number">${rowIndex + 1}.</span>` : "";
    return `<td>${number}${tone ? `<span class="status status-${tone}">${escape(cell)}</span>` : escape(cell)}</td>`;
  }).join("")}</tr>`).join("")}</tbody></table></section>`).join("")}
  ${report.actions?.length ? `<h2>${escape(t("recommendations"))}</h2><ol class="actions">${report.actions.map(action => `<li>${escape(action)}</li>`).join("")}</ol>` : ""}
  <footer>${report.notes.map(note => `<p class="note">${escape(note)}</p>`).join("")}</footer></body></html>`;
  let browser;
  try {
    if (runtime === "serverless") {
      // Bundle the executable with the function; never fetch a browser at runtime.
      const { default: serverless } = await import("@sparticuz/chromium");
      browser = await chromium.launch({ executablePath: await serverless.executablePath(),
        args: serverless.args, timeout: 15000 });
    } else {
      browser = await chromium.launch({ timeout: 15000 });
    }
  } catch (error) { pdfFailure("browser", report.kind, report.locale, runtime); throw error; }
  let renderTimeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.route("**/*", route => route.abort());
    await page.setContent(html, { waitUntil: "load", timeout: 10000 });
    await page.waitForFunction(() => document.fonts.status === "loaded", null, { timeout: 5000 });
    const bytes = await Promise.race([
      page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true }),
      new Promise<never>((_, reject) => { renderTimeout = setTimeout(() => reject(new Error("PDF rendering timed out.")), 20000); }),
    ]);
    return { bytes, filename: `${report.kind}-${report.locale}-${reference}-${now.toISOString().slice(0, 10)}.pdf` };
  } catch (error) {
    pdfFailure("render", report.kind, report.locale, runtime);
    throw error;
  } finally {
    clearTimeout(renderTimeout);
    await browser.close().catch(() => pdfFailure("cleanup", report.kind, report.locale, runtime));
  }
}
