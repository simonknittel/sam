-- AlterTable
ALTER TABLE "SilcTransaction" ADD COLUMN     "taskCompletionId" TEXT;

-- CreateTable
CREATE TABLE "TaskCompletion" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" TEXT,

    CONSTRAINT "TaskCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskCompletionist" (
    "id" TEXT NOT NULL,
    "taskCompletionId" TEXT NOT NULL,
    "citizenId" TEXT NOT NULL,

    CONSTRAINT "TaskCompletionist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskCompletion_taskId_idx" ON "TaskCompletion"("taskId");

-- CreateIndex
CREATE INDEX "TaskCompletionist_citizenId_idx" ON "TaskCompletionist"("citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskCompletionist_taskCompletionId_citizenId_key" ON "TaskCompletionist"("taskCompletionId", "citizenId");

-- CreateIndex
CREATE INDEX "SilcTransaction_taskCompletionId_idx" ON "SilcTransaction"("taskCompletionId");

-- AddForeignKey
ALTER TABLE "SilcTransaction" ADD CONSTRAINT "SilcTransaction_taskCompletionId_fkey" FOREIGN KEY ("taskCompletionId") REFERENCES "TaskCompletion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletion" ADD CONSTRAINT "TaskCompletion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletion" ADD CONSTRAINT "TaskCompletion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletion" ADD CONSTRAINT "TaskCompletion_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionist" ADD CONSTRAINT "TaskCompletionist_taskCompletionId_fkey" FOREIGN KEY ("taskCompletionId") REFERENCES "TaskCompletion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionist" ADD CONSTRAINT "TaskCompletionist_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One completion for each completed task, with its completionists, and the
-- link of its SILC rewards. Only the tasks without a completion get one, thus
-- a second run changes nothing: the contract migration of the task
-- completions runs this statement again for the tasks that the previous
-- release completed after this migration. The ids are 25 characters, start
-- with "c" and have only lowercase letters and digits, like the ids of the
-- Prisma function cuid(): the id schemas of the MCP and the notification
-- router accept them.
WITH "newCompletion" AS (
    INSERT INTO "TaskCompletion" ("id", "taskId", "createdAt", "createdById")
    SELECT
        'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
        "task"."id",
        "task"."completedAt",
        "task"."completedById"
    FROM "Task" AS "task"
    WHERE "task"."completedAt" IS NOT NULL
        AND NOT EXISTS (
            SELECT 1 FROM "TaskCompletion" AS "completion"
            WHERE "completion"."taskId" = "task"."id"
        )
    RETURNING "id", "taskId"
), "newCompletionist" AS (
    INSERT INTO "TaskCompletionist" ("id", "taskCompletionId", "citizenId")
    SELECT
        'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
        "newCompletion"."id",
        "completionist"."A"
    FROM "newCompletion"
    JOIN "_completionists" AS "completionist"
        ON "completionist"."B" = "newCompletion"."taskId"
)
UPDATE "SilcTransaction" AS "silcTransaction"
SET "taskCompletionId" = "newCompletion"."id"
FROM "newCompletion"
WHERE "silcTransaction"."taskId" = "newCompletion"."taskId"
    AND "silcTransaction"."taskCompletionId" IS NULL;
