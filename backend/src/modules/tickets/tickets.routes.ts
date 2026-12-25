import { Router } from "express";
import { prisma } from "../../config/database";
import { ApiError, ok } from "../../utils/response";
import { bookingInclude } from "../bookings/booking.service";

export const ticketsRoutes = Router();

// Public: look up a ticket by its code (shown on the QR ticket).
ticketsRoutes.get("/:code", async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { ticketCode: req.params.code.toUpperCase() },
    include: bookingInclude,
  });
  // An unpaid checkout is not a ticket yet.
  if (!booking || booking.status === "PENDING") throw new ApiError(404, "Ticket not found");
  ok(res, booking);
});
