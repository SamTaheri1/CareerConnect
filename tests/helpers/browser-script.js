const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadBrowserScript(context, file, exportName) {
  context.window ??= {};
  const filename = path.join(__dirname, "../../frontend/js", file);
  vm.runInContext(fs.readFileSync(filename, "utf8"), context, { filename });
  return context.window[exportName];
}

module.exports = { loadBrowserScript };
