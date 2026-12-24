# RideZuzu — Airport Transfer Booking App

A full-stack luxury airport pickup, drop-off and chauffeur booking platform built with **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS v4**, **Framer Motion**, **Cloudflare D1**, **Stripe**, **Google Maps** and **AirLabs** flight tracking.

It runs with **zero API keys**. `npm run dev` keeps bookings in the browser; `npm run preview` uses a local copy of the real database, including accounts. Prices are always calculated on the server.

## Features

| Area | What it does |
| --- | --- |
| `/` | Live quote form linked to an animated service-area map, plus the most-booked vehicles |
| `/fleet` | Vehicle showcase with category tabs, swipe and a scrollable picker |
| `/rates` | Airport tabs, map and scrollable flat-rate list |
| `/services` | Service tabs and an interactive flight-delay demo |
| `/faq` | Searchable questions by topic |
| `/book` | 4-step booking: Trip Details → Vehicle & Extras → Contact & Flight → Review & Pay (Stripe or "Email me this quote") |
| `/track` | Booking lookup by reference + email/phone, live status timeline, driver details, flight status, pay-later and 24-hour cancellation |
| `/admin` | Dispatch, for approved staff: filters, search, assign driver/vehicle, change status, override fares, CSV export, fleet, flat rates. The owner also approves accounts under **Team** |
| `/driver` | Each approved driver sees only their own rides: En Route → Arrived → On Board → Completed, one-tap navigation. `/driver/rides/[id]` opens one ride |

**Services:** To the Airport/Station, From the Airport/Station (flight tracked), Hourly (3-hour minimum), Point-to-Point. One-way or round trip. Extras: Meet & Greet (+$25), child seats (+$15 each).

**Pricing** (`lib/pricing.ts`, called only on the server):

1. Hourly: `max(hours, min_hours) × hourly_rate`
2. Airport transfer: flat rate from `flat_rates (airport_code, city_zone, vehicle_class_id)`, same in both directions
3. Unlisted address / point-to-point: `base_fare + miles × per_mile_rate`
4. Round trip ×2 (not hourly)
5. Extras added last

The Stripe PaymentIntent amount is always recomputed on the server (`/api/stripe/payment-intent`). The browser never sends a price.

**Cancellation policy** (`lib/policy.ts`): full refund at least 24 hours before pickup. 100% refund at any time if the airline cancels the flight. Inside 24 hours the ride can be cancelled but is non-refundable.

## Quick start

Requires Node.js 22 or newer.

```bash
npm install
npm run dev       # design work; bookings stay in the browser, no accounts
npm run preview   # the full app with a local database, on http://localhost:3000
```

Codespaces runs `npm run preview` automatically.

## Accounts and access

There are no shared passcodes. Everyone has their own account, which is useless until the owner approves it.

| Role | Can do |
| --- | --- |
| `driver` | See and update only rides assigned to them. No fares or customer email |
| `staff` | Dispatch: all bookings, drivers, vehicles and flat rates |
| `owner` | Everything staff can do, plus approve, decline and turn off accounts and create password links |

- Drivers sign up at `/driver`, staff at `/admin`. The owner approves them under **Team**.
- A driver can't be approved until they send their license (both sides), insurance, registration and car photos, with none expired. A waiting driver can sign in, but only to add their own documents.
- Only the driver and the owner can open those files; staff can't. They're stored in D1 (`driver_documents`), photos are resized in the browser first, and declining a driver deletes them. Approved drivers replace files at `/driver/documents`.
- The server reads role, approval and ride ownership from the database on every request. Driver queries filter on `driver_id`, so another driver's link returns the same "not found" as a ride that doesn't exist.
- Passwords are hashed with PBKDF2. Session and reset tokens are stored only as hashes. Sign-in attempts are limited.

**First owner:** sign up at `/admin`, then run this once in the D1 console (Cloudflare → Storage & databases → D1 → ridezuzu → Console) with your own email:

```sql
UPDATE accounts SET role = 'owner', status = 'approved' WHERE email = 'you@example.com';
```

Check the access rules with `npm run preview` in one terminal and `npm run test:access` in another.

## Going live

Copy the env template and fill in what you have. Every integration is independent.

```bash
cp .env.example .env.local
```

| Variable | Enables |
| --- | --- |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Real card payments and refunds |
| `GEOAPIFY_API_KEY` | **Free** address suggestions and driving distances (3,000 credits/day, no credit card). Requires the "Powered by Geoapify · © OpenStreetMap" attribution, which the app shows |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (+ optional `GOOGLE_MAPS_SERVER_KEY`) | Address autocomplete (Places API New) and driving distances (Routes API). Without it, distances use OpenStreetMap |
| `AIRLABS_API_KEY`, `CRON_SECRET` | Live flight status and the pickup-adjustment cron |
| `DISPATCH_EMAIL` | Alerts to you: new bookings, cancellations, flight changes, and driver or staff requests. Sent free through the Cloudflare `EMAIL` binding, so the address must be verified under Email Routing → Destination addresses |
| `RESEND_API_KEY`, `FROM_EMAIL` | Emails to customers and drivers: quotes, confirmations, cancellations and flight changes (otherwise logged to the console) |

