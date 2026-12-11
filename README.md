# Job board

A small job board for the InsiderOne work sample. The jobs and companies are fictional.

## Requirements

- Node.js 20 or newer
- No third-party packages are required

## Run it

From this folder, run:

```sh
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

Run the automated tests in a second terminal:

```sh
npm test
```

## What is included

- `server.js`: the HTTP server and JSON API routes.
- `lib/jobs.js`: loading, searching and finding jobs.
- `lib/saved.js`: reading and updating the saved-job ID list.
- `jobs.json`: the fictional job data.
- `saved-jobs.json`: created automatically when the first job is saved; stores saved job IDs as JSON.
- `public/`: the job list, search field and saved-jobs interface.
- `test/`: tests using Node's built-in test runner.

## Saved jobs feature

The page has a **Save** button for each available job and a **Saved jobs** section with a **Remove** button. Saved jobs are loaded from the server, so they remain saved after refreshing the page or restarting the server. Saving a job more than once does not create duplicates.

The API routes are:

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/saved` | Save a job. Send JSON such as `{"jobId":"j1"}`. |
| `GET` | `/api/saved` | Return the saved jobs, including their job details. |
| `DELETE` | `/api/saved/:jobId` | Remove a saved job. |

A missing or invalid `jobId` returns HTTP `400`. An unknown job ID returns HTTP `404`. Deleting a valid job that is not currently saved also returns HTTP `404`. Re-saving an existing saved job returns HTTP `200` and indicates `alreadySaved: true`; a newly saved job returns HTTP `201`.

## Implementation decisions

The JSON file stores job IDs rather than full job objects. This avoids duplicating the original job data; the API joins those IDs with `jobs.json` when it returns the saved list. Writes use a temporary file followed by a rename, reducing the chance of leaving a partially written JSON file. The browser uses `textContent` when displaying job information rather than inserting job data as HTML.

## Tests

The test suite checks the original job loading/search behaviour and the saved-jobs API: initially empty state, saving, duplicate prevention, invalid and unknown IDs, removal, and persistence across a server restart. API tests use temporary JSON files so they do not change the sample's real saved-jobs data.

## What I would improve next

For a multi-user production application, I would add user accounts and store saved jobs per user in a database. I would also add stronger request validation, structured logging, and tests for simultaneous save requests.
