# WorldConnect 🌍

**One world. Millions of connections.**

WorldConnect is a responsive global community platform built with Next.js, TypeScript, Tailwind CSS and Supabase.

## Features

- Email/password registration, sign-in and sign-out
- Optional immediate account activation with a welcome greeting email (Supabase email confirmation disabled)
- Forgot-password email and secure password reset flow
- Member profile editor and profile photo upload
- Community feed with persistent member-created text, photo and video posts
- No seeded/demo feed posts; an empty feed is shown until real members publish
- Persistent appreciations (likes), comments, follows and saved posts
- Community discovery, community creation and join/leave actions
- Private member-to-member conversations with live online/offline presence, per-conversation message counts and image/video attachments
- Community opportunity board for jobs, collaborations, volunteering, events and learning
- Live external job search from Remotive, Arbeitnow, Remote OK and Jobicy through a server-side API route
- Job-board directory with direct links to major India and international employment sites
- Search filters for source and location type; applications open on the original provider website
- Search jobs by role, skills and location; apply on the original job provider website
- Private job tracker with saved vacancies, application statuses, notes, applied dates, interview dates and follow-up dates
- Private candidate preferences for target roles, skills, locations and work modes, with explainable browser-side job-match scores
- Opt-in personalized new-job email alerts: newly discovered listings are matched against member preferences and emailed once per member/job using a free Google Apps Script mail relay
- Automatic six-hour sync into persistent Supabase job storage, duplicate-safe updates and stale-listing expiry
- Share WorldConnect through LinkedIn, WhatsApp, Telegram, email and the device share sheet
- In-app notifications for likes, comments, follows and messages
- Share posts with the device share sheet, with clipboard fallback and direct links
- Post owner delete and member report actions
- Responsive desktop and mobile navigation

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
5. Run `npm run dev` and open http://localhost:3000.

## Supabase setup (required for community features)

1. Open the Supabase SQL Editor for the project.
2. Run the complete `supabase/schema.sql` script from this repository.
3. For an existing installation, also run `supabase/fix-direct-message-duplicates.sql` once. This safely updates direct-message creation so repeated taps or retries reuse the same one-to-one conversation; it does not delete conversations or messages.
4. In Supabase Authentication → URL Configuration, set the Site URL to your deployed app URL and add redirect URLs for localhost and your deployed `/auth/callback` URL.
4. Enable email/password authentication and configure the email provider/confirmation settings you want.
5. For the personal job tracker, run `supabase/migrations/20261116_job_application_tracker.sql` after `supabase/jobs-auto-sync.sql` has created `wc_jobs`.
6. For private candidate preferences and job-match scores, run `supabase/migrations/20261117_candidate_job_preferences.sql` after the job tracker migration.
7. For personalized job email alerts, run `supabase/migrations/202612090001_daily_job_email_alerts.sql` after the candidate preferences migration. This is additive and does not change existing applications or member data.
8. Set the two public Supabase environment variables in Vercel and redeploy.

The optional `supabase/remove-demo-content-and-integrations.sql` is an audit-only script. It does not delete member content.

## Account email and password recovery

To let new members sign in immediately without an account-confirmation email:

1. In Supabase Dashboard, open **Authentication → Sign In / Providers → Email** (the exact menu label may vary).
2. Turn **Confirm email** OFF and save. This is a project-level Auth setting; the app cannot change it securely.
3. Keep email/password sign-in enabled.
4. In **Authentication → URL Configuration**, allow your deployed app's `/auth/callback` URL (and the localhost callback URL for local testing).

New signups then create an active session and the app calls the `send-welcome-email` Edge Function. Deploy it and configure a verified sender:

```bash
supabase functions deploy send-welcome-email
supabase secrets set RESEND_API_KEY=your_resend_api_key WELCOME_FROM_EMAIL="WorldConnect <welcome@your-verified-domain.com>"
```

Create a Resend account, verify the sending domain, and use an address on that verified domain for `WELCOME_FROM_EMAIL`. The function verifies the signed-in Supabase user and sends only to that user's own account email. If the Edge Function or mail provider is not configured, account creation still works but the welcome email is not sent.

Password recovery is available at `/forgot-password`; the email link returns through `/auth/callback?next=/reset-password`. Ensure the deployed callback URL is included in Supabase's redirect URL allowlist. The reset page requires a valid, unexpired recovery session before it changes a password.

## Jobs and social sharing

