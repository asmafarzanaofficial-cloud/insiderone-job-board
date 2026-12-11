const jobsList = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const search = document.getElementById("search");
const status = document.getElementById("status");

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "The request failed");
  return data;
}

function createJobItem(job, { saved = false } = {}) {
  const item = document.createElement("li");
  const info = document.createElement("div");
  info.className = "job-info";

  const title = document.createElement("div");
  title.className = "job-title";
  title.textContent = job.title;
  const details = document.createElement("div");
  details.className = "muted";
  details.textContent = `${job.company} · ${job.location} · ₹${job.stipend.toLocaleString("en-IN")}/month`;
  info.append(title, details);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = saved ? "Remove" : "Save";
  button.setAttribute("aria-label", `${saved ? "Remove" : "Save"} ${job.title}`);
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      if (saved) {
        await request(`/api/saved/${encodeURIComponent(job.id)}`, { method: "DELETE" });
        status.textContent = `${job.title} removed from saved jobs.`;
      } else {
        const result = await request("/api/saved", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jobId: job.id }),
        });
        status.textContent = result.alreadySaved ? "This job is already saved." : `${job.title} saved.`;
      }
      await Promise.all([showJobs(search.value), showSavedJobs()]);
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

  item.append(info, button);
  return item;
}

async function showJobs(query = "") {
  const [jobs, savedJobs] = await Promise.all([
    request(`/api/jobs?q=${encodeURIComponent(query)}`),
    request("/api/saved"),
  ]);
  const savedIds = new Set(savedJobs.map((job) => job.id));
  jobsList.replaceChildren();
  for (const job of jobs) {
    const item = createJobItem(job);
    const button = item.querySelector("button");
    if (savedIds.has(job.id)) {
      button.textContent = "Saved";
      button.disabled = true;
      button.setAttribute("aria-label", `${job.title} is already saved`);
    }
    jobsList.append(item);
  }
  if (jobs.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No jobs match your search.";
    jobsList.append(empty);
  }
}

async function showSavedJobs() {
  const jobs = await request("/api/saved");
  savedList.replaceChildren();
  for (const job of jobs) savedList.append(createJobItem(job, { saved: true }));
  if (jobs.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "You have not saved any jobs yet.";
    savedList.append(empty);
  }
}

async function refresh() {
  try {
    await Promise.all([showJobs(search.value), showSavedJobs()]);
  } catch (error) {
    status.textContent = error.message;
  }
}

search.addEventListener("input", () => {
  showJobs(search.value).catch((error) => { status.textContent = error.message; });
});

refresh();
