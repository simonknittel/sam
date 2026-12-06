-- The same statement as in the migration 20261206120000_task_completions: it
-- gives a completion to each task that the previous release completed after
-- that migration. The tasks that have a completion already stay unchanged.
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

-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT "Task_completedById_fkey";

-- DropForeignKey
ALTER TABLE "_completionists" DROP CONSTRAINT "_completionists_A_fkey";

-- DropForeignKey
ALTER TABLE "_completionists" DROP CONSTRAINT "_completionists_B_fkey";

-- AlterTable
ALTER TABLE "Task" DROP COLUMN "completedById";

-- DropTable
DROP TABLE "_completionists";
