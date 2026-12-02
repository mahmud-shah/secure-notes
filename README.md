# Secure Notes

A note-taking API with JWT auth and two roles, plus a small vanilla JS frontend served by the same Express app. It's my submission for the backend take-home task. Most of the effort went into the index plan and the two aggregation endpoints; the frontend is hand-written HTML, CSS and JavaScript with no framework.

Live version: https://notes.tmahmud.tech. Register any account to try notes and posts; admin features need an admin account, which I can share on request.

Stack: Node 20+, Express 5, MongoDB with Mongoose, JWT (jsonwebtoken), bcrypt, zod for validation, helmet, express-rate-limit, pino for logs, Jest + supertest for tests.

## Running it

You need Node 20, 22 or 24 (`.nvmrc` pins 24) and MongoDB 6.0 or newer (the group-by-interest pipeline uses `$topN`, and the posts endpoint uses `$lookup` with both `localField` and `pipeline`).

```bash
npm install
cp .env.example .env        # then set JWT_SECRET and the ADMIN_* values
npm run seed:admin          # creates the first admin from ADMIN_* in .env
npm run dev                 # http://localhost:3000
```

Open http://localhost:3000, sign in as the admin, or register a normal account. Register always creates a `user`; admins only come from the seed script or from another admin.

In development Mongoose builds indexes on startup. In production `autoIndex` is off, so run `npm run indexes:sync` as part of the deploy. It creates the declared indexes and drops any that aren't declared in the models.

### Environment variables

| Name                                          | Required         | Notes                                                                              |
| --------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------- |
| `NODE_ENV`                                    | no               | `development` (default), `production` or `test`                                    |
| `PORT`                                        | yes              | Port to listen on                                                                  |
| `MONGO_URI`                                   | yes              | `mongodb://` or `mongodb+srv://` connection string                                 |
| `JWT_SECRET`                                  | yes              | At least 32 characters                                                             |
| `JWT_EXPIRES_IN`                              | yes              | Seconds (`3600`) or a duration like `15m`, `12h`, `7d`                             |
| `CORS_ORIGIN`                                 | no               | Comma-separated origins for clients on other domains. Empty means same-origin only |
| `TRUST_PROXY`                                 | no               | Number of proxies in front of the app. Set to `1` on Render; leave empty locally   |
| `LOG_LEVEL`                                   | no               | pino level, defaults to `info` (`silent` in tests)                                 |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for `seed:admin` | Credentials for the first admin                                                    |

The app checks these on startup and exits with a list of what's missing or wrong.

### Scripts

| Command                  | What it does                                                             |
| ------------------------ | ------------------------------------------------------------------------ |
| `npm run dev`            | Start with nodemon                                                       |
| `npm start`              | Start without reloading                                                  |
| `npm run start:prod`     | Sync indexes, then start. Used as the start command in production        |
| `npm test`               | Run the Jest suite against an in-memory MongoDB                          |
| `npm run seed:admin`     | Create the admin from `.env`, or promote that email if it already exists |
| `npm run indexes:sync`   | Build the declared indexes and drop undeclared ones                      |
| `npm run indexes:verify` | Seed a throwaway database and print the query plan of every read path    |

The tests start their own MongoDB through `mongodb-memory-server`, which downloads a `mongod` binary the first time. To use an existing server instead, set `TEST_MONGO_URI`; each test file creates and drops its own database there.

## Deploying

The live version runs on Render's free web service with a free MongoDB Atlas cluster.

