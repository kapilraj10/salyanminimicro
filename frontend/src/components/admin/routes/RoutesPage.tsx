"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MapPinned, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { useAdminMutation, api, useRoutesAll } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { durationLabel, formatRs, titleCase } from "@/lib/admin/format";
import { errorMessage, type Route } from "@/lib/api";
import { PLACE_KEYS } from "@/lib/i18n/translations";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { ActiveBadge, Badge } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, SearchInput } from "@/components/admin/ui/filters";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input } from "@/components/admin/ui/form";
import { RowMenu } from "@/components/admin/bookings/RowMenu";

const positiveInt = (msg: string) => z.string().trim().regex(/^\d+$/, msg).refine((v) => Number(v) > 0, msg);

function RouteForm({ route, onDone }: { route: Route | null; onDone: () => void }) {
  const { t } = useAdminT();
  const R = t.routes;
  const schema = z
    .object({
      origin: z.string().trim().min(2, t.common.required),
      destination: z.string().trim().min(2, t.common.required),
      stops: z.string(),
      distanceKm: z.union([z.literal(""), positiveInt("> 0")]),
      durationMinutes: positiveInt(t.common.required),
      baseFare: positiveInt(t.common.required),
    })
    .refine((v) => v.origin.toLowerCase() !== v.destination.toLowerCase(), { path: ["destination"], message: "≠ " + R.origin });
  type Values = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: route
      ? {
          origin: route.origin,
          destination: route.destination,
          stops: route.stops.join(", "),
          distanceKm: route.distanceKm ? String(route.distanceKm) : "",
          durationMinutes: String(route.durationMinutes),
          baseFare: String(route.baseFare),
        }
      : { origin: "", destination: "", stops: "", distanceKm: "", durationMinutes: "", baseFare: "" },
  });

  const save = useAdminMutation(
    (v: Values) => {
      const body = {
        origin: v.origin,
        destination: v.destination,
        stops: v.stops.split(",").map((s) => s.trim()).filter(Boolean),
        distanceKm: v.distanceKm ? Number(v.distanceKm) : null,
        durationMinutes: Number(v.durationMinutes),
        baseFare: Number(v.baseFare),
      };
      return route ? api.updateRoute({ id: route.id, ...body }) : api.createRoute(body);
    },
    { success: t.common.saved, invalidate: [["admin", "routes"], ["routes"], ["places"]], onSuccess: onDone },
  );

  return (
    <form id="route-form" onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
      <datalist id="places">{PLACE_KEYS.map((p) => <option key={p} value={p} />)}</datalist>
      <FormGrid>
        <Field label={R.origin} htmlFor="r-origin" error={errors.origin?.message}>
          <Input id="r-origin" list="places" aria-invalid={!!errors.origin} {...register("origin")} />
        </Field>
        <Field label={R.destination} htmlFor="r-dest" error={errors.destination?.message}>
          <Input id="r-dest" list="places" aria-invalid={!!errors.destination} {...register("destination")} />
        </Field>
        <Field label={R.stops} htmlFor="r-stops" hint={R.stopsHint} optional={t.common.optional} className="sm:col-span-2">
          <Input id="r-stops" placeholder="Srinagar, Kalimati" {...register("stops")} />
        </Field>
        <Field label={R.distance} htmlFor="r-km" error={errors.distanceKm?.message} optional={t.common.optional}>
          <Input id="r-km" inputMode="numeric" aria-invalid={!!errors.distanceKm} {...register("distanceKm")} />
        </Field>
        <Field label={R.duration} htmlFor="r-min" error={errors.durationMinutes?.message}>
          <Input id="r-min" inputMode="numeric" aria-invalid={!!errors.durationMinutes} {...register("durationMinutes")} />
        </Field>
        <Field label={R.fare} htmlFor="r-fare" error={errors.baseFare?.message}>
          <Input id="r-fare" inputMode="numeric" aria-invalid={!!errors.baseFare} {...register("baseFare")} />
        </Field>
      </FormGrid>
      <div className="mt-5 flex justify-end gap-2 border-t border-stroke pt-4">
        <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t.common.saving : route ? t.common.save : R.add}</Button>
      </div>
    </form>
  );
}

