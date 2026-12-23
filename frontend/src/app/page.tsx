import { TravelShell } from "@/components/shared/TravelShell";
import { Hero } from "@/components/home/Hero";
import { PopularRoutes } from "@/components/home/PopularRoutes";
import { BookingGuide, HomeHelp } from "@/components/home/HomeInfo";
import { Vehicles } from "@/components/home/Vehicles";

export default function Home() {
  return (
    <TravelShell>
      <Hero />
      <PopularRoutes />
      <BookingGuide />
      <Vehicles />
      <BookingGuide benefits />
      <HomeHelp />
    </TravelShell>
  );
}
