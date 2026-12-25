import { startPaymentWorker } from "./modules/payments/payments.service";
import { startRenewals } from "./modules/renewals/scheduler";
import { createServer } from "node:http";
import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./config/database";
import { initSeatSocket } from "./sockets/seat.socket";

const server = createServer(app);
initSeatSocket(server);
const stopRenewals = startRenewals();
const stopPayments = startPaymentWorker();

server.listen(env.PORT, env.HOST, () => {
  console.log(`API listening on http://${env.HOST}:${env.PORT}/api`);
});

const shutdown = async () => {
  stopRenewals();
  stopPayments();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
