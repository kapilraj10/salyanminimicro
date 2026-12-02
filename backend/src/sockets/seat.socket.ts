import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { allowedCorsOrigins } from "../config/cors";
import { env } from "../config/env";

let io: Server | undefined;

/**
 * Clients viewing a trip's seat map emit `trip:join` with the trip id and
 * receive `seats:updated` ({ tripId, bookedSeats }) whenever seats change.
 */
export function initSeatSocket(server: HttpServer) {
  io = new Server(server, { cors: { origin: allowedCorsOrigins } });
  io.on("connection", (socket) => {
    socket.on("trip:join", (tripId: unknown) => {
      if (typeof tripId === "string") void socket.join(`trip:${tripId}`);
    });
    socket.on("trip:leave", (tripId: unknown) => {
      if (typeof tripId === "string") void socket.leave(`trip:${tripId}`);
    });
  });
  return io;
}

export function emitSeatUpdate(tripId: string, bookedSeats: number[]) {
  io?.to(`trip:${tripId}`).emit("seats:updated", { tripId, bookedSeats });
}
