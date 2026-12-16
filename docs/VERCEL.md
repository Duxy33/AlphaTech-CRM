# Vercel deployment preparation — AlphaTech Contractor CRM

**Status:** preparation only. No Vercel project, deployment or DNS change has been
made. Nothing here deploys the app. The recommended production target remains
Render Frankfurt + Render Postgres + Cloudflare (see `docs/PUBLIC_STAGING_PLAN.md`);
this document prepares Vercel + Neon as the **approved fallback**.

## 1. What Vercel runs here

- Framework: Next.js 15 (auto-detected). Build command is `npm run build:postgres`
  (see `vercel.json`); `npm run build` is **not** used because it generates the
  SQLite Prisma client and would ship the wrong engine.
- Runtime: Node.js serverless functions (fluid). The app is `next start`-shaped
  code running as functions, not an edge/Worker runtime. Do not enable the Edge
  runtime; Prisma uses a native engine and Node crypto.
- Region: `fra1` (Frankfurt) is pinned in `vercel.json` to co-locate with the
  database. Keep the database in the same region.
- Node version: pin via `engines.node` in `package.json` (recommended `>=20`) or
  the Vercel project settings. Node 22 is the tested version.

## 2. Required environment variables (set in the Vercel project, not in Git)

| Name | Required | Where used | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | Prisma runtime | Pooled Postgres URL. On Neon use the `-pooler` host with `?sslmode=require&pgbouncer=true&connection_limit=5`. |
| `DIRECT_DATABASE_URL` | Yes (migrations) | `prisma migrate deploy` | Direct (non-pooled) URL for migrations and `pg_dump`. Required in each Vercel environment; the build fails if it is missing. |
| `AUTH_SECRET` | Yes | session fingerprinting | ≥ 32 random bytes. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Unique per environment. |
| `APP_URL` | Recommended | invitation links | Exact HTTPS origin, e.g. `https://app.example.com`. No trailing slash. |
| `OPENAI_API_KEY` | Optional | AI assistant | Server-only. Leave blank to keep AI in "not configured" state. |
| `OPENAI_BASE_URL` | Optional | AI assistant | Defaults to `https://freebuff.com/api/v1/paid`. |
| `OPENAI_MODEL` | Optional | AI assistant | Defaults to `gpt-4o-mini`. |
| `NODE_ENV` | Auto | cookie `Secure` flag | Vercel sets `production` for Production deployments. |

Do not commit `.env`. `.gitignore` already excludes it.

## 3. Database (Neon) preparation checklist

- [ ] Create a Neon project in `eu-central-1` (Frankfurt) on a paid plan (Launch or
      higher). Free tier (scale-to-zero, 6-hour history) is not acceptable for a pilot.
- [ ] Create a database and role. Prefer the restricted app role (`alphatech_app`)
      with DML only; migrations run as the owner role from CI.
- [ ] Enable connection pooling (Neon built-in pooler). Runtime URL uses the pooled
      host; migrations use the direct host.
- [ ] Add `directUrl = env("DIRECT_DATABASE_URL")` to `prisma/postgres/schema.prisma`
      when using the pooler (the datasource currently has only `url`). This is a
      one-line edit applied at the same time as the pooled URL; do not add it before
      the variable exists or `prisma generate` fails.
- [ ] Migrations run before every deploy. `vercel.json` runs
      `npm run db:migrate:postgres` before `npm run build:postgres`, so a failed
      migration fails the build and the previous deployment stays live. Set
      `DIRECT_DATABASE_URL` (the direct, non-pooled URL) in each Vercel
      environment. If it is missing, the build fails with a clear message and
      does not fall back to the pooled URL. Preview environments must point at
      their own database.
- [ ] Never run `prisma db push` or the seed against a shared/production database.
      `prisma/seed.ts` deletes and recreates the demo workspaces.
- [ ] Pull request CI must pass before merge: typecheck, tests, the Postgres
      migration check and the Postgres build (see section 9).
- [ ] Turn on Neon PITR/history (7 days on Launch) and schedule a nightly logical
      dump to object storage.

## 4. Vercel project setup (manual, not done here)

- [ ] Import the GitHub repository (`Duxy33/AlphaTech-CRM`) into Vercel.
- [ ] Set the build command to `npm run build:postgres` (already in `vercel.json`).
- [ ] Set all variables from section 2 for Production and Preview separately.
      Preview deployments must never point at the staging/production database; use a
      Neon branch per preview or a dedicated preview database.
