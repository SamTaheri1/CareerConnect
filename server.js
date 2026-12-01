const http = require("node:http");
const path = require("node:path");
const { readFile } = require("node:fs/promises");
const { loadConfig } = require("./config");
const { databaseError } = require("./backend/database/database-error");
const { Database } = require("./backend/database/database");
const { createLoginHandler } = require("./backend/auth/login");
const { createRegisterHandler } = require("./backend/auth/register");
const { createResumeFeedbackHandler } = require("./backend/ai/resume-feedback");
const { AuthRateLimiter } = require("./backend/rate-limiter");
const { createApplicationAdviceHandler } = require("./backend/ai/application-advice");
const { exportApplicationAnalytics } = require("./backend/application-export");

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request, maximumBytes) {
  if (request.headers["content-type"]?.split(";", 1)[0].trim() !== "application/json") throw { status: 415, message: "Send the request as application/json." };
  let body = "";
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maximumBytes) throw { status: 413, message: "The request is too large." };
    body += chunk.toString("utf8");
  }
  try {
    const data = JSON.parse(body);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw { status: 400, message: "Send a valid JSON object." };
  }
}

async function createServer(options = {}) {
  const config = { ...loadConfig(), ...options.config };
  const store = options.store || new Database(config);
  try { await store.initialize(); } catch (error) { await store.close(); throw error; }
  const limiter = new AuthRateLimiter(config);
 
const api = {
  [`${config.apiBasePath}/register`]: createRegisterHandler({ store, config }),
  [`${config.apiBasePath}/login`]: createLoginHandler({ store, config, limiter }),
  [`${config.apiBasePath}/application-advice`]:
    createApplicationAdviceHandler({
      config,
      limiter,
      store,
      fetch: options.fetch
    }),
  [`${config.apiBasePath}/resume-feedback`]:
    createResumeFeedbackHandler({
      config,
      limiter,
      store,
      fetch: options.fetch
    }),
};

  const files = { "/": ["index.html", "text/html"], "/index.html": ["index.html", "text/html"], "/styles.css": ["styles.css", "text/css"], "/data.js": ["data.js", "text/javascript"], "/app.js": ["js/app.js", "text/javascript"] };

  files["/assets/careerconnect-icon.png"] = ["assets/careerconnect-icon.png", "image/png"];
  files["/assets/favicon.ico"] = ["assets/favicon.ico", "image/x-icon"];
  files["/favicon.ico"] = ["assets/favicon.ico", "image/x-icon"];
  files["/theme.js"] = ["theme.js", "text/javascript"];
  files["/ui.js"] = ["js/ui.js", "text/javascript"];
  files["/jobs.js"] = ["js/features/jobs.js", "text/javascript"];
  files["/notifications.js"] = ["js/features/notifications.js", "text/javascript"];
  files["/ai-feedback.js"] = ["js/features/ai-feedback.js", "text/javascript"];
  files["/resumes.js"] = ["js/features/resumes.js", "text/javascript"];
  files["/account.js"] = ["js/features/account.js", "text/javascript"];
  files["/recruiter.js"] = ["js/features/recruiter.js", "text/javascript"];

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (url.pathname.startsWith(config.apiBasePath + "/") && request.method !== "GET") {
        if (request.headers["sec-fetch-site"] === "cross-site" || (request.headers.origin && request.headers.origin !== `http://${request.headers.host}` && request.headers.origin !== `https://${request.headers.host}`)) {
          return json(response, 403, { message: "Use the website to make this request." });
        }
      }
      if (url.pathname === `${config.apiBasePath}/application-analytics.pdf`) {
        if (request.method !== "GET") return json(response, 405, { message: "Use GET." });
        const pdf = await exportApplicationAnalytics(store, request, url.searchParams);
        response.writeHead(200, { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="careerconnect-application-analytics.pdf"',
          "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Length": pdf.length });
        return response.end(pdf);
      }
      if (url.pathname === `${config.apiBasePath}/state`) {
        const person = (await store.session(request));
        if (request.method === "GET") return json(response, 200, (await store.state(person)));
        if (request.method !== "POST") return json(response, 405, { message: "Use GET or POST." });
        const changes = await readJsonBody(request, 2 * 1024 * 1024);
        if ((changes.jobs && !Array.isArray(changes.jobs)) || (changes.applications && !Array.isArray(changes.applications))) return json(response, 400, { message: "Invalid changes." });
        (await store.save(person, changes));
        const updated = (await store.session(request));
        return json(response, 200, (await store.state(updated)));
      }
      if (url.pathname === `${config.apiBasePath}/notifications`) {
        const person = await store.session(request);
        if (!person) return json(response, 401, { message: "Please log in." });
        if (request.method === "GET") return json(response, 200, { notifications: await store.notifications(person) });
        if (request.method === "POST") {
          const data = await readJsonBody(request, 4096);
          await store.markNotificationRead(person, data.id);
          return json(response, 200, { message: "Marked as read." });
        }
        return json(response, 405, { message: "Method not allowed." });
      }
      if (url.pathname === `${config.apiBasePath}/files`) {
        const person = (await store.session(request));
        if (request.method === "GET") {
          const file = (await store.file(person, "get", url.searchParams.get("id")));
          response.writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
          return response.end(Buffer.from(file.content));
        }
        if (request.method !== "POST") return json(response, 405, { message: "Use GET or POST." });
        const data = await readJsonBody(request, 7 * 1024 * 1024 + 4096);
        (await store.file(person, data.action, data.id, data));
        return json(response, 200, { message: "Resume saved." });
      }
      if (url.pathname === `${config.apiBasePath}/application-notes`) {
        const person = (await store.session(request));

        if (!person) {
          return json(response, 401, { message: "Please log in." });
        }

        if (request.method === "GET") {
          const applicationId = url.searchParams.get("applicationId");
          const notes = (await store.getApplicationNotes(person, applicationId));
          return json(response, 200, { notes });
        }

        if (request.method === "POST") {
          const data = await readJsonBody(request, 2 * 1024 * 1024);
          const result = (await store.addApplicationNote(
            person,
            data.applicationId,
            data.content
          ));
          return json(response, 201, result);
        }

        if (request.method === "PUT") {
          const data = await readJsonBody(request, 2 * 1024 * 1024);
          const result = (await store.updateApplicationNote(
            person,
            data.noteId,
            data.content
          ));
          return json(response, 200, result);
        }

        if (request.method === "DELETE") {
          const data = await readJsonBody(request, 2 * 1024 * 1024);
          const result = (await store.deleteApplicationNote(person, data.noteId));
          return json(response, 200, result);
        }

        return json(response, 405, {
          message: "Method not allowed."
        });
      }
      if (url.pathname === `${config.apiBasePath}/logout`) {
        if (request.method !== "POST") return json(response, 405, { message: "Use POST." });
        (await store.endSession(request));
        response.setHeader("Set-Cookie", "careerconnect_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
        return json(response, 200, { message: "Logged out." });
      }
      const handler = api[url.pathname];
      if (handler) {
        if (request.method !== "POST") {
          response.setHeader("Allow", "POST");
          return json(response, 405, { message: "Use POST for this endpoint." });
        }
        const result = await handler(await readJsonBody(request, config.requestMaxBytes), request);
        if (result.user) {
          (await store.endSession(request));
          response.setHeader("Set-Cookie", (await store.startSession(result.user.id)));
        }
        return json(response, result.status, result);
      }
      if (url.pathname === "/config.js") {
        response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
        return response.end(`window.CareerConnectConfig = ${JSON.stringify({ apiBasePath: config.apiBasePath })};`);
      }
      if (url.pathname.startsWith(config.apiBasePath + "/")) return json(response, 404, { message: "Endpoint not found." });
      const file = files[url.pathname];
      if (!file) return json(response, 404, { message: "Page not found." });
      if (!["GET", "HEAD"].includes(request.method)) {
        response.setHeader("Allow", "GET, HEAD");
        return json(response, 405, { message: "Use GET for website files." });
      }
      const content = await readFile(path.join(__dirname, "frontend", file[0]));
      response.writeHead(200, { "Content-Type": `${file[1]}; charset=utf-8`, "X-Content-Type-Options": "nosniff" });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status === 500) console.error("Request failed:", error.code || "internal error");
      if (!response.headersSent) json(response, status, { message: status === 500 ? "Something went wrong. Please try again." : error.message });
    }
  });
  server.on("close", () => { if (!options.store) store.close().catch(() => console.error("Database close failed.")); });
  return server;
}

if (require.main === module) {
  const config = loadConfig();
  createServer({ config }).then(server => server.listen(config.port, config.host, () => console.log(`CareerConnect: http://${config.host}:${config.port}`))).catch(error => {
    console.error(databaseError(error));
    process.exitCode = 1;
  });
}

module.exports = { createServer };
