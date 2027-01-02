# PicAssist

A 24x7 AI WhatsApp receptionist for local businesses. Pia answers customer questions, books appointments, collects UPI payments and asks for Google reviews on the business's own WhatsApp number.

This repository holds the marketing website, the free-trial signup and the first version of the API.

| Folder | Stack | What it is |
| --- | --- | --- |
| `frontend/` | Next.js 15 (App Router), React 19, TypeScript | Home page, 5-step signup, login, forgot and reset password, built from the approved design |
| `backend/` | Laravel 13, PHP 8.3, Sanctum | REST API: plans, contact enquiries, signup, login |
| database | PostgreSQL 16 | Users, businesses, WhatsApp numbers, plans, subscriptions, enquiries |

## Run it with Docker

```bash
docker compose up --build
```

- Website: http://localhost:3000
- API: http://localhost:8000/api/v1/plans

## Run it without Docker

You need PHP 8.3 with `pdo_pgsql`, Composer, Node.js 20+ and a PostgreSQL database.

**API**

```bash
cd backend
composer install
cp .env.example .env          # set DB_* to your Postgres database
php artisan key:generate
php artisan migrate --seed    # creates tables and the Starter, Growth and Pro plans
php artisan serve             # http://localhost:8000
```

**Website**

```bash
cd frontend
npm install
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm run dev                   # http://localhost:3000
```

## Pia chat widget (Phase 1)

Pia appears at the bottom right of every page. She greets visitors, explains PicAssist, answers questions, collects contact details and hands off to the team on WhatsApp.

- Knowledge base: `frontend/lib/pia/kb.ts` (edit this to teach Pia new facts)
- Retrieval and intents: `frontend/lib/pia/engine.ts`
- API: `POST /api/pia` (Next.js route)
- Widget: `frontend/components/pia/PiaWidget.tsx`

Without an AI key Pia answers from the knowledge base by keyword retrieval. To let an AI model write natural answers from the same knowledge (RAG), set `ANTHROPIC_API_KEY` (and optionally `PIA_MODEL`) in Vercel's environment variables. `GET /api/pia` shows whether the AI is switched on.

## Website crawler for Pia (`pia-crawler/`)

A Python package that crawls a website, cleans it into text chunks and searches them locally (BM25, plus optional on-device embeddings). No OpenAI or other paid API is needed. Set `PIA_SEARCH_URL` (and `PIA_SEARCH_KEY`) in the frontend so Pia also answers from the crawled pages. See [pia-crawler/README.md](pia-crawler/README.md).

```bash
pip install ./pia-crawler
pia-crawler crawl https://picassist.in -o picassist.json
pia-crawler serve picassist.json --port 8077 --api-key CHANGE_ME
```

## WhatsApp ordering bot (for shops without a website)

Customers of a small shop do everything on WhatsApp. Six business templates are ready: **laundry** (pickup and delivery), **grocery** and **vegetables** (cart with quantities, typed shopping lists such as "2 kg tamatar, 1 kg pyaz", home delivery), **salon** (appointments at the salon or at home) **gym** (free trials and memberships) and **other business** (a general template for any shop or service). The laundry flow: say Hi, get recognised as new or returning, pick a service from a list with base prices, choose store visit or door pickup (address or shared location, then a time slot), confirm, track the status, cancel, or repeat the last order. The owner and delivery boy get every order on WhatsApp with one-tap buttons (Picked up, Mark ready with the bill, Out for delivery, Delivered), and each change is messaged to the customer, with the UPI ID and a Google review link.

- **Try it:** `/demo/whatsapp` is a two-phone simulator (customer on the left, owner or delivery boy on the right). `/owner` is the mobile owner page. In demo mode both run in the browser and share data, so open them in two tabs.
- **One engine, two languages.** `backend/app/Bot/Engine.php` runs the real WhatsApp webhook; `frontend/lib/bot/engine.ts` runs the simulator. Both are pure logic and must pass the same 114-step conversation tests (all six templates) in `backend/tests/Bot/scenarios.json`:

  ```bash
  php backend/tests/Bot/run-scenarios.php     # no Laravel needed
  cd backend && php artisan test              # includes the same scenarios + webhook tests
  ```
