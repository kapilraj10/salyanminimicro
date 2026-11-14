"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Toaster } from "sonner";
import { RequireAuth } from "@/components/shared/RequireAuth";
import { useAuthStore } from "@/store/auth-store";
import { useAdminUi } from "@/store/admin-ui-store";
import { cn } from "@/lib/utils";
import { SidebarContent } from "./Sidebar";
import { Header } from "./Header";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const collapsed = useAdminUi((s) => s.collapsed);
  const logout = useAuthStore((s) => s.logout);
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    void useAdminUi.persist.rehydrate();
  }, []);

  // Close the mobile drawer on Escape; lock page scroll while it is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const onLogout = () => {
    logout();
    router.push("/login");
  };

  return (
    <RequireAuth roles={["ADMIN"]} fallback={<AdminSplash />}>
    <div className="min-h-dvh bg-canvas text-ink-1">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden bg-brand transition-[width] duration-200 lg:block print:hidden",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <SidebarContent collapsed={collapsed} onLogout={onLogout} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" aria-label="Close menu" className="absolute inset-0 cursor-default bg-ink-1/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-brand shadow-xl">
            <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} onLogout={onLogout} />
          </aside>
        </div>
      )}

      <div className={cn("flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200 print:pl-0", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
        <Header onMenu={() => setMobileOpen(true)} onLogout={onLogout} />
        <main key={pathname} className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-6 sm:px-6 lg:py-8 print:p-0">
          {children}
        </main>
      </div>
      <div className="print:hidden"><Toaster position="top-right" richColors closeButton /></div>
    </div>
    </RequireAuth>
  );
}

function AdminSplash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas" aria-busy="true">
      <span className="size-8 animate-spin rounded-full border-3 border-brand/20 border-t-brand" aria-label="Loading" />
    </div>
  );
}