- [ ] Set the function region to `fra1` (already in `vercel.json`).
- [ ] Confirm `maxDuration` is sufficient for the heaviest route (default 10s on
      Hobby, 60s on Pro). The heaviest work is invoice/report generation; review
      before enabling a Pro plan is not required for the pilot.
- [ ] Add a custom domain and let Vercel issue the certificate. Set `APP_URL` to
      the resulting HTTPS origin.

## 5. Conflicts and differences vs. the Render recommendation

The plan in `docs/PUBLIC_STAGING_PLAN.md` recommends Render Frankfurt + Render
Postgres + Cloudflare. Vercel + Neon diverges in these ways:

| Area | Render (recommended) | Vercel + Neon (this prep) | Impact |
| --- | --- | --- | --- |
| Runtime model | Long-running `next start` Node process | Serverless functions | Cold starts; per-invocation CPU/memory billing; no in-process state. The app has no in-process state today (sessions are DB-backed), so this is acceptable. |
| Database connections | Single long-lived pool in one process | Many short-lived serverless instances | Higher connection pressure. Requires the Neon pooler (`pgbouncer=true`) and `connection_limit=5`. Alert at 80% of the plan limit. |
| Database host | Render Postgres, same private network | Neon (separate vendor) | Two vendors to operate; Neon is the natural fit because a Neon branch workflow already exists in this repo (`neon_workflow.yml`). |
| Region | Frankfurt (`eu-central`) | `fra1` pinned in `vercel.json` | Match the DB region; do not leave the default US region. |
| Migrations | Render release command runs once before traffic | Run from CI with `DIRECT_DATABASE_URL` before deploy | Vercel has no release phase; a failed migration can ship a broken build. Gate deploys on migration success. |
| Background workers | Render Background Worker + Cron (native) | Vercel Cron only; no long-lived worker | Outbound email/reminder features (not yet implemented) cannot run as workers on Vercel. If those features are built, prefer Render or a separate worker host. |
| File storage | Render disk is ephemeral → use R2 anyway | No persistent disk at all | No change: files already out of scope; use Cloudflare R2 with signed URLs when implemented. |
| TLS / CDN | Cloudflare in front of Render | Vercel-managed edge + optional Cloudflare | Vercel provides global CDN and preview URLs out of the box; Cloudflare Access/WAF must be re-evaluated if used. |
| Preview deployments | Not available on Render without extra infra | Automatic per-PR preview URLs | Useful for review, but preview env vars must be isolated from staging/prod data. |
| Cost | ~$54–58/mo staging | ~$48–60/mo staging | Comparable; Vercel cost can drift with invocation/CPU usage. |
| Rollback | Render rollback to previous deploy | Vercel instant rollback to previous deployment | Vercel is faster here. |

## 6. Known caveats before a Vercel deploy

- Prisma's native engine must match Vercel's runtime. `prisma generate` in the build
  step produces the correct binary for the build environment; do not commit a
  generated client.
- Function bundle size: Prisma + Next.js can approach Vercel limits. If the build
  fails on size, set `binaryTargets = ["native", "rhel-openssl-3.0.x"]` in the
  postgres schema generator and regenerate.
- `images: { unoptimized: true }` is already set in `next.config.ts`, which is
  correct for serverless (no image optimization server).
- Security headers in `next.config.ts` are applied at the app level and travel with
  the deployment; no edge config is required.
- `NODE_ENV` must be `production` for `Secure` cookies. Vercel sets this for
  Production deployments; verify on Preview if testing auth there.

## 7. What is NOT done here

- No Vercel project created, no deployment, no domain attached.
- No Neon database provisioned, no migration applied.
- No environment variable values generated or stored (generate `AUTH_SECRET` locally
  and paste it into the Vercel/Neon secret stores; do not commit it).
- No change to the Render recommendation. Render remains the approved target unless
  the team explicitly switches.

## 8. Neon GitHub Actions workflow (pr-branch-per-PR)

Location: `.github/workflows/neon_workflow.yml`.

A separate manual workflow, `.github/workflows/neon-cleanup.yml`, lists and deletes old `preview/` branches in Neon. Run it from Actions > Clean up old Neon preview branches > Run workflow. It defaults to a dry run (lists only) and only touches `preview/` branches older than `older_than_days` (default 14). It reports each branch before it deletes it.

