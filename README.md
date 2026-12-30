# PRIME Fitness — expanded foundation

A responsive static frontend using HTML, CSS, JavaScript ES modules, and Supabase for authentication and user-owned data. No frontend build step is required.

## Included pages

- Sign up, log in, password reset, logout, account deletion
- Home dashboard with workout totals, streak, recent sessions, and a 7-day duration chart
- Log Workout and Workout History with exercise sets
- Workout Plans with six beginner-friendly templates
- Workout Session with editable exercises, sets/reps, and save-to-history
- Exercise Library with search and difficulty filter
- Goals with create, progress, and delete actions
- Achievements with workout-derived XP and badges
- Workout Calendar based on saved sessions
- Rest Timer and Settings (profile, password, data export, account deletion)
- Responsive sidebar/mobile drawer with overlay and Escape support

## Free setup

1. Create a project on Supabase.
2. In the Supabase SQL Editor, paste and run `db/schema.sql` in a new project. It creates the tables, Row Level Security policies, and account deletion function. If you already ran an older version of the schema, run the new `goals` table/policy section too.
3. Open Project Settings → API and copy the **Project URL** and **anon/public key** into `js/config.js`. Never put a service-role key in browser code.
4. In Authentication → URL Configuration, configure your local and deployed redirect URLs. For local testing, add `http://localhost:8080` and `http://localhost:8080/`.
5. Run from this directory with `python3 -m http.server 8080`, then visit `http://localhost:8080`. Do not open `index.html` directly because browser ES modules need an HTTP origin.
6. Deploy the static files to GitHub Pages or another static host. Configure the deployed origin in Supabase Auth redirect settings.

## Test before trusting it

- Register two different accounts. Log a workout and create a goal in Account A, then confirm Account B cannot see or modify them.
- Test login, logout, password reset, session restoration after refresh, and account deletion.
- Try every navigation item on desktop and mobile; test the drawer overlay and Escape key.
- Complete a plan-based workout and confirm it appears in History, Home statistics, Calendar, and Achievements.
- Create/update/delete a goal, refresh, and confirm it persists.
- Test the timer start, pause, resume, and reset.
- Check browser console and network errors.

## Important limitations

- The project has passed a JavaScript syntax check, but it has **not** been verified against a live Supabase project or fully browser-tested in this environment. You must configure Supabase and test the flows above before relying on it.
- Plans and the exercise library are built-in templates. Goal data and workout records are stored in Supabase.
- XP is calculated as 100 per saved workout. Badges are derived from workout records.
- The rest timer is a browser timer; leaving or closing the page stops it.
- This is a foundation app, not a medical tool. Exercise guidance is general; choose appropriate progressions and stop if you feel pain or dizziness.
- Free service quotas and policies can change; check the provider's current pricing and terms. Supabase Free projects may pause after inactivity. GitHub Pages hosts static files only; database security is enforced by Supabase RLS.
- If users are minors, review applicable privacy and parental-consent requirements before collecting personal information.

## Project structure

- `index.html` — app shell and navigation
- `css/style.css` — responsive design
- `js/app.js` — routes, pages, forms, workout flows
- `js/supabase.js` — Supabase client
- `js/config.js` — project URL and public anon key
- `db/schema.sql` — database tables, RLS policies, account deletion function
- `assets/logo.png` — PRIME branding
