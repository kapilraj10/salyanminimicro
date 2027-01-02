import "dotenv/config";
import { prisma } from "../src/config/database";
import { hashPassword } from "../src/utils/password";

async function main() {
  const phone = process.env.ADMIN_PHONE ?? "9800000000";
  const password = process.env.ADMIN_PASSWORD ?? "admin12345";

  await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { name: "Admin", phone, passwordHash: await hashPassword(password), role: "ADMIN", isSuperAdmin: true },
  });
  console.log(`Admin ready: phone ${phone}`);

  // Sample routes and vehicles are for local development only, unless explicitly requested.
  if (process.env.NODE_ENV === "production" && process.env.SEED_SAMPLE_DATA !== "true") {
    console.log("Production: skipping sample routes and vehicles (set SEED_SAMPLE_DATA=true to include them)");
    return;
  }

  const routes = [
    { origin: "salyan", destination: "nepalgunj", distanceKm: 160, durationMinutes: 300, baseFare: 900 },
    { origin: "nepalgunj", destination: "salyan", distanceKm: 160, durationMinutes: 300, baseFare: 900 },
    { origin: "salyan", destination: "ghorahi", distanceKm: 95, durationMinutes: 180, baseFare: 600 },
    { origin: "salyan", destination: "tulsipur", distanceKm: 110, durationMinutes: 210, baseFare: 650 },
    { origin: "salyan", destination: "kathmandu", distanceKm: 520, durationMinutes: 720, baseFare: 2200 },
  ];
  for (const r of routes) {
    await prisma.route.upsert({ where: { origin_destination: { origin: r.origin, destination: r.destination } }, update: {}, create: r });
  }

  const vehicles = [
    { plateNumber: "RA 1 JA 1234", type: "MICRO" as const, seatCapacity: 15, driverName: "Ram Bahadur" },
    { plateNumber: "RA 1 JA 5678", type: "MINI" as const, seatCapacity: 25, driverName: "Hari Prasad" },
  ];
  for (const v of vehicles) {
    await prisma.vehicle.upsert({ where: { plateNumber: v.plateNumber }, update: {}, create: v });
  }
  console.log(`Seeded ${routes.length} routes and ${vehicles.length} vehicles`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
