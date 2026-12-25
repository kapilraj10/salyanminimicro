"use client";

import { useState } from "react";
import Link from "next/link";
import { Building2, CreditCard, FileText, Phone, SlidersHorizontal } from "lucide-react";
import { useAdminMutation, api, useSettings } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { errorMessage } from "@/lib/api";
import type { Settings } from "@/lib/admin/types";
import { Card, CardHeader, PageHeader } from "@/components/admin/ui/card";
import { Button, buttonClass } from "@/components/admin/ui/button";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";
import { Field, FormGrid, Input, Select, Textarea } from "@/components/admin/ui/form";
import { cn } from "@/lib/utils";
import { GatewaySettings } from "./GatewaySettings";

type Section = keyof Settings;

/** One settings section: local draft, saved with a single PUT. */
function SectionForm<S extends Section>({
  section,
  initial,
  children,
}: {
  section: S;
  initial: Settings[S];
  children: (value: Settings[S], set: <K extends keyof Settings[S]>(k: K, v: Settings[S][K]) => void) => React.ReactNode;
}) {
  const { t } = useAdminT();
  const [value, setValue] = useState(initial);
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);
  const save = useAdminMutation(api.saveSettings, { success: t.common.saved, invalidate: [["admin", "settings"]] });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ section, value });
      }}
    >
      <div className="px-5 pb-5">{children(value, (k, v) => setValue((s) => ({ ...s, [k]: v })))}</div>
      <div className="flex justify-end gap-2 border-t border-stroke bg-canvas/50 px-5 py-3">
        <Button variant="ghost" disabled={!dirty || save.isPending} onClick={() => setValue(initial)}>{t.common.cancel}</Button>
        <Button type="submit" disabled={!dirty || save.isPending}>{save.isPending ? t.common.saving : t.common.save}</Button>
      </div>
    </form>
  );
}

export function SettingsPage() {
  const { t } = useAdminT();
  const S = t.settings;
  const { data, isLoading, error, refetch } = useSettings();
  const [tab, setTab] = useState<Section | "gateway">("company");
  const tabs: { id: Section | "gateway"; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "company", label: S.company, Icon: Building2 },
    { id: "contact", label: S.contact, Icon: Phone },
    { id: "policies", label: S.policies, Icon: FileText },
    { id: "preferences", label: S.preferences, Icon: SlidersHorizontal },
    { id: "gateway", label: t.gateway.title, Icon: CreditCard },
  ];
  const text = (v: string, on: (s: string) => void, id: string, props: React.ComponentProps<"input"> = {}) => (
    <Input id={id} value={v} onChange={(e) => on(e.target.value)} {...props} />
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={S.title} description={S.subtitle} />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label={S.title} className="flex gap-1 overflow-x-auto lg:flex-col">
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={cn(
                "flex h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors",
                tab === id ? "bg-white text-ink-1 shadow-[0_1px_2px_rgba(15,29,34,0.08)] ring-1 ring-stroke" : "text-ink-2 hover:bg-white/70",
              )}
            >
              <Icon className={cn("size-4", tab === id ? "text-brand" : "text-ink-3")} />
              {label}
            </button>
          ))}
        </nav>

        <Card>
          {tab === "gateway" ? (
            <>
              <CardHeader title={t.gateway.title} />
              <GatewaySettings />
            </>
          ) : isLoading ? (
            <BlockSkeleton className="m-5 h-72" />
          ) : error || !data ? (
            <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />
          ) : (
            <>
              <CardHeader title={tabs.find((x) => x.id === tab)!.label} />
              {tab === "company" && (
                <SectionForm key="company" section="company" initial={data.company}>
                  {(v, set) => (
                    <FormGrid>
                      <Field label={S.companyName} htmlFor="s-name">{text(v.name, (s) => set("name", s), "s-name", { placeholder: "Salyan Mini Micro Yatayat Pvt. Ltd." })}</Field>
                      <Field label={S.companyNameNe} htmlFor="s-namene">{text(v.nameNe, (s) => set("nameNe", s), "s-namene")}</Field>
                      <Field label={S.regNo} htmlFor="s-reg">{text(v.registrationNo, (s) => set("registrationNo", s), "s-reg")}</Field>
                      <Field label={S.pan} htmlFor="s-pan">{text(v.panNo, (s) => set("panNo", s), "s-pan")}</Field>
                      <Field label={S.address} htmlFor="s-addr" className="sm:col-span-2">{text(v.address, (s) => set("address", s), "s-addr")}</Field>
                    </FormGrid>
                  )}
                </SectionForm>
              )}
              {tab === "contact" && (
                <SectionForm key="contact" section="contact" initial={data.contact}>
                  {(v, set) => (
                    <div className="flex flex-col gap-5">
                      <FormGrid>
                        <Field label={t.common.phone} htmlFor="s-phone">{text(v.phone, (s) => set("phone", s), "s-phone", { type: "tel" })}</Field>
                        <Field label={S.altPhone} htmlFor="s-alt">{text(v.altPhone, (s) => set("altPhone", s), "s-alt", { type: "tel" })}</Field>
                        <Field label={t.common.email} htmlFor="s-email">{text(v.email, (s) => set("email", s), "s-email", { type: "email" })}</Field>
                        <Field label={S.website} htmlFor="s-web">{text(v.website, (s) => set("website", s), "s-web")}</Field>
                        <Field label={S.facebook} htmlFor="s-fb" className="sm:col-span-2">{text(v.facebook, (s) => set("facebook", s), "s-fb")}</Field>
                      </FormGrid>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stroke bg-canvas/60 px-4 py-3 text-[13px] text-ink-2">
                        {S.countersNote}
                        <Link href="/admin/counters" className={buttonClass("secondary", "sm")}>{S.manageCounters}</Link>
                      </div>
                    </div>
                  )}
                </SectionForm>
              )}
              {tab === "policies" && (
                <SectionForm key="policies" section="policies" initial={data.policies}>
                  {(v, set) => (
                    <div className="flex flex-col gap-4">
                      <Field label={S.cancellation} htmlFor="s-cancel">
                        <Textarea id="s-cancel" rows={5} value={v.cancellation} onChange={(e) => set("cancellation", e.target.value)} />
                      </Field>
                      <Field label={S.terms} htmlFor="s-terms">
                        <Textarea id="s-terms" rows={7} value={v.terms} onChange={(e) => set("terms", e.target.value)} />
                      </Field>
                      <Field label={S.privacy} htmlFor="s-privacy">
                        <Textarea id="s-privacy" rows={7} value={v.privacy} onChange={(e) => set("privacy", e.target.value)} />
                      </Field>
                    </div>
                  )}
                </SectionForm>
              )}
              {tab === "preferences" && (
                <SectionForm key="preferences" section="preferences" initial={data.preferences}>
                  {(v, set) => (
                    <FormGrid>
                      <Field label={S.defaultLanguage} htmlFor="s-lang">
                        <Select id="s-lang" value={v.defaultLanguage} onChange={(e) => set("defaultLanguage", e.target.value as "en" | "ne")}>
                          <option value="en">English</option>
                          <option value="ne">नेपाली</option>
                        </Select>
                      </Field>
                      <Field label={S.cutoff} htmlFor="s-cut">
                        <Input id="s-cut" type="number" min={0} max={168} value={v.cancelCutoffHours} onChange={(e) => set("cancelCutoffHours", Number(e.target.value))} />
                      </Field>
                    </FormGrid>
                  )}
                </SectionForm>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
