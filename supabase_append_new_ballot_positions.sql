-- ============================================
-- APPEND NEW BALLOT POSITIONS WITHOUT RESETTING VOTES
-- Safe for an existing live ballot
-- ============================================

BEGIN;

UPDATE positions
SET display_order = CASE name
  WHEN 'Publicity and Information Minister' THEN 10
  WHEN 'Research and Proposal Minister' THEN 11
  WHEN 'Chief Coordinator' THEN 12
  WHEN 'Chief Editor' THEN 13
  WHEN 'Anti Sexual Harassment Minister' THEN 14
  WHEN 'Health and Welfare Minister' THEN 15
  WHEN 'Sports Minister' THEN 16
  WHEN 'DA Off Campus Minister' THEN 17
  WHEN 'Disability Minister' THEN 18
  ELSE display_order
END
WHERE name IN (
  'Publicity and Information Minister',
  'Research and Proposal Minister',
  'Chief Coordinator',
  'Chief Editor',
  'Anti Sexual Harassment Minister',
  'Health and Welfare Minister',
  'Sports Minister',
  'DA Off Campus Minister',
  'Disability Minister'
);

INSERT INTO positions (name, display_order)
SELECT v.name, v.display_order
FROM (
  VALUES
    ('Publicity and Information Minister', 10),
    ('Research and Proposal Minister', 11),
    ('Chief Coordinator', 12),
    ('Chief Editor', 13),
    ('Anti Sexual Harassment Minister', 14),
    ('Health and Welfare Minister', 15),
    ('Sports Minister', 16),
    ('DA Off Campus Minister', 17),
    ('Disability Minister', 18)
) AS v(name, display_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM positions p
  WHERE p.name = v.name
);

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Ninshaba Emmanuel',
  'Candidate for Publicity and Information Minister.',
  '/images/candidates/publicity-and-information-minister/ninshaba-emmanuel.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Publicity and Information Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Ninshaba Emmanuel'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Nakyazze Ruth',
  'Candidate for Research and Proposal Minister.',
  '/images/candidates/research-and-proposal-minister/nakyazze-ruth.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Research and Proposal Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Nakyazze Ruth'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Senkungu Shafiq',
  'Candidate for Chief Coordinator.',
  '/images/candidates/chief-coordinator/senkungu-shafiq.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Chief Coordinator'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Senkungu Shafiq'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Kisakye Catherine',
  'Candidate for Chief Editor.',
  '/images/candidates/chief-editor/kisakye-catherine.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Chief Editor'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Kisakye Catherine'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Naluwaga Shira',
  'Candidate for Anti Sexual Harassment Minister.',
  '/images/candidates/anti-sexual-harassment-minister/naluwaga-shira.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Anti Sexual Harassment Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Naluwaga Shira'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Kengyeya Mariam',
  'Candidate for Health and Welfare Minister.',
  '/images/candidates/health-and-welfare-minister/kengyeya-mariam.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Health and Welfare Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Kengyeya Mariam'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Sematiko Ronald',
  'Candidate for Sports Minister.',
  '/images/candidates/sports-minister/sematiko-ronald.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Sports Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Sematiko Ronald'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Salamwike Faizo',
  'Candidate for DA Off Campus Minister.',
  '/images/candidates/da-off-campus-minister/salamwike-faizo.jpeg',
  p.id
FROM positions p
WHERE p.name = 'DA Off Campus Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Salamwike Faizo'
  );

INSERT INTO candidates (name, bio, image_url, position_id)
SELECT
  'Atwijukire Robert',
  'Candidate for Disability Minister.',
  '/images/candidates/disability-minister/atwijukire-robert.jpeg',
  p.id
FROM positions p
WHERE p.name = 'Disability Minister'
  AND NOT EXISTS (
    SELECT 1
    FROM candidates c
    WHERE c.position_id = p.id
      AND c.name = 'Atwijukire Robert'
  );

COMMIT;