export function RoutesPage() {
  const { t } = useAdminT();
  const R = t.routes;
  const { data, isLoading, error, refetch } = useRoutesAll();
  const [editing, setEditing] = useState<Route | "new" | null>(null);
  const [deleting, setDeleting] = useState<Route | null>(null);
  const [q, setQ] = useState("");

  const toggle = useAdminMutation((r: Route) => api.updateRoute({ id: r.id, isActive: !r.isActive }), {
    success: t.common.saved,
    invalidate: [["admin", "routes"], ["routes"], ["places"]],
  });
  const remove = useAdminMutation((r: Route) => api.deleteRoute(r.id), {
    success: (r) => (r.isActive === false ? R.deleteHint : t.common.deleted),
    invalidate: [["admin", "routes"], ["routes"], ["places"]],
    onSuccess: () => setDeleting(null),
  });

  const term = q.trim().toLowerCase();
  const rows = data?.filter((r) => !term || [r.origin, r.destination, ...r.stops].some((p) => p.includes(term)));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={R.title} description={R.subtitle} actions={<Button onClick={() => setEditing("new")}><Plus /> {R.add}</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label={t.common.search} value={q} onChange={setQ} placeholder={t.common.search + "…"} className="max-w-sm" />
        </FilterBar>
        {isLoading ? (
          <TableSkeleton cols={6} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !rows?.length ? (
          <EmptyState icon={MapPinned} title={term ? t.common.noResults : t.common.emptyTitle} description={term ? undefined : R.empty}
            action={!term && <Button onClick={() => setEditing("new")}><Plus /> {R.add}</Button>} />
        ) : (
          <DataTable minWidth={880}>
            <THead>
              <Th>{t.bookings.route}</Th>
              <Th>{R.stops}</Th>
              <Th align="right">{R.distance}</Th>
              <Th align="right">{R.duration.split(" (")[0]}</Th>
              <Th align="right">{R.fare.split(" (")[0]}</Th>
              <Th align="right">{R.trips}</Th>
              <Th>{t.common.status}</Th>
              <Th><span className="sr-only">{t.common.actions}</span></Th>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    <div className="flex items-center gap-2 font-semibold text-ink-1">
                      {titleCase(r.origin)} <span className="text-ink-3">→</span> {titleCase(r.destination)}
                    </div>
                  </Td>
                  <Td>
                    {r.stops.length ? (
                      <div className="flex flex-wrap gap-1">{r.stops.map((s) => <Badge key={s}>{titleCase(s)}</Badge>)}</div>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </Td>
                  <Td align="right" className="tabular-nums">{r.distanceKm ? `${r.distanceKm} km` : "—"}</Td>
                  <Td align="right" className="tabular-nums">{durationLabel(r.durationMinutes)}</Td>
                  <Td align="right" className="font-semibold text-ink-1 tabular-nums">{formatRs(r.baseFare)}</Td>
                  <Td align="right" className="tabular-nums">{r._count?.trips ?? 0}</Td>
                  <Td><ActiveBadge active={r.isActive} labels={t.common} /></Td>
                  <Td align="right">
                    <RowMenu
                      label={`${t.common.actions} ${r.origin}-${r.destination}`}
                      actions={[
                        { label: t.common.edit, icon: Pencil, onClick: () => setEditing(r) },
                        { label: r.isActive ? t.common.deactivate : t.common.activate, icon: Power, onClick: () => toggle.mutate(r) },
                        { label: t.common.delete, icon: Trash2, onClick: () => setDeleting(r), danger: true },
                      ]}
                    />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </DataTable>
        )}
      </Card>

      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? R.add : R.editTitle} size="lg">
        {editing && <RouteForm key={editing === "new" ? "new" : editing.id} route={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`${t.common.delete}: ${deleting ? `${titleCase(deleting.origin)} → ${titleCase(deleting.destination)}` : ""}`}
        description={R.deleteHint}
        confirmLabel={t.common.delete}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  );
}
