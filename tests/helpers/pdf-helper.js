const path = require("node:path");

async function readPdf(bytes) {
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const fontDirectory = path.join(path.dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts").replace(/\\/g, "/") + "/";
  const loading = getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: fontDirectory });
  const pdf = await loading.promise;
  try {
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();
      pages.push({ text: content.items.map(item => item.str).join(" ").replace(/\s+/g, " "),
        items: content.items, height: page.view[3], width: page.view[2],
        paths: operators.fnArray.filter(op => op === OPS.constructPath).length });
    }
    return { pages, text: pages.map(page => page.text).join("\n") };
  } finally { await loading.destroy(); }
}

module.exports = { readPdf };