- **Templates.** A business type is a JSON file (services, Hindi/Hinglish synonyms, status steps, customer messages) in `backend/resources/bot/templates/` with an identical copy in `frontend/lib/bot/templates/`. Add a business type by adding a JSON file to both folders.
- **Owner commands on WhatsApp:** `orders`, `L1002`, `L1002 ready 240`, `prices`, `price iron 12`, `reply 9876543210 message`, `help`. Delivery staff: `orders`, `L1002 picked`, `L1002 delivered`.

### Going live with a real number

1. In [Meta for Developers](https://developers.facebook.com/), create an app (type Business) and add the **WhatsApp** product. You get a free test number to try with up to 5 phones.
2. Host the Laravel API with HTTPS, run `php artisan migrate`, then `php artisan db:seed --class=LaundryBotSeeder` to give a business the laundry price list.
3. Set in `backend/.env`: `WHATSAPP_VERIFY_TOKEN` (any secret you choose), `WHATSAPP_APP_SECRET` (App settings → Basic), and for a pilot shop `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` (a permanent System User token) and `WHATSAPP_BUSINESS_ID`.
4. WhatsApp → Configuration → Callback URL `https://<api-host>/api/v1/whatsapp/webhook`, Verify token = `WHATSAPP_VERIFY_TOKEN`, and subscribe to the **messages** field.
5. In WhatsApp Manager, create a **Utility** template named `order_update` (English) with the body `Update from {{1}}: {{2}}`. Pia uses it for updates sent more than 24 hours after the customer's last message (for example "Ready" two days later), which WhatsApp only allows as a template. Meta charges a small fee per template message.
6. In the shop's settings (owner page → Shop), add the owner's and delivery boy's WhatsApp numbers, address, hours, UPI ID and review link.
7. Set `NEXT_PUBLIC_DEMO_MODE=false` and `NEXT_PUBLIC_API_URL` on the frontend so `/owner` uses the real API (log in first).

A shop's number must not stay on the WhatsApp Business app at the same time, unless it is set up through Meta's coexistence flow. To onboard many shops self-serve later, PicSoftware needs Meta Tech Provider approval (Embedded Signup); each shop then gets a `whatsapp_accounts` row instead of the pilot env vars.

## Demo hosting

Set `NEXT_PUBLIC_DEMO_MODE=true` on the frontend to run the website without the API: the contact form and signup then succeed without saving anything. Deploy `frontend/` to Vercel with that variable for a client demo.

## Pages

- `/demo/whatsapp`: WhatsApp ordering bot simulator · `/owner`: mobile owner page

| Path | Page |
| --- | --- |
| `/` | Home page |
| `/signup` | 5-step free-trial signup |
| `/login` | Log in (email and password) |
| `/forgot-password` | Request a reset link |
| `/reset-password` | Set a new password from the emailed link |

Password reset emails use Laravel's mailer. With `MAIL_MAILER=log` they are written to `storage/logs/laravel.log`; set SMTP details in `backend/.env` to send real email.

## API

All routes are under `/api/v1` and return JSON.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/plans` | none | Active plans with prices in rupees |
| POST | `/enquiries` | none | Contact form (name, business_name, whatsapp, business_type, consent, ...) |
| POST | `/auth/register` | none | Free-trial signup: creates the user, business, pending WhatsApp number and a 14-day trial |
| POST | `/auth/login` | none | Returns a Sanctum token |
| POST | `/auth/forgot-password` | none | Emails a reset link to `FRONTEND_URL/reset-password?token=...&email=...` |
| POST | `/auth/reset-password` | none | token, email, password, password_confirmation; logs out all devices |
| GET | `/auth/me` | Bearer token | The user and their businesses, plan and trial end |
| POST | `/auth/logout` | Bearer token | Revokes the current token |

Run the API tests with `php artisan test`.

## What is real and what is simulated

Real: the contact form and signup save to Postgres through the API; validation runs on both sides.

Simulated in the frontend for now, to be built next:

- **Connect with Facebook** (signup step 3) shows a connected state after 2 seconds. It needs Meta Embedded Signup as a Meta Tech Provider.
- **Scan website** (signup step 4) shows example counts. It needs the website-learning job.
- **Continue with Google** fills in a sample name and email. It needs Google OAuth.
- The **live demo** and the industry and journey sections play scripted chats in the browser.

Contact details on the site: info@picassist.in, +91 79787 42766, +91 98612 14269.

## Brand

- Colours: midnight `#0B1028`, saffron `#F5A524`, cream `#FFF8EE`, emerald `#0E9F6E`, mint `#34D399`
- Font: Plus Jakarta Sans (loaded with `next/font`)
- Mascot: Pia, `frontend/components/Pia.tsx` (poses: wave, booked, thinking, night)
- Logo: `frontend/public/logo.svg`, favicon `frontend/app/icon.svg`

## Live WhatsApp pilot (Vercel) — Wishper now, Meta later

The bot also runs live on Vercel for many tenants (shops), without the Laravel backend. Incoming messages are routed to a tenant by its Wishper session code or Meta phone number ID:

| Route | What it does |
|---|---|
| `POST /api/wishper/webhook` | Wishper inbound webhook (`message_received`), checks `x-signature`, runs the bot, replies through Wishper `/v2/send` |
| `GET/POST /api/whatsapp/webhook` | Meta Cloud API webhook (verify + messages), used once the channel is switched to Meta |
| `/superadmin` | Super admin: username/password sign-in, dashboard, tenants (business, plan, WhatsApp channel, shop, services, orders, customers, messages), settings (default channel, admins, password) |

Wishper has no WhatsApp buttons or lists, so in Wishper mode the bot sends numbered options and maps a reply such as `2` back to the choice (`frontend/lib/live/textmode.ts`). Customers type their address instead of sharing a pin.

Vercel environment variables:

| Name | Value |
|---|---|
| `SUPERADMIN_KEY` | Long random string. Used once as the setup key to create the first admin at `/superadmin/login`, and to sign admin session cookies |
| `WISHPER_API_KEY` | From Wishper → API Keys |
| `WISHPER_SESSION` | Optional: the session code of the shop number (defaults to the first connected one) |
| `WISHPER_WEBHOOK_SECRET` | Same secret you type in Wishper → Webhooks |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Added automatically by Vercel's Upstash Redis integration (keeps orders between requests) |
| `WHATSAPP_CHANNEL` | Optional default before anything is saved: `wishper` (default) or `meta` |
| `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN` | Later, for the Meta Cloud API channel |


## Booking & lead follow-up (business app)

Built from the *WhatsApp Booking & Lead Follow-Up Automation PRD v1.0*, on the live Vercel app.

**For customers on WhatsApp**
- New business types with an appointment bot: **clinic**, **coaching institute**, **real estate** (`lib/live/presets.ts`, `lib/live/apptbot.ts`).
  Guided questions, live free times from the booking engine, 5-minute hold, confirmation with a booking ID, reschedule / cancel (with cut-off), timings and fees, "talk to our team", urgent clinic messages routed with 108 advice.
- `STOP` / `START` opt-out for every business; handoff to a person pauses the bot.

**Booking engine** (`lib/live/booking.ts`): services with duration, buffer, price and eligible staff; staff hours inside opening hours; holidays and time off; slot search in the tenant time zone (IST); holds; confirm / reschedule / cancel / check-in / attended / no-show with history and versions.
Every change runs inside a per-tenant Redis lock (`lib/live/lock.ts`) and re-checks overlaps, so two requests can never book the same or an overlapping slot.

**Leads, contacts and inbox** (`lib/live/crm.ts`): one contact per number with source (WhatsApp, ad, QR, walk-in, phone, referral…) and consent; leads move New → Engaged → Qualified → Booking → Booked → Attended / No-show / Lost with a full history; per-customer message threads; conversation owner bot/person with takeover / resume (version-checked).

**Reminders & follow-ups** (`lib/live/followups.ts`): 24 h and 2 h reminders tied to the appointment version, nudges when a customer stops replying (2 h / 1 day / 3 days), no-show rebooking, thank-you with Google review link; quiet hours; opt-out; Meta 24-hour window (approved template outside it). Due jobs run from `GET /api/cron/tick` (GitHub Actions every 5 min + Vercel cron daily) and opportunistically on webhooks and page loads.

**Business app** at `/app` (`/app/login`): Overview, Inbox (3-pane), Leads (board + list), Calendar (day / week / agenda), Services & staff, Automation, Team. Roles: admin, receptionist, staff (own calendar only).
Super admin creates the first login on the tenant's **Business app** tab and can **Open business app** for support (2-hour session tied to the super admin sign-in).

Extra environment variable: `CRON_SECRET` (long random string) on Vercel **and** as a GitHub repository secret, so the reminders workflow can call the tick endpoint.
