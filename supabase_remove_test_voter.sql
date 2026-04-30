-- Remove the live test voter and any dependent records.
-- Run this in the Supabase SQL editor.

BEGIN;

DELETE FROM public.votes
WHERE student_email = 'student@example.com';

DELETE FROM public.vouchers
WHERE email = 'student@example.com';

DELETE FROM public.voting_session_locks
WHERE email = 'student@example.com';

DELETE FROM public.students
WHERE email = 'student@example.com';

COMMIT;

SELECT
  (SELECT COUNT(*) FROM public.students WHERE email = 'student@example.com') AS student_rows_remaining,
  (SELECT COUNT(*) FROM public.vouchers WHERE email = 'student@example.com') AS voucher_rows_remaining,
  (SELECT COUNT(*) FROM public.voting_session_locks WHERE email = 'student@example.com') AS session_lock_rows_remaining,
  (SELECT COUNT(*) FROM public.votes WHERE student_email = 'student@example.com') AS vote_rows_remaining;
