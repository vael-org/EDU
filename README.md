# EDU — e-learning platform

Learner website, instructor studio and admin console (Next.js 14), a learner mobile app (Expo) and a NestJS API, in one pnpm + Turborepo monorepo.

## Demo

```bash
pnpm install
docker compose up -d                       # Postgres, Redis, S3 (RustFS), Mailpit
cp apps/api/.env.example apps/api/.env     # points at the edu_demo database
pnpm db:reset                              # migrate + seed demo data (wipes that database)
pnpm build && pnpm --filter @edu/api start & pnpm --filter @edu/api start:worker & pnpm --filter @edu/web start
```

Open http://localhost:3000. The sign-in page has one-click demo accounts (password `Password123`):

| Try this | Account |
| --- | --- |
| Browse, buy a course (iDEAL / credit card), watch videos with speed + NL/EN subtitles, take quizzes, ask questions, get a certificate with QR verification, download an invoice | Learner `learner1@edu.local` |
| Studio dashboard with charts, build a course (drag-and-drop curriculum, video/article/quiz lessons, quiz builder, euro pricing), submit for review | Instructor `instructor2@edu.local` |
| Message your instructor (after buying a course), report a lesson, review or person | Learner `learner1@edu.local` |
| Revenue dashboard, approve/reject courses, transactions, review reports (dismiss / remove content / suspend / ban), manage users and instructor applications | Admin `admin@edu.local` |

The site opens in Dutch; switch to English from the globe menu. Prices are in euros. All people, courses, reviews and figures in the demo data are samples. The Dutch copy is a draft that still needs a native speaker's check.

**Demo simplifications** (the API is built so the real thing slots in):
- Payments: iDEAL and card are *simulated* gateways behind the `PaymentGateway` adapter (`PAYMENTS_SIMULATED=true`); their pay button plays the role of the provider webhook and goes through the same idempotent fulfillment. **In production no payment method exists until a real provider (e.g. Stripe or Mollie for iDEAL and cards) is registered in `GatewayRegistry`**; `PAYMENTS_SIMULATED` is refused there.
- Database: values from an earlier market (USD/MMK prices, the Burmese locale, Myanmar payment providers, bank-transfer receipts) are still in the schema, marked "legacy, unused", because removing them is destructive. A cleanup migration can drop them once no data uses them.
- Video: lessons use public sample HLS streams (adaptive bitrate). Upload + FFmpeg transcoding, signed CDN URLs and offline downloads are not built.
- Skipped: wishlist, cart coupons, notes/bookmarks, assignments, refunds, instructor payouts, report export, push/SMS delivery for notifications (in-app notifications work).
- The full learner experience is on the web. The Expo app is being built to the same level (design: Figma "EDU-APP"); today it has sign-in, profile, language and devices.

```
apps/
  api/        NestJS REST API + BullMQ worker, Prisma schema & migrations
  web/        Next.js 14 learner website, instructor studio and admin console
  mobile/     Expo (React Native) learner app
packages/
  shared/     Zod schemas, enums, DTO types, error codes (used by all three apps)
  i18n/       Dutch + English message catalogs
  tsconfig/   shared compiler settings
docker/       Dockerfiles, Postgres init
```

## Getting started

Requirements: Node 20.18+, pnpm 10 (`npm i -g pnpm@10`), Docker.

```bash
pnpm install
docker compose up -d                 # Postgres, Redis, S3 (RustFS), Mailpit
cp apps/api/.env.example apps/api/.env
pnpm db:migrate                      # apply migrations
pnpm db:seed                         # demo data (empty database only)
pnpm dev                             # API :4000 and web :3000
pnpm --filter @edu/api dev:worker    # email/SMS delivery (separate terminal)
pnpm --filter @edu/mobile dev        # Expo dev server
```

| URL | What |
| --- | --- |
| http://localhost:3000 | Instructor/admin dashboard |
| http://localhost:4000/docs | Swagger / OpenAPI |
| http://localhost:8025 | Mailpit: every email the app sends |
| http://localhost:9001 | S3 console (user `minio`, password `minio-secret`) |

OTP SMS messages are printed to the worker log until an SMS gateway is chosen. Phone numbers without a country code are read as Dutch (06…).

**Demo phone numbers are in the real Dutch mobile range** (06…, +316…); they are made up but could belong to someone. Never connect a real SMS gateway to a database that holds the demo data.
### Seeded accounts (password `Password123`)

| Role | Login |
| --- | --- |
| Admin | admin@edu.local |
| Instructor | instructor2@edu.local (John Carter), instructor1@edu.local (Lotte Bakker), plus 3 more |
| Learner | learner1@edu.local, learner3@edu.local (English), phone 0612345678, plus 40 generated learners |
| Pending instructor applicant | applicant@edu.local |

Each account can be signed in on at most 2 devices (each browser counts as one); a third sign-in asks which device to sign out.

