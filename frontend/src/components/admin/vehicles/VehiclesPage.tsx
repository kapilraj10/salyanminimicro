"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bus, Eye, ImagePlus, Pencil, Plus, Power, Snowflake, Trash2, Zap, Fuel } from "lucide-react";
import { useAdminMutation, api, useVehicle, useVehicles } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { fmtDateTime, routeLabel } from "@/lib/admin/format";
import { errorMessage, type FuelType, type Vehicle, type VehicleType } from "@/lib/api";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { ActiveBadge, Badge, StatusBadge } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { BlockSkeleton, EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, SearchInput } from "@/components/admin/ui/filters";
import { Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input, Select, Switch } from "@/components/admin/ui/form";
import { RowMenu } from "@/components/admin/bookings/RowMenu";
import { SeatLayout, seatLayoutName } from "./SeatLayout";
import { SeatBuilder } from "./SeatBuilder";
import { capacityOf } from "@/lib/seats";
import { generateLayout, problemsOf } from "@/lib/seat-builder";

// Small vehicles only. BUS stays valid in the data so older records can still be edited.
const TYPES: VehicleType[] = ["MICRO", "MINI", "HIACE"];
const FUELS: FuelType[] = ["DIESEL", "PETROL", "EV"];
const phone = z.union([z.literal(""), z.string().trim().regex(/^\+?\d{7,15}$/, "Invalid phone")]);

const INVALIDATE_VEHICLES = [["admin", "vehicles"], ["admin", "vehicle"], ["public-vehicles"]];

function usePreview(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external resource (object URL)
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [file]);
  return file ? url : null;
}

/** Photo shown in "Our vehicles" on the website. */
function PhotoPicker({
  current,
  file,
  onFile,
  onRemove,
  removing,
}: {
  current: string | null;
  file: File | null;
  onFile: (f: File | null) => void;
  onRemove?: () => void;
  removing?: boolean;
}) {
  const preview = usePreview(file);
  const [error, setError] = useState<string | null>(null);
  const shown = preview ?? current;
  return (
    <div className="flex w-full flex-col gap-2 md:w-[260px]">
      <p className="m-0 text-[13px] font-semibold text-ink-2">Website photo</p>
      <label
        htmlFor="v-photo"
        className="relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 border-dashed border-stroke bg-canvas text-[13px] font-semibold text-ink-3 hover:border-brand hover:text-brand"
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob or remote preview
          <img src={shown} alt="Vehicle photo" className="absolute inset-0 size-full object-cover" />
        ) : (
          <>
            <ImagePlus className="size-6" aria-hidden="true" />
            Choose photo
            <span className="text-xs font-normal">JPG, PNG, WEBP · max 5 MB</span>
          </>
        )}
      </label>
      <input
        id="v-photo"
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          const err = !f ? null : !f.type.startsWith("image/") ? "Please choose an image" : f.size > 5 * 1024 * 1024 ? "Max 5 MB" : null;
          setError(err);
          onFile(err ? null : f);
        }}
      />
      {error && <p className="m-0 text-xs font-medium text-red-600">{error}</p>}
      <p className="m-0 text-xs text-ink-3">{file ? "New photo will be uploaded when you save." : "Shown in “Our vehicles” on the website."}</p>
      {current && !file && onRemove && (
        <Button variant="danger-ghost" size="sm" className="self-start" onClick={onRemove} disabled={removing}>
          <Trash2 /> Remove photo
        </Button>
      )}
    </div>
  );
}

