-- ============================================
-- LOCK DOWN PUBLIC VOTING ACCESS
-- Run this on existing deployments after the
-- voucher email + server-side vote APIs are live.
-- ============================================

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE voting_session_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read students" ON students;
DROP POLICY IF EXISTS "Public can read students" ON students;
DROP POLICY IF EXISTS "Anyone can update students" ON students;
DROP POLICY IF EXISTS "Public can update students" ON students;

DROP POLICY IF EXISTS "Anyone can insert vouchers" ON vouchers;
DROP POLICY IF EXISTS "Anyone can update vouchers" ON vouchers;
DROP POLICY IF EXISTS "Anyone can read vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can insert vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can update vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can read vouchers" ON vouchers;

DROP POLICY IF EXISTS "Anyone can read voting session locks" ON voting_session_locks;
DROP POLICY IF EXISTS "Anyone can insert voting session locks" ON voting_session_locks;
DROP POLICY IF EXISTS "Anyone can update voting session locks" ON voting_session_locks;
DROP POLICY IF EXISTS "Public can read voting session locks" ON voting_session_locks;
DROP POLICY IF EXISTS "Public can insert voting session locks" ON voting_session_locks;
DROP POLICY IF EXISTS "Public can update voting session locks" ON voting_session_locks;

DROP POLICY IF EXISTS "Anyone can read votes" ON votes;
DROP POLICY IF EXISTS "Public can read votes" ON votes;
DROP POLICY IF EXISTS "Students can vote once per position" ON votes;
DROP POLICY IF EXISTS "Public can insert votes" ON votes;

CREATE POLICY "Public can read students"
ON students FOR SELECT
USING (true);

CREATE POLICY "Public can read votes"
ON votes FOR SELECT
USING (true);

-- No public policy is recreated for:
-- students UPDATE
-- vouchers SELECT / INSERT / UPDATE
-- voting_session_locks SELECT / INSERT / UPDATE / DELETE
-- votes INSERT
--
-- Those actions now run only through the server-side APIs
-- using the Supabase service role key.
