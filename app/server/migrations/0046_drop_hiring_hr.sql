-- Hiring and HR leave Part Time (2026-12-14): AZM HR has its own platform.
-- Jobs, job applications, job alerts and talent pools go. On the day this was
-- written the live database held no rows in any of them.
--
-- Children before parents. The User columns jobAlertEmail/Sms/Whatsapp stay:
-- dropping a column from User means rebuilding the table every other table
-- points at, which is not worth it for three unused booleans.
PRAGMA defer_foreign_keys = ON;

DROP TABLE IF EXISTS "JobAlert";
DROP TABLE IF EXISTS "JobApplication";
DROP TABLE IF EXISTS "Job";
DROP TABLE IF EXISTS "TalentPoolMember";
DROP TABLE IF EXISTS "TalentPool";
