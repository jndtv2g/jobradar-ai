-- CreateTable
CREATE TABLE "ScanLock" (
    "id" INTEGER NOT NULL,
    "holder" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScanLock_pkey" PRIMARY KEY ("id")
);

