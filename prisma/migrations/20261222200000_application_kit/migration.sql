-- CreateTable
CREATE TABLE "CandidateProfile" (
    "id" INTEGER NOT NULL,
    "resumeText" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationKit" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationKit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ApplicationKit_jobId_createdAt_idx" ON "ApplicationKit"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationKit_createdAt_idx" ON "ApplicationKit"("createdAt");

-- AddForeignKey
ALTER TABLE "ApplicationKit" ADD CONSTRAINT "ApplicationKit_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