1. In Atlas, create a free cluster, a database user, and allow access from `0.0.0.0/0` (Render's free tier has no fixed outbound IP). Copy the connection string and put `/secure-notes` before the `?`.
2. In Render, create a Web Service from this repository with build command `npm ci` and start command `npm run start:prod`.
3. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` and `TRUST_PROXY=1`. Render provides `PORT` itself.
4. Create the first admin from your own machine: `MONGO_URI="<atlas uri>" npm run seed:admin`.

The free web service sleeps after 15 minutes without traffic, and waking it takes about a minute. A free uptime monitor (UptimeRobot, for example) calling `/api/health` every 5 minutes keeps it awake; one service running all month fits inside Render's 750 free hours. Run `npm run indexes:verify` against a local MongoDB rather than Atlas: it seeds 16,000 documents, and the free cluster is limited to 100 operations per second and 0.5 GB.

## API

Every success response is `{ data }` or `{ data, meta }`. Every error is `{ error: { message, details? } }`, where `details` lists field-level validation problems. Deletes return `204` with no body.

List endpoints take `?page=1&limit=10`. The default limit is 10 and anything above 50 is clamped to 50. They return `meta: { page, limit, total, totalPages }`, except the posts endpoint (see Scenario 2).

| Method | Path                     | Who                  | Notes                                                        |
| ------ | ------------------------ | -------------------- | ------------------------------------------------------------ |
| GET    | `/api/health`            | anyone               | Returns `{ data: { status: "ok" } }` for uptime monitors     |
| POST   | `/api/auth/register`     | anyone               | `{ name, email, password }`, always creates a `user`         |
| POST   | `/api/auth/login`        | anyone               | `{ email, password }` returns `{ token, user }`              |
| GET    | `/api/users/me`          | signed in            | Own profile                                                  |
| PATCH  | `/api/users/me`          | signed in            | `{ name?, interests? }` only                                 |
| DELETE | `/api/users/me`          | signed in, not admin | `{ password }`, deletes the account with its notes and posts |
| GET    | `/api/users`             | admin                | All users, newest first                                      |
| POST   | `/api/users`             | admin                | `{ name, email, password, role?, interests? }`               |
| GET    | `/api/users/by-interest` | admin                | Scenario 1, optional `?interest=`                            |
| GET    | `/api/users/:id`         | admin                |                                                              |
| PATCH  | `/api/users/:id`         | admin                | Any of `name, email, password, role, interests`              |
| DELETE | `/api/users/:id`         | admin                | Also deletes that user's notes and posts                     |
| GET    | `/api/users/:id/posts`   | signed in            | Scenario 2                                                   |
| GET    | `/api/notes`             | signed in            | Own notes, newest first                                      |
| POST   | `/api/notes`             | signed in            | `{ title, content? }`                                        |
| GET    | `/api/notes/:id`         | signed in            | Owner, or any admin (read only)                              |
| PATCH  | `/api/notes/:id`         | owner                | `{ title?, content? }`                                       |
| DELETE | `/api/notes/:id`         | owner                |                                                              |
| GET    | `/api/admin/notes`       | admin                | Everyone's notes, optional `?owner=<userId>`                 |
| POST   | `/api/posts`             | signed in            | `{ title, body }`                                            |
| DELETE | `/api/posts/:id`         | author or admin      |                                                              |

Send the token as `Authorization: Bearer <token>`.

## Indexes

The task says to add only indexes the queries need, so there are exactly four besides the default `_id` index. They're declared with `schema.index()` in the model files, each with a comment saying which query uses it.

| Collection | Index                       | Used by                                                                                                                                              |
| ---------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| users      | `{ email: 1 }` unique       | Login lookup, and the duplicate check on register, admin create and admin email change (a duplicate insert fails on the index and comes back as 409) |
| users      | `{ interests: 1 }` multikey | The first `$match` of the group-by-interest pipeline when `?interest=` is given                                                                      |
| notes      | `{ owner: 1, _id: -1 }`     | "My notes" newest first and its count, the admin `?owner=` filter, and deleting a user's notes                                                       |
| posts      | `{ author: 1, _id: -1 }`    | The `$lookup` join in Scenario 2 including its newest-first sort and paging, and deleting a user's posts                                             |

Everything else runs on `_id`:

- Profile reads, admin user reads and the per-request user load in `authenticate` are `findById`.
- Single note and post reads are by `_id`.
- Admin "all users" and "all notes" lists sort by `{ _id: -1 }` with no filter, which walks the `_id` index backwards.
- The owner names on the admin notes list come from `populate`, which is a `find` on `_id: { $in }`.

### Why there's no createdAt index

ObjectIds start with a timestamp, so `_id` order is creation order. Sorting by `_id: -1` gives newest first using an index every collection already has. A `createdAt` index would only duplicate that and add write cost. Putting `_id` second in the two compound indexes means "filter by owner, newest first, skip, limit" reads index entries in order and stops after one page, with no in-memory sort.

### Things I chose not to index

- `role`: the only query on it counts admins when someone is demoted, to protect the last admin. That runs rarely and users is the smallest collection, so a scan there is cheaper overall than maintaining an index on every user write.
- `title` and text search: nothing in the task searches notes or posts.
- The unfiltered group-by-interest view groups every user, so it has to read every user. No index can make that cheaper, and the script below marks it as an expected full scan.

### Counts

Paged lists need a total. With a filter (`owner`) that's `countDocuments`, which uses the same compound index. With no filter (admin lists of all users or all notes) I use `estimatedDocumentCount`, which reads collection metadata instead of scanning. It can be slightly off after an unclean shutdown, which is fine for a page count.

### Checking the plans

`npm run indexes:verify` connects to `MONGO_URI`, creates a database named `secure_notes_index_check_<timestamp>`, syncs indexes, seeds 3,000 users, 8,000 notes and 5,000 posts, then runs `explain("executionStats")` on every read path, both aggregation pipelines and the two cascade deletes. It prints the plan stages, the index used, and documents and keys examined for each one, then lists the indexes on each collection. It exits with code 1 if an indexed path shows a `COLLSCAN` or if the index list differs from the four above. The throwaway database is dropped at the end. The aggregation pipelines it explains are imported from the services, so it checks exactly what the API runs.

## The aggregations

### Scenario 1: users grouped by interest

`GET /api/users/by-interest` is one `User.aggregate()` call and nothing else, not even a count:

1. `$match { interests }` when `?interest=` is set. This is the stage the multikey index serves.
2. `$project` to keep only `name` and `interests`.
3. `$unwind "$interests"`.
4. The same `$match` again, since after unwinding a user's other interests are still separate documents.
5. `$group` by interest with an exact `count` and a list of members.
6. `$sort` by interest.
7. `$facet` with one branch doing `$skip`/`$limit` for the page and another doing `$count`, so the page and the total come back from the same call.

`$facet` returns everything as one document, and a document can't exceed 16MB. A popular interest with a plain `$push` could get there, so each group uses `$topN` to keep the first 50 members by name. The `count` is still the real number. The endpoint is admin-only because it lists other users.

### Scenario 2: a user's posts

`GET /api/users/:id/posts` is a single pipeline on users: `$match` the user by `_id`, then `$lookup` into posts with `localField: "_id"`, `foreignField: "author"` and a sub-pipeline of `$sort { _id: -1 }`, `$skip`, `$limit`, then `$project` the user's name and the posts. The join's equality on `author` plus the `_id` sort lines up with the `{ author: 1, _id: -1 }` index.

The sub-pipeline fetches `limit + 1` posts. If the extra one comes back there's a next page, and it's dropped from the response. That avoids a second count query, so this endpoint's meta is `{ page, limit, hasNextPage }` instead of a total. An unknown user id gives 404.

## Frontend

Plain HTML, CSS and ES modules in `public/`, with no framework or build step. Notes open in a list-and-editor layout (Ctrl+S or Cmd+S saves), posts read as a single column, and the admin screens use native `<dialog>` elements for editing users and confirming deletes. Profile has a "Delete account" section that asks for the password again.

The colours are fountain-pen blue for actions and a highlighter yellow that only marks what is current or selected. There is a day/night switch in the sidebar and on the sign-in screen; it starts from the system setting and remembers the choice in `localStorage`. `public/js/theme.js` is a tiny blocking script in `<head>` so the saved theme applies before the first paint.

Motion is tied to what the person just did: the highlighter runs across a note's title when you open it, a tick is drawn after a save, deleted notes, posts and users crumple away, and interest bars grow in. All of it is switched off when the system asks for reduced motion.

The two typefaces, Public Sans for the interface and Newsreader for anything people write, are served from `public/fonts` under the SIL Open Font License (licence files are next to them), so the page makes no third-party requests.

## Security notes

- Passwords are hashed with bcrypt, cost 12 (4 in the test suite to keep it fast). Passwords are limited to 72 characters because bcrypt ignores anything after that.
- JWTs carry only the user id as `sub` and are verified with HS256 pinned. `authenticate` reloads the user on every request, so a deleted or demoted user loses access on their next request rather than when the token expires.
- Login gives the same message for an unknown email and a wrong password, and still runs a bcrypt compare against a dummy hash when the email doesn't exist so timing doesn't give it away.
- Every body, query and route param goes through a strict zod schema. Unknown keys are rejected (that's how `role` is kept out of register and `/users/me`), and values must be the right type, so `{ "$ne": "" }` never reaches a query. Ids are checked to be valid ObjectIds before any query runs.
- A user asking for someone else's note gets 404, the same as a missing note, so ids can't be probed.
- Admins can read any note but can only edit or delete their own. They can't delete themselves or demote the last admin.
- Deleting your own account needs your password again, so a stolen token alone can't wipe it. Admins can't use it, for the same last-admin reason; another admin has to remove them.
- `/api/auth` is rate limited to 20 requests per 15 minutes per IP. helmet sets the usual headers including a CSP, JSON bodies are capped at 100kb, and request logs only include method, URL and status, never the `Authorization` header.
- The frontend writes all user content with `textContent`, never `innerHTML`.

## Assumptions

- Posts are public, so any signed-in user can read anyone's posts through Scenario 2. Writing a post and deleting it (author or admin) are the only other post endpoints; the task doesn't ask for editing or a global feed.
- The group-by-interest view exposes users' names and interests, so I made it admin-only.
- Admins read a single note through the same `GET /api/notes/:id` as owners. For everyone else that route only returns their own notes.
- `limit` above 50 is clamped to 50 rather than rejected. `page` below 1 or non-numeric values are a 400.
- Unknown query parameters are rejected with 400, same as unknown body fields.
- Deleting a user removes the user first and then their notes and posts. These aren't in a transaction, because transactions need a replica set and I wanted it to run on a plain local MongoDB too. If the second step failed, the leftover notes and posts would belong to a user who no longer exists and nothing could read them through the API.
- The last-admin check isn't atomic. Two admins demoting each other at the same moment could both succeed. For a single small admin team I accepted that instead of adding a transaction.
- Interests are stored lowercased, trimmed and de-duplicated, at most 20 per user, each up to 40 characters.
- The token is kept in `localStorage`. With a strict CSP and no `innerHTML` that's a reasonable trade-off for this task; in production I'd look at an httpOnly cookie with CSRF protection.