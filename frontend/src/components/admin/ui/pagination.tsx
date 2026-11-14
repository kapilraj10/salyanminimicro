"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAdminT } from "@/lib/admin/i18n";
import { Button } from "./button";

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const { t } = useAdminT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const a = (page - 1) * pageSize + 1;
  const b = Math.min(page * pageSize, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stroke px-5 py-3 text-[13px] text-ink-3">
      <span>{t.common.showing(a, b, total)}</span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t.common.prev}>
          <ChevronLeft /> <span className="hidden sm:inline">{t.common.prev}</span>
        </Button>
        <span className="min-w-14 text-center font-semibold text-ink-2">
          {page} / {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t.common.next}>
          <span className="hidden sm:inline">{t.common.next}</span> <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
