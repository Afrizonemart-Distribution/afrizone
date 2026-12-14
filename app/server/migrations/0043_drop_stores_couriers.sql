-- Partner stores and couriers are gone from Part Time (code removed in #49,
-- 2026-12-02). This removes what they left in the database:
--
--   tables:  Organization, OrganizationMember, StoreAudit, CourierProfile,
--            CourierPresence, Delivery
--   columns: Task.organizationId, Commitment.organizationId,
--            Referral.referredOrganizationId
--   catalogue: the "Store audit" and "Delivery" categories and the
--            "Auditor accreditation" credential type
--
-- Checked on the live database before writing this: every one of those tables
-- had 0 rows, and all three columns were NULL on every row. Nothing is lost.
--
-- SQLite cannot drop a column that carries a foreign key, so Task, Commitment
-- and Referral are rebuilt. D1 always enforces foreign keys and ignores
-- PRAGMA foreign_keys=OFF; defer_foreign_keys holds the checks until the end of
-- the migration, so the child tables pointing at Task (Contract, Application,
-- Timesheet, ...) are checked against the rebuilt table, not the dropped one.
-- Dry-run against an export of the live database before applying.

PRAGMA defer_foreign_keys = ON;

-- The two dead tables that point at Task go first, so the rebuild does not
-- have to carry them.
DROP TABLE "StoreAudit";
DROP TABLE "Delivery";
DROP TABLE "OrganizationMember";
DROP TABLE "CourierProfile";
DROP TABLE "CourierPresence";

-- Task, without organizationId.
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "payModel" TEXT NOT NULL,
    "rate" INTEGER,
    "budget" INTEGER,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "locationType" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'NG',
    "state" TEXT,
    "address" TEXT,
    "lat" REAL,
    "lng" REAL,
    "geofenceRadius" INTEGER NOT NULL DEFAULT 100,
    "crewMax" INTEGER NOT NULL DEFAULT 0,
    "slots" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "deadline" DATETIME NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL DEFAULT 'GENERAL',
    "requiresIdentityVerified" BOOLEAN NOT NULL DEFAULT false,
    "requirementsSummary" TEXT,
    "requirementsVersion" INTEGER NOT NULL DEFAULT 0,
    "questions" TEXT NOT NULL DEFAULT '[]',
    "acceptanceCriteria" TEXT NOT NULL DEFAULT '[]',
    "proofPhotos" INTEGER NOT NULL DEFAULT 0,
    "unitLabel" TEXT,
    "maxUnits" INTEGER,
    CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Task" ("acceptanceCriteria", "address", "budget", "category", "country", "createdAt", "createdById", "crewMax", "deadline", "description", "endDate", "geofenceRadius", "id", "kind", "lat", "lng", "locationType", "maxUnits", "payModel", "proofPhotos", "questions", "rate", "requirementsSummary", "requirementsVersion", "requiresIdentityVerified", "slots", "startDate", "state", "status", "tier", "title", "unitLabel")
SELECT "acceptanceCriteria", "address", "budget", "category", "country", "createdAt", "createdById", "crewMax", "deadline", "description", "endDate", "geofenceRadius", "id", "kind", "lat", "lng", "locationType", "maxUnits", "payModel", "proofPhotos", "questions", "rate", "requirementsSummary", "requirementsVersion", "requiresIdentityVerified", "slots", "startDate", "state", "status", "tier", "title", "unitLabel" FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE INDEX "Task_status_idx" ON "Task"("status");

-- Commitment, without organizationId.
CREATE TABLE "new_Commitment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'COMMITTED',
    "workerId" TEXT,
    "contractId" TEXT,
    "martOrderId" TEXT,
    "amount" INTEGER,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "committedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" DATETIME,
    "paidAt" DATETIME,
    "cancelledAt" DATETIME,
    CONSTRAINT "Commitment_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Commitment_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Commitment" ("amount", "cancelledAt", "committedAt", "contractId", "id", "martOrderId", "note", "paidAt", "reason", "releasedAt", "status", "workerId")
SELECT "amount", "cancelledAt", "committedAt", "contractId", "id", "martOrderId", "note", "paidAt", "reason", "releasedAt", "status", "workerId" FROM "Commitment";
DROP TABLE "Commitment";
ALTER TABLE "new_Commitment" RENAME TO "Commitment";
CREATE INDEX "Commitment_workerId_status_idx" ON "Commitment"("workerId", "status");
CREATE UNIQUE INDEX "Commitment_contractId_reason_key" ON "Commitment"("contractId", "reason");

-- Referral, without referredOrganizationId.
CREATE TABLE "new_Referral" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "referredUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "gross" INTEGER NOT NULL DEFAULT 0,
    "whtAmount" INTEGER NOT NULL DEFAULT 0,
    "net" INTEGER NOT NULL DEFAULT 0,
    "earnedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Referral_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Referral_referredUserId_fkey" FOREIGN KEY ("referredUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Referral" ("createdAt", "earnedAt", "gross", "id", "kind", "net", "referredUserId", "referrerId", "status", "whtAmount")
SELECT "createdAt", "earnedAt", "gross", "id", "kind", "net", "referredUserId", "referrerId", "status", "whtAmount" FROM "Referral";
DROP TABLE "Referral";
ALTER TABLE "new_Referral" RENAME TO "Referral";
CREATE UNIQUE INDEX "Referral_referredUserId_key" ON "Referral"("referredUserId");
CREATE INDEX "Referral_referrerId_status_idx" ON "Referral"("referrerId", "status");

-- Nothing points at Organization any more.
DROP TABLE "Organization";

-- The catalogue entries that only stores and couriers used. Guarded, so a row
-- somebody has since put to use is left alone rather than failing the run.
DELETE FROM "Category" WHERE "id" IN ('ref_cat_store-audit', 'ref_cat_delivery')
  AND NOT EXISTS (SELECT 1 FROM "Task" WHERE "category" IN ('Store audit', 'Delivery'));
DELETE FROM "CredentialType" WHERE "id" = 'ref_cred_auditor-accreditation'
  AND NOT EXISTS (SELECT 1 FROM "Credential" WHERE "credentialTypeId" = 'ref_cred_auditor-accreditation')
  AND NOT EXISTS (SELECT 1 FROM "TaskCredentialRequirement" WHERE "credentialTypeId" = 'ref_cred_auditor-accreditation');

PRAGMA defer_foreign_keys = OFF;