- `/jobs` aggregates public feeds from Remotive, Arbeitnow, Remote OK and Jobicy server-side, with keyword/location search and source/location filters. Signed-in members can save listings and manage statuses, notes, applied/interview dates and follow-up dates at `/jobs/tracker`. They can save private target roles, skills, preferred locations and work modes at `/jobs/preferences`; the Job Hub then displays transparent match scores and matched terms without sending profile data to an AI provider.
- The tracker requires `supabase/migrations/20261116_job_application_tracker.sql`; it uses per-member RLS policies and does not expose one member's applications to another.
- Candidate preferences require `supabase/migrations/20261117_candidate_job_preferences.sql`; preferences are private under owner-only RLS. Match scores are deterministic, browser-side guidance based on listing text and user-entered preferences, not an AI hiring prediction.
- Personalized email alerts additionally require `supabase/migrations/202612090001_daily_job_email_alerts.sql`. Members sign in, save at least one role/skill/location/work-mode preference, enable **Email me when new jobs matching my preferences are added**, and save. Sync workflows email only newly added matching listings, with a generated subject based on the actual vacancy. A unique `(member, job)` delivery record prevents repeat alerts. Members can opt out by turning off the checkbox.
- Configure `GOOGLE_APPS_SCRIPT_MAILER_URL` and `GOOGLE_APPS_SCRIPT_MAILER_SECRET` as server-only Vercel environment variables. Follow `scripts/google-apps-script-job-mailer.gs`: create a Google Apps Script project, add the script, set the Script Property `MAILER_SECRET` to the same long random secret, deploy it as a Web App executing as you with access set to Anyone, then copy its `/exec` URL into Vercel. `JOB_ALERT_FROM_EMAIL` (or `WELCOME_FROM_EMAIL`) is optional and is used as the reply-to address. Google sends from the Google account that owns the Apps Script deployment; Gmail/Workspace daily recipient quotas apply. Never prefix these secrets with `NEXT_PUBLIC_`.
- Job-alert delivery runs after successful global or MuleSoft job syncs; the global job sync is scheduled every six hours and MuleSoft sync daily. Email is sent only for jobs newly inserted during that sync, not unchanged existing listings. The first sync after enabling alerts does not backfill older jobs. It also provides a direct-link directory for Naukri, LinkedIn Jobs, Indeed, Foundit, Instahyre, Cutshort, TimesJobs, Shine, Freshersworld, Wellfound, Glassdoor, Remote OK, We Work Remotely, Jobicy, Remotive, Arbeitnow, Dice and ZipRecruiter.
- Phase 1 platform hardening: apply `supabase/migrations/20261118_platform_hardening.sql` after `supabase/schema.sql`. It restricts notification updates to the `read_at` field for the owning member and adds indexes for notification inboxes, messages, comments, memberships and follows. It does not delete or rewrite existing member data.
- Job-board directory links open the providers' own websites. Only the four public feeds are aggregated automatically; other providers do not expose a supported public feed here and are not scraped. Listings and availability depend on provider feeds and terms.
- `/integrations` provides user-initiated sharing through official LinkedIn, WhatsApp, Telegram and email share flows.
- Direct LinkedIn feed access/automatic publishing, WhatsApp Business API messaging and Telegram bot notifications require separate app registration, approval and credentials. No account is falsely marked as connected.
- Apply `supabase/jobs-auto-sync.sql` in the Supabase SQL Editor.
- Add `SUPABASE_SERVICE_ROLE_KEY` and `JOBS_SYNC_SECRET` as server-only environment variables in Vercel, then redeploy. Generate a long random value for `JOBS_SYNC_SECRET` and use the same value in GitHub Actions secrets.
- Add GitHub repository Actions secrets `WORLDCONNECT_APP_URL` (the deployed app's base URL, without a trailing slash) and `JOBS_SYNC_SECRET`.
- Run the **WorldConnect automatic job sync** workflow once using Actions → WorldConnect automatic job sync → Run workflow. It then runs every six hours.
- Imported jobs are upserted by provider ID, duplicates are removed, and listings not seen for 30 days are marked expired. Provider failures are recorded without deleting existing listings. If a provider is unavailable, its error is shown rather than inventing listings.

## Deploy

Import this repository into Vercel, configure the Supabase public environment variables, and deploy the `main` branch.

## Security

Row-level security is enabled on WorldConnect data tables. Keep the Supabase service-role key private and never expose secrets in `NEXT_PUBLIC_*` variables.


## Mentorship network

The opt-in mentorship network lets members publish a mentor profile with a headline, short bio, skills, languages, region and availability. Profiles are hidden from discovery until the member explicitly enables requests. Members can send a private mentorship goal and choose weekly, monthly or one-time cadence; mentors can accept or decline, requesters can withdraw, and either participant can mark an accepted mentorship complete.

For an existing database, apply `supabase/migrations/20261127_mentorship_marketplace.sql` only after confirming migrations through `20261126_enforce_member_blocks.sql` have been applied to the intended WorldConnect project. The migration is additive and uses the existing block-enforcement helper. It does not modify existing member content. Verify it with two separate test accounts before enabling the feature in production. Do not apply this migration to a different Supabase project.

## Personal MuleSoft India job workflow

The manual **Personal MuleSoft India Job Applications** workflow is scoped to the owner of this repository and produces a private-to-the-repository-run candidate-specific job shortlist artifact. It searches the existing WorldConnect job feed for MuleSoft and integration roles in Hyderabad, Bengaluru, Pune and eligible India-remote listings. It deduplicates results and flags employment type for verification rather than assuming every listing is full-time.

Run it from **GitHub → Actions → Personal MuleSoft India Job Applications → Run workflow**. Configure the repository Actions secret `WORLDCONNECT_APP_URL` with the HTTPS base URL of the deployed WorldConnect app. Download the CSV and Markdown report from the workflow artifacts.

**Important application limitation:** this first implementation discovers and matches jobs; it does not submit applications or claim that applications were sent. The existing job providers expose listings and employer application links, not a universal candidate-submission API. Actual unattended submission can only be enabled for employer/ATS channels that explicitly support it and after the candidate's resume, contact details, work authorization and application answers have been verified. CAPTCHA, MFA and other anti-bot checks are never bypassed. No candidate resume or credentials are stored in GitHub Actions by this workflow.
