"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, Clock3, MapPin, Pencil, Phone, Plus, Power, Trash2, User } from "lucide-react";
import { useAdminMutation, api, useCounters } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { errorMessage } from "@/lib/api";
import type { Counter } from "@/lib/admin/types";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { ActiveBadge } from "@/components/admin/ui/badge";
import { BlockSkeleton, EmptyState, ErrorState } from "@/components/admin/ui/states";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input } from "@/components/admin/ui/form";
import { RowMenu } from "@/components/admin/bookings/RowMenu";

function CounterForm({ counter, onDone }: { counter: Counter | null; onDone: () => void }) {
  const { t } = useAdminT();
  const C = t.counters;
  const schema = z.object({
    name: z.string().trim().min(2, t.common.required).max(100),
    location: z.string().trim().min(2, t.common.required).max(200),
    phone: z.string().trim().max(30),
    contactPerson: z.string().trim().max(100),
    openingHours: z.string().trim().max(100),
  });
  type Values = z.infer<typeof schema>;
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: counter?.name ?? "",
      location: counter?.location ?? "",
      phone: counter?.phone ?? "",
      contactPerson: counter?.contactPerson ?? "",
      openingHours: counter?.openingHours ?? "",
    },
  });
  const save = useAdminMutation(
    (v: Values) => {
      const body = { ...v, phone: v.phone || null, contactPerson: v.contactPerson || null, openingHours: v.openingHours || null };
      return counter ? api.updateCounter({ id: counter.id, ...body }) : api.createCounter(body);
    },
    { success: t.common.saved, invalidate: [["admin", "counters"]], onSuccess: onDone },
  );
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
      <FormGrid>
        <Field label={C.name} htmlFor="c-name" error={errors.name?.message}>
          <Input id="c-name" aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label={t.common.phone} htmlFor="c-phone" optional={t.common.optional}>
          <Input id="c-phone" type="tel" {...register("phone")} />
        </Field>
        <Field label={C.location} htmlFor="c-loc" error={errors.location?.message} className="sm:col-span-2">
          <Input id="c-loc" aria-invalid={!!errors.location} {...register("location")} />
        </Field>
        <Field label={C.contactPerson} htmlFor="c-person" optional={t.common.optional}>
          <Input id="c-person" {...register("contactPerson")} />
        </Field>
        <Field label={C.hours} htmlFor="c-hours" optional={t.common.optional}>
          <Input id="c-hours" placeholder="5:00 AM – 7:00 PM" {...register("openingHours")} />
        </Field>
      </FormGrid>
      <div className="mt-5 flex justify-end gap-2 border-t border-stroke pt-4">
        <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t.common.saving : counter ? t.common.save : C.add}</Button>
      </div>
    </form>
  );
}

export function CountersPage() {
  const { t } = useAdminT();
  const C = t.counters;
  const { data, isLoading, error, refetch } = useCounters();
  const [editing, setEditing] = useState<Counter | "new" | null>(null);
  const [deleting, setDeleting] = useState<Counter | null>(null);
  const toggle = useAdminMutation((c: Counter) => api.updateCounter({ id: c.id, isActive: !c.isActive }), {
    success: t.common.saved,
    invalidate: [["admin", "counters"]],
  });
  const remove = useAdminMutation((c: Counter) => api.deleteCounter(c.id), {
    success: t.common.deleted,
    invalidate: [["admin", "counters"]],
    onSuccess: () => setDeleting(null),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={C.title} description={C.subtitle} actions={<Button onClick={() => setEditing("new")}><Plus /> {C.add}</Button>} />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <BlockSkeleton key={i} className="h-44" />)}</div>
      ) : error ? (
        <Card><ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} /></Card>
      ) : !data?.length ? (
        <Card><EmptyState icon={Building2} title={t.common.emptyTitle} description={C.empty} action={<Button onClick={() => setEditing("new")}><Plus /> {C.add}</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((c) => (
            <Card key={c.id} className="flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-soft text-brand"><Building2 className="size-5" aria-hidden="true" /></span>
                  <div>
                    <h3 className="m-0 text-[15px] font-semibold text-ink-1">{c.name}</h3>
                    <ActiveBadge active={c.isActive} labels={t.common} />
                  </div>
                </div>
                <RowMenu
                  label={`${t.common.actions} ${c.name}`}
                  actions={[
                    { label: t.common.edit, icon: Pencil, onClick: () => setEditing(c) },
                    { label: c.isActive ? t.common.deactivate : t.common.activate, icon: Power, onClick: () => toggle.mutate(c) },
                    { label: t.common.delete, icon: Trash2, onClick: () => setDeleting(c), danger: true },
                  ]}
                />
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] text-ink-2">
                <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />{c.location}</li>
                {c.phone && <li className="flex gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />{c.phone}</li>}
                {c.contactPerson && <li className="flex gap-2"><User className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />{c.contactPerson}</li>}
                {c.openingHours && <li className="flex gap-2"><Clock3 className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden="true" />{c.openingHours}</li>}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? C.add : C.editTitle} size="lg">
        {editing && <CounterForm key={editing === "new" ? "new" : editing.id} counter={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`${t.common.delete}: ${deleting?.name ?? ""}`}
        description={`${t.common.confirmDelete} ${t.common.cannotUndo}`}
        confirmLabel={t.common.delete}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  );
}
