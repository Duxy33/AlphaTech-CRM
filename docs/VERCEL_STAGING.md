# Vercel staging with PostgreSQL

This repository keeps SQLite for local development and has a separate PostgreSQL Prisma schema and migration history.

## Vercel staging project

In the alphatech-crm-staging Vercel project, set the Build Command to `npm run build:postgres`. Add these values to the staging project only:

- `DATABASE_URL`: the connection string for the staging Neon PostgreSQL database.
- `AUTH_SECRET`: a newly generated random secret with at least 32 bytes of randomness.
- `APP_URL`: `https://alphatech-crm-staging.vercel.app`.

Keep staging connected only to the staging database. Redeploy after setting the build command and environment values.

## Apply the database migration

Check the PostgreSQL migration status with `npm run db:status:postgres`, then apply migrations with `npm run db:migrate:postgres` against the staging Neon database. These commands use `prisma/postgres/schema.prisma` and its separate migration history.

The migration command does not seed demo users or CRM data. Seed scripts recreate demo workspaces; do not run them against production or a database containing data that must be preserved. Create the initial staging owner through the application's registration flow after migration.

## Pull request database branches

The Neon GitHub workflow requires the Neon GitHub app connection and repository configuration. It also needs a project ID variable and an API key stored as a GitHub Actions secret. The workflow cannot create a database branch until Neon returns a valid project for those credentials. Vercel preview deployments also need a verified mapping to each branch's database URL; enabling Neon branch creation alone does not configure that mapping.
