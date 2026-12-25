-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "pushedAt" TIMESTAMP(3);

-- Jobs already emailed are old news.
UPDATE "Job" SET "pushedAt" = "notifiedAt";

-- CreateTable
CREATE TABLE "PushSubscription" (
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSubscription_pkey" PRIMARY KEY ("endpoint")
);
