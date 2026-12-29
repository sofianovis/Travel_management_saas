-- Saving once, and never over a colleague (docs/SAVING.md; interface audit
-- 2026-12, piece 1, step A). Two small tables that clean themselves: nothing
-- else refers to them, and emptying them loses no business data.

-- CreateTable
CREATE TABLE "SavedRequest" (
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "attempt" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "savedAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3),
    "answer" JSONB,

    CONSTRAINT "SavedRequest_pkey" PRIMARY KEY ("userId","key")
);

-- CreateTable
CREATE TABLE "RecordEdit" (
    "recordId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecordEdit_pkey" PRIMARY KEY ("recordId","field")
);

-- CreateIndex
CREATE INDEX "SavedRequest_startedAt_idx" ON "SavedRequest"("startedAt");

-- CreateIndex
CREATE INDEX "RecordEdit_userId_idx" ON "RecordEdit"("userId");

-- CreateIndex
CREATE INDEX "RecordEdit_changedAt_idx" ON "RecordEdit"("changedAt");

-- AddForeignKey
ALTER TABLE "SavedRequest" ADD CONSTRAINT "SavedRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordEdit" ADD CONSTRAINT "RecordEdit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

