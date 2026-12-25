import { renewalRoutes } from "../modules/renewals/renewals.routes";
import { Router } from "express";
import { authRoutes } from "../modules/auth/auth.routes";
import { adminRoutes } from "../modules/admin/admin.routes";
import { countersRoutes } from "../modules/counters/counters.routes";
import { settingsRoutes } from "../modules/settings/settings.routes";
import { imagesRoutes } from "../modules/images/images.routes";
import { bookingsRoutes } from "../modules/bookings/bookings.routes";
import { routesRoutes } from "../modules/routes/routes.routes";
import { ticketsRoutes } from "../modules/tickets/tickets.routes";
import { tripsRoutes } from "../modules/trips/trips.routes";
import { paymentsRoutes } from "../modules/payments/payments.routes";
import { usersRoutes } from "../modules/users/users.routes";
import { vehiclesRoutes } from "../modules/vehicles/vehicles.routes";

export const apiRouter = Router();

apiRouter.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok" });
});
apiRouter.use("/auth", authRoutes);
apiRouter.use("/users", usersRoutes);
apiRouter.use("/vehicles", vehiclesRoutes);
apiRouter.use("/routes", routesRoutes);
apiRouter.use("/trips", tripsRoutes);
apiRouter.use("/bookings", bookingsRoutes);
apiRouter.use("/payments", paymentsRoutes);
apiRouter.use("/tickets", ticketsRoutes);
apiRouter.use("/images", imagesRoutes);
apiRouter.use("/counters", countersRoutes);
apiRouter.use("/settings", settingsRoutes);
apiRouter.use("/admin", adminRoutes);
apiRouter.use("/renewals", renewalRoutes);
