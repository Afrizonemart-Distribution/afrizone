-- Route tracking (services/routeTrips.ts): a Track route switch on tasks,
-- and the trip from Start task to Finish with its GPS points.
ALTER TABLE "Task" ADD COLUMN "trackRoute" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "RouteTrip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "outcome" TEXT,
    "outcomeNote" TEXT,
    "distanceM" INTEGER NOT NULL DEFAULT 0,
    "pointCount" INTEGER NOT NULL DEFAULT 0,
    "mockedCount" INTEGER NOT NULL DEFAULT 0,
    "lastLat" REAL,
    "lastLng" REAL,
    "lastAt" DATETIME,
    CONSTRAINT "RouteTrip_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RouteTrip_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "RouteTrip_taskId_idx" ON "RouteTrip"("taskId");
CREATE INDEX "RouteTrip_workerId_finishedAt_idx" ON "RouteTrip"("workerId", "finishedAt");

CREATE TABLE "RoutePoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL,
    "accuracyM" REAL,
    "speedMps" REAL,
    "mocked" BOOLEAN NOT NULL DEFAULT false,
    "recordedAt" DATETIME NOT NULL,
    CONSTRAINT "RoutePoint_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "RouteTrip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RoutePoint_tripId_recordedAt_key" ON "RoutePoint"("tripId", "recordedAt");
CREATE INDEX "RoutePoint_tripId_recordedAt_idx" ON "RoutePoint"("tripId", "recordedAt");
