# Prisma Postgres and Vercel setup

WHENCE uses Prisma Postgres as its only database. Prisma Client runs only in Next.js server code, so database credentials never enter browser bundles.

## Create and connect the database

1. Open the [Prisma Console](https://console.prisma.io/) and create or select the Prisma Postgres database.
2. Select **Connect to your database**, generate a connection string, and copy both values.
3. Set the pooled URL (`pooled.db.prisma.io`) as `DATABASE_URL` and the direct URL (`db.prisma.io`) as `DIRECT_URL`.
4. Keep `sslmode=require` in both URLs.

## Configure local development

1. Copy `.env.example` to `.env`.
2. Add the two Prisma Postgres URLs and a long random `CRON_SECRET`. `.env` is gitignored.
3. Run `npm install`, `npm run db:generate`, and `npm run db:migrate`.
4. Run `npm run db:seed` for optional demonstration data.

Application traffic uses the pooled URL. Prisma Migrate uses `DIRECT_URL` so schema changes avoid pooler migration locks.

## Configure Vercel and deploy

1. Import this repository into Vercel or run `vercel` from the project directory.
2. In **Project Settings → Environment Variables**, set `DATABASE_URL`, `DIRECT_URL`, and `CRON_SECRET` for each required environment.
3. Run `npx prisma migrate deploy` with the production environment variables before the first production deployment.
4. Deploy. The production build generates Prisma Client before building Next.js.
5. Open the production home page to confirm the dashboard can query Prisma Postgres.

## Daily notifications

`vercel.json` calls `GET /api/cron/notifications` every day at 06:00 UTC. Vercel sends the `CRON_SECRET` bearer token for production cron requests. Keep this secret server-side.

The route marks due notifications as sent. Add the chosen SMS or email delivery provider inside the server route when one is selected.
