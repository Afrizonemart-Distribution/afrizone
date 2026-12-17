-- The identity check (services/kycRules.ts): date of birth, NIN, and when
-- everything was handed in. Null kycSubmittedAt = "not verified".
ALTER TABLE "User" ADD COLUMN "dateOfBirth" DATETIME;
ALTER TABLE "User" ADD COLUMN "nin" TEXT;
ALTER TABLE "User" ADD COLUMN "kycSubmittedAt" DATETIME;

-- Anyone already verified keeps it (dated by when they joined: the real date
-- was never kept). Everyone else, including anyone waiting on review, is "not
-- verified" until they hand in the full check: the NIN, date of birth and CV
-- are new and mandatory.
UPDATE "User" SET "kycSubmittedAt" = "createdAt"
WHERE "role" = 'WORKER'
  AND "kycStatus" IN ('VERIFIED', 'TIER_APPROVED');

-- Students: any proof of enrolment, no expiry date or reference number.
UPDATE "CredentialType"
SET "name" = 'Proof of enrolment',
    "requiresExpiry" = 0,
    "requiresReference" = 0,
    "issuerHint" = 'Admission or acceptance letter, school ID, or a letter from your school'
WHERE "slug" = 'student-enrolment';
