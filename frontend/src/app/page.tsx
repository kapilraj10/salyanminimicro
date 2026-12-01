import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Hero } from "@/components/home/Hero";
import { SearchForm } from "@/components/home/SearchForm";
import { PopularRoutes } from "@/components/home/PopularRoutes";
import { WhyUs } from "@/components/home/WhyUs";
import { HowToBook } from "@/components/home/HowToBook";
import { Vehicles } from "@/components/home/Vehicles";
import { Gallery } from "@/components/home/Gallery";
import { PaymentAndApp } from "@/components/home/PaymentAndApp";
import { HelpStrip } from "@/components/home/HelpStrip";
import { PolicySections } from "@/components/home/PolicySections";

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1">
        <Hero />
        <SearchForm />
        <PopularRoutes />
        <WhyUs />
        <HowToBook />
        <Vehicles />
        <Gallery />
        <PaymentAndApp />
        <HelpStrip />
        <PolicySections />
      </main>
      <Footer />
    </>
  );
}
