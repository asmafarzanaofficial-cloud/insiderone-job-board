// Persistent saved-job storage. The file contains job IDs, not duplicated job data.
import { readFile, writeFile, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export async function loadSavedIds(path = new URL("../saved-jobs.json", import.meta.url)) {
  try {
    const raw = await readFile(path, "utf8");
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
      throw new Error("Saved jobs file must contain an array of job IDs");
    }
    return [...new Set(ids)];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

export async function writeSavedIds(ids, path = new URL("../saved-jobs.json", import.meta.url)) {
  const filePath = path instanceof URL ? fileURLToPath(path) : path;
  const temporaryPath = `${filePath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify([...new Set(ids)], null, 2)}\n`, "utf8");
  await rename(temporaryPath, filePath);
}

export async function addSavedId(id, path) {
  const ids = await loadSavedIds(path);
  if (ids.includes(id)) return { ids, alreadySaved: true };
  ids.push(id);
  await writeSavedIds(ids, path);
  return { ids, alreadySaved: false };
}

export async function removeSavedId(id, path) {
  const ids = await loadSavedIds(path);
  if (!ids.includes(id)) return { ids, removed: false };
  const remaining = ids.filter((savedId) => savedId !== id);
  await writeSavedIds(remaining, path);
  return { ids: remaining, removed: true };
}
