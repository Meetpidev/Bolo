# Bolo — Voice-First Oral Tutor & Curriculum Admin

## Live Site

- Student app: https://stunning-starship-52fa4a.netlify.app/
- Admin login: https://stunning-starship-52fa4a.netlify.app/admin/login
- Admin credentials are configured privately with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables; they are not published here.

Bolo is a full-stack voice-first oral tutor built for first-generation learners in India (Class 8–10 students, NIOS open-school learners, and job-exam candidates) speaking **Hindi**, **Gujarati**, **Marathi**, or **English**. Learners answer questions aloud using **Wispr Flow** dictation; **Google Gemini** evaluates conceptual meaning (ignoring spelling, grammar, and accent quirks) and speaks back warm hints or praise. Teachers and coordinators manage the entire curriculum (`Standard → Subject → Chapter → Question`) from the built-in Admin Panel without touching code.

---

## Architecture

- `/frontend` — React + Vite + Tailwind CSS v4 + `react-router-dom` + `lucide-react` (zero extra UI libraries).
- `/backend` — Node.js + Express 5 + Zod + Helmet + CORS + `express-rate-limit` + `bcryptjs` + `jsonwebtoken` + `multer` + `csv-parse` + Prisma ORM (Neon PostgreSQL).
- Root `/server.ts` & `/package.json` — Runs both frontend and backend together on port `3000` (and provides convenience scripts to install/run `/backend` and `/frontend` independently).

---

## Quick Start

### Option A: Single-command Full-Stack Dev (port 3000)

```bash
cp .env.example .env
# Fill in GEMINI_API_KEY, DATABASE_URL, DIRECT_URL, ADMIN_EMAIL, ADMIN_PASSWORD
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000` for the Student App and `http://localhost:3000/admin/login` for the Admin Panel.

## Deploying to Netlify

The root `netlify.toml` deploys the Vite frontend, routes `/api/*` to `netlify/functions/api.ts`, and provides SPA fallback for links such as `/signup` and `/admin/login`.

In the Netlify site dashboard, add these environment variables for Functions, then redeploy:

- `DATABASE_URL`: the Neon PostgreSQL runtime connection string.
- `JWT_SECRET`: a long, unique random secret.
- `GEMINI_API_KEY`: optional; enables AI features.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: optional; create the initial super-admin on startup.

The function intentionally returns a configuration error if `DATABASE_URL` or `JWT_SECRET` is missing. Do not copy credentials from a local `.env` file into chat; configure newly rotated credentials directly in Netlify. Run database setup from the repository root with `npx prisma db push --schema=backend/prisma/schema.prisma`; the API seeds default content when it starts.

Netlify Functions are stateless and have execution limits. The admin lesson-generation jobs use in-memory job state, so long-running lesson generation is not reliable in this serverless deployment; use a persistent Node.js backend for that workflow.

### Option B: Separate `/backend` and `/frontend` folders

**1. Backend (port 4000):**

```bash
cd backend
cp .env.example .env
npm install
npx prisma db push
npm run db:seed
npm run dev
```

**2. Frontend (port 5173):**

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

---

## Getting Free Keys & Database URLs

