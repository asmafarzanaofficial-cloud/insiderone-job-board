import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function withServer(run) {
  const directory = await mkdtemp(join(tmpdir(), "job-board-test-"));
  const savedPath = join(directory, "saved-jobs.json");
  const server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl, savedPath);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(directory, { recursive: true, force: true });
  }
}

async function jsonRequest(baseUrl, path, options) {
  const response = await fetch(`${baseUrl}${path}`, options);
  return { status: response.status, body: await response.json() };
}

test("saved jobs starts empty and saves a known job", async () => {
  await withServer(async (baseUrl, savedPath) => {
    assert.deepEqual(await jsonRequest(baseUrl, "/api/saved"), { status: 200, body: [] });
    const saved = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j1" }),
    });
    assert.equal(saved.status, 201);
    assert.equal(saved.body.job.id, "j1");
    assert.equal(saved.body.alreadySaved, false);
    assert.deepEqual(JSON.parse(await readFile(savedPath, "utf8")), ["j1"]);
  });
});

test("saving the same job twice keeps one copy", async () => {
  await withServer(async (baseUrl) => {
    const options = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: "j2" }),
    };
    assert.equal((await jsonRequest(baseUrl, "/api/saved", options)).status, 201);
    const second = await jsonRequest(baseUrl, "/api/saved", options);
    assert.equal(second.status, 200);
    assert.equal(second.body.alreadySaved, true);
    const list = await jsonRequest(baseUrl, "/api/saved");
    assert.deepEqual(list.body.map((job) => job.id), ["j2"]);
  });
});

test("rejects invalid and unknown job IDs with clear errors", async () => {
  await withServer(async (baseUrl) => {
    const missing = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({}),
    });
    assert.equal(missing.status, 400);
    assert.match(missing.body.error, /jobId/);

    const unknown = await jsonRequest(baseUrl, "/api/saved", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: "unknown" }),
    });
    assert.equal(unknown.status, 404);
    assert.match(unknown.body.error, /was not found/);
  });
});

test("removes a saved job and reports jobs that are not saved", async () => {
  await withServer(async (baseUrl) => {
    await jsonRequest(baseUrl, "/api/saved", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: "j3" }),
    });
    const removed = await jsonRequest(baseUrl, "/api/saved/j3", { method: "DELETE" });
    assert.equal(removed.status, 200);
    assert.deepEqual((await jsonRequest(baseUrl, "/api/saved")).body, []);

    const notSaved = await jsonRequest(baseUrl, "/api/saved/j3", { method: "DELETE" });
    assert.equal(notSaved.status, 404);
    assert.match(notSaved.body.error, /not in saved jobs/);
  });
});

test("saved jobs remain available after the server is restarted", async () => {
  const directory = await mkdtemp(join(tmpdir(), "job-board-restart-"));
  const savedPath = join(directory, "saved-jobs.json");
  async function start() {
    const server = createApp({ savedPath });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
  }
  let instance;
  try {
    instance = await start();
    await jsonRequest(instance.baseUrl, "/api/saved", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: "j4" }),
    });
    await new Promise((resolve) => instance.server.close(resolve));
    instance = await start();
    const saved = await jsonRequest(instance.baseUrl, "/api/saved");
    assert.deepEqual(saved.body.map((job) => job.id), ["j4"]);
  } finally {
    if (instance?.server.listening) await new Promise((resolve) => instance.server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
