"use client";

import Link from "next/link";
import { Bell, Ban, CalendarClock, Ticket, Wallet } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useActivity } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { relativeTime } from "@/lib/admin/format";
import { useAdminUi } from "@/store/admin-ui-store";
import type { Activity } from "@/lib/admin/types";

const ICONS: Record<Activity["type"], { Icon: React.ComponentType<{ className?: string }>; cls: string }> = {
  booking: { Icon: Ticket, cls: "bg-brand-soft text-brand" },
  cancel: { Icon: Ban, cls: "bg-red-50 text-red-600" },
  payment: { Icon: Wallet, cls: "bg-emerald-50 text-emerald-700" },
  trip: { Icon: CalendarClock, cls: "bg-sky-50 text-sky-700" },
};

export function ActivityIcon({ type }: { type: Activity["type"] }) {
  const { Icon, cls } = ICONS[type];
  return (
    <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${cls}`}>
      <Icon className="size-4" aria-hidden="true" />
    </span>
  );
}

/** Bell with unread dot. "Notifications" are real recent activity from the API. */
export function Notifications() {
  const { t } = useAdminT();
  const { data } = useActivity();
  const lastSeen = useAdminUi((s) => s.lastSeenActivity);
  const markSeen = useAdminUi((s) => s.markSeen);
  const items = data ?? [];
  const unread = items.filter((a) => !lastSeen || a.at > lastSeen).length;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t.header.notifications}${unread ? ` (${unread})` : ""}`}
        className="relative flex size-9 cursor-pointer items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-ink-1"
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-4 font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-stroke px-4 py-3">
          <span className="text-sm font-semibold text-ink-1">{t.header.notifications}</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => items[0] && markSeen(items[0].at)}
              className="cursor-pointer text-xs font-semibold text-brand hover:underline"
            >
              {t.header.markRead}
            </button>
          )}
        </div>
        <div className="max-h-[380px] overflow-y-auto">
          {items.length === 0 && <p className="m-0 px-4 py-8 text-center text-sm text-ink-3">{t.header.noNotifications}</p>}
          {items.map((a, i) => {
            const isUnread = !lastSeen || a.at > lastSeen;
            const body = (
              <>
                <ActivityIcon type={a.type} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13px] font-medium text-ink-1">{a.title}</span>
                  <span className="truncate text-xs text-ink-3">{a.detail}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-ink-3">
                  {relativeTime(a.at)}
                  {isUnread && <span className="size-1.5 rounded-full bg-brand" aria-label="unread" />}
                </span>
              </>
            );
            return a.ref ? (
              <Link
                key={i}
                href={`/admin/bookings?q=${a.ref}`}
                className="flex items-center gap-3 px-4 py-2.5 no-underline hover:bg-canvas"
              >
                {body}
              </Link>
            ) : (
              <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                {body}
              </div>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
