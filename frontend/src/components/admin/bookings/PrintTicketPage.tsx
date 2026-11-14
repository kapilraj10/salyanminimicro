"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { useBooking, useSettings } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { errorMessage } from "@/lib/api";
import { Button, buttonClass } from "@/components/admin/ui/button";
import { Card } from "@/components/admin/ui/card";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";
import { TicketView } from "./TicketView";

export function PrintTicketPage() {
  const { t } = useAdminT();
  const id = useSearchParams().get("id");
  const { data, isLoading, error, refetch } = useBooking(id);
  const { data: settings } = useSettings();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/admin/bookings" className={buttonClass("ghost")}>
          <ArrowLeft /> {t.bookings.title}
        </Link>
        <Button onClick={() => window.print()} disabled={!data}>
          <Printer /> {t.common.print}
        </Button>
      </div>
      {isLoading && <BlockSkeleton className="mx-auto h-80 w-full max-w-[560px]" />}
      {(error || !id) && (
        <Card>
          <ErrorState title={t.common.errorTitle} message={id ? errorMessage(error) : "No booking selected."} onRetry={id ? () => void refetch() : undefined} retryLabel={t.common.retry} />
        </Card>
      )}
      {data && <TicketView booking={data} company={settings?.company.name || "Salyan Mini Micro Yatayat Pvt. Ltd."} />}
    </div>
  );
}
