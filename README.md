# Stay

Stay is a hotel discovery and reservation project. Guests can browse published hotels and reserve rooms, and Site Admins can prepare and publish Hotel Listings.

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

Sign up and open the verification link from the newest message in `.local-mail/`. Password reset works the same way. In local mode Better Auth also applies in-memory rate limits. To use distributed rate limits, configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

After verifying an account, grant it Site Admin access from a trusted terminal with database access.

```bash
npm run admin:grant -- you@example.com
```

## Find a hotel

Search from the homepage by location, dates, guests, nightly budget in INR, amenities, or beach view. Enter both dates to check the inventory for every night of your stay. Without dates, results show matching Room Types and rates. Filters and the page number are part of the URL, which you can share or reload. Each page shows up to nine hotels.

`GET /api/search` validates the query and calls the search service in `server/features/search/`. For example, `/api/search?location=Panjim&amenity=wifi&maxRate=10000&beachView=true` filters published hotels and returns only the matching Room Types.

### Try the local demo

After `npm run db:migrate`, run `npm run db:seed:demo` to add 24 fictional listings across Panjim, Kochi, Jaipur, and Puducherry. Each has three bundled sample photos, two or three Room Types, and two labeled sample reviews. The command accepts only the local `stay` development database. Run it again to add missing sample reviews to existing demo listings. Real listing uploads still use Cloudinary. The homepage and demo use sample hotel photography from [Unsplash](https://unsplash.com/license).

### Guest reviews

Guests can post one public review per hotel on or after the checkout date in the hotel’s time zone. A cancelled booking does not qualify. Only verified reviews contribute to a hotel's average rating and review count. The listing shows up to 12 recent reviews, with verified reviews shown before sample reviews.

### Enable AI search

Set `GROQ_API_KEY` and both Upstash Redis settings in `.env`. Stay uses Groq with `openai/gpt-oss-20b` by default. Set `GROQ_MODEL=openai/gpt-oss-120b` to choose the other model. Stay checks the Upstash rate limit before sending a request. The model receives the search text and filter schema, and Stay retrieves published listings and availability from PostgreSQL. Use a written range such as `May 14 to May 16, 2030`, ISO dates, or the date fields when Stay asks for them. [Groq tool use](https://console.groq.com/docs/tool-use/overview) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

Run `npm run eval:ai-search` to check the live tool on example prompts. Each sample uses one Groq request. The automated HTTP and browser tests use controlled model responses and require no Groq credentials.

## Publish a Hotel Listing

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `.env` to enable photo uploads. Keep the API secret on the server. After signing in as a Site Admin, open **Account → Site Admin**, create a draft, and enter the hotel name and address. Add the city separately if useful, then select a point on the map or enter its coordinates. Add exactly three JPEG, PNG, or WebP photos up to 5 MB each, plus two to four Room Types with at least ten rooms per type. Draft photo previews require Site Admin access. Publish when the listing is ready, then open the homepage to see it as a Guest.

The map uses Leaflet and OpenStreetMap tiles for the demo. The Hotel Listing tests use PostgreSQL and controlled photo storage, so they do not use Cloudinary credentials or upload real images.

## Manage a published Hotel Listing

Open a published hotel from **Account → Site Admin**. Save the nightly rate or room capacity for each Room Type. New bookings use the new rate, and confirmed bookings keep their original price. Stay rejects capacity below ten or below the number of rooms confirmed for any night.

Use **Archive listing** and confirm in the dialog to remove the hotel from public browse and stop new bookings. Guests can still see and cancel their existing bookings under the usual cancellation rules. Archived listings stay visible to Site Admins.

## Reserve a room

On a published Hotel Listing, choose **Reserve room** beside a Room Type. Sign in, choose check-in and check-out dates and a Party Size, and review the total before confirming. Reservations count nights through the day before check-out and follow the hotel time zone set in the listing editor. New drafts start with `Asia/Kolkata`. For hotels published before time zones were added, open the listing as a Site Admin and set its zone to enable bookings. The confirmation is available under **Account → My bookings**. Payment is arranged separately with the hotel.

To cancel, open the Booking from **My bookings** and choose **Cancel booking** before the hotel's local check-in date. The cancelled Booking stays in your history, and its nights become available again.

## Email delivery and error reporting

Add a domain you control in Resend and publish its requested DNS records. After verification, put a sending API key in `RESEND_API_KEY` and set `EMAIL_FROM` to an address on that domain, such as `Stay <bookings@your-domain.example>`. Keep both values on the server. In local development, leaving both unset writes account and Booking emails to `.local-mail/`. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction)

Stay attempts an email after a Booking is first confirmed or cancelled. A provider failure leaves the saved status visible in **My bookings**. Stay records `booking.email.failed` with the reason and request ID. Automated delivery retries are outside this workflow.

Copy `X-Request-Id` from the HTTP response to match it to a JSON log line. Request logs include the method, route template, response status when available, and duration in milliseconds. To report failures to Sentry, create a Node.js project and set its public HTTPS DSN in `SENTRY_DSN`. Sentry receives the request ID, route template, and failure category. Logs and Sentry reports omit raw URLs, request bodies, cookies, credentials, Guest details, and provider error text. [Sentry for Node.js](https://docs.sentry.io/platforms/javascript/guides/node/)

## Project layout and checks

- `client/app/` connects the React Router routes and app layout. Screens, data loading, and feature components live in `client/features/` under Accounts, Listings, and Bookings. Use `client/components/ui/` for shared UI and `client/lib/` for shared browser helpers such as requests and formatting.
- `server/app.ts` connects the Express features in `server/features/`. Follow a request from `*.routes.ts` to its `*.controller.ts`, then to the service for business rules and the repository for database queries. Booking availability lives in the Bookings feature, and Accounts uses Better Auth for authentication rules.
- `server/db/` has the PostgreSQL connection, Drizzle schemas, and shared Room Type locks for bookings and admin edits. SQL migrations are in `server/migrations/`, and the HTTP tests run against PostgreSQL.
- `server/http/` assigns request IDs and records structured diagnostics. The Resend and Sentry adapters live in `server/integrations/`.
- `shared/` has validation schemas and rules used by both the client and server.
- `npm test` runs the `*.test.ts` files against `TEST_DATABASE_URL`. The tests apply migrations, create test accounts, and control email delivery.
- `npm run test:browser` builds the client and runs the Playwright tests in `tests/browser/*.spec.ts` with the same test database. Install Chromium once with `npx playwright install chromium`, or set `STAY_BROWSER_CHANNEL=chrome` to use an installed Google Chrome.
- `npm run typecheck` checks the client, server, and tests. `npm run build` also builds the client.
- `npm run db:generate -- --name your_change` generates a migration after you edit the schema. Review it before running `npm run db:migrate`.

## Run the production build

Set `APP_ORIGIN` to the public HTTPS origin and supply the production database, auth secret, Resend, and Upstash settings. Set `SENTRY_DSN` to enable server error reports. Apply migrations, build the client, and run `NODE_ENV=production npm start`. Express serves the built client and the API on the same origin. If a reverse proxy fronts Express, set `TRUST_PROXY_HOPS` only for a fixed trusted path and configure the proxy to replace client-supplied forwarded headers.
