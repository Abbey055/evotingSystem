-- ============================================
-- NON-DESTRUCTIVE VOUCHER WORKFLOW UPDATE
-- Keeps existing students, votes, and ballot data
-- ============================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DROP TRIGGER IF EXISTS after_vote_finalize ON votes;
DROP FUNCTION IF EXISTS generate_voucher(TEXT);
DROP FUNCTION IF EXISTS consume_voucher(TEXT, TEXT);
DROP FUNCTION IF EXISTS has_student_voted(TEXT);
DROP FUNCTION IF EXISTS get_vote_counts();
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

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER after_vote_finalize
AFTER INSERT ON votes
FOR EACH ROW
EXECUTE FUNCTION finalize_student_ballot();
