import { Navbar, BottomBar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public-shell">
      <Navbar />
      <main className="mx-auto w-full max-w-[var(--container-width)] flex-1 px-4 py-8 sm:px-6 sm:py-10 print:p-0">{children}</main>
      <Footer />
      <BottomBar />
    </div>
  );
}
