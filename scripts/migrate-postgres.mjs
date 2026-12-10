// Runs the Postgres migrations during the deploy build.
//
// Migrations must use the direct (non-pooled) database URL. If
// DIRECT_DATABASE_URL is missing we fail the build on purpose, so migrations
// never fall back to the pooled URL.

import { spawnSync } from "node:child_process";

const direct = process.env.DIRECT_DATABASE_URL?.trim();

if (!direct) {
  console.error(
    "\nERROR: DIRECT_DATABASE_URL is not set.\n" +
      "Set the direct (non-pooled) Postgres URL in the Vercel environment\n" +
      "variables for this environment. Migrations must not run through the pooler.\n"
  );
  process.exit(1);
}

const result = spawnSync("npm", ["run", "db:migrate:postgres"], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: direct },
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
