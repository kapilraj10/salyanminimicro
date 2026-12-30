import { Navbar, BottomBar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export function PageShell({
  children,
  journey = false,
}: {
  children: React.ReactNode;
  journey?: boolean;
}) {
  if (journey)
    return (
      <div className="public-shell">
        <div className="journey-scroll">
          <main className="journey">{children}</main>
          <Footer />
        </div>
        <BottomBar />
      </div>
    );
  return (
    <div className="public-shell">
      <Navbar />
      <main className="mx-auto w-full max-w-[var(--container-width)] flex-1 px-4 py-8 sm:px-6 sm:py-10 print:p-0">
        {children}
      </main>
      <Footer />
      <BottomBar />
    </div>
  );
}
