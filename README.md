# Stay

Stay is a hotel discovery and booking app. Guests can compare room types, search in their own words, reserve a room, and review hotels they have booked. Site Admins manage hotel listings and inventory.

[Quick start](#quick-start) · [App URLs](#app-urls) · [Product walkthrough](#product-walkthrough) · [Architecture](#architecture) · [File structure](#file-structure) · [API endpoints](#api-endpoints) · [Deployment](#production-configuration) · [Checks](#checks) · [Dark documentation](docs/index.html)

![Stay homepage with hotel photography and standard search filters](docs/images/home.webp)

[Mobile homepage](docs/images/home-mobile.webp) · [Site footer](docs/images/footer.webp)

## What is implemented?

- **Double-booking protection.** PostgreSQL locks the Room Type row while checkout checks confirmed bookings for each night and saves the reservation. When two guests compete for the last room, the real-database test expects one `201 Created` and one `409 Conflict`. Retrying the same checkout ID with the original input returns the original booking.
- **AI tool-call evaluations.** Four live Groq cases cover hotel filters and prices, missing dates, dates written in words, and shorthand INR. All four passed on `openai/gpt-oss-20b` during this documentation update. Automated tests also check tool-call handling, provider errors, rate limits, and the browser flow with controlled provider responses.

## Quick start

Use Node.js 22.18 or newer and PostgreSQL. Create `stay` for development and `stay_test` for tests. Separate Neon databases also work. Copy `.env.example`, edit the two connection URLs for your setup, and put the output of the `node` command into `BETTER_AUTH_SECRET` in `.env`.

```bash
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
npm run db:migrate
npm run dev
```

Open [the local app](http://127.0.0.1:5173). For a local `stay` database, you can also run `npm run db:seed:demo`. It adds 24 fictional hotels in Panjim, Kochi, Jaipur, and Puducherry, each with three bundled photos, two or three room types, and two labeled sample reviews. You can rerun it to fill in missing sample data without duplicating those rows. The local demo catalog and the Neon catalog are separate.

## App URLs

| Setup | Frontend in your browser | Express backend | API the browser calls |
| --- | --- | --- | --- |
| Local development with `npm run dev` | `http://127.0.0.1:5173` | `http://127.0.0.1:3000` | `http://127.0.0.1:5173/api` through Vite |
| Local Neon build with `PORT=3174` | `http://localhost:3174` | `http://localhost:3174` | `http://localhost:3174/api` |
| Public deployment | [stay-hotel-demo.vercel.app](https://stay-hotel-demo.vercel.app) | [stay-shanmukha-api.onrender.com](https://stay-shanmukha-api.onrender.com) | `https://stay-hotel-demo.vercel.app/api` through a Vercel rewrite |

Set `APP_ORIGIN` to the exact frontend origin, including the scheme and any port, with no trailing slash. The React app uses relative `/api` URLs. For example, `GET /api/search` returns the search catalog and `GET /api/session` returns the signed-in account or `401`. See the [API reference](docs/api.md).

### Which environment file to edit

| File or setting | What goes there |
| --- | --- |
| `.env` | Local backend values. `npm run dev`, `npm start` and the database scripts read this file. Neon pulls its connection settings here if the file already exists. |
| `.env.example` | Tracked setup template with example values. Copy it when setting up a fresh checkout. |
| `.env.local` | Vite can read this file for frontend development. If Neon puts backend settings here in a fresh checkout, load them into the server environment or place them in `.env`. Keep backend secrets out of `VITE_*` variables. |
| Environment backups | Saved copies of previous local values. The normal app commands load `.env`. |
| Render environment | Live backend configuration and secrets. Set values in the Render service dashboard. |
| Vercel environment | This frontend needs no private database or provider credentials. Its rewrite points to the public Render service URL. |

### Run with Neon

`neon.ts` declares Postgres and Managed Better Auth. `neon deploy` provisions the services for the linked branch and writes the Neon settings into `.env` when that file exists. Stay keeps Drizzle and its `pg` pool. Application traffic uses the pooled `DATABASE_URL`; `npm run db:migrate` uses `DATABASE_URL_UNPOOLED` when present. Keep `TEST_DATABASE_URL` pointed at a separate test database.

Set `NEON_AUTH_COOKIE_SECRET` to a unique random string of at least 32 characters when `NEON_AUTH_BASE_URL` is present. You can generate it with the same `node` command in the quick start. The Express API proxies the supported auth requests through the Neon SDK and checks the managed session before it reads a guest’s bookings or grants access to the listing editor. It stores a separate Stay profile for each managed identity, preserving the app’s ownership and role rules. Existing local accounts and bookings live in their original database.

Use the branch’s email-code verification mode with shared SMTP for development. For a public deployment, register the HTTPS app origin in Neon’s trusted domains and configure production SMTP for Neon Auth separately from Stay’s Resend booking emails. [Neon connection methods](https://neon.com/docs/connect/choose-connection) · [Auth production checklist](https://neon.com/docs/auth/production-checklist)

```bash
npm run db:migrate
npm run build
APP_ORIGIN=http://localhost:3174 PORT=3174 npm start
```

Open [the Neon-backed local build](http://localhost:3174). Express serves the built frontend and the API from that origin. `npm run db:migrate` creates the Stay schema. Hotel listings appear when an admin publishes them. To populate a hosted demo, make sure the Neon CLI is linked to the intended project and production branch, pull that branch’s environment, and run `npm run db:seed:demo -- --neon-production`. The command adds the same fictional catalog as the local demo and skips existing rows on repeat runs.

## Product walkthrough

### Accounts and authentication

Open **Account → Create an account**. With Neon Auth, enter the six-digit code from your email to sign in automatically and open your account or resume your booking. With the local provider, follow the verification link, then sign in. A new account gets the `guest` role. **Forgot your password?** sends a single-use link, and setting a new password revokes existing sessions. When local account emails use the development inbox, open the newest message in `.local-mail/`. See [Accounts and sessions](docs/api.md#accounts-and-sessions).

| Sign in | Create an account |
| --- | --- |
| ![Sign-in page and show-password control](docs/images/sign-in.webp) | ![Registration form with name, email and password](docs/images/sign-up.webp) |
| **Request a reset** | **Set a new password** |
| ![Password reset request form](docs/images/forgot-password.webp) | ![Set a new password form](docs/images/reset-password.webp) |

![Account page with guest details, bookings and sign-out](docs/images/account.webp)

![Neon Auth email verification form with a six-digit code field](docs/images/neon-verify-email.webp)

### Browse and filter hotels

Search by city or address, date range, party size, budget per night, amenities, or beach view. For example, [look for Panjim hotels with Wi-Fi under ₹10,000](http://127.0.0.1:5173/?location=Panjim&amenity=wifi&maxRate=10000). With both dates present, Stay checks inventory on every night. Without dates, it shows matching room types and prices. Each page shows up to nine hotels. The URL preserves filters and page number. See [Search and AI](docs/api.md#search-and-ai).

![Search results with hotel cards and matching room types](docs/images/search.webp)

### Ask AI

Try “Find beach-view hotels in Panjim under ₹10,000 per night with Wi-Fi and parking.” Stay validates and rate-limits the request before Groq calls the `searchHotels` tool. The tool extracts filters. Stay parses dates from the original request, validates the result with Zod, and queries PostgreSQL through the same search service as the form. Requests for availability without dates produce a check-in and check-out prompt. Try ISO dates or a range such as `May 14 to May 16, 2030`.

Set `GROQ_API_KEY` and both Upstash settings to enable AI search. `openai/gpt-oss-20b` is the default. Set `GROQ_MODEL=openai/gpt-oss-120b` to use the larger model. The screenshot uses a controlled tool response so the flow can be reproduced independently of provider quota. [Groq tool use](https://console.groq.com/docs/tool-use/overview) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

![AI search composer with an editable prompt and a follow-up date request](docs/images/ai-search.webp)

### Hotel details and reviews

Open a hotel to see its three photos, amenities, room types, prices, reviews, and an interactive Leaflet map using OpenStreetMap tiles. A signed-in guest can post one rating and written review per hotel as soon as they have a confirmed booking. Reviews stay public while that guest has at least one confirmed booking at the hotel. The count and average use reviews labeled **Verified booking**. The demo’s sample reviews are labeled separately. See [Public listings and reviews](docs/api.md#public-listings-and-reviews).

![Hotel page with photo gallery and links to rooms, reviews and location](docs/images/hotel.webp)

| Room options | Guest reviews |
| --- | --- |
| ![Room type cards with price, guest capacity and booking link](docs/images/hotel-rooms.webp) | ![Review form available to a guest with a confirmed booking](docs/images/reviews.webp) |

![Hotel location displayed on the interactive map](docs/images/hotel-map.webp)

### Book and cancel a stay

Choose **Reserve room** for one room type. Sign in, enter check-in and checkout dates and the party size, then confirm the total. One booking reserves one room from that room type. The checkout date is excluded from the nights charged. The confirmed rate is stored with the booking. Payment is arranged separately with the hotel.

Open **Account → My bookings** and choose **Cancel booking** before the local check-in date begins. Confirm the cancellation on the booking page. The cancelled booking stays in your history and the nights can be reserved again. The booking page also links to the hotel’s review section. See [Booking API](docs/api.md#bookings).

| Checkout | Confirmation |
| --- | --- |
| ![Checkout form with dates, guest count and total](docs/images/checkout.webp) | ![Confirmed booking with dates and price breakdown](docs/images/booking-confirmation.webp) |
| **My bookings** | **Cancellation** |
| ![Guest booking history with a cancellation shortcut](docs/images/my-bookings.webp) | ![Cancelled booking and its retained record](docs/images/booking-cancelled.webp) |

### Create and manage listings

Verify the admin account and sign in once, then grant its role from a trusted terminal with database access. Set the three Cloudinary variables to enable uploads.

```bash
npm run admin:grant -- admin@example.com
```

Open **Account → Site Admin**. Create a draft, enter an address, drop a map pin or enter coordinates, and confirm its time zone. New drafts default to `Asia/Kolkata`. Add exactly three JPEG, PNG, or WebP images up to 5 MB each, and two to four room types, each with at least ten rooms. Draft photo previews require Site Admin access.

After publication, use the listing editor to change room capacity and nightly rates. Capacity must still cover previously confirmed stays. The saved rate on existing bookings is preserved. Use **Archive listing** to remove it from public search and close new checkout while retaining existing booking history. Set a time zone for older published hotels that lack one before they can take bookings. See [Site Admin listings](docs/api.md#site-admin-listings).

![Admin listings with statuses and new draft action](docs/images/admin-list.webp)

| Draft editor | Published listing management |
| --- | --- |
| ![Draft editor with hotel name, address, location and amenities](docs/images/admin-draft.webp) | ![Published room type editor with rates, inventory and archive action](docs/images/admin-published.webp) |

### Email, rate limits and diagnostics

**Signup codes and password resets with Neon Auth** come from the email provider configured on the Neon branch. Shared SMTP uses `auth@mail.myneon.app` for development. Set up custom SMTP and add the exact HTTPS frontend origin to Neon’s trusted domains before going live. Sign up with an inbox you control, enter the code, then sign in. [Neon Auth production checklist](https://neon.com/docs/auth/production-checklist)

**Booking confirmations and cancellations** use the API’s `RESEND_API_KEY` and `EMAIL_FROM`. For example, `EMAIL_FROM="Stay <bookings@your-domain.example>"` uses a sender on a domain you verify in the same Resend account. The local auth provider also uses this mailer for account links. Leaving both values unset in development writes those messages to `.local-mail/`. Booking status is saved before sending, and delivery failures are recorded as `booking.email.failed`. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction)

Upstash sets per-IP limits of 10 account attempts and 5 AI searches per minute. Better Auth has an in-memory limiter for local accounts when Redis is unavailable by configuration. Copy the HTTP `X-Request-Id` to find the request’s structured log. Set `SENTRY_DSN` for optional error reports. Logs and Sentry use the route template and safe failure categories and omit raw URLs, request bodies, cookies, credentials, and provider error text. [Sentry for Node.js](https://docs.sentry.io/platforms/javascript/guides/node/)

## Architecture

![Dark sketch diagram showing the React client, Express layers, database and external providers](docs/diagrams/architecture.svg)

The browser and API share an origin in production. React Router loaders call Express. Controllers parse input, services apply rules, and repositories query PostgreSQL through Drizzle. Shared Zod schemas keep UI and server contracts aligned. Booking availability is derived from room capacity and overlapping confirmed bookings rather than a per-night count stored in Redis.

### Booking concurrency

![Dark sketch diagram showing sequential PostgreSQL row locks and the one success plus one conflict outcome](docs/diagrams/booking.svg)

The transaction uses `SELECT … FOR UPDATE` on the selected Room Type. After the previous holder commits, the next checkout reads the latest confirmed bookings and checks every night in `[checkIn, checkOut)`. Cancellations, inventory edits, and archiving use the same locks. A unique key on guest and checkout ID protects against duplicate submissions, including a simultaneous retry sent to another room type. See [inventory lock code](server/db/room-inventory.ts), [booking service](server/features/bookings/booking.service.ts), and [concurrent booking tests](server/bookings.test.ts).

### AI search flow

![Dark sketch diagram showing the five steps from prompt validation through Groq to database-backed search](docs/diagrams/ai-search.svg)

The model produces a search plan. Stay checks the tool output, derives calendar dates locally, and asks for missing dates or runs the regular search. The AI endpoint does not write listings, accounts, or reservations. The live evaluation focuses on filter interpretation and date behavior; the HTTP and browser suites cover result retrieval and the product flow. See the [Groq adapter](server/integrations/groq-search.ts) and [evaluation cases](server/eval-ai-search.ts).

## File structure

![Dark sketch diagram showing the client, server, shared contracts, tests and docs folders](docs/diagrams/folders.svg)

```text
Stay/
├── client/
│   ├── app/                     React Router, layout, header and footer
│   ├── components/ui/           Shared input, button, card and pagination
│   ├── features/
│   │   ├── accounts/            Sign-in, registration, reset and profile
│   │   ├── bookings/            Checkout, history and booking details
│   │   └── listings/            Browse, AI, hotels, reviews and admin editor
│   ├── lib/                     Browser HTTP and currency/date helpers
│   └── public/images/stay/       Bundled hotel photography
├── server/
│   ├── app.ts                   API composition and error handling
│   ├── index.ts                 Startup, providers and runtime configuration
│   ├── features/                Accounts, bookings, listings and search
│   ├── db/                      Drizzle schemas, database and inventory locks
│   ├── http/                    Request validation and diagnostics
│   ├── integrations/            Groq, Resend and Sentry adapters
│   ├── migrations/              Versioned PostgreSQL SQL
│   ├── *.test.ts                 HTTP and integration tests
│   └── eval-ai-search.ts         Live Groq evaluation
├── shared/                      Zod contracts and shared domain rules
├── tests/browser/               Playwright user journeys
├── docs/                        API reference, screenshots and diagrams
├── .env.example                 Environment variable names and local examples
└── AGENTS.md                    Contributor workflow
```

## API endpoints

The tables in the [API reference](docs/api.md) document all 36 explicit endpoints, including HTTP methods, authentication, inputs, success bodies, and specific errors. The examples show path and query parameters, raw image uploads, redirects, and JSON request and response types.

| Group | Routes |
| --- | --- |
| [Accounts and sessions](docs/api.md#accounts-and-sessions) | `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`, `POST /api/auth/send-verification-email`, `GET /api/auth/verify-email`, `POST /api/auth/request-password-reset`, `GET /api/auth/reset-password/:token`, `POST /api/auth/reset-password`, `GET /api/auth/config`, `POST /api/auth/email-otp/verify-email`, `POST /api/auth/email-otp/send-verification-otp`, `GET /api/session`, `GET /api/admin/access` |
| [Public listings and reviews](docs/api.md#public-listings-and-reviews) | `GET /api/listings`, `GET /api/listings/:id`, `GET /api/listings/:id/reviews`, `POST /api/listings/:id/reviews` |
| [Site Admin listings](docs/api.md#site-admin-listings) | `GET /api/admin/listings`, `POST /api/admin/listings`, `GET /api/admin/listings/:id`, `PUT /api/admin/listings/:id`, `POST /api/admin/listings/:id/photos`, `GET /api/admin/listings/:id/photos/:photoId/preview`, `DELETE /api/admin/listings/:id/photos/:photoId`, `PATCH /api/admin/listings/:id/time-zone`, `PATCH /api/admin/listings/:id/room-types/:roomTypeId`, `POST /api/admin/listings/:id/publish`, `POST /api/admin/listings/:id/archive` |
| [Bookings](docs/api.md#bookings) | `GET /api/bookings/checkout/:roomTypeId`, `POST /api/bookings`, `GET /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings/:id/cancel` |
| [Search and AI](docs/api.md#search-and-ai) | `GET /api/search`, `GET /api/search/ai`, `POST /api/search/ai` |

## Checks

| Command | What it verifies |
| --- | --- |
| `npm test` | HTTP and integration tests with `TEST_DATABASE_URL`, including competing checkout and admin edits, account sessions, reviews, and AI error handling. |
| `npm run test:browser` | Builds the client and runs Playwright. Install Chromium with `npx playwright install chromium` or use installed Chrome via `STAY_BROWSER_CHANNEL=chrome`. |
| `npm run typecheck` | Checks TypeScript across the browser, server, and tests. |
| `npm run build` | Runs the type check and builds `client/dist/`. |
| `npm run eval:ai-search` | Uses the configured `GROQ_MODEL` and makes one live Groq tool call for each of the four evaluation prompts. Requires `GROQ_API_KEY`. |
| `npm run db:generate -- --name your_change` | Generates a migration from schema changes. Review it before applying `npm run db:migrate`. |

## Production configuration

Neon hosts Postgres and managed authentication. A public deployment also needs a web host for Express and the frontend. The current production build serves both from one Express process. Use the public URLs assigned by your host in place of the examples above.

### Render web service

Connect the repository root as a Node web service and use a Node version that satisfies `package.json`. Set the build command to `npm ci --include=dev && npm run build` and the start command to `npm start`. Set `NODE_ENV=production` and `HOST=0.0.0.0`. Render supplies `PORT`, which Express already reads. If Render serves the frontend too, set `APP_ORIGIN` to its HTTPS URL. Run `npm run db:migrate` against the target branch when applying schema changes. [Render Express guide](https://render.com/docs/deploy-node-express-app) · [Render web service settings](https://render.com/docs/web-services)

| Render settings | Purpose |
| --- | --- |
| `NODE_ENV=production`, `HOST=0.0.0.0`, `APP_ORIGIN` | Production mode, Render network binding, and the public browser origin. |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Pooled Neon URL for the server and direct Neon URL for migrations. |
| `BETTER_AUTH_SECRET`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` | The server requires `BETTER_AUTH_SECRET`. For managed auth, add the branch’s Auth URL and a separate random cookie secret. Both secrets need at least 32 characters. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Required at production startup. Use a sending key and a sender on a verified domain. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Required at production startup for distributed rate limits. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Optional AI hotel search. The model defaults to `openai/gpt-oss-20b`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional group. Use the Cloud Name shown on the Cloudinary dashboard and a key pair from that product environment. All three are needed to upload listing photos. |
| `SENTRY_DSN` | Optional server error reporting. |

`TEST_DATABASE_URL` belongs in local testing or CI. Set `TRUST_PROXY_HOPS` only after checking the fixed trusted proxy path and how it replaces client-supplied forwarded headers. See the [environment template](.env.example).

### Vercel frontend

[`vercel.json`](vercel.json) builds the frontend into `client/dist` and proxies `/api` to the live Render service before applying the React Router fallback. Keeping `/api` on the Vercel origin lets session cookies and same-origin writes work together. For another deployment, update the Render hostname in `vercel.json`, set Render’s `APP_ORIGIN` to the exact Vercel HTTPS frontend origin, and add that origin to Neon’s trusted domains. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel rewrites](https://vercel.com/docs/routing/rewrites) · [Neon trusted domains](https://neon.com/docs/auth/guides/configure-domains)

After deployment, load the homepage and a direct frontend route such as `/sign-in`, then check `/api/search` from the frontend origin. Test signup, code delivery to a real inbox, sign-in, password reset, and booking email on the public URL. Test listing photo uploads if Cloudinary is enabled.

## Bundled photography

All nine images are available below. The homepage, authentication screens, and fictional listings use bundled hotel photography. [Unsplash license](https://unsplash.com/license)

| | | |
| --- | --- | --- |
| ![Stay homepage hero photograph](client/public/images/stay/hero.webp) | ![Courtyard and pool at dusk](client/public/images/stay/courtyard.webp) | ![Palms beside a hotel pavilion](client/public/images/stay/palms.webp) |
| ![Pool beside a hotel](client/public/images/stay/pool.webp) | ![Hotel retreat by a pool](client/public/images/stay/retreat.webp) | ![Hotel guest room](client/public/images/stay/room.webp) |
| ![Hotel suite](client/public/images/stay/suite.webp) | ![Palm-lined terrace at sunset](client/public/images/stay/terrace.webp) | ![Waterfront hotel](client/public/images/stay/waterside.webp) |
