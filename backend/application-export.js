const PDFDocument = require("pdfkit");
const path = require("node:path");

const statuses = ["Applied", "Under Review", "Interview", "Offered", "Rejected"];

function exportFilters(params) {
  const start = params.get("start") || "";
  const end = params.get("end") || "";
  const status = params.get("status") || "All";
  const timeZone = params.get("timeZone") || "UTC";
  for (const value of [start, end]) {
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) {
      throw { status: 400, message: "Choose valid export dates." };
    }
  }
  if (start && end && start > end) throw { status: 400, message: "The start date must be before the end date." };
  if (status !== "All" && !statuses.includes(status)) throw { status: 400, message: "Choose a valid application status." };
  try { new Intl.DateTimeFormat("en-CA", { timeZone }); }
  catch { throw { status: 400, message: "Choose a valid time zone." }; }
  return { start, end, status, timeZone };
}

function applicationExportData(state, userId, filters) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: filters.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  });
  const jobs = new Map(state.jobs.map(job => [job.id, job]));
  const applications = state.applications.filter(app => app.userId === userId)
    .map(app => {
      const date = new Date(app.createdAt);
      let day = "";
      if (Number.isFinite(date.getTime())) {
        const parts = Object.fromEntries(formatter.formatToParts(date).map(part => [part.type, part.value]));
        day = `${parts.year}-${parts.month}-${parts.day}`;
      }
      const job = jobs.get(app.jobId);
      return { title: job?.title || "Unavailable job", company: job?.company || "Unavailable company",
        date: day, status: app.status };
    })
    .filter(app => (!filters.start || app.date >= filters.start) && (!filters.end || (app.date && app.date <= filters.end)))
    .filter(app => filters.status === "All" || app.status === filters.status)
    .sort((a, b) => b.date.localeCompare(a.date));
  const counts = Object.fromEntries(statuses.map(status => [status, 0]));
  for (const app of applications) if (Object.hasOwn(counts, app.status)) counts[app.status]++;
  return { filters, applications, total: applications.length, counts };
}

function createApplicationPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true,
      info: { Title: "CareerConnect Application Analytics", Author: "CareerConnect" } });
    const chunks = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    const left = 40, width = doc.page.width - 80;
    const green = "#1c5044", ink = "#253c33", muted = "#667a72", border = "#dce6e0";
    const colors = ["#225c4b", "#709e86", "#d59b35", "#497ba4", "#b85d65"];
    const clean = value => Array.from(String(value ?? ""), character => {
      const codePoint = character.codePointAt(0);
      return codePoint < 32 || codePoint === 127 ? " " : character;
    }).join("").replace(/[\u2010-\u2015]/g, "-");
    function label(value, x, y, size = 10, bold = false, color = ink, options = {}) {
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color)
        .text(clean(value), x, y, { width, ...options });
    }
    function panel(x, y, w, h, fill = "#ffffff") {
      doc.roundedRect(x, y, w, h, 9).fillAndStroke(fill, border);
    }
    function line(x, y, x2, y2, color = border) {
      doc.strokeColor(color).lineWidth(0.6).moveTo(x, y).lineTo(x2, y2).stroke();
    }
    const range = `${report.filters.start || "Beginning"} to ${report.filters.end || "Present"}`;
    doc.roundedRect(left, 36, width, 110, 12).fill(green);
    label("CAREERCONNECT / YOUR JOB SEARCH", 58, 54, 9, true, "#cce2d4");
    label("Application analytics", 58, 77, 27, true, "#ffffff");
    label("A clearer view of your next chapter.", 58, 115, 11, false, "#dcece2");
    label(range, left, 163, 11, true);
    label(`Status: ${report.filters.status}  |  ${report.filters.timeZone}`, left, 182, 9, false, muted);
    panel(left, 210, width, 52, "#edf5f0");
    label("TOTAL APPLICATIONS", 55, 227, 10, true, green);
    label(report.total, 470, 220, 26, true, green, { width: 65, align: "right" });
    const gap = 8, cardWidth = (width - gap * 4) / 5;
    statuses.forEach((status, i) => {
      const x = left + i * (cardWidth + gap);
      panel(x, 272, cardWidth, 62);
      label(report.counts[status], x + 11, 281, 22, true, colors[i], { width: cardWidth - 22 });
      label(status, x + 11, 312, 8, false, muted, { width: cardWidth - 16 });
    });
    label("Your application insights", left, 355, 16, true, green);
    label("All charts use the selected date and status filters.", left, 378, 9, false, muted);

    // Status distribution: two complementary views using the same dashboard palette.
    const chartY = 402, chartHeight = 170, chartWidth = (width - 12) / 2;
    panel(left, chartY, chartWidth, chartHeight);
    panel(left + chartWidth + 12, chartY, chartWidth, chartHeight);
    label("Status breakdown", left + 14, chartY + 13, 11, true, green);
    const max = Math.max(...Object.values(report.counts), 1);
    statuses.forEach((status, i) => {
      const y = chartY + 44 + i * 23;
      label(status, left + 14, y, 8, false, muted, { width: 77 });
      doc.roundedRect(left + 96, y + 1, 112, 9, 3).fill("#edf2ee");
      const w = report.counts[status] / max * 112;
      if (w) doc.roundedRect(left + 96, y + 1, w, 9, Math.min(3, w / 2)).fill(colors[i]);
      label(report.counts[status], left + 211, y - 1, 9, true, ink, { width: 26, align: "right" });
    });
    const pieX = left + chartWidth + 12;
    label("Share by status", pieX + 14, chartY + 13, 11, true, green);
    const cx = pieX + 65, cy = chartY + 97, radius = 44;
    if (!report.total) doc.circle(cx, cy, radius).fill("#edf2ee");
    let angle = -Math.PI / 2;
    statuses.forEach((status, i) => {
      const sweep = report.total ? report.counts[status] / report.total * Math.PI * 2 : 0;
      if (sweep) {
        doc.moveTo(cx, cy).lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
        const steps = Math.ceil(sweep * 60);
        for (let step = 1; step <= steps; step++) {
          const a = angle + sweep * step / steps;
          doc.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
        }
        doc.closePath().fill(colors[i]);
      }
      angle += sweep;
      const y = chartY + 44 + i * 23;
      doc.circle(pieX + 124, y + 4, 3).fill(colors[i]);
      label(status, pieX + 133, y, 8, false, muted, { width: 78 });
      const percent = report.total ? Math.round(report.counts[status] / report.total * 100) : 0;
      label(`${percent}%`, pieX + 205, y, 8, true, ink, { width: 32, align: "right" });
    });
    doc.circle(cx, cy, 29).fill("#ffffff");
    label(report.total, cx - 23, cy - 12, 20, true, green, { width: 46, align: "center" });
    label("total", cx - 23, cy + 12, 8, false, muted, { width: 46, align: "center" });

    // Submission trend mirrors the dashboard's cumulative line graph.
    panel(left, 586, width, 167);
    label("Applications over time", left + 14, 600, 11, true, green);
    label("Cumulative submissions within the selected dates", left + 14, 618, 8, false, muted);
    const days = new Map();
    for (const app of report.applications) if (app.date) days.set(app.date, (days.get(app.date) || 0) + 1);
    let cumulative = 0;
    const trend = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => {
      cumulative += count;
      return { day, cumulative };
    });
    if (trend.length) {
      const x1 = left + 38, x2 = left + width - 22, top = 647, bottom = 718;
      for (const ratio of [0, 0.5, 1]) {
        const y = bottom - (bottom - top) * ratio;
        line(x1, y, x2, y);
        label(Number((cumulative * ratio).toFixed(1)), left + 7, y - 4, 8, false, muted, { width: 24, align: "right" });
      }
      const first = Date.parse(trend[0].day), last = Date.parse(trend.at(-1).day);
      const points = trend.map(p => ({ x: first === last ? (x1 + x2) / 2 : x1 + (Date.parse(p.day) - first) / (last - first) * (x2 - x1),
        y: bottom - p.cumulative / cumulative * (bottom - top) }));
      doc.moveTo(points[0].x, bottom);
      for (const p of points) doc.lineTo(p.x, p.y);
      doc.lineTo(points.at(-1).x, bottom).closePath().fill("#edf5f0");
      doc.moveTo(points[0].x, points[0].y);
      for (const p of points.slice(1)) doc.lineTo(p.x, p.y);
      doc.lineWidth(2).strokeColor(green).stroke();
      // Keep large histories legible instead of drawing hundreds of overlapping markers.
      if (points.length <= 30) for (const p of points) doc.circle(p.x, p.y, 2.8).fill(green);
      label(trend[0].day, x1, 730, 8, false, muted, { width: 120 });
      label(trend.at(-1).day, x2 - 120, 730, 8, false, muted, { width: 120, align: "right" });
    } else label("No dated applications to plot.", left + 14, 668, 11, false, muted);
    if (!report.total) label("No applications match these filters.", left, 768, 10, false, muted);

    // Keep the detailed records in their own section, with repeated column headings.
    const columns = [left, left + 187, left + 300, left + 395];
    function historyPage(continued) {
      doc.addPage();
      label("CAREERCONNECT / APPLICATION RECORDS", left, 38, 9, true, green);
      label(continued ? "Application history (continued)" : "Application history", left, 61, 22, true, green);
      label(`${range}  |  Status: ${report.filters.status}`, left, 94, 9, false, muted);
      doc.roundedRect(left, 118, width, 28, 5).fill("#edf5f0");
      ["Job title", "Company", "Submitted", "Status"].forEach((name, i) => label(name, columns[i] + 9, 128, 9, true, green, { width: 110 }));
      return 153;
    }
    let y = historyPage(false);
    if (!report.total) label("No applications match the selected filters.", left + 9, y + 15, 11, false, muted);
    report.applications.forEach((app, i) => {
      doc.font("Helvetica-Bold").fontSize(10);
      const titleHeight = doc.heightOfString(clean(app.title), { width: 167 });
      doc.font("Helvetica").fontSize(9);
      const companyHeight = doc.heightOfString(clean(app.company), { width: 93 });
      const height = Math.max(44, titleHeight + 24, companyHeight + 24);
      if (y + height > doc.page.height - 60) y = historyPage(true);
      if (i % 2 === 0) doc.rect(left, y, width, height).fill("#f7f9f7");
      label(app.title, columns[0] + 9, y + 12, 10, true, ink, { width: 167 });
      label(app.company, columns[1] + 9, y + 12, 9, false, muted, { width: 93 });
      label(app.date || "Unavailable", columns[2] + 9, y + 12, 9, false, muted, { width: 82 });
      const color = colors[statuses.indexOf(app.status)] || green;
      doc.roundedRect(columns[3] + 7, y + 9, 103, 22, 7).fill("#edf2ee");
      label(app.status, columns[3] + 9, y + 15, 9, true, color, { width: 99, align: "center" });
      line(left, y + height, left + width, y + height);
      y += height;
    });
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      line(left, doc.page.height - 46, left + width, doc.page.height - 46);
      label(`Generated ${new Date().toISOString().slice(0, 10)} (UTC)`, left, doc.page.height - 32, 8, false, muted);
      const footer = `CareerConnect  |  ${page + 1} / ${pages.count}`;
      const footerWidth = doc.font("Helvetica").fontSize(8).widthOfString(footer);
      doc.image(path.join(__dirname, "../frontend/assets/careerconnect-icon.png"), left + width - footerWidth - 34, doc.page.height - 42, { width: 28, height: 28 });
      label(footer, left, doc.page.height - 32, 8, false, muted,
        { width, align: "right", lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}

async function exportApplicationAnalytics(store, request, params) {
  const person = await store.session(request);
  if (!person) throw { status: 401, message: "Please log in." };
  if (person.role !== "seeker") throw { status: 403, message: "Application analytics export is available to job seekers." };
  const filters = exportFilters(params);
  const state = await store.state(person);
  return createApplicationPdf(applicationExportData(state, person.id, filters));
}

module.exports = { exportApplicationAnalytics, exportFilters, applicationExportData, createApplicationPdf };
