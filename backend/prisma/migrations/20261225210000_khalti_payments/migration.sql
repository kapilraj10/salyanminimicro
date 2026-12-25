-- CreateEnum
CREATE TYPE "GatewayEnvironment" AS ENUM ('sandbox', 'production');

-- CreateEnum
CREATE TYPE "GatewayStatus" AS ENUM ('CREATED', 'INITIATED', 'PENDING', 'COMPLETED', 'EXPIRED', 'CANCELED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'UNKNOWN');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "holdExpiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "GatewayPayment" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "environment" "GatewayEnvironment" NOT NULL,
    "status" "GatewayStatus" NOT NULL DEFAULT 'CREATED',
    "purchaseOrderId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "seats" JSONB NOT NULL,
    "client" TEXT NOT NULL DEFAULT 'web',
    "pidx" TEXT,
    "paymentUrl" TEXT,
    "expiresAt" TIMESTAMP(3),
    "transactionId" TEXT,
    "autoReleasedAt" TIMESTAMP(3),
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "reviewReason" TEXT,
    "refundRequestedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "nextCheckAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GatewayPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT,
    "paymentId" TEXT,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "detail" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_bookingId_key" ON "GatewayPayment"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_purchaseOrderId_key" ON "GatewayPayment"("purchaseOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_pidx_key" ON "GatewayPayment"("pidx");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_transactionId_key" ON "GatewayPayment"("transactionId");

-- CreateIndex
CREATE INDEX "GatewayPayment_nextCheckAt_idx" ON "GatewayPayment"("nextCheckAt");

-- CreateIndex
CREATE INDEX "GatewayPayment_status_createdAt_idx" ON "GatewayPayment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentEvent_bookingId_createdAt_idx" ON "PaymentEvent"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "Booking_status_holdExpiresAt_idx" ON "Booking"("status", "holdExpiresAt");

-- AddForeignKey
ALTER TABLE "GatewayPayment" ADD CONSTRAINT "GatewayPayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "GatewayPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Gateway settings need a super admin: start with the longest-standing active administrator.
UPDATE "User" SET "isSuperAdmin" = true
WHERE id = (SELECT id FROM "User" WHERE role = 'ADMIN' AND "isActive" ORDER BY "createdAt", id LIMIT 1);

-- Payment audit records are append-only.
CREATE FUNCTION payment_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payment audit records cannot be changed';
END $$;
CREATE TRIGGER payment_event_immutable BEFORE UPDATE OR DELETE ON "PaymentEvent"
FOR EACH ROW EXECUTE FUNCTION payment_event_immutable();
