-- ============================================
-- REFRESH BALLOT DATA ONLY
-- Keeps student records, resets ballot activity
-- ============================================

BEGIN;

DELETE FROM votes;
DELETE FROM vouchers;
DELETE FROM voting_session_locks;
UPDATE students SET has_voted = false;
DELETE FROM candidates;
DELETE FROM positions;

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

COMMIT;