function VehicleForm({ vehicle, onDone }: { vehicle: Vehicle | null; onDone: () => void }) {
  const { t } = useAdminT();
  const V = t.vehicles;
  const schema = z.object({
    plateNumber: z.string().trim().min(3, t.common.required).max(30),
    name: z.string().trim().max(100),
    type: z.enum(["MICRO", "MINI", "HIACE", "BUS"]),
    fuelType: z.enum(["DIESEL", "PETROL", "EV"]),
    isAC: z.boolean(),
    driverName: z.string().trim().max(100),
    driverPhone: phone,
    conductorName: z.string().trim().max(100),
    conductorPhone: phone,
  });
  type Values = z.infer<typeof schema>;
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      plateNumber: vehicle?.plateNumber ?? "",
      name: vehicle?.name ?? "",
      type: vehicle?.type ?? "MICRO",
      fuelType: vehicle?.fuelType ?? "DIESEL",
      isAC: vehicle?.isAC ?? false,
      driverName: vehicle?.driverName ?? "",
      driverPhone: vehicle?.driverPhone ?? "",
      conductorName: vehicle?.conductorName ?? "",
      conductorPhone: vehicle?.conductorPhone ?? "",
    },
  });
  const [layout, setLayout] = useState(
    () => vehicle?.seatLayout ?? generateLayout({ driverSide: "right", front: 0, rows: 5, left: 1, right: 2, rear: 0 }),
  );
  const invalidLayout = problemsOf(layout).length > 0;
  const [file, setFile] = useState<File | null>(null);
  const [currentImage, setCurrentImage] = useState(vehicle?.imageUrl ?? null);
  const removePhoto = useAdminMutation(() => api.removeVehicleImage(vehicle!.id), {
    success: "Photo removed",
    invalidate: INVALIDATE_VEHICLES,
    onSuccess: () => setCurrentImage(null),
  });

  const save = useAdminMutation(
    async (v: Values) => {
      const nul = (s: string) => s || null;
      const body = {
        ...v,
        seatLayout: layout,
        name: nul(v.name),
        driverName: nul(v.driverName),
        driverPhone: nul(v.driverPhone),
        conductorName: nul(v.conductorName),
        conductorPhone: nul(v.conductorPhone),
      };
      const saved = vehicle ? await api.updateVehicle({ id: vehicle.id, layoutVersion: vehicle.layoutVersion, ...body }) : await api.createVehicle(body);
      // Upload the photo after the vehicle exists (new vehicles need an id first).
      if (file) await api.uploadVehicleImage({ id: saved.id, file });
      return saved;
    },
    {
      success: (saved) => {
        const kept = saved.layoutSync?.kept ?? [];
        return kept.length ? `${t.common.saved} ${t.seatBuilder.kept(kept.length, [...new Set(kept.flatMap((k) => k.seats))].join(", "))}` : t.common.saved;
      },
      invalidate: [...INVALIDATE_VEHICLES, ["admin", "trips"], ["trip"]],
      onSuccess: onDone,
    },
  );

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="grid gap-6 md:grid-cols-[1fr_auto]">
      <FormGrid>
        <Field label={V.plate} htmlFor="v-plate" error={errors.plateNumber?.message}>
          <Input id="v-plate" placeholder="RA 1 JA 1234" aria-invalid={!!errors.plateNumber} {...register("plateNumber")} />
        </Field>
        <Field label={V.name} htmlFor="v-name" optional={t.common.optional}>
          <Input id="v-name" placeholder="Hiace AC 01" {...register("name")} />
        </Field>
        <Field label={V.type} htmlFor="v-type">
          <Select id="v-type" {...register("type")}>{(vehicle?.type === "BUS" ? [...TYPES, "BUS"] : TYPES).map((x) => <option key={x}>{x}</option>)}</Select>
        </Field>
        <Field label={V.seats} htmlFor="v-seats" hint={t.seatBuilder.capacityHint}>
          <Input id="v-seats" readOnly value={capacityOf(layout)} className="bg-canvas" />
        </Field>
        <Field label={V.fuel} htmlFor="v-fuel">
          <Select id="v-fuel" {...register("fuelType")}>{FUELS.map((x) => <option key={x}>{x}</option>)}</Select>
        </Field>
        <div className="flex items-end pb-2">
          <Switch id="v-ac" label={`${V.ac} (${watch("isAC") ? t.common.yes : t.common.no})`} checked={watch("isAC")} onChange={(v) => setValue("isAC", v)} />
        </div>
        <Field label={V.driver} htmlFor="v-driver" optional={t.common.optional}>
          <Input id="v-driver" {...register("driverName")} />
        </Field>
        <Field label={V.driverPhone} htmlFor="v-dphone" error={errors.driverPhone?.message} optional={t.common.optional}>
          <Input id="v-dphone" type="tel" aria-invalid={!!errors.driverPhone} {...register("driverPhone")} />
        </Field>
        <Field label={V.conductor} htmlFor="v-cond" optional={t.common.optional}>
          <Input id="v-cond" {...register("conductorName")} />
        </Field>
        <Field label={V.conductorPhone} htmlFor="v-cphone" error={errors.conductorPhone?.message} optional={t.common.optional}>
          <Input id="v-cphone" type="tel" aria-invalid={!!errors.conductorPhone} {...register("conductorPhone")} />
        </Field>
      </FormGrid>
      <div className="flex flex-col gap-5">
        <PhotoPicker
          current={currentImage}
          file={file}
          onFile={setFile}
          onRemove={vehicle ? () => removePhoto.mutate(undefined) : undefined}
          removing={removePhoto.isPending}
        />
      </div>
      <div className="min-w-0 md:col-span-2"><SeatBuilder layout={layout} onChange={setLayout} /></div>
      <div className="flex justify-end gap-2 border-t border-stroke pt-4 md:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending || invalidLayout}>{save.isPending ? t.common.saving : vehicle ? t.common.save : V.add}</Button>
      </div>
    </form>
  );
}

