# Faculty Voting System

Supabase-backed faculty e-voting client built with React.

## Supabase setup

Run `supabase_complete_setup.template.sql` in the Supabase SQL Editor to create the voting tables, seed the full MESA ballot, configure RLS policies, and install the helper functions and ballot-finalization trigger.

For the voter register, use `supabase_import_student_register.template.sql` as a private template and replace the placeholder block with rows generated from your own secure register export before running it.

The public repository intentionally excludes the real student register, private import SQL, local Vercel files, and local environment files. Keep those only in ignored local paths such as `studentregister/`, `.vercel/`, `supabase_complete_setup.sql`, and `supabase_import_student_register.sql`.

## Student flow

1. Student enters an email address and registration number.
2. The server checks the `students` table to confirm the student is eligible and has not voted.
3. The server generates a fresh six-character voucher for the verified register record and emails it to the student.
4. The student copies the voucher from their inbox into the voucher step, and the server validates it before opening the ballot.
5. Voucher verification creates a short-lived server-side voting session for that browser.
6. The voting wizard opens one position at a time with a single selection per position, and students may skip offices they prefer not to vote in.
7. Before the final ballot is submitted, the server records the selected votes once and closes any remaining open vouchers for that student.

Only the latest voucher generated for a student remains valid, and the student account is locked after a successful ballot.

## Project structure

```text
faculty-voting-system/
|-- client/
|   |-- public/
|   |   `-- index.html
|   |-- src/
|   |   |-- components/
|   |   |   |-- Confirmation.jsx
|   |   |   |-- Login.jsx
|   |   |   |-- VoucherVerification.jsx
|   |   |   `-- VotingWizard.jsx
|   |   |-- services/
|   |   |   `-- supabase.js
|   |   |-- styles/
|   |   |   `-- index.css
|   |   |-- App.js
|   |   |-- index.css
|   |   `-- index.js
|   |-- .env.example
|   `-- package.json
`-- README.md
```

## Local setup

1. Open `client`.
2. Copy `.env.example` to `.env.local`.
3. Add your Supabase URL and anon key.
4. Run `npm install`.
5. Run `npm start`.

Note:

- `npm start` is enough for the ballot UI and public data reads.
- The secure voucher send / verify / submit flow now depends on the repository-level `/api` routes. To test that full flow locally, use `vercel dev` from the repo root or test against a deployed environment that has the server env vars below.

## Supabase tables expected by the client

- `students(email, reg_number, student_number, full_name, college, school, course, campus, has_voted, faculty)`
- `positions(id, name, display_order)`
- `candidates(id, name, bio, image_url, position_id)`
- `vouchers(id, email, voucher_code, is_used)`
- `votes(student_email, candidate_id, position_id, voted_at)`

## Vercel deployment

This repo now includes a root [`vercel.json`](./vercel.json) so Vercel can build the React app from `client` without changing the project root directory.

1. Import this repository into Vercel.
2. Leave the root directory as the repository root.
3. Add `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` in the Vercel environment settings.
4. Add the secure voting server env vars listed below.
5. Deploy.

Notes:

- Direct visits to `/admin` are rewritten to the React app entry file, so the admin login route still works after deployment.
- The production build output is served from `client/build`.
- If you update the environment variables later, redeploy the project so the frontend rebuild picks them up.
- `vercel.json` now adds stricter browser security headers, including CSP, frame protection, transport security, and restricted browser permissions.

If your Supabase policies are strict, make sure the frontend can:

- read from `students`, `positions`, and `candidates`
- read from `votes` if you want the current admin dashboard to continue using anon reads

The secure voter flow no longer relies on public writes to `students`, `vouchers`, or `votes`.

## Voucher delivery

The live app now uses inbox delivery for vouchers:

1. Student submits email + registration number.
2. Vercel API verifies the voter against the register.
3. The server generates a new voucher with the Supabase service role key.
4. Resend delivers that voucher to the student's inbox.
5. The student pastes the code into the voucher screen.
6. The server verifies the code and creates a short-lived signed voting session cookie.
7. Final ballot submission is accepted only from that verified server-side session.

Required Vercel environment variables:

- `SUPABASE_SERVICE_ROLE_KEY`
- `RESEND_API_KEY`
- `VOUCHER_FROM_EMAIL`
- `VOTER_SESSION_SECRET`

Optional Vercel environment variables:

- `VOUCHER_REPLY_TO_EMAIL`
- `VOUCHER_APP_NAME`
- `VOTER_SESSION_TTL_SECONDS`
- `REACT_APP_VOTING_API_BASE_URL`

Notes:

- If a student requests another voucher before voting, the previous unused voucher is invalidated automatically.
- The voucher is no longer supposed to be revealed by the client. In normal production use, students must retrieve it from their email inbox.
- The current admin dashboard still reads `students` and `votes` through the anon client. That remains functional, but the sensitive write paths have been moved server-side.

## Database hardening

For fresh installs, [`supabase_complete_setup.template.sql`](./supabase_complete_setup.template.sql) removes public writes to `students`, `vouchers`, and `votes`.

For existing deployments, run:

- [`supabase_update_voucher_workflow.sql`](./supabase_update_voucher_workflow.sql) if you still need the latest voucher helper functions
- [`supabase_lock_down_voting_access.sql`](./supabase_lock_down_voting_access.sql) to remove public voucher access and public ballot submission
- [`supabase_reset_testing_state.sql`](./supabase_reset_testing_state.sql) right before go-live if you need to clear QA/test votes, vouchers, session locks, voted flags, and the standalone test voter

## Security notes

- The legacy browser-only admin login has been disabled because client-side credentials are not secure.
- Voucher requests and voucher verification now include browser-side throttling to slow repeated abuse attempts.
- The session stored in `sessionStorage` no longer persists the current voucher code across refreshes.
- Voucher verification now creates a short-lived signed server session before ballot submission.
- Public anon writes to `students`, `vouchers`, and `votes` are no longer required for the main voter flow.

## Admin access

The in-app admin route now depends on Vercel server-side session variables instead of client-side credentials.

Set these Vercel environment variables before using `/admin`:

- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `ADMIN_SESSION_SECRET`

After those are set and the site is redeployed, the admin login is available at `/admin`.
