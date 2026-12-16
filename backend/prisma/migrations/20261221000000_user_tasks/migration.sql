-- Quick tasks of the dashboard (roadmap step 15). They lived in the browser's
-- storage, so people sharing a computer shared them and other devices did not
-- have them. Each task now belongs to one user and goes with the account.
CREATE TABLE "UserTask" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserTask_userId_createdAt_idx" ON "UserTask"("userId", "createdAt");

ALTER TABLE "UserTask" ADD CONSTRAINT "UserTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