A scheduled workflow, `.github/workflows/neon-preview-cleanup.yml`, runs daily at 03:00 UTC. It lists the Neon branches and deletes each `preview/` branch whose pull request is closed or missing. It keeps branches with an open pull request, never deletes the default branch, and keeps a branch if it cannot check the pull request. You can also run it manually with the default dry-run input.

### What it does

- On `pull_request` **opened / reopened / synchronize**: creates a temporary Neon
  branch named `preview/pr-<PR-number>-<head-branch>` from the project's default
  Neon branch, valid for 14 days.
- On `pull_request` **closed**: deletes that branch.
- Uses `tj-actions/branch-names@v8` to derive the head branch name for the preview
  branch label.

### Required GitHub repository settings (NOT in source code)

| Setting | Type | Where to set | What to put |
| --- | --- | --- | --- |
| `NEON_API_KEY` | Secret | Settings → Secrets and variables → Actions → Secrets → New repository secret | A Neon API key with permission to create/delete branches in the target project. Generate in Neon → Project settings → API keys. |
| `NEON_PROJECT_ID` | Variable | Settings → Secrets and variables → Actions → Variables → New repository variable | The Neon project ID (e.g. `aged-wildflower-123456`). Found on the Neon project Settings page. |

Both are referenced as `${{ secrets.NEON_API_KEY }}` and `${{ vars.NEON_PROJECT_ID }}` in the workflow. The workflow now fails fast with a clear message if either is missing, instead of surfacing a cryptic Axios 404.

### Why the previous workflow 404'd

The Axios 404 `Failed to create branch. AxiosError: Request failed with status code 404` most commonly means the Neon API received a request to `POST /projects/{project_id}/branches` where `{project_id}` was empty or did not match an existing project. The prior workflow passed `${{ vars.NEON_PROJECT_ID }}` directly; if that repository variable was unset, empty, or pointed at a project the API key could not see, the API returned 404. The new workflow adds an explicit validation step that checks both settings before calling the action and prints a clear error.

### Other possible 404 causes (check if the settings above are correct)

- The API key is valid but belongs to a different Neon account/organization than the project.
- The project ID is correct but the project has no branch named `main`. The workflow now looks up the project's default Neon branch with the Neon API, so a default branch with another name (for example `production`) works.
- The branch name `preview/pr-<N>-<branch>` already exists and the action is reusing it — this returns 200, not 404, so it is not the cause of the reported failure.

### Verification without exposing the API key

The workflow cannot be fully verified without a valid Neon project and API key. To test that the settings are present and the YAML is well-formed:

1. Open the workflow file in the repo on GitHub → Actions → select the workflow → "Run workflow" is not available for `pull_request` triggers, but you can inspect the file for syntax errors (GitHub highlights YAML errors in the editor).
2. Confirm the two settings exist at Settings → Secrets and variables → Actions (the secret's value is never shown; only its name and last-used time are visible).
3. After a PR is opened, the Actions tab will show the `Create Neon Branch` job; if it fails, the logs will show the validation step's message or the action's error — without exposing the API key (GitHub redacts secret values in logs).

### Conflicts with Render recommendation

The Neon branch workflow is tied to Neon, which is the database vendor for the Vercel fallback path. If the team stays with Render Postgres (recommended), this workflow is not needed and can be removed or repurposed. It does not conflict with Render itself, only with the choice of database vendor.

## 9. Pull request CI checks

Location: `.github/workflows/ci.yml`. The workflow runs on every pull request
(opened, reopened, updated or marked ready for review).

Each run does this:

- installs dependencies and generates the Postgres Prisma client;
- runs `npm run typecheck`;
- runs `npm test`;
- starts an empty Postgres 16 database and applies the migrations with
  `npm run db:migrate:postgres`;
- runs `prisma migrate diff --exit-code` from that database to
  `prisma/postgres/schema.prisma`. The run fails when the schema has a change
  with no migration;
- runs `npm run build:postgres`, the same build that Vercel runs.

The Postgres migration check must pass before merge. Do not merge a pull
request while the "Typecheck, tests, migrations, build" check is red or still
running. When you change `prisma/postgres/schema.prisma`, add a migration to
`prisma/postgres/migrations` in the same pull request. Do not turn the check off
to get a merge through: a migration that does not apply, or a schema change
with no migration, also breaks the Vercel deploy.
