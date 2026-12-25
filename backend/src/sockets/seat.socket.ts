import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { allowedCorsOrigins } from "../config/cors";

let io: Server | undefined;

/**
 * Clients viewing a trip's seat map emit `trip:join` with the trip id and
 * receive `seats:updated` ({ tripId, bookedSeats, reservedSeats, ... }) whenever
 * seats change. A new layoutVersion means the seat map itself must be refetched.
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

export function emitSeatUpdate(tripId: string, state: { bookedSeats: number[]; layoutVersion: number }) {
  io?.to(`trip:${tripId}`).emit("seats:updated", { tripId, ...state });
}