1. **Free Google Gemini API Key**
   - Visit [Google AI Studio API Keys](https://aistudio.google.com/apikey) and click **Create API key**.
   - Paste it into `GEMINI_API_KEY`. Keep `GEMINI_MODEL="gemini-2.5-flash"` (free tier).
2. **Free Neon PostgreSQL Database**
   - Create a free project at [neon.tech](https://neon.tech).
   - Copy the **Pooled connection string** into `DATABASE_URL`.
   - Copy the **Direct connection string** (without `-pooler`) into `DIRECT_URL` (required by Prisma `db push`).
   - *Preview note:* If `DATABASE_URL` is omitted locally, the server automatically starts with a pre-seeded in-memory store so you can test every student and admin flow immediately.

---

## Default Admin Login & First-Run Setup

- Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. On server start (or `npm run db:seed`), Bolo automatically hashes the password with `bcrypt` and creates the initial `SUPER_ADMIN` if no admin exists yet.
- If `ADMIN_EMAIL` / `ADMIN_PASSWORD` are not configured and no admin exists yet, visiting `/admin/login` displays a one-time **Create Super Admin** setup screen that locks permanently once claimed.
- Admins can create additional `ADMIN` or `SUPER_ADMIN` accounts, deactivate them, and reset passwords from **Admin → Admins**.

---

## How Wispr Flow Is Used

Bolo intentionally does **not** use browser Web Speech Recognition:
1. On every dictation screen (Sign-up Name, Forgot PIN, and Quiz), the answer box stays automatically focused.
2. The learner holds their **Wispr Flow** dictation key and speaks naturally in Hindi, Gujarati, Marathi, or mixed English (e.g., *"leaves aur sunlight se photosynthesis hota hai"*).
3. Wispr Flow types the transcript into the box. Bolo auto-submits **2 seconds** after the learner pauses (or immediately on pressing **Send answer**).
4. Whole-transcript voice commands (`repeat` / `phir se bolo` / `fari kaho` / `punha sanga`, `slower` / `dhire`, `explain` / `samjhao`, `skip` / `chhodo`, `stop` / `band`) trigger actions instead of grading.
5. If no text arrives for **20 seconds**, Bolo displays a gentle banner letting the learner type as a fallback.

---

## Managing Content in the Admin Panel

1. Sign in at `/admin/login`.
2. **Standards → Subjects → Chapters**: Add, edit in all 4 languages (`EN`, `HI`, `GU`, `MR`), reorder with up/down arrows, toggle **Published** (preferred over deleting), or delete with a cascade warning showing exact child counts.
3. **Questions**: Pick a `Standard → Subject → Chapter`:
   - Click **Add question** to open the 4-language editor with key-idea chips and **Translate missing fields with AI**.
   - Click **Generate with AI** (1–10 drafts) to review, edit, accept, or discard questions one by one.
   - Use **Import CSV** (with sample template download and dry-run error preview) or **Export CSV** for bulk syllabus authoring.
4. Changes published or unpublished in Admin appear or disappear for students on their next load.

---

## 5-Step Demo Script

1. **Admin Login & Content Edit**: Open `/admin/login`, sign in, visit **Questions → Class 8 → Science → Plants and Photosynthesis**, click **Generate with AI** (count `2`), edit one draft, and click **Accept & Save**.
2. **Student Sign-up**: Open `/`, pick **ગુજરાતી** or **हिन्दी**, tap **Start learning → + New learner**, dictate a name, pick an avatar + **Class 8**, and set a 4-digit PIN.
3. **Standard-Scoped Dashboard**: Notice **Home** shows only Class 8 subjects (**Science** with *Plants and Photosynthesis*, and **Maths** with empty chapter *Fractions* disabled).
4. **Voice Quiz & Commands**: Start *Plants and Photosynthesis*. Try saying `slower` or `explain`, give a mixed-language answer like `"sunlight, water aur hawa"`, and test an incorrect answer to hear the misconception + spoken hint.
5. **Summary & Weak Topics**: Finish the quiz to see stars, IST-day streak, playable parent note, WhatsApp share link, and weak topics returning first on Home and in **Admin → Students**.

---

## Known Limitations

- **PIN Reset**: Student Forgot-PIN verifies by matching dictated Name + Standard (designed for shared family phones without email/SMS). Admins can also reset any student's PIN from the dashboard.
- **Browser Voices**: Many desktop/Android browsers lack built-in Gujarati (`gu-IN`) or Marathi (`mr-IN`) `speechSynthesis` voices. Bolo falls back cleanly (`exact locale → same prefix → hi-IN → default`), automatically enhances Indian languages via server-side free-tier Gemini TTS when `GEMINI_API_KEY` is configured, and always displays large native-script text on screen.
- **In-Memory Session Tokens**: For browser security, JWT tokens are kept in memory rather than `localStorage`; refreshing the browser tab asks the user to re-enter their 4-digit PIN (or admin password).
