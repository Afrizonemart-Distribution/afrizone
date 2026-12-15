-- APK downloads from the website (routes/appDownload.ts). One row per
-- download started. No IP address is stored: visitorKey is a hash of the day,
-- the IP and the browser, so the same phone counts once a day and cannot be
-- followed from one day to the next.
CREATE TABLE "AppDownload" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "build" TEXT,
    "country" TEXT,
    "visitorKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AppDownload_createdAt_idx" ON "AppDownload"("createdAt");
CREATE INDEX "AppDownload_visitorKey_idx" ON "AppDownload"("visitorKey");
