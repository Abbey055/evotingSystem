-- Enable single active ballot session per student.
-- Run this on an existing Supabase database before deploying the API changes live.

BEGIN;

CREATE TABLE IF NOT EXISTS public.voting_session_locks (
  email TEXT PRIMARY KEY REFERENCES public.students(email) ON DELETE CASCADE,
  reg_number TEXT NOT NULL,
  session_id TEXT UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  last_seen_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_voting_session_locks_expires_at
ON public.voting_session_locks (expires_at);

ALTER TABLE public.voting_session_locks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read voting session locks" ON public.voting_session_locks;
DROP POLICY IF EXISTS "Anyone can insert voting session locks" ON public.voting_session_locks;
DROP POLICY IF EXISTS "Anyone can update voting session locks" ON public.voting_session_locks;
DROP POLICY IF EXISTS "Public can read voting session locks" ON public.voting_session_locks;
DROP POLICY IF EXISTS "Public can insert voting session locks" ON public.voting_session_locks;
DROP POLICY IF EXISTS "Public can update voting session locks" ON public.voting_session_locks;

CREATE OR REPLACE FUNCTION public.generate_voucher(student_email TEXT)
RETURNS TEXT AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  voucher_code TEXT;
  already_voted BOOLEAN;
BEGIN
  SELECT has_voted INTO already_voted
  FROM public.students
  WHERE LOWER(email) = normalized_email;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_STUDENT';
  END IF;

  IF COALESCE(already_voted, FALSE) THEN
    RAISE EXCEPTION 'ALREADY_VOTED';
  END IF;

  DELETE FROM public.voting_session_locks
  WHERE email = normalized_email
    AND expires_at <= NOW();

  IF EXISTS (
    SELECT 1
    FROM public.voting_session_locks
    WHERE email = normalized_email
      AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'ACTIVE_SESSION';
  END IF;

  UPDATE public.vouchers
  SET is_used = TRUE
  WHERE LOWER(email) = normalized_email
    AND is_used = FALSE;

  LOOP
    voucher_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 6));

    BEGIN
      INSERT INTO public.vouchers (email, voucher_code, is_used)
      VALUES (normalized_email, voucher_code, FALSE);
      RETURN voucher_code;
    EXCEPTION
      WHEN unique_violation THEN
        -- retry until a unique code is created
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.verify_voucher_session(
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
  FROM public.students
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
  FROM public.vouchers
  WHERE LOWER(email) = normalized_email
    AND voucher_code = normalized_voucher
    AND is_used = FALSE
  LIMIT 1
  FOR UPDATE;

  IF voucher_id IS NULL THEN
    RETURN 'INVALID_VOUCHER';
  END IF;

  DELETE FROM public.voting_session_locks
  WHERE email = normalized_email
    AND expires_at <= NOW();

  INSERT INTO public.voting_session_locks (email, reg_number, session_id, created_at, last_seen_at, expires_at)
  VALUES (normalized_email, normalized_reg_number, normalized_session_id, NOW(), NOW(), session_expires_at)
  ON CONFLICT (email) DO UPDATE
  SET reg_number = EXCLUDED.reg_number,
      session_id = EXCLUDED.session_id,
      created_at = NOW(),
      last_seen_at = NOW(),
      expires_at = EXCLUDED.expires_at
  WHERE public.voting_session_locks.expires_at <= NOW()
     OR public.voting_session_locks.session_id = EXCLUDED.session_id
  RETURNING email INTO locked_email;

  IF locked_email IS NULL THEN
    RETURN 'ACTIVE_SESSION';
  END IF;

  UPDATE public.vouchers
  SET is_used = TRUE
  WHERE id = voucher_id;

  RETURN 'VERIFIED';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.release_voting_session(
  student_email TEXT,
  requested_session_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  normalized_email TEXT := LOWER(TRIM(student_email));
  normalized_session_id TEXT := NULLIF(TRIM(requested_session_id), '');
  released_count INTEGER := 0;
BEGIN
  DELETE FROM public.voting_session_locks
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

CREATE OR REPLACE FUNCTION public.finalize_student_ballot()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.students
  SET has_voted = TRUE
  WHERE email = NEW.student_email;

  UPDATE public.vouchers
  SET is_used = TRUE
  WHERE email = NEW.student_email
    AND is_used = FALSE;

  DELETE FROM public.voting_session_locks
  WHERE email = NEW.student_email;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS after_vote_finalize ON public.votes;
CREATE TRIGGER after_vote_finalize
AFTER INSERT ON public.votes
FOR EACH ROW
EXECUTE FUNCTION public.finalize_student_ballot();

COMMIT;

SELECT
  COUNT(*) AS active_session_lock_rows
FROM public.voting_session_locks;
