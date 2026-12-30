# Stay

Stay is a hotel discovery and booking app. Guests can compare room types, search in their own words, reserve a room, and review a completed stay. Site Admins manage hotel listings and inventory.

[Quick start](#quick-start) · [Product walkthrough](#product-walkthrough) · [Architecture](#architecture) · [File structure](#file-structure) · [API endpoints](#api-endpoints) · [Checks](#checks) · [Dark documentation](docs/index.html)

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
npm run db:seed:demo
npm run dev
```

Open [the local app](http://127.0.0.1:5173). `APP_ORIGIN` must match the browser origin. Vite forwards `/api` to Express. The demo seed is optional and accepts only the local `stay` database. It adds 24 fictional hotels in Panjim, Kochi, Jaipur, and Puducherry, each with three bundled photos, two or three room types, and two labeled sample reviews. You can rerun it to fill in missing sample data without duplicating those rows.

### Run with Neon

`neon.ts` declares Postgres and Managed Better Auth. `neon deploy` provisions the services for the linked branch and writes the Neon settings into `.env` when that file exists. Stay keeps Drizzle and its `pg` pool. Application traffic uses the pooled `DATABASE_URL`; `npm run db:migrate` uses `DATABASE_URL_UNPOOLED` when present. Keep `TEST_DATABASE_URL` pointed at a separate test database.

Set `NEON_AUTH_COOKIE_SECRET` to a unique random string of at least 32 characters when `NEON_AUTH_BASE_URL` is present. You can generate it with the same `node` command in the quick start. The Express API proxies the supported auth requests through the Neon SDK and checks the managed session before it reads a guest’s bookings or grants access to the listing editor. It stores a separate Stay profile for each managed identity, preserving the app’s ownership and role rules. Existing local accounts and bookings live in their original database.

Use the branch’s email-code verification mode with shared SMTP for development. For a public deployment, register the HTTPS app origin in Neon’s trusted domains and configure production SMTP for Neon Auth separately from Stay’s Resend booking emails. [Neon connection methods](https://neon.com/docs/connect/choose-connection) · [Auth production checklist](https://neon.com/docs/auth/production-checklist)

```bash
npm run db:migrate
npm run build
npm start
```

`npm start` serves the built frontend and API from Express. For local use, set `APP_ORIGIN` to the host and port you open, for example `http://localhost:3000`. The local demo data remains available when you use the local database configuration.

## Product walkthrough

### Accounts and authentication

Open **Account → Create an account**. Verify your email, then sign in to use **My bookings**. A new account gets the `guest` role. Sign-in creates a session cookie. With Neon Auth, enter the code from your email on **Verify your email**. With the local provider, follow the verification link. **Forgot your password?** sends a single-use link, and setting a new password revokes existing sessions. When local account emails use the development inbox, open the newest message in `.local-mail/`. See [Accounts and sessions](docs/api.md#accounts-and-sessions).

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

Open a hotel to see its three photos, amenities, room types, prices, reviews, and an interactive Leaflet map using OpenStreetMap tiles. A signed-in guest can post one rating and written review per hotel on or after the checkout date in the hotel’s time zone. Cancelled stays do not qualify. The displayed count and average use verified guest reviews. The demo’s sample reviews are labeled. See [Public listings and reviews](docs/api.md#public-listings-and-reviews).

![Hotel page with photo gallery and links to rooms, reviews and location](docs/images/hotel.webp)

| Room options | Guest reviews |
| --- | --- |
| ![Room type cards with price, guest capacity and booking link](docs/images/hotel-rooms.webp) | ![Hotel reviews with verified total, sample labels and review sign-in link](docs/images/reviews.webp) |

![Hotel location displayed on the interactive map](docs/images/hotel-map.webp)

### Book and cancel a stay

Choose **Reserve room** for one room type. Sign in, enter check-in and checkout dates and the party size, then confirm the total. One booking reserves one room from that room type. The checkout date is excluded from the nights charged. The confirmed rate is stored with the booking. Payment is arranged separately with the hotel.

Open **Account → My bookings** to see the confirmation or cancel before the local check-in date begins. The cancelled booking stays in your history and the nights can be reserved again. See [Booking API](docs/api.md#bookings).

| Checkout | Confirmation |
| --- | --- |
| ![Checkout form with dates, guest count and total](docs/images/checkout.webp) | ![Confirmed booking with dates and price breakdown](docs/images/booking-confirmation.webp) |
| **My bookings** | **Cancellation** |
| ![Guest booking history](docs/images/my-bookings.webp) | ![Cancelled booking and its retained record](docs/images/booking-cancelled.webp) |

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

Leave `RESEND_API_KEY` and `EMAIL_FROM` unset in development to write emails to `.local-mail/`. To send real account and booking email, verify a Resend domain and configure the sender on that domain. A booking is saved before its confirmation or cancellation email is attempted. Failures are recorded as `booking.email.failed`. Delivery is attempted once per status change. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction)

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

Set `APP_ORIGIN` to the public HTTPS origin and configure the production database, auth secret, Resend, and Upstash variables from [`.env.example`](.env.example). Configure Cloudinary for listing uploads, Groq for AI search, and Sentry for diagnostics as needed. Express serves the client and API on the same origin. Set `TRUST_PROXY_HOPS` only behind a fixed trusted proxy path that replaces client-supplied forwarded headers.

```bash
npm run db:migrate
npm run build
NODE_ENV=production npm start
```

## Bundled photography

All nine images are available below. The homepage, authentication screens, and fictional listings use bundled hotel photography. [Unsplash license](https://unsplash.com/license)

| | | |
| --- | --- | --- |
| ![Stay homepage hero photograph](client/public/images/stay/hero.webp) | ![Courtyard and pool at dusk](client/public/images/stay/courtyard.webp) | ![Palms beside a hotel pavilion](client/public/images/stay/palms.webp) |
| ![Pool beside a hotel](client/public/images/stay/pool.webp) | ![Hotel retreat by a pool](client/public/images/stay/retreat.webp) | ![Hotel guest room](client/public/images/stay/room.webp) |
| ![Hotel suite](client/public/images/stay/suite.webp) | ![Palm-lined terrace at sunset](client/public/images/stay/terrace.webp) | ![Waterfront hotel](client/public/images/stay/waterside.webp) |
