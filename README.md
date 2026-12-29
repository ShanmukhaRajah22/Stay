# Stay

Stay is a hotel discovery and reservation project. The current slice covers Guest accounts and Site Admin access.

## Run locally

Use Node.js 22.18 or newer and PostgreSQL. Create two databases, `stay` and `stay_test`, or use separate Neon databases. Copy the example environment and set both connection URLs for your database user. Generate a unique auth secret and put it in `BETTER_AUTH_SECRET`.

```bash
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:5173`. The Vite client forwards `/api` requests to Express. Use the same browser origin as `APP_ORIGIN` so Better Auth can check requests and build working email links. Keep `.env` private.

Sign up and open the verification link from the newest message in `.local-mail/`. Password reset works the same way. In local mode Better Auth also applies in-memory rate limits. To use Resend, configure `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender domain. To use distributed rate limits, configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

After verifying an account, grant it Site Admin access from a trusted terminal with database access.

```bash
npm run admin:grant -- you@example.com
```

## Project layout and checks

- `client/` has the React Router screens and Tailwind styles.
- `server/` has Express, the Better Auth setup, Drizzle migrations, and PostgreSQL-backed HTTP tests.
- `shared/` has the Zod schemas reused by the account forms and the server.
- `npm test` runs the `*.test.ts` files against `TEST_DATABASE_URL`. The tests apply migrations, create test accounts, and control email delivery.
- `npm run typecheck` checks the client, server, and tests. `npm run build` also builds the client.
- `npm run db:generate -- --name your_change` generates a migration after you edit the schema. Review it before running `npm run db:migrate`.

## Run the production build

Set `APP_ORIGIN` to the public HTTPS origin and supply the production database, auth secret, Resend, and Upstash settings. Apply migrations, build the client, and run `NODE_ENV=production npm start`. Express serves the built client and the API on the same origin. If a reverse proxy fronts Express, set `TRUST_PROXY_HOPS` only for a fixed trusted path and configure the proxy to replace client-supplied forwarded headers.
