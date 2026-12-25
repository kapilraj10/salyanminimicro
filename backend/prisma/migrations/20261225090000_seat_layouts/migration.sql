-- CreateEnum
CREATE TYPE "SeatMark" AS ENUM ('RESERVED', 'PACKED', 'UNAVAILABLE');

-- AlterTable
ALTER TABLE "BookingSeat" ADD COLUMN     "seatLabel" TEXT;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "seatLayoutId" TEXT;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "seatLayoutId" TEXT;

-- CreateTable
CREATE TABLE "SeatLayout" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "layout" JSONB NOT NULL,
    "capacity" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatLayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSeatMark" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "seatNumber" INTEGER NOT NULL,
    "mark" "SeatMark" NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripSeatMark_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeatLayout_vehicleId_version_key" ON "SeatLayout"("vehicleId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "TripSeatMark_tripId_seatNumber_key" ON "TripSeatMark"("tripId", "seatNumber");

-- CreateIndex
CREATE INDEX "Trip_vehicleId_departureAt_idx" ON "Trip"("vehicleId", "departureAt");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_seatLayoutId_key" ON "Vehicle"("seatLayoutId");

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_seatLayoutId_fkey" FOREIGN KEY ("seatLayoutId") REFERENCES "SeatLayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatLayout" ADD CONSTRAINT "SeatLayout_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_seatLayoutId_fkey" FOREIGN KEY ("seatLayoutId") REFERENCES "SeatLayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSeatMark" ADD CONSTRAINT "TripSeatMark_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

