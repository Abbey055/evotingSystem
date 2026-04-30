-- ============================================
-- COMPLETE E-VOTING SYSTEM DATABASE SETUP
-- Public-safe schema, policies, helper functions, and ballot seed
-- Private voter-register data is intentionally excluded from this template
-- ============================================

-- ============================================
-- 1. CREATE TABLES
-- ============================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS students (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  reg_number TEXT UNIQUE NOT NULL,
  student_number TEXT,
  full_name TEXT,
  college TEXT,
  school TEXT,
  course TEXT,
  campus TEXT,
  has_voted BOOLEAN DEFAULT FALSE,
  faculty TEXT DEFAULT 'School of Education',
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE students ADD COLUMN IF NOT EXISTS student_number TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS college TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS school TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS course TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS campus TEXT;
ALTER TABLE students ALTER COLUMN faculty SET DEFAULT 'School of Education';

CREATE TABLE IF NOT EXISTS positions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  display_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS candidates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  bio TEXT,
  image_url TEXT,
  position_id UUID REFERENCES positions(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vouchers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL,
  voucher_code TEXT UNIQUE NOT NULL,
  is_used BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voting_session_locks (
  email TEXT PRIMARY KEY REFERENCES students(email) ON DELETE CASCADE,
  reg_number TEXT NOT NULL,
  session_id TEXT UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  last_seen_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_email TEXT REFERENCES students(email),
  candidate_id UUID REFERENCES candidates(id),
  position_id UUID REFERENCES positions(id),
  voted_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- 2. ADD CONSTRAINTS
-- ============================================

ALTER TABLE votes DROP CONSTRAINT IF EXISTS unique_vote_per_position;
ALTER TABLE votes
ADD CONSTRAINT unique_vote_per_position UNIQUE (student_email, position_id);

CREATE INDEX IF NOT EXISTS idx_voting_session_locks_expires_at
ON voting_session_locks (expires_at);

-- ============================================
-- 3. CLEAR AND INSERT SEED DATA
-- ============================================

DELETE FROM votes;
DELETE FROM vouchers;
DELETE FROM voting_session_locks;
DELETE FROM candidates;
DELETE FROM positions;
DELETE FROM students;

-- Private voter register rows are intentionally excluded from this public repository.
-- Import your School of Education register privately after running this setup script.
-- See supabase_import_student_register.template.sql for the expected import format.

INSERT INTO positions (name, display_order) VALUES
('President', 1),
('Vice President', 2),
('Speaker', 3),
('Deputy Speaker', 4),
('Prime Minister', 5),
('Deputy Prime Minister', 6),
('Finance Minister', 7),
('Academic Minister', 8),
('Legal and Justice Minister', 9),
('Publicity and Information Minister', 10),
('Research and Proposal Minister', 11),
('Chief Coordinator', 12),
('Chief Editor', 13),
('Anti Sexual Harassment Minister', 14),
('Health and Welfare Minister', 15),
('Sports Minister', 16),
('DA Off Campus Minister', 17),
('Disability Minister', 18);

INSERT INTO candidates (name, bio, image_url, position_id) VALUES
('Mbabali Kenneth', 'Candidate for President.', '/images/candidates/president/mbabali-kenneth.jpeg', (SELECT id FROM positions WHERE name = 'President' LIMIT 1)),
('Muguluma Sophian', 'Candidate for President.', '/images/candidates/president/muguluma-sophian.jpeg', (SELECT id FROM positions WHERE name = 'President' LIMIT 1)),
('Namulema Cynthia', 'Candidate for President.', '/images/candidates/president/namulema-cynthia.jpeg', (SELECT id FROM positions WHERE name = 'President' LIMIT 1)),
('Ssali Isaac', 'Candidate for President.', '/images/candidates/president/ssali-isaac.jpeg', (SELECT id FROM positions WHERE name = 'President' LIMIT 1)),
('Ssempijja Samuel', 'Candidate for President.', '/images/candidates/president/ssempijja-samuel.jpeg', (SELECT id FROM positions WHERE name = 'President' LIMIT 1)),
('Kakooza Richard', 'Candidate for Vice President.', '/images/candidates/vice-president/kakooza-richard.jpeg', (SELECT id FROM positions WHERE name = 'Vice President' LIMIT 1)),
('Kibirige Catherine', 'Candidate for Vice President.', '/images/candidates/vice-president/kibirige-catherine.jpeg', (SELECT id FROM positions WHERE name = 'Vice President' LIMIT 1)),
('Nanono Patience Norah', 'Candidate for Vice President.', '/images/candidates/vice-president/nanono-patience-norah.jpeg', (SELECT id FROM positions WHERE name = 'Vice President' LIMIT 1)),
('Kisakye Peter', 'Candidate for Speaker.', '/images/candidates/speaker/kisakye-peter.jpeg', (SELECT id FROM positions WHERE name = 'Speaker' LIMIT 1)),
('Mirembe Catherine', 'Candidate for Deputy Speaker.', '/images/candidates/deputy-speaker/mirembe-catherine.jpeg', (SELECT id FROM positions WHERE name = 'Deputy Speaker' LIMIT 1)),
('Tumwijukye Wilbroad', 'Candidate for Deputy Speaker.', '/images/candidates/deputy-speaker/tumwijukye-walbroad.jpeg', (SELECT id FROM positions WHERE name = 'Deputy Speaker' LIMIT 1)),
('Winnie Kabazarwe', 'Candidate for Deputy Speaker.', '/images/candidates/deputy-speaker/winnie-kabazarwe.jpeg', (SELECT id FROM positions WHERE name = 'Deputy Speaker' LIMIT 1)),
('Kiwanuka Patrick', 'Candidate for Prime Minister.', '/images/candidates/prime-minister/kiwanuka-patrick.jpeg', (SELECT id FROM positions WHERE name = 'Prime Minister' LIMIT 1)),
('Ssegawa Joseph Rodney', 'Candidate for Prime Minister.', '/images/candidates/prime-minister/ssegawa-joseph-rodney.jpeg', (SELECT id FROM positions WHERE name = 'Prime Minister' LIMIT 1)),
('Tumwine Phenious', 'Candidate for Prime Minister.', '/images/candidates/prime-minister/tumwine-phenious.jpeg', (SELECT id FROM positions WHERE name = 'Prime Minister' LIMIT 1)),
('Kisalita Wilson', 'Candidate for Deputy Prime Minister.', '/images/candidates/deputy-prime-minister/kisalita-wilson.jpeg', (SELECT id FROM positions WHERE name = 'Deputy Prime Minister' LIMIT 1)),
('Natyaba Mary Sylivia', 'Candidate for Deputy Prime Minister.', '/images/candidates/deputy-prime-minister/natyaba-mary-sylivia.jpeg', (SELECT id FROM positions WHERE name = 'Deputy Prime Minister' LIMIT 1)),
('Ayebale Donozio', 'Candidate for Finance Minister.', '/images/candidates/finance-minister/ayebale-donozio.jpeg', (SELECT id FROM positions WHERE name = 'Finance Minister' LIMIT 1)),
('Luswata John Mark', 'Candidate for Finance Minister.', '/images/candidates/finance-minister/luswata-john-mark.jpeg', (SELECT id FROM positions WHERE name = 'Finance Minister' LIMIT 1)),
('Ajuna Powel', 'Candidate for Academic Minister.', '/images/candidates/academic-minister/ajuna-powel.jpeg', (SELECT id FROM positions WHERE name = 'Academic Minister' LIMIT 1)),
('Turimu Felix', 'Candidate for Academic Minister.', '/images/candidates/academic-minister/turimu-felix.jpeg', (SELECT id FROM positions WHERE name = 'Academic Minister' LIMIT 1)),
('Kimuli Sosipeter', 'Candidate for Legal and Justice Minister.', '/images/candidates/legal-and-justice-minister/kimuli-sosipeter.jpeg', (SELECT id FROM positions WHERE name = 'Legal and Justice Minister' LIMIT 1)),
('Mukisa Shear-Jashub', 'Candidate for Legal and Justice Minister.', '/images/candidates/legal-and-justice-minister/mukisa-shear-jashub.jpeg', (SELECT id FROM positions WHERE name = 'Legal and Justice Minister' LIMIT 1)),
('Ninshaba Emmanuel', 'Candidate for Publicity and Information Minister.', '/images/candidates/publicity-and-information-minister/ninshaba-emmanuel.jpeg', (SELECT id FROM positions WHERE name = 'Publicity and Information Minister' LIMIT 1)),
('Nakyazze Ruth', 'Candidate for Research and Proposal Minister.', '/images/candidates/research-and-proposal-minister/nakyazze-ruth.jpeg', (SELECT id FROM positions WHERE name = 'Research and Proposal Minister' LIMIT 1)),
('Senkungu Shafiq', 'Candidate for Chief Coordinator.', '/images/candidates/chief-coordinator/senkungu-shafiq.jpeg', (SELECT id FROM positions WHERE name = 'Chief Coordinator' LIMIT 1)),
('Kisakye Catherine', 'Candidate for Chief Editor.', '/images/candidates/chief-editor/kisakye-catherine.jpeg', (SELECT id FROM positions WHERE name = 'Chief Editor' LIMIT 1)),
('Naluwaga Shira', 'Candidate for Anti Sexual Harassment Minister.', '/images/candidates/anti-sexual-harassment-minister/naluwaga-shira.jpeg', (SELECT id FROM positions WHERE name = 'Anti Sexual Harassment Minister' LIMIT 1)),
('Kengyeya Mariam', 'Candidate for Health and Welfare Minister.', '/images/candidates/health-and-welfare-minister/kengyeya-mariam.jpeg', (SELECT id FROM positions WHERE name = 'Health and Welfare Minister' LIMIT 1)),
('Sematiko Ronald', 'Candidate for Sports Minister.', '/images/candidates/sports-minister/sematiko-ronald.jpeg', (SELECT id FROM positions WHERE name = 'Sports Minister' LIMIT 1)),
('Salamwike Faizo', 'Candidate for DA Off Campus Minister.', '/images/candidates/da-off-campus-minister/salamwike-faizo.jpeg', (SELECT id FROM positions WHERE name = 'DA Off Campus Minister' LIMIT 1)),
('Atwijukire Robert', 'Candidate for Disability Minister.', '/images/candidates/disability-minister/atwijukire-robert.jpeg', (SELECT id FROM positions WHERE name = 'Disability Minister' LIMIT 1));

-- ============================================
-- 4. ENABLE ROW LEVEL SECURITY (RLS)
-- ============================================

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read students" ON students;
DROP POLICY IF EXISTS "Public can read students" ON students;
DROP POLICY IF EXISTS "Public can update students" ON students;
DROP POLICY IF EXISTS "Public can read positions" ON positions;
DROP POLICY IF EXISTS "Public can read candidates" ON candidates;
DROP POLICY IF EXISTS "Public can insert vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can update vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can read vouchers" ON vouchers;
DROP POLICY IF EXISTS "Public can read votes" ON votes;
DROP POLICY IF EXISTS "Public can insert votes" ON votes;
DROP POLICY IF EXISTS "Anyone can insert vouchers" ON vouchers;
DROP POLICY IF EXISTS "Anyone can update vouchers" ON vouchers;
DROP POLICY IF EXISTS "Anyone can read vouchers" ON vouchers;
DROP POLICY IF EXISTS "Anyone can read votes" ON votes;
DROP POLICY IF EXISTS "Students can vote once per position" ON votes;

CREATE POLICY "Public can read students"
ON students FOR SELECT
USING (true);

CREATE POLICY "Public can read positions"
ON positions FOR SELECT
USING (true);

CREATE POLICY "Public can read candidates"
ON candidates FOR SELECT
USING (true);

CREATE POLICY "Public can read votes"
ON votes FOR SELECT
USING (true);

-- ============================================
-- 5. CREATE HELPER FUNCTIONS
-- ============================================

DROP FUNCTION IF EXISTS generate_voucher(TEXT);
DROP FUNCTION IF EXISTS consume_voucher(TEXT, TEXT);
DROP FUNCTION IF EXISTS verify_voucher_session(TEXT, TEXT, TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS release_voting_session(TEXT, TEXT);
DROP FUNCTION IF EXISTS has_student_voted(TEXT);
DROP FUNCTION IF EXISTS get_vote_counts();
DROP TRIGGER IF EXISTS after_vote_finalize ON votes;
DROP FUNCTION IF EXISTS finalize_student_ballot();

CREATE OR REPLACE FUNCTION generate_voucher(student_email TEXT)
RETURNS TEXT AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  voucher_code TEXT;
  already_voted BOOLEAN;
BEGIN
  SELECT has_voted INTO already_voted
  FROM students
  WHERE LOWER(email) = normalized_email;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_STUDENT';
  END IF;

  IF COALESCE(already_voted, FALSE) THEN
    RAISE EXCEPTION 'ALREADY_VOTED';
  END IF;

  DELETE FROM voting_session_locks
  WHERE email = normalized_email
    AND expires_at <= NOW();

  IF EXISTS (
    SELECT 1
    FROM voting_session_locks
    WHERE email = normalized_email
      AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'ACTIVE_SESSION';
  END IF;

  UPDATE vouchers
  SET is_used = TRUE
  WHERE LOWER(email) = normalized_email
    AND is_used = FALSE;

  LOOP
    voucher_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 6));

    BEGIN
      INSERT INTO vouchers (email, voucher_code, is_used)
      VALUES (normalized_email, voucher_code, FALSE);
      RETURN voucher_code;
    EXCEPTION
      WHEN unique_violation THEN
        -- retry until a unique code is created
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION consume_voucher(student_email TEXT, input_voucher TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  voucher_id UUID;
  already_voted BOOLEAN;
BEGIN
  SELECT has_voted INTO already_voted
  FROM students
  WHERE LOWER(email) = normalized_email;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF COALESCE(already_voted, FALSE) THEN
    RETURN FALSE;
  END IF;

  SELECT id INTO voucher_id
  FROM vouchers
  WHERE LOWER(email) = normalized_email
    AND voucher_code = UPPER(TRIM(input_voucher))
    AND is_used = FALSE
  LIMIT 1;

  IF voucher_id IS NOT NULL THEN
    UPDATE vouchers SET is_used = TRUE WHERE id = voucher_id;
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION verify_voucher_session(
  student_email TEXT,
  student_reg_number TEXT,
  input_voucher TEXT,
  requested_session_id TEXT,
  session_ttl_seconds INTEGER DEFAULT 1800
)
RETURNS TEXT AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  normalized_reg_number TEXT := UPPER(REGEXP_REPLACE(TRIM(student_reg_number), '\s+', '', 'g'));
  normalized_session_id TEXT := TRIM(requested_session_id);
  normalized_voucher TEXT := UPPER(REGEXP_REPLACE(TRIM(input_voucher), '[^A-Z0-9]', '', 'g'));
  stored_reg_number TEXT;
  voucher_id UUID;
  already_voted BOOLEAN;
  session_expires_at TIMESTAMP := NOW() + make_interval(secs => GREATEST(COALESCE(session_ttl_seconds, 1800), 300));
  locked_email TEXT;
BEGIN
  IF normalized_session_id = '' THEN
    RETURN 'INVALID_SESSION';
  END IF;

  SELECT reg_number, has_voted
  INTO stored_reg_number, already_voted
  FROM students
  WHERE LOWER(email) = normalized_email
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'INVALID_STUDENT';
  END IF;

  IF UPPER(REGEXP_REPLACE(COALESCE(stored_reg_number, ''), '\s+', '', 'g')) <> normalized_reg_number THEN
    RETURN 'INVALID_STUDENT';
  END IF;

  IF COALESCE(already_voted, FALSE) THEN
    RETURN 'ALREADY_VOTED';
  END IF;

  SELECT id INTO voucher_id
  FROM vouchers
  WHERE LOWER(email) = normalized_email
    AND voucher_code = normalized_voucher
    AND is_used = FALSE
  LIMIT 1
  FOR UPDATE;

  IF voucher_id IS NULL THEN
    RETURN 'INVALID_VOUCHER';
  END IF;

  DELETE FROM voting_session_locks
  WHERE email = normalized_email
    AND expires_at <= NOW();

  INSERT INTO voting_session_locks (email, reg_number, session_id, created_at, last_seen_at, expires_at)
  VALUES (normalized_email, normalized_reg_number, normalized_session_id, NOW(), NOW(), session_expires_at)
  ON CONFLICT (email) DO UPDATE
  SET reg_number = EXCLUDED.reg_number,
      session_id = EXCLUDED.session_id,
      created_at = NOW(),
      last_seen_at = NOW(),
      expires_at = EXCLUDED.expires_at
  WHERE voting_session_locks.expires_at <= NOW()
     OR voting_session_locks.session_id = EXCLUDED.session_id
  RETURNING email INTO locked_email;

  IF locked_email IS NULL THEN
    RETURN 'ACTIVE_SESSION';
  END IF;

  UPDATE vouchers
  SET is_used = TRUE
  WHERE id = voucher_id;

  RETURN 'VERIFIED';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION release_voting_session(
  student_email TEXT,
  requested_session_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  normalized_session_id TEXT := NULLIF(TRIM(requested_session_id), '');
  released_count INTEGER := 0;
BEGIN
  DELETE FROM voting_session_locks
  WHERE email = normalized_email
    AND (
      normalized_session_id IS NULL
      OR session_id = normalized_session_id
      OR expires_at <= NOW()
    );

  GET DIAGNOSTICS released_count = ROW_COUNT;
  RETURN released_count > 0;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION has_student_voted(student_email TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  voted BOOLEAN;
BEGIN
  SELECT has_voted INTO voted
  FROM students
  WHERE LOWER(email) = LOWER(TRIM(student_email));

  RETURN COALESCE(voted, FALSE);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION get_vote_counts()
RETURNS TABLE(candidate_name TEXT, position_name TEXT, vote_count BIGINT) AS $$
BEGIN
  RETURN QUERY
  SELECT c.name, p.name, COUNT(v.id)::BIGINT
  FROM candidates c
  JOIN positions p ON c.position_id = p.id
  LEFT JOIN votes v ON v.candidate_id = c.id
  GROUP BY c.id, p.id, p.display_order
  ORDER BY p.display_order, COUNT(v.id) DESC;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION finalize_student_ballot()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE students
  SET has_voted = TRUE
  WHERE email = NEW.student_email;

  UPDATE vouchers
  SET is_used = TRUE
  WHERE email = NEW.student_email
    AND is_used = FALSE;

  DELETE FROM voting_session_locks
  WHERE email = NEW.student_email;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_vote_finalize
AFTER INSERT ON votes
FOR EACH ROW
EXECUTE FUNCTION finalize_student_ballot();

-- ============================================
-- 6. OPTIONAL VOUCHER SMOKE TEST
-- ============================================

-- Uncomment after importing a real student register.
-- DELETE FROM vouchers WHERE LOWER(email) = LOWER('student@example.com');
-- SELECT generate_voucher('student@example.com') AS your_voucher_code;

-- ============================================
-- 7. VERIFY
-- ============================================

SELECT 'SETUP COMPLETE' AS status;
SELECT COUNT(*) AS total_registered_voters FROM students;
SELECT full_name, email, reg_number, course, has_voted FROM students ORDER BY reg_number LIMIT 20;
SELECT email, voucher_code, is_used FROM vouchers ORDER BY created_at DESC;
