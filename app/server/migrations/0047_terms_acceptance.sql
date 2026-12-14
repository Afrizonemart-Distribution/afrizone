-- The sign-up tick box (services/terms.ts): when someone accepted the Part
-- Time terms, and which version. Null for everyone so far, so existing
-- Partimers are asked once in the app.
ALTER TABLE "User" ADD COLUMN "termsAcceptedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "termsVersion" TEXT;
