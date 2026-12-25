"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Minus, Pencil, Plus, Power, Ticket, UserCog, Users } from "lucide-react";
import { useAdminMutation, api, useUsers } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { fmtDate } from "@/lib/admin/format";
import { errorMessage, type Role } from "@/lib/api";
import type { AdminUser } from "@/lib/admin/types";
import { useAuthStore } from "@/store/auth-store";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { ActiveBadge, Badge, type Tone } from "@/components/admin/ui/badge";
import { DataTable, TBody, THead, Td, Th, Tr } from "@/components/admin/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/admin/ui/states";
import { FilterBar, SearchInput, Segmented, useDebounced } from "@/components/admin/ui/filters";
import { Modal } from "@/components/admin/ui/dialogs";
import { Field, FormGrid, Input, Select, Switch } from "@/components/admin/ui/form";
import { RowMenu } from "@/components/admin/bookings/RowMenu";

const STAFF_ROLES: Role[] = ["ADMIN", "COUNTER_STAFF", "DRIVER", "CONDUCTOR"];
const ROLE_TONE: Record<Role, Tone> = { ADMIN: "brand", COUNTER_STAFF: "info", DRIVER: "neutral", CONDUCTOR: "neutral", CUSTOMER: "neutral" };

export function RoleBadge({ role }: { role: Role }) {
  const { t } = useAdminT();
  return <Badge tone={ROLE_TONE[role]}>{t.users.roles[role]}</Badge>;
}

function UserForm({ user, defaultRole, onDone }: { user: AdminUser | null; defaultRole: Role; onDone: () => void }) {
  const { t } = useAdminT();
  const U = t.users;
  const schema = z.object({
    name: z.string().trim().min(2, t.common.required),
    phone: z.string().trim().regex(/^9\d{9}$/, "98XXXXXXXX"),
    email: z.union([z.literal(""), z.email()]),
    role: z.enum(["CUSTOMER", "ADMIN", "COUNTER_STAFF", "DRIVER", "CONDUCTOR"]),
    password: user ? z.union([z.literal(""), z.string().min(6, "≥ 6")]) : z.string().min(6, "≥ 6"),
  });
  type Values = z.infer<typeof schema>;
  const { register, handleSubmit, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name ?? "", phone: user?.phone ?? "", email: user?.email ?? "", role: user?.role ?? defaultRole, password: "" },
  });
  const me = useAuthStore((s) => s.user);
  const [superAdmin, setSuperAdmin] = useState(!!user?.isSuperAdmin);
  const canGrant = !!me?.isSuperAdmin && user?.role === "ADMIN" && user.id !== me.id;
  const save = useAdminMutation(
    (v: Values) => {
      const body = { ...v, email: v.email || (user ? null : undefined), password: v.password || undefined };
      return user ? api.updateUser({ id: user.id, ...body, ...(canGrant && superAdmin !== !!user.isSuperAdmin && { isSuperAdmin: superAdmin }) }) : api.createUser(body);
    },
    { success: t.common.saved, invalidate: [["admin", "users"]], onSuccess: onDone },
  );
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate>
      <FormGrid>
        <Field label={t.common.name} htmlFor="u-name" error={errors.name?.message}>
          <Input id="u-name" aria-invalid={!!errors.name} {...register("name")} />
        </Field>
        <Field label={t.common.phone} htmlFor="u-phone" error={errors.phone?.message}>
          <Input id="u-phone" type="tel" inputMode="numeric" aria-invalid={!!errors.phone} {...register("phone")} />
        </Field>
        <Field label={t.common.email} htmlFor="u-email" error={errors.email?.message} optional={t.common.optional}>
          <Input id="u-email" type="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label={U.role} htmlFor="u-role">
          <Select id="u-role" {...register("role")}>
            {(user?.role === "CUSTOMER" ? (["CUSTOMER", ...STAFF_ROLES] as Role[]) : STAFF_ROLES).map((r) => (
              <option key={r} value={r}>{U.roles[r]}</option>
            ))}
          </Select>
        </Field>
        <Field label={user ? U.newPassword : U.password} htmlFor="u-pass" error={errors.password?.message} hint={user ? U.passwordHint : undefined} className="sm:col-span-2">
          <Input id="u-pass" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
      </FormGrid>
      {canGrant && <div className="mt-4"><Switch id="u-super" label={U.superAdmin} checked={superAdmin} onChange={setSuperAdmin} /></div>}
      <div className="mt-5 flex justify-end gap-2 border-t border-stroke pt-4">
        <Button variant="secondary" onClick={onDone}>{t.common.cancel}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t.common.saving : user ? t.common.save : U.add}</Button>
      </div>
    </form>
  );
}