### Mobile

The app uses **Expo SDK 58**. Install **Expo Go** from the app store; the store version only opens projects on the SDK it supports (SDK 58 for the Play Store version at the time of writing; an older project shows "incompatible with this version of Expo Go").

Run it on a phone:

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<laptop-ip>:4000/v1 npx expo start --lan
```

Open the `exp://<laptop-ip>:8081` address it prints in Expo Go (or scan the QR code). Sign in with a seeded account above.

- `EXPO_PUBLIC_API_URL` must point at the API from the phone's point of view: your machine's LAN IP for a physical device, `http://10.0.2.2:4000/v1` for the Android emulator. Phone and laptop must be able to reach each other on ports 8081 (Expo) and 4000 (API).
- **"Failed to download remote update" or "unreachable" in Expo Go** usually means the phone can't reach the laptop: many routers isolate Wi-Fi clients. Either allow the two ports in the firewall on a network without client isolation, or put both devices on a private VPN (e.g. Tailscale) and set `REACT_NATIVE_PACKAGER_HOSTNAME=<laptop-vpn-ip>` plus the VPN IP in `EXPO_PUBLIC_API_URL`.
- Stop the Expo dev server before installing or upgrading packages; a running server can serve a half-installed app ("Cannot find native module …") and crash.
- Expo Go works for everything except Google Sign-In, which needs a development build (`pnpm --filter @edu/mobile ios|android`) and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` / `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`. Apple Sign-In shows on iPhone only. Replace the placeholder `iosUrlScheme` in `apps/mobile/app.json` when you have the iOS client ID.
- Upgrading Expo: `npx expo install expo@^<sdk>.0.0`, then `npx expo install --fix` and `npx expo-doctor`.

## Tests

```bash
pnpm test        # unit tests: shared, i18n, API business logic, mobile app (components, navigation, sign-in state)
pnpm test:e2e    # API end-to-end against the edu_test database (needs docker compose up)
pnpm lint
pnpm typecheck
```

Browser tests for the website (Playwright, phone width) run against the local stack with the demo data:

```bash
pnpm --filter @edu/web exec playwright install chromium   # once per machine
pnpm db:reset                                              # demo data (wipes that database)
pnpm --filter @edu/api build && pnpm --filter @edu/api start   # API :4000 without watch mode (see below)
pnpm --filter @edu/web dev                                 # web :3000
pnpm --filter @edu/web test:ui
```

Run the API without watch mode for these tests: `pnpm dev` restarts the API when it sees file changes, and a request that arrives during a restart fails ("API unreachable"), which fails a test at random. They set up their own data with `pnpm --filter @edu/api ui:fixture …` (local databases only: it refuses `NODE_ENV=production` and any `DATABASE_URL` host other than localhost or the compose `postgres` service; `cart` replaces that learner's cart) and sign in as `learner1@edu.local`, signing out an older device when the account is at its device limit.

## Auth design (Phase 1)

- **Tokens.** 15-minute HS256 access JWT, plus an opaque 30-day refresh token stored only as a SHA-256 hash. Refresh tokens rotate on every use. Re-using an old one revokes the whole login, except within a 30 s grace window so a retry after a lost response on a slow network doesn't log the user out.
- **Every request re-checks the session** (one indexed query), so bans, role changes, password changes and device sign-outs take effect immediately rather than when the JWT expires.
- **Max 2 devices.** A third login is refused with `409 DEVICE_LIMIT_REACHED` and the list of active devices; the client retries with `replaceDeviceId` to sign one out. Nothing is evicted silently. The user row is locked during admission, so concurrent logins can't exceed the limit.
- **RBAC is fail-closed.** Every route needs `@Public()` or `@Roles(...)`; a route with neither returns 403, and an e2e test fails if any route is missing one.
- **OTP.** 6 digits, HMAC-hashed at rest, 5-minute expiry, 5 attempts, single use, 60 s resend cooldown, 10/day per address. "Send code" and "forgot password" answer identically whether or not the account exists.
- **Brute force.** Per-IP rate limits (Redis-backed) on auth endpoints, plus a per-account lockout after 10 failed logins in 15 minutes.
- **Social sign-in.** Google/Apple ID tokens are verified against the providers' public keys. If the email matches an existing account they are linked; if that account never verified its email, its password is dropped, which stops someone pre-registering a victim's address.
- **Account deletion** (App Store requirement) erases personal data and signs out everywhere. Orders and certificates are kept for accounting, attached to an anonymous "Deleted user".
- **Money** is stored as integers in euro cents.

## Configuration

All secrets come from environment variables (`apps/api/.env`). See `apps/api/.env.example`. The API refuses to start with missing or invalid settings, and in production with placeholder secrets.

`docker compose --profile full up -d --build` runs the API, worker and web in containers too.
