-- Sign-up with email and password, then a code to confirm the email
-- (routes/verifyContact.ts). The phone number is confirmed later, inside the
-- identity check, with a text code.
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "phoneVerifiedAt" DATETIME;

-- Everyone who already has an account keeps signing in as before: their
-- email counts as confirmed, and a phone they signed in with by text code
-- counts as confirmed too.
UPDATE "User" SET "emailVerifiedAt" = "createdAt";
UPDATE "User" SET "phoneVerifiedAt" = "createdAt" WHERE "phone" IS NOT NULL;