function VehicleDetail({ id }: { id: string }) {
  const { t } = useAdminT();
  const V = t.vehicles;
  const { data: v, isLoading, error } = useVehicle(id);
  if (isLoading) return <BlockSkeleton className="h-64" />;
  if (error || !v) return <ErrorState title={t.common.errorTitle} message={errorMessage(error)} />;
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_auto]">
      <div className="flex flex-col gap-5">
        <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          {[
            [V.type, v.type],
            [V.seats, `${v.seatCapacity} (${seatLayoutName(v.seatLayout)})`],
            [V.layout, t.seatBuilder.version(v.layoutVersion, fmtDateTime(v.seatLayouts[0]?.createdAt ?? v.createdAt))],
            [V.ac, v.isAC ? V.ac : V.nonAc],
            [V.fuel, v.fuelType],
            [V.driver, [v.driverName, v.driverPhone].filter(Boolean).join(" · ") || "—"],
            [V.conductor, [v.conductorName, v.conductorPhone].filter(Boolean).join(" · ") || "—"],
            [V.trips, String(v._count?.trips ?? 0)],
            [t.common.status, v.isActive ? t.common.active : t.common.inactive],
          ].map(([k, val]) => (
            <div key={k}>
              <dt className="text-xs font-medium text-ink-3">{k}</dt>
              <dd className="m-0 mt-0.5 font-medium text-ink-1">{val}</dd>
            </div>
          ))}
        </dl>
        <div>
          <h3 className="m-0 mb-2 text-sm font-semibold text-ink-1">{V.upcomingTrips}</h3>
          {v.trips.length === 0 ? (
            <p className="m-0 text-sm text-ink-3">{t.trips.empty}</p>
          ) : (
            <ul className="m-0 list-none divide-y divide-stroke-soft rounded-lg border border-stroke p-0">
              {v.trips.map((trip) => (
                <li key={trip.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink-1">{routeLabel(trip.route)}</span>
                    <span className="text-xs text-ink-3">{fmtDateTime(trip.departureAt)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-ink-3 tabular-nums">{trip._count.seats}/{trip.seatCapacity}</span>
                    <StatusBadge status={trip.status} label={t.status[trip.status]} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {v.imageUrl ? (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-stroke md:w-[260px]">
            <Image src={v.imageUrl} alt={v.plateNumber} fill sizes="260px" className="object-cover" />
          </div>
        ) : (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-stroke bg-canvas text-xs text-ink-3 md:w-[260px]">
            <Bus className="size-6" aria-hidden="true" />
            No website photo yet
          </div>
        )}
        <SeatLayout layout={v.seatLayout} className="self-start" />
      </div>
    </div>
  );
}

export function VehiclesPage() {
  const { t } = useAdminT();
  const V = t.vehicles;
  const { data, isLoading, error, refetch } = useVehicles();
  const [editing, setEditing] = useState<Vehicle | "new" | null>(null);
  const [viewing, setViewing] = useState<Vehicle | null>(null);
  const [q, setQ] = useState("");
  const toggle = useAdminMutation((v: Vehicle) => api.updateVehicle({ id: v.id, isActive: !v.isActive }), {
    success: t.common.saved,
    invalidate: INVALIDATE_VEHICLES,
  });
  const term = q.trim().toLowerCase();
  const rows = data?.filter((v) =>
    !term || [v.plateNumber, v.name, v.driverName, v.conductorName].some((s) => s?.toLowerCase().includes(term)),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={V.title} description={V.subtitle} actions={<Button onClick={() => setEditing("new")}><Plus /> {V.add}</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label={t.common.search} value={q} onChange={setQ} placeholder={`${V.plate}, ${V.driver}…`} className="max-w-sm" />
        </FilterBar>
        {isLoading ? (
          <TableSkeleton cols={6} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !rows?.length ? (
          <EmptyState icon={Bus} title={term ? t.common.noResults : t.common.emptyTitle} description={term ? undefined : V.empty}
            action={!term && <Button onClick={() => setEditing("new")}><Plus /> {V.add}</Button>} />
        ) : (
          <DataTable minWidth={960}>
            <THead>
              <Th>{V.plate}</Th>
              <Th>{V.type}</Th>
              <Th align="right">{V.seats}</Th>
              <Th>{V.layout}</Th>
              <Th>{V.ac} / {V.fuel}</Th>
              <Th>{V.driver}</Th>
              <Th>{V.conductor}</Th>
              <Th>{t.common.status}</Th>
              <Th><span className="sr-only">{t.common.actions}</span></Th>
            </THead>
            <TBody>
              {rows.map((v) => (
                <Tr key={v.id} onClick={() => setViewing(v)}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <span className="relative flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-canvas text-ink-3">
                        {v.imageUrl ? (
                          <Image src={v.imageUrl} alt="" fill sizes="56px" className="object-cover" />
                        ) : (
                          <Bus className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <span>
                        <span className="block font-semibold whitespace-nowrap text-ink-1">{v.plateNumber}</span>
                        {v.name && <span className="block text-xs text-ink-3">{v.name}</span>}
                      </span>
                    </div>
                  </Td>
                  <Td>{v.type}</Td>
                  <Td align="right" className="tabular-nums">{v.seatCapacity}</Td>
                  <Td>{seatLayoutName(v.seatLayout)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={v.isAC ? "info" : "neutral"} icon={<Snowflake />}>{v.isAC ? V.ac : V.nonAc}</Badge>
                      <Badge tone={v.fuelType === "EV" ? "success" : "neutral"} icon={v.fuelType === "EV" ? <Zap /> : <Fuel />}>{v.fuelType}</Badge>
                    </div>
                  </Td>
                  <Td>
                    <div className="text-ink-1">{v.driverName ?? "—"}</div>
                    {v.driverPhone && <div className="text-xs text-ink-3">{v.driverPhone}</div>}
                  </Td>
                  <Td>
                    <div className="text-ink-1">{v.conductorName ?? "—"}</div>
                    {v.conductorPhone && <div className="text-xs text-ink-3">{v.conductorPhone}</div>}
                  </Td>
                  <Td><ActiveBadge active={v.isActive} labels={t.common} /></Td>
                  <Td align="right">
                    <span onClick={(e) => e.stopPropagation()}>
                      <RowMenu
                        label={`${t.common.actions} ${v.plateNumber}`}
                        actions={[
                          { label: t.common.view, icon: Eye, onClick: () => setViewing(v) },
                          { label: t.common.edit, icon: Pencil, onClick: () => setEditing(v) },
                          { label: v.isActive ? t.common.deactivate : t.common.activate, icon: Power, onClick: () => toggle.mutate(v), danger: v.isActive },
                        ]}
                      />
                    </span>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </DataTable>
        )}
      </Card>

      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? V.add : V.editTitle} size="xl">
        {editing && <VehicleForm key={editing === "new" ? "new" : editing.id} vehicle={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
      <Modal
        open={!!viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        title={viewing?.plateNumber ?? ""}
        description={viewing?.name ?? undefined}
        size="xl"
        footer={
          viewing && (
            <>
              <Button variant="secondary" onClick={() => { setEditing(viewing); setViewing(null); }}><Pencil /> {t.common.edit}</Button>
              <Button onClick={() => setViewing(null)}>{t.common.close}</Button>
            </>
          )
        }
      >
        {viewing && <VehicleDetail id={viewing.id} />}
      </Modal>
    </div>
  );
}
