-- The identity check is done one part at a time (routes/me.ts): the kind of
-- ID is saved with its photo, instead of only when everything is sent.
ALTER TABLE "User" ADD COLUMN "idType" TEXT;
