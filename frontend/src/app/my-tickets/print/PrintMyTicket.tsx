"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { errorMessage, get, type Booking } from "@/lib/api";
import { TicketView } from "@/components/admin/bookings/TicketView";
import { ctaButton, FormError } from "@/components/shared/form";
import { RequireAuth } from "@/components/shared/RequireAuth";

export function PrintMyTicket() {
  const id = useSearchParams().get("id");
  return (
    <RequireAuth>
      <Ticket id={id} />
    </RequireAuth>
  );
}

function Ticket({ id }: { id: string | null }) {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.user?.id);
  const { data, error } = useQuery({
    queryKey: ["my-bookings", userId, id],
    queryFn: () => get<Booking>(`/bookings/${encodeURIComponent(id!)}`),
    enabled: !!id,
  });
  if (!id || error) return <FormError message={errorMessage(error, t.common.error)} />;
  if (!data) return <p className="text-subtle">{t.common.loading}</p>;
  if (data.status === "PENDING") return <FormError message={t.checkout.states.WAITING[1]} />;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/my-tickets" className="flex items-center gap-1.5 text-base font-semibold text-primary">
          <ArrowLeft className="size-4" aria-hidden="true" /> {t.tickets.title}
        </Link>
        <button type="button" onClick={() => window.print()} className={ctaButton}>
          <Printer className="size-5" aria-hidden="true" /> {t.checkout.download}
        </button>
      </div>
      <TicketView booking={data} company="Salyan Mini Micro Yatayat Pvt. Ltd." />
    </div>
  );
}
