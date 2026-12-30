# Stay API reference

[Back to the walkthrough](../README.md)

## Conventions

For local requests use `http://127.0.0.1:5173`. Replace `:id`, `:roomTypeId`, `:photoId`, and `:token` with real values. JSON writes use `Content-Type: application/json`. Photo upload uses a raw image body. Use the session cookie set by sign-in for authenticated requests. For writes that require a same-origin request, send `Origin` equal to `APP_ORIGIN`. The browser supplies it on the app’s POST, PUT, PATCH and DELETE requests. The API returns an `X-Request-Id` for tracing.

Listing, room type, checkout, review, and photo IDs are UUID strings. Booking dates are `YYYY-MM-DD` in the hotel’s time zone, and checkout is exclusive. Amounts named `*Paise` are integer paise. For example, `325000` is ₹3,250. The `maxRate` search query uses rupees. `204` means successful with an empty body; `302` means follow `Location`. Tables list expected route-specific errors. An unexpected server failure can also return `500`.

### Error responses

Most Stay endpoints return the same JSON shape. The status code distinguishes the failure.

```json
{
  "message": "Sign in to continue."
}
```

Better Auth endpoints under `/api/auth/` may return a library `code` alongside `message`; Stay’s rate-limit or availability responses use the simpler shape. Auth email endpoints can instead redirect the browser with an `error` query parameter. Here is a library example.

```json
{
  "code": "INVALID_EMAIL_OR_PASSWORD",
  "message": "Invalid email or password"
}
```

| HTTP status | Meaning and representative response |
| --- | --- |
| `400 Bad Request` | Malformed JSON, invalid parameters or invalid input on account, listing, and search routes. Example `{"message":"The request is not valid JSON."}`. |
| `401 Unauthorized` | Missing account session or rejected credentials. Example `{"message":"Sign in to continue."}`. |
| `403 Forbidden` | Wrong origin, missing Site Admin role, unverified account, or ineligible review. Example `{"message":"Site Admin access is required."}`. |
| `404 Not Found` | Unknown route, existing resource outside the caller’s access, or unavailable resource. Example `{"message":"Booking not found."}`. |
| `409 Conflict` | Sold-out inventory, changed rate, reused checkout ID with different input, duplicate review, or incompatible listing state. Example `{"message":"You have already reviewed this hotel."}`. |
| `413 Payload Too Large` | Payload exceeded the route limit. Example `{"message":"The Booking request is too large."}`. |
| `415 Unsupported Media Type` | Invalid photo MIME or bytes, or compressed image upload. Example `{"message":"Choose a JPEG, PNG, or WebP photo."}`. |
| `422 Unprocessable Content` | A listing does not meet publish rules, or booking or review input fails validation. Example `{"message":"Add exactly three photos before publishing."}`. |
| `429 Too Many Requests` | An account or AI request hit a limit. Stay’s rate limiter sets `Retry-After` in seconds. |
| `500 Internal Server Error` | Unexpected failure. Example `{"message":"Something went wrong. Please try again shortly."}`. |
| `502 Bad Gateway` | The photo provider could not save the image. Example `{"message":"The photo service could not save that image. Try again."}`. |
| `503 Service Unavailable` | A required provider, limiter, or provider configuration is unavailable. Example `{"message":"AI search is temporarily unavailable. You can still use the hotel filters."}`. |

## Accounts and sessions

Use verified email/password accounts. Registration requires a name of 1–100 characters, a valid email of up to 254 characters, and a password of 12–128 characters. Role assignment is separate from registration. The app uses same-origin requests and callbacks. Auth rate limits apply to sign-up, sign-in, verification, resend, reset request, and reset submission. The local provider sends verification links. Neon Auth sends codes using the branch’s email provider.

