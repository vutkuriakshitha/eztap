# EZTAP

A hyperlocal task marketplace. Customers post tasks, nearby helpers apply, the customer hires one, and the job moves through to completion and a review.

**Live demo:** https://eztap-8a876.web.app

**Stack:** React 19, Vite, React Router, Firebase Auth, Firestore, Firebase Hosting

EZTAP has no AI features. Applicants are ranked by a simple rule (`trustScore` in `src/components/Badges.jsx`): Trusted, then community trusted, then verified, then rating.

## Features

- One account for everyone, with a navbar switch between *Get tasks done* (customer) and *Earn as helper*
- Email/password and Google sign-in, email verification and password reset
- Post tasks with category, description, budget, city and area; edit them while open
- Browse open tasks by city and category, with search and "Load more"
- Hiring flow enforced by security rules: `open → assigned → in-progress → completed`
  - the customer can cancel at any point before completion
  - the hired helper can withdraw before starting, and can say "I've finished" for the customer to confirm
- Private contact details (full address, phone numbers) visible only to the customer and the hired helper
- Star reviews after completion, and public helper profiles with review history
- Trust levels:
  - **Verified**: confirmed email or Google account
  - **Trusted**: helper submits phone and proof, an admin approves it
  - **Community trusted**: vouches from customers who hired the helper for a completed task
- Checks that prove a helper is real (each one can only be set by Firebase or an admin, never by the user):
  - **Email verified** (required before a helper can apply)
  - **📱 Phone verified**: one-time SMS code (Firebase Phone Auth, linked to the account; the number stays private)
  - **★ Trusted**: phone and proof of work approved by an admin
  - **Community trusted**: 2+ vouches from customers who hired them
  - Profiles show a trust level such as "3 of 5 checks done"
- Report a profile; admins review reports and can suspend an account (suspended accounts cannot post, apply, review, vouch or be hired)
- Live in-app notifications (applied, hired, filled by someone else, started, finished, cancelled, reviewed) and an admin page for Trusted requests

## Design notes

- All Firestore access lives in `src/lib/data.js`, so pages never call Firestore directly. Shared limits and lists are in `src/lib/validation.js`.
- `firestore.rules` is the real backend. It:
  - validates every status move and who may make it
  - checks every field: allowed keys, text lengths, budget 1 to 100,000, category and city from fixed lists
  - makes names on tasks, applications, reviews and vouches match the writer's own profile, and blocks names like "admin" or "EZTAP"
  - keeps emails off public profiles, and phone numbers / exact addresses in private documents
  - only lets people notify someone they share a task or a vouch with (or an admin), with short text and in-app links only
- Admins are accounts with a document in the `admins` collection. That collection is not writable from the client.
- Pages are loaded on demand (`React.lazy`), and Firebase / React are split into their own cached files.

## Project structure

```
src/
  pages/        One component per route (plus NotFound)
  components/   Navbar, Footer, Onboarding, Badges, Stars, TaskFields, ErrorBoundary, ProtectedRoute
  context/      AuthContext (Firebase Auth + Firestore profile)
  lib/          firebase.js (init), data.js (Firestore reads/writes), validation.js, taskForm.js
  styles/       global, landing and onboarding CSS
tests/rules/    Security rules tests (Firestore emulator)
e2e/            End-to-end browser tests (Playwright + emulators)
scripts/        One-time maintenance scripts
firestore.rules         Security rules
firestore.indexes.json  Composite indexes
firebase.json           Hosting, headers, Firestore and emulator config
```

## Run locally

You need Node 22 and, for the emulators and tests, Java 11 or newer.

**Option A, no Firebase project needed (emulators):**

```bash
npm install
npm run emulators            # terminal 1
VITE_USE_EMULATORS=true npm run dev   # terminal 2 (Windows: set VITE_USE_EMULATORS=true && npm run dev)
```

**Option B, your real Firebase project:**

1. Create a Firebase project, register a web app, enable **Email/Password** and **Google** under Authentication, and create a Firestore database.
2. `cp .env.example .env.local` and fill in your web app config. If a value is missing, the app shows which one.
3. `npm install` then `npm run dev`.

To use the admin page, sign in, open `/admin` to see your user ID, then create a document with that ID in the Firestore `admins` collection.

## Tests

```bash
npm run lint
npm test             # unit and component tests (Vitest)
npm run test:rules   # 45 security rules tests (Firestore emulator)
npm run test:e2e     # full customer + helper journey in a real browser (emulators)
```

If Playwright cannot download its browser, point it at an installed Chrome: `PW_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e`.

GitHub Actions (`.github/workflows/ci.yml`) runs all of these on every push and pull request.

## Deploy

```bash
npx firebase login
npm run deploy       # builds, then deploys the site, security rules and indexes
```

`deploy.bat` runs the same steps on Windows. New indexes can take a few minutes to build after deploying.

## Production checklist (one-time, in the consoles)

1. **Remove old public emails.** Earlier versions saved each user's email on their public profile. Run once:
   `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/remove-public-emails.mjs eztap-8a876`
   (key from Project settings → Service accounts; keep it outside the repo). Users who log in are also cleaned automatically.
2. **Email links open inside EZTAP.** Authentication → Templates → edit the template → Customize action URL → `https://<your-domain>/reset-password`.
3. **Phone sign-in.** Authentication → Sign-in method → turn on **Phone**. Real SMS needs the Blaze plan; for a demo add test numbers under "Phone numbers for testing" (no SMS is sent).
4. **Authorized domains.** Authentication → Settings → keep only your real domains and `localhost`.
5. **App Check (recommended).** Create a reCAPTCHA v3 key, register it under App Check, put it in `VITE_RECAPTCHA_V3_SITE_KEY`, deploy, watch the metrics for a few days, then press **Enforce** for Firestore and Authentication.
6. **API key restrictions.** Google Cloud console → APIs & Services → Credentials → restrict the browser key to your website domains.
7. **Budget alert.** Google Cloud console → Billing → Budgets & alerts.

## Not built yet

- Real payments (Razorpay/Stripe integration)
- Government ID / KYC verification
- Chat between customer and helper
- Admin moderation of tasks and reviews