> Without Stripe, live bookings are saved as unpaid requests for dispatch to confirm.

### 1. Database (Cloudflare D1)

The `ridezuzu` database is bound in `wrangler.jsonc`. Tables live in `migrations/`. Apply new migrations before deploying code that needs them:

```bash
npx wrangler d1 migrations apply ridezuzu --remote
```

### 2. Stripe

1. Copy your test keys from https://dashboard.stripe.com/test/apikeys.
2. Local webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook` and put the printed `whsec_…` in `STRIPE_WEBHOOK_SECRET`. (Without the CLI, the app still confirms payments through `/api/stripe/confirm`.)
3. Production: add a webhook endpoint `https://YOUR-DOMAIN/api/stripe/webhook` for `payment_intent.succeeded` and `charge.refunded`.

Test card: `4242 4242 4242 4242`, any future date, any CVC.

### 3. Maps: Geoapify (free) or Google

**Free:** sign up at https://www.geoapify.com (no card), create a project at https://myprojects.geoapify.com, and set `GEOAPIFY_API_KEY`. The key stays on the server; the browser calls `/api/places/autocomplete`.

**Google (optional, needs billing):**

Enable **Places API (New)** and **Routes API** (Distance Matrix is now a legacy API). If your browser key is restricted to your domain (recommended), add an unrestricted-by-referrer, API-restricted `GOOGLE_MAPS_SERVER_KEY` for server-side distance lookups.

### 4. AirLabs flight tracking

Get a key at https://airlabs.co. A Cloudflare Cron Trigger calls `GET /api/cron/flight-status` every 15 minutes (`custom-worker.ts`). It checks `from_airport` bookings with a flight number picking up in the next 6 hours. If the arrival estimate moves by more than 10 minutes, it updates `adjusted_pickup_at` and `flight_status` and emails the driver and dispatch.

To trigger it manually:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-DOMAIN/api/cron/flight-status
```

## Push to GitHub

```bash
git init -b main
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR-USER/airport-transfer-app.git
git push -u origin main
```

`.env.local` is git-ignored. Never commit real keys.

## Deploy to Cloudflare (ridezuzu.com)

The app runs on Cloudflare Workers through the OpenNext adapter. Every push to `main` is built and deployed by Workers Builds.

1. In the Cloudflare dashboard open **Workers & Pages → Create application**, connect GitHub and choose this repository.
2. Project name `ridezuzu` (it must match `name` in `wrangler.jsonc`), build command `npx opennextjs-cloudflare build`, deploy command `npx opennextjs-cloudflare deploy`, production branch `main`.
3. The first deploy attaches `ridezuzu.com` and `www.ridezuzu.com` (DNS and SSL included).
4. Add `NEXT_PUBLIC_*` values as **build** variables and secret keys as runtime **secrets**.
5. Set `CRON_SECRET` to turn on the 15-minute flight check (`custom-worker.ts`).

At launch, remove `NEXT_PUBLIC_PREVIEW` from `.env.production`.

## Project structure

```
app/
  page.tsx                  Landing page
  book/                     Booking flow + Stripe return page
  track/  admin/  driver/   Customer, dispatch and driver apps
  api/
    quote/                  POST  server-side fare quote
    bookings/               POST  create booking / saved quote
    bookings/lookup/        POST  find booking by ref + contact
    bookings/[ref]/cancel/  POST  24-hour policy + Stripe refund
    stripe/payment-intent/  POST  re-price + create PaymentIntent
    stripe/confirm/         POST  verify payment after checkout
    stripe/webhook/         POST  payment_intent.succeeded, charge.refunded
    cron/flight-status/     GET   AirLabs pickup adjustments (CRON_SECRET)
    flights/                GET   flight status for /track
    auth/                   sign in, sign out, sign up, password links
    admin/…  driver/…       Dispatch and driver APIs
components/                 UI (home, book, track, admin, driver)
lib/
  config.ts                 Brand, airports, zones, fleet, flat-rate matrix
  pricing.ts                calculateQuote()
  policy.ts                 Cancellation rules
  validation.ts             Zod schemas
  server/                   Database, accounts, quote engine, Stripe, email, flights
  client/                   API client + LocalStorage demo store
migrations/                 Database tables
tests/                      Unit tests (npm test)
```

### Customising for another city

Edit `AIRPORTS`, `CITY_ZONES` and `SEDAN_FLAT_RATES` in `lib/config.ts`. Other vehicle classes are priced as a multiple of the sedan rate (`flatRateMultiplier`), rounded to $5, and can be overridden per zone in `/admin → Flat Rates`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm run preview` | Full app with a local database |
| `npm run test:access` | Account and ride-access tests (needs the preview running) |
| `npm test` | Pricing, policy, time-zone and contact-matching tests |
