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

## Demo hosting

Set `NEXT_PUBLIC_DEMO_MODE=true` on the frontend to run the website without the API: the contact form and signup then succeed without saving anything. Deploy `frontend/` to Vercel with that variable for a client demo.

## Pages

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
