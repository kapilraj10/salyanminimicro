import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="contents print:hidden"><Navbar /></div>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10 print:p-0">{children}</main>
      <div className="contents print:hidden"><Footer /></div>
    </>
  );
}
