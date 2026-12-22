-- CreateEnum
CREATE TYPE "ApplyMethod" AS ENUM ('EMPLOYER_SITE', 'PLATFORM', 'UNKNOWN');

-- CreateTable
CREATE TABLE "SourceJob" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "listingUrl" TEXT NOT NULL,
    "applyUrl" TEXT,
    "applyMethod" "ApplyMethod" NOT NULL DEFAULT 'UNKNOWN',
    "expiresAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SourceJob_externalId_idx" ON "SourceJob"("externalId");

-- CreateIndex
CREATE INDEX "SourceJob_jobId_idx" ON "SourceJob"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "SourceJob_sourceId_externalId_key" ON "SourceJob"("sourceId", "externalId");

-- AddForeignKey
ALTER TABLE "SourceJob" ADD CONSTRAINT "SourceJob_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceJob" ADD CONSTRAINT "SourceJob_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "JobSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

