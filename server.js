// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { loadJobs, searchJobs, findJob } from "./lib/jobs.js";
import { loadSavedIds, addSavedId, removeSavedId } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) {
      const error = new Error("Request body is too large");
      error.status = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.status = 400;
    throw error;
  }
}

async function getSavedJobs(savedPath) {
  const [jobs, savedIds] = await Promise.all([loadJobs(), loadSavedIds(savedPath)]);
  return savedIds.map((id) => findJob(jobs, id)).filter(Boolean);
}

export function createApp({ savedPath } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (url.pathname === "/api/saved" && req.method === "GET") {
        return sendJson(res, 200, await getSavedJobs(savedPath));
      }

      if (url.pathname === "/api/saved" && req.method === "POST") {
        const body = await readJsonBody(req);
        if (!body || typeof body.jobId !== "string" || !body.jobId.trim()) {
          return sendJson(res, 400, { error: "A non-empty jobId is required" });
        }
        const jobs = await loadJobs();
        const job = findJob(jobs, body.jobId.trim());
        if (!job) return sendJson(res, 404, { error: `Job '${body.jobId}' was not found` });

        const result = await addSavedId(job.id, savedPath);
        return sendJson(res, result.alreadySaved ? 200 : 201, {
          job,
          alreadySaved: result.alreadySaved,
        });
      }

      const deleteMatch = url.pathname.match(/^\/api\/saved\/([^/]+)$/);
      if (req.method === "DELETE" && deleteMatch) {
        const jobId = decodeURIComponent(deleteMatch[1]);
        const jobs = await loadJobs();
        if (!findJob(jobs, jobId)) {
          return sendJson(res, 404, { error: `Job '${jobId}' was not found` });
        }
        const result = await removeSavedId(jobId, savedPath);
        if (!result.removed) return sendJson(res, 404, { error: `Job '${jobId}' is not in saved jobs` });
        return sendJson(res, 200, { message: "Job removed from saved jobs", jobId });
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err.status) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
