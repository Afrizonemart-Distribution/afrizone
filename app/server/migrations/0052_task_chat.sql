-- Task chat (services/taskChat.ts): one thread per Partimer per task, with
-- the staff running it. Open while the work is live, read-only for 7 days
-- after it ends, then gone from the app. Staff keep every thread.
CREATE TABLE "TaskChat" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "closedAt" DATETIME,
    "lastMessageAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastWorkerAt" DATETIME,
    "lastStaffAt" DATETIME,
    "workerReadAt" DATETIME,
    "staffReadAt" DATETIME,
    "urgentAt" DATETIME,
    "alertedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskChat_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TaskChat_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TaskChat_taskId_workerId_key" ON "TaskChat"("taskId", "workerId");
CREATE INDEX "TaskChat_closedAt_lastMessageAt_idx" ON "TaskChat"("closedAt", "lastMessageAt");
CREATE INDEX "TaskChat_workerId_idx" ON "TaskChat"("workerId");

CREATE TABLE "TaskMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chatId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "fromStaff" BOOLEAN NOT NULL DEFAULT false,
    "kind" TEXT NOT NULL DEFAULT 'TEXT',
    "body" TEXT NOT NULL DEFAULT '',
    "quickKey" TEXT,
    "photoKey" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "TaskChat" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TaskMessage_chatId_createdAt_idx" ON "TaskMessage"("chatId", "createdAt");
