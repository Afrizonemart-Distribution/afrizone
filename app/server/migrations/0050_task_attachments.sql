-- Files staff attach to a task when they create it, such as the invoice of the
-- order a Partimer is sent to source (routes/taskAttachments.ts).
--
-- Additive. No ON DELETE CASCADE to Task on purpose: 0043 rebuilds Task, and a
-- cascade would empty this table if 0043 ever ran after it. Apply 0043 first.

CREATE TABLE "TaskAttachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskAttachment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TaskAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "TaskAttachment_objectKey_key" ON "TaskAttachment"("objectKey");
CREATE INDEX "TaskAttachment_taskId_idx" ON "TaskAttachment"("taskId");
