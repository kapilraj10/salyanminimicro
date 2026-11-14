"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth-store";
import type { Role } from "@/lib/api";

/** Client-side guard: redirects to /login when signed out or lacking a role. The API enforces access regardless. */
export function RequireAuth({ roles, children, fallback }: { roles?: Role[]; children: React.ReactNode; fallback?: React.ReactNode }) {
  const { user, hydrated } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !!user && (!roles || roles.includes(user.role));

  useEffect(() => {
    if (hydrated && !allowed) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, allowed, router, pathname]);

  if (!hydrated || !allowed) return fallback ?? <p className="text-subtle">Loading…</p>;
  return children;
}
