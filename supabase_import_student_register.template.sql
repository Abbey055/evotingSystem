-- ============================================
-- IMPORT SCHOOL OF EDUCATION STUDENT REGISTER
-- Private template: real voter rows are intentionally excluded
-- ============================================

BEGIN;

ALTER TABLE students ADD COLUMN IF NOT EXISTS student_number TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS college TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS school TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS course TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS campus TEXT;
ALTER TABLE students ALTER COLUMN faculty SET DEFAULT 'School of Education';

DELETE FROM votes;
DELETE FROM vouchers;
DELETE FROM students;

-- Replace this guard with privately generated student rows before running.
-- Expected format:
-- INSERT INTO students (email, reg_number, student_number, full_name, college, school, course, campus, faculty, has_voted) VALUES
-- ('student@example.com', '24/U/00000/PS', '2400700000', 'Example Student', 'College of Education and External Studies', 'School of Education', 'BECE', 'Main Campus', 'School of Education', false);
DO $$
BEGIN
  RAISE EXCEPTION 'No voter register rows are included in the public template. Generate a private import file before running this script.';
END;
$$ LANGUAGE plpgsql;

COMMIT;

SELECT COUNT(*) AS total_registered_voters FROM students;
SELECT full_name, email, reg_number, course FROM students ORDER BY reg_number LIMIT 20;
