# Wellbeing 360

## Database setup

Set `DATABASE_URL` in the ignored `.env` file to your PostgreSQL connection string, then run:

```powershell
npm run db:migrate -- --name init
npm run db:generate
npm run db:seed
```

The seed creates these demo accounts (password: `Pilot@2026`):

- `student@klu.edu.in`
- `operator@klu.edu.in`
- `reviewer@klu.edu.in`

It also creates 15 synthetic students, five activity sessions, training steps, and the Tele-MANAS and emergency contacts. Morning Yoga is seeded at capacity with one student waitlisted. Training content is general, non-clinical educational material; stop if you feel pain, dizziness, or unusual discomfort.

## Pilot workflows

- Confirmed students can show a venue pass with a 60-second HMAC check-in PIN; operators verify the selected pseudonymous token and PIN, with a one-bucket grace window.
- Confirmed activities can be downloaded as RFC 5545 calendar files with a 15-minute reminder.
- Guided training offers optional browser speech guidance and private completion, active-day, and streak summaries. No leaderboard is exposed.
- Operators can copy an anonymized shift handover. Reviewers can export category turnout and barrier summaries; small cohorts are suppressed or grouped under the `n >= 5` privacy threshold.

## Run the app

```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to use the pilot platform.
