-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "salaryPeriod" TEXT;

-- CreateTable
CREATE TABLE "ExchangeRates" (
    "id" INTEGER NOT NULL,
    "rates" JSONB NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeRates_pkey" PRIMARY KEY ("id")
);