/** Shared list for staff and passengers. */
function UsersList({ group }: { group: "staff" | "customers" }) {
  const { t } = useAdminT();
  const U = t.users;
  const router = useRouter();
  const me = useAuthStore((s) => s.user);
  const [role, setRole] = useState<Role | "">("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 300);
  const { data, isLoading, error, refetch, isFetching } = useUsers({ group, role: role || undefined, q: dq || undefined });
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const toggle = useAdminMutation((u: AdminUser) => api.updateUser({ id: u.id, isActive: !u.isActive }), {
    success: t.common.saved,
    invalidate: [["admin", "users"]],
  });
  const staff = group === "staff";

  return (
    <>
      <PageHeader
        title={staff ? U.title : t.passengers.title}
        description={staff ? U.subtitle : t.passengers.subtitle}
        actions={staff && <Button onClick={() => setEditing("new")}><Plus /> {U.add}</Button>}
      />
      <Card>
        <FilterBar>
          {staff && (
            <Segmented
              label={U.role}
              value={role}
              onChange={setRole}
              options={[{ value: "" as const, label: U.allStaff }, ...STAFF_ROLES.map((r) => ({ value: r, label: U.roles[r] }))]}
            />
          )}
          <SearchInput label={t.common.search} value={q} onChange={setQ} placeholder={`${t.common.name}, ${t.common.phone}, ${t.common.email}`} className="max-w-sm" />
        </FilterBar>
        {isLoading ? (
          <TableSkeleton cols={5} />
        ) : error ? (
          <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
        ) : !data?.length ? (
          <EmptyState icon={staff ? UserCog : Users} title={dq || role ? t.common.noResults : t.common.emptyTitle} description={staff ? U.empty : t.passengers.empty} />
        ) : (
          <div className={isFetching ? "opacity-70 transition-opacity" : undefined}>
            <DataTable minWidth={760}>
              <THead>
                <Th>{t.common.name}</Th>
                <Th>{t.common.phone}</Th>
                <Th>{t.common.email}</Th>
                {staff ? <Th>{U.role}</Th> : <Th align="right">{U.bookings}</Th>}
                <Th>{U.joined}</Th>
                <Th>{t.common.status}</Th>
                <Th><span className="sr-only">{t.common.actions}</span></Th>
              </THead>
              <TBody>
                {data.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <Tr key={u.id}>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand" aria-hidden="true">
                            {u.name.charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium text-ink-1">
                            {u.name} {self && <span className="text-xs font-normal text-ink-3">({U.you})</span>}
                          </span>
                        </div>
                      </Td>
                      <Td className="tabular-nums">{u.phone}</Td>
                      <Td>{u.email ?? "—"}</Td>
                      {staff ? <Td><RoleBadge role={u.role} /></Td> : <Td align="right" className="tabular-nums">{u._count.bookings}</Td>}
                      <Td>{fmtDate(u.createdAt)}</Td>
                      <Td><ActiveBadge active={u.isActive} labels={t.common} /></Td>
                      <Td align="right">
                        <RowMenu
                          label={`${t.common.actions} ${u.name}`}
                          actions={[
                            { label: t.common.edit, icon: Pencil, onClick: () => setEditing(u) },
                            { label: U.viewBookings, icon: Ticket, onClick: () => router.push(`/admin/bookings?q=${u.phone}`), hidden: staff },
                            { label: u.isActive ? t.common.deactivate : t.common.activate, icon: Power, onClick: () => toggle.mutate(u), danger: u.isActive, hidden: self },
                          ]}
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </DataTable>
          </div>
        )}
      </Card>
      <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? U.add : U.editTitle} size="lg">
        {editing && (
          <UserForm
            key={editing === "new" ? "new" : editing.id}
            user={editing === "new" ? null : editing}
            defaultRole={role || "COUNTER_STAFF"}
            onDone={() => setEditing(null)}
          />
        )}
      </Modal>
    </>
  );
}

function PermissionsMatrix() {
  const { t } = useAdminT();
  const U = t.users;
  // Mirrors backend requireRole() checks.
  const matrix: Record<string, boolean[]> = {
    CUSTOMER: [true, true, false, false, false, false],
    COUNTER_STAFF: [true, true, true, false, false, false],
    DRIVER: [true, true, false, false, false, false],
    CONDUCTOR: [true, true, false, false, false, false],
    ADMIN: [true, true, true, true, true, true],
  };
  const roles = ["ADMIN", "COUNTER_STAFF", "DRIVER", "CONDUCTOR", "CUSTOMER"] as const;
  return (
    <Card>
      <CardHeader title={U.permissions} subtitle={U.permissionsSub} />
      <DataTable minWidth={640}>
        <THead>
          <Th>&nbsp;</Th>
          {roles.map((r) => <Th key={r}>{U.roles[r]}</Th>)}
        </THead>
        <TBody>
          {U.perms.map((p, i) => (
            <Tr key={p}>
              <Td className="text-ink-1">{p}</Td>
              {roles.map((r) => (
                <Td key={r}>
                  {matrix[r][i] ? (
                    <Check className="size-4 text-emerald-600" aria-label={t.common.yes} />
                  ) : (
                    <Minus className="size-4 text-ink-3" aria-label={t.common.no} />
                  )}
                </Td>
              ))}
            </Tr>
          ))}
        </TBody>
      </DataTable>
      <p className="m-0 border-t border-stroke px-5 py-3 text-xs text-ink-3">
        {U.crewNote} <Link href="/admin/vehicles" className="font-semibold text-brand">{t.nav.vehicles} →</Link>
      </p>
    </Card>
  );
}

export function UsersPage() {
  return (
    <div className="flex flex-col gap-6">
      <UsersList group="staff" />
      <PermissionsMatrix />
    </div>
  );
}

export function PassengersPage() {
  return (
    <div className="flex flex-col gap-6">
      <UsersList group="customers" />
    </div>
  );
}
