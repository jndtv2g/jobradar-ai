-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SAVED', 'APPLIED', 'INTERVIEWING', 'OFFER', 'REJECTED', 'NOT_INTERESTED');

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "applicationStatus" "ApplicationStatus",
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "statusChangedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SourceJob" ADD COLUMN     "closedAt" TIMESTAMP(3);

