CREATE TABLE "SecurityCounter" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "lockedUntil" TIMESTAMPTZ(3),
    CONSTRAINT "SecurityCounter_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "SecurityCounter_expiresAt_idx" ON "SecurityCounter"("expiresAt");

CREATE TABLE "NotificationJob" (
    "id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "NotificationJob_availableAt_idx" ON "NotificationJob"("availableAt");
