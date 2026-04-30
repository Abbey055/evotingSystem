-- Reset the system after QA/testing so live voting can start cleanly.
-- This clears recorded test votes, vouchers, session locks, voted flags,
-- and removes the standalone test voter account.
-- Run this in the Supabase SQL editor before opening voting live.
-- Do not run this while students are actively voting.

BEGIN;

UPDATE public.candidates
SET name = 'Tumwijukye Wilbroad'
WHERE lower(name) = lower('Tumwijukye Walbroad');

DELETE FROM public.votes;
DELETE FROM public.vouchers;
DELETE FROM public.voting_session_locks;

UPDATE public.students
SET has_voted = FALSE
WHERE has_voted = TRUE;

DELETE FROM public.students
WHERE email = 'student@example.com';

COMMIT;

SELECT
  (SELECT COUNT(*) FROM public.votes) AS votes_remaining,
  (SELECT COUNT(*) FROM public.vouchers) AS vouchers_remaining,
  (SELECT COUNT(*) FROM public.voting_session_locks) AS session_locks_remaining,
  (SELECT COUNT(*) FROM public.students WHERE has_voted = TRUE) AS students_still_marked_voted,
  (SELECT COUNT(*) FROM public.students WHERE email = 'student@example.com') AS test_voter_rows_remaining,
  (SELECT name FROM public.candidates WHERE lower(name) = lower('Tumwijukye Wilbroad') LIMIT 1) AS corrected_candidate_name;