| Method and path | Input example | Success | Route-specific failures |
| --- | --- | --- | --- |
| `POST /api/auth/sign-up/email` | `{"name":"Anita Patel","email":"anita@example.com","password":"example-password","callbackURL":"/sign-in?verified=1"}`. Optional `callbackURL`, `image`, `rememberMe`. | `200` [Sign-up response](#authentication-response-examples) and a verification email for the new account. | `400` invalid fields, `403` forbidden callback or origin, `429` limited, `503` limiter unavailable. |
| `POST /api/auth/sign-in/email` | `{"email":"anita@example.com","password":"example-password"}`. Optional `callbackURL` and `rememberMe`. | `200` [Sign-in response](#authentication-response-examples) and `Set-Cookie`. With a callback, the response also has `Location`. | `400` invalid fields, `401` invalid credentials, `403` email unverified or origin forbidden, `429`, `503`. |
| `POST /api/auth/sign-out` | Session cookie if signed in. No body for this app. | `200` `{"success":true}` and cookie cleared. | `403` rejected origin. |
| `POST /api/auth/send-verification-email` | `{"email":"anita@example.com","callbackURL":"/sign-in?verified=1"}`. Callback optional. | `200` `{"status":true}`. An unsigned request can receive the same response even when no email is sent. | `400` invalid email or signed-in email mismatch/already verified, `403` rejected origin or callback, `429`, `503`. |
| `GET /api/auth/verify-email` | `?token=example-token&callbackURL=%2Fsign-in%3Fverified%3D1`. Callback optional. | `302` with `Location: /sign-in?verified=1`, or `200` `{"status":true,"user":null}` without a callback. | `400` missing token, `401` invalid/expired token without a callback, or `302` with an `error` query parameter for the callback. Untrusted callback returns `403`. |
| `POST /api/auth/request-password-reset` | `{"email":"anita@example.com","redirectTo":"/reset-password"}`. Supply `redirectTo` for the app flow. | `200` [Reset request response](#authentication-response-examples), including for an unknown email. | `400` invalid email, `403` rejected origin/redirect, `429`, `503`. |
| `GET /api/auth/reset-password/:token` | `GET /api/auth/reset-password/example-token?callbackURL=%2Freset-password`. | `302` with `Location: /reset-password?token=example-token`. | Missing callback or invalid/expired token redirects with `error=INVALID_TOKEN`. Untrusted callback returns `403`. |
| `POST /api/auth/reset-password` | `{"token":"example-token","newPassword":"new-example-password"}`. Put the token in the JSON body for Stay. | `200` `{"status":true}` and old sessions revoked. | `400` invalid, expired, or consumed token or invalid password, `403` rejected origin, `429`, `503`. |
| `GET /api/auth/config` | Public; no query or body. | `200` `{"verification":"code"}` for Neon Auth, `{"verification":"link"}` for local auth. | — |
| `POST /api/auth/email-otp/verify-email` | Neon Auth only. `{"email":"anita@example.com","otp":"123456"}` with same-origin `Origin`. | `200` with `status: true`, the verified `user`, and a session `token` plus `Set-Cookie` when verification signs the guest in. The token is `null` when Neon does not create a session. | `400` invalid or expired code or malformed body, `403` wrong origin, `404` unavailable in local mode, `413` over 8 KB, `429` limited, `503` limiter unavailable. |
| `POST /api/auth/email-otp/send-verification-otp` | Neon Auth only. `{"email":"anita@example.com","type":"email-verification"}` with same-origin `Origin`. | `200` `{"success":true}` when Neon accepts the request. | `400` invalid input, `403` wrong origin, `404` unavailable in local mode, `413` over 8 KB, `429` limited, `503` limiter unavailable. |
| `GET /api/session` | Session cookie; no query or body. | `200` `{"name":"Anita Patel","email":"anita@example.com","role":"guest"}`. Role is `guest` or `site-admin`. | `401` no valid session. |
| `GET /api/admin/access` | Site Admin session cookie; no query or body. | `204` empty body. | `401` no session, `403` caller is a guest. |

### Authentication response examples

**Sign-up, `200`.** The cookie is issued later, when the verified guest signs in.

```json
{
  "token": null,
  "user": {
    "id": "example-user-id",
    "name": "Anita Patel",
    "email": "anita@example.com",
    "emailVerified": false,
    "image": null,
    "createdAt": "2030-01-06T11:30:00.000Z",
    "updatedAt": "2030-01-06T11:30:00.000Z",
    "role": "guest"
  }
}
```

**Sign-in, `200`.** This example has no callback. `user` has the same fields as above. A callback adds `url` and sets `redirect` to `true`. The token shown here stands for a private value.

```json
{
  "redirect": false,
  "token": "example-session-token",
  "user": {
    "id": "example-user-id",
    "name": "Anita Patel",
    "email": "anita@example.com",
    "emailVerified": true,
    "image": null,
    "createdAt": "2030-01-06T11:30:00.000Z",
    "updatedAt": "2030-01-06T11:31:00.000Z",
    "role": "guest"
  }
}
```

**Password reset request, `200`.** The response is the same for known and unknown email addresses.

```json
{
  "status": true,
  "message": "If this email exists in our system, check your email for the reset link"
}
```

## Public listings and reviews

Use search to filter and paginate. The listing endpoints below give the published catalog and detail pages. Review summaries can include the session when deciding whether the caller can post.

| Method and path | Input | Success | Route-specific failures |
| --- | --- | --- | --- |
| `GET /api/listings` | Public; no query or body. | `200` array of [ListingSummary](#listing-response-examples); empty `[]` when no hotels are published. | — |
| `GET /api/listings/:id` | Public; listing UUID. | `200` [ListingDetail](#listing-response-examples). | `404` invalid UUID, missing, draft, or archived listing. |
| `GET /api/listings/:id/reviews` | Listing UUID; optional session cookie. | `200` [ListingReviews](#review-response-example), `Cache-Control: private, no-store`. | `404` invalid UUID or listing is missing or unpublished. |
| `POST /api/listings/:id/reviews` | Listing UUID, account cookie and `Origin`. `{"rating":5,"comment":"The room was quiet and comfortable."}`. Rating is an integer 1–5 and comment is 1–1000 characters after trimming. | `201` `{"id":"c5e9962b-f1d5-4c64-b083-aaf46382ef5b"}`. A confirmed booking qualifies immediately. | `400` malformed JSON, `401` no session, `403` wrong origin or no confirmed booking, `404` unavailable listing, `409` already reviewed, `413` over 8 KB, `422` invalid input. |

### Listing response examples

**ListingSummary.** `coverUrl` is a URL, a bundled photo path, or `null`. The public collection contains only `published`; the admin collection also uses `draft` and `archived` and returns `coverUrl: null`.

```json
{
  "id": "8a73d150-e1c6-4f33-9be0-000000000001",
  "name": "Casa Brisa",
  "status": "published",
  "city": "Panjim",
  "address": "Panjim, Goa",
  "coverUrl": "/images/stay/palms.webp"
}
```

**ListingDetail.** Each photo has an `id` and `url`. Each room type has the same fields as the draft input plus an `id`. The example keeps array items short; published listings have three photos and two to four room types. `timeZone` and `pin` can be null. Draft photos use authenticated preview URLs.

```json
{
  "id": "8a73d150-e1c6-4f33-9be0-000000000001",
  "name": "Casa Brisa",
  "status": "published",
  "city": "Panjim",
  "address": "Panjim, Goa",
  "timeZone": "Asia/Kolkata",
  "pin": { "latitude": 15.4989, "longitude": 73.8278 },
  "amenities": ["wifi", "parking", "breakfast", "pool"],
  "photos": [
    { "id": "4078baae-80f0-4f43-9dab-06e09c05916b", "url": "/images/stay/palms.webp" }
  ],
  "roomTypes": [
    {
      "id": "f7d54409-da02-4d26-821b-89052d44914c",
      "name": "Classic Room",
      "capacity": 12,
      "maxPartySize": 2,
      "nightlyRatePaise": 325000,
      "beachView": false
    }
  ]
}
```

### Review response example

**ListingReviews.** `average` is `null` when there are no verified reviews, even if sample entries exist. `viewer` is `sign-in`, `stay-required`, `eligible`, or `reviewed`. `stay-required` means the signed-in guest needs a confirmed booking. A guest’s review is visible only while they have a confirmed booking at the hotel. There are up to 12 recent entries, with verified reviews first. Public review entries omit guest identifiers and email addresses.

```json
{
  "average": 5,
  "count": 1,
  "viewer": "reviewed",
  "entries": [
    {
      "id": "c5e9962b-f1d5-4c64-b083-aaf46382ef5b",
      "rating": 5,
      "comment": "The room was quiet and comfortable.",
      "date": "2030-01-14",
      "sample": false
    }
  ]
}
```

## Site Admin listings

All routes below require a Site Admin session. Missing session returns `401`, and a guest role returns `403`. Writes require the same-origin `Origin` header. A path referring to a nonexistent resource or an invalid UUID returns `404` unless noted. The create, save, and patch JSON routes limit request bodies to 32 KB.

| Method and path | Input | Success | Other route-specific failures |
| --- | --- | --- | --- |
| `GET /api/admin/listings` | No query or body. | `200` array of [ListingSummary](#listing-response-examples). | — |
| `POST /api/admin/listings` | `{"name":"Panjim Courtyard"}`. Name 1–120 characters. | `201` `{"id":"8a73d150-e1c6-4f33-9be0-000000000001"}`. | `400` invalid or malformed input, `413` too large. |
| `GET /api/admin/listings/:id` | Listing UUID. | `200` [ListingDetail](#listing-response-examples), including draft preview URLs when applicable. | `404` missing listing. |
| `PUT /api/admin/listings/:id` | Listing UUID and the [draft input](#save-a-draft). | `204` empty; replaces the editable details and room type list. | `400` malformed or invalid fields, `409` already published or archived, `413` too large. |
| `POST /api/admin/listings/:id/photos` | Draft UUID; raw JPEG, PNG or WebP bytes and matching `Content-Type`. Up to 5 MB. | `201` `{id, url}`. Example `url` is `/api/admin/listings/<listing-id>/photos/<photo-id>/preview`. | `409` non-draft or all three slots are occupied, `413` too large, `415` unusable or compressed image, `502` upload failed, `503` image provider unconfigured. |
| `GET /api/admin/listings/:id/photos/:photoId/preview` | Listing and photo UUIDs. No JSON. | `302` with an image URL in `Location`. | `404` photo not found on listing, `503` image provider unconfigured. |
| `DELETE /api/admin/listings/:id/photos/:photoId` | Draft and photo UUIDs; no body. | `204` empty. | `404` photo or listing missing, `409` listing no longer a draft, `503` image provider unconfigured. |
| `PATCH /api/admin/listings/:id/time-zone` | Listing UUID; `{"timeZone":"Asia/Kolkata"}`. Fills a missing zone on a published listing. | `204` empty. | `400` invalid zone or malformed JSON, `409` no eligible published listing with a missing zone, `413` too large. |
| `PATCH /api/admin/listings/:id/room-types/:roomTypeId` | Listing and room type UUIDs; `{"capacity":12,"nightlyRatePaise":375000}`. Provide at least one of the two fields. | `204` empty. | `400` invalid body or capacity below 10, `404` room type missing or belongs to another listing, `409` listing not published or new capacity conflicts with confirmed nights, `413` too large. |
| `POST /api/admin/listings/:id/publish` | Draft UUID; no body. Requires address, pin, time zone, exactly three photos, and two to four room types with ten or more rooms each. | `200` `{"id":"8a73d150-e1c6-4f33-9be0-000000000001","status":"published"}`. | `404` missing listing, `409` no longer a draft, `422` publication requirements incomplete. |
| `POST /api/admin/listings/:id/archive` | Listing UUID; no body. | `204` empty, including when already archived. | `404` missing listing, `409` draft must be published before archiving. |

### Save a draft

Use `PUT /api/admin/listings/:id`. `city` and `address` can be empty during drafting, `pin` can be `null`, and `timeZone` is optional. Amenities are `wifi`, `parking`, `breakfast`, `pool`, `air-conditioning`, and `restaurant`. Room names must be distinct within a listing, with up to four room types in a draft. Rates and capacities must be positive integers.

```json
{
  "name": "Panjim Courtyard",
  "city": "Panjim",
  "address": "12 Bay Road, Panjim, Goa",
  "timeZone": "Asia/Kolkata",
  "pin": { "latitude": 15.4989, "longitude": 73.8278 },
  "amenities": ["wifi", "parking"],
  "roomTypes": [
    { "name": "Classic Room", "capacity": 12, "maxPartySize": 2, "nightlyRatePaise": 350000, "beachView": false },
    { "name": "Sea View Suite", "capacity": 10, "maxPartySize": 4, "nightlyRatePaise": 600000, "beachView": true }
  ]
}
```

A photo upload sends the file bytes directly. Run this with an authenticated admin cookie jar, the UUID of your draft in `STAY_LISTING_ID`, and a local WebP file. For a command-line session, `curl -c stay-cookies.txt` saves the cookie from the sign-in endpoint. Keep the cookie jar private.

```bash
curl -i -b stay-cookies.txt \
  -H 'Origin: http://127.0.0.1:5173' \
  -H 'Content-Type: image/webp' \
  --data-binary @hotel.webp \
  "http://127.0.0.1:5173/api/admin/listings/${STAY_LISTING_ID}/photos"
```

## Bookings

Every booking route needs an account cookie. The `POST` routes also need `Origin`. An account can read or cancel only its own bookings. An attempt to access another guest’s booking returns the same `404` as an unknown booking.

| Method and path | Input | Success | Route-specific failures |
| --- | --- | --- | --- |
| `GET /api/bookings/checkout/:roomTypeId` | Room type UUID; no query or body. | `200` [CheckoutRoom](#booking-examples), the current rate and hotel-local date. | `401` no session, `404` missing or unpublished room, `409` hotel has no time zone. |
| `POST /api/bookings` | [CreateBooking input](#booking-examples) with a fresh `checkoutId` for a new checkout. | `201` [BookingView](#booking-examples). An exact retry by the same guest returns `200` with the existing booking. | `400` malformed JSON, `401` no session, `403` origin, `404` unavailable room, `409` sold out, rate changed, missing time zone, or the checkout ID is tied to different input, `413` over 8 KB, `422` invalid dates or party size. |
| `GET /api/bookings` | Session cookie; no query or body. | `200` array of [BookingView](#booking-examples) entries with `canCancel: boolean`, including cancelled bookings. Returns `[]` when none exist. | `401` no session. |
| `GET /api/bookings/:id` | Booking UUID. | `200` [BookingView](#booking-examples) plus `canCancel: boolean` and `reviewHotelId: string \| null`. | `401` no session, `404` missing or belongs to another guest. |
| `POST /api/bookings/:id/cancel` | Booking UUID; no body. | `200` [BookingView](#booking-examples) with `status: "cancelled"`. A repeat before check-in returns the same cancelled record. | `401` no session, `403` origin, `404` missing or belongs to another guest, `409` cancellation window closed. |

### Booking examples

**CheckoutRoom, `200`.** `today` is the date at the hotel.

```json
{
  "hotelId": "8a73d150-e1c6-4f33-9be0-000000000001",
  "hotelName": "Casa Brisa",
  "roomTypeId": "f7d54409-da02-4d26-821b-89052d44914c",
  "roomTypeName": "Classic Room",
  "maxPartySize": 2,
  "nightlyRatePaise": 325000,
  "timeZone": "Asia/Kolkata",
  "today": "2030-01-06"
}
```

**CreateBooking input.** Use the rate from checkout and pass a UUID you generate once for that checkout. Use a check-in date on or after `today` and a checkout after check-in.

```json
{
  "checkoutId": "2e7c811e-54a4-42c2-9a8c-a25f35f47fc5",
  "roomTypeId": "f7d54409-da02-4d26-821b-89052d44914c",
  "checkIn": "2030-01-12",
  "checkOut": "2030-01-14",
  "partySize": 2,
  "expectedNightlyRatePaise": 325000
}
```

**BookingView, `201` for a new booking.** Confirmation and cancellation use the same fields. The history and detail routes add `canCancel`, which is true before the hotel’s check-in date for confirmed bookings. The detail route adds `reviewHotelId` when the booking is confirmed and the hotel is published.

```json
{
  "id": "f035b4bb-3cbe-4f13-b5a6-03a387e9f47c",
  "hotelName": "Casa Brisa",
  "roomTypeName": "Classic Room",
  "checkIn": "2030-01-12",
  "checkOut": "2030-01-14",
  "partySize": 2,
  "nightlyRatePaise": 325000,
  "nights": 2,
  "totalPaise": 650000,
  "status": "confirmed"
}
```

A competing booking that loses the last room receives `409`.

```json
{
  "message": "This Room Type is sold out for at least one of those nights. Try different dates or another room."
}
```

## Search and AI

| Method and path | Input | Success | Route-specific failures |
| --- | --- | --- | --- |
| `GET /api/search` | [Search query](#search-parameters). No account required. | `200` [SearchResults](#search-response-example). | `400` invalid query or incomplete date pair. |
| `GET /api/search/ai` | No query or body. | `200` `{"enabled":true}` or `{"enabled":false}` based on server configuration. | — |
| `POST /api/search/ai` | Same-origin `Origin` and `{"prompt":"Find hotels in Panjim under ₹10,000 with Wi-Fi"}`. No account required. Prompt is 1–400 characters after trimming. | `200` [AI response](#ai-response-examples) with either `kind: "needs-dates"` or `kind: "results"`. | `400` malformed, invalid or disallowed prompt, `403` origin, `413` over 4 KB, `429` rate limit, `503` AI disabled, unavailable, or invalid provider response. |

### Search parameters

| Query parameter | Format and example |
| --- | --- |
| `location` | City or address text, up to 100 characters. Example `Panjim`. |
| `amenity` | Repeat per amenity. Example `amenity=wifi&amenity=parking`. Uses the amenity identifiers from [draft input](#save-a-draft). |
| `checkIn`, `checkOut` | Send both ISO dates or omit both. Example `2030-01-12` and `2030-01-14`. |
| `partySize` | Positive integer. Example `2`. |
| `maxRate` | Positive rupees per night with up to two decimals. Example `10000`. |
| `beachView` | Literal `true` or omit. |
| `page` | Positive integer; defaults to 1. Too-large pages clamp to the last page. |

```bash
curl 'http://127.0.0.1:5173/api/search?location=Panjim&amenity=wifi&maxRate=10000&beachView=true&page=1'
```

### Search response example

`hotels` contains up to nine entries. Each hotel only includes room types that match the search. `total` is the count before pagination; zero matches produce `hotels: []`, `page: 1`, and `totalPages: 1`. `availabilityChecked` is true when a date pair supplied the availability check.

```json
{
  "hotels": [
    {
      "id": "8a73d150-e1c6-4f33-9be0-000000000001",
      "name": "Casa Brisa",
      "city": "Panjim",
      "address": "Panjim, Goa",
      "coverUrl": "/images/stay/palms.webp",
      "roomTypes": [
        { "id": "f7d54409-da02-4d26-821b-89052d44914c", "name": "Sea View Suite", "nightlyRatePaise": 540000, "maxPartySize": 4, "beachView": true }
      ]
    }
  ],
  "page": 1,
  "totalPages": 1,
  "total": 1,
  "availabilityChecked": false
}
```

### AI response examples

`filters` always has an `amenities` array. Optional fields are `location`, `maxNightlyRatePaise`, `partySize`, `beachView: true`, and `dates: { checkIn, checkOut }`.

**Needs dates, `200`.** For “Are any rooms available in Kochi with breakfast?”, keep the returned filters and collect both dates before requesting regular search.

```json
{
  "kind": "needs-dates",
  "filters": { "location": "Kochi", "amenities": ["breakfast"] }
}
```

**Results, `200`.** The `results` property has the regular search response type. This example has no matches.

```json
{
  "kind": "results",
  "filters": { "location": "Panjim", "amenities": ["wifi"], "maxNightlyRatePaise": 1000000 },
  "results": { "hotels": [], "page": 1, "totalPages": 1, "total": 0, "availabilityChecked": false }
}
```
