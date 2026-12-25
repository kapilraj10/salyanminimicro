"use client";

import { useState } from "react";
import { CheckCircle2, PlugZap, TriangleAlert } from "lucide-react";
import { api, useAdminMutation, useGatewaySettings } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import type { GatewaySettings as Config } from "@/lib/admin/types";
import { errorMessage } from "@/lib/api";
import { Button } from "@/components/admin/ui/button";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";
import { Field, FormGrid, Input, Select, Switch } from "@/components/admin/ui/form";

/** Payment methods and Khalti credentials. The API only lets super administrators in. */
export function GatewaySettings() {
  const { t } = useAdminT();
  const { data, error, isLoading, refetch, dataUpdatedAt } = useGatewaySettings();
  if (isLoading) return <BlockSkeleton className="m-5 h-72" />;
  if (error || !data) return <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />;
  return <Form key={dataUpdatedAt} initial={data} />;
}

function Form({ initial }: { initial: Config }) {
  const { t } = useAdminT();
  const G = t.gateway;
  const pick = ({ khaltiEnabled, cashEnabled, environment, websiteUrl, returnUrl, cashHoldMinutes }: Config) => ({ khaltiEnabled, cashEnabled, environment, websiteUrl, returnUrl, cashHoldMinutes });
  const [value, setValue] = useState(() => pick(initial));
  const [secretKey, setSecretKey] = useState("");
  const set = (change: Partial<typeof value>) => setValue((v) => ({ ...v, ...change }));
  const dirty = !!secretKey || JSON.stringify(value) !== JSON.stringify(pick(initial));
  const save = useAdminMutation(api.saveGateway, { success: t.common.saved, invalidate: [["admin", "gateway"], ["admin", "payments"]] });
  const test = useAdminMutation(api.testGateway, { success: (r) => G.testOk(G.environments[r.environment]), invalidate: [] });
  const secret = initial.secrets[value.environment];
  const ready = initial.khaltiEnabled && !initial.problems.length;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ ...value, secretKey: secretKey.trim() || undefined });
      }}
    >
      <div className="flex flex-col gap-5 px-5 pb-5">
        <div role="status" className={`flex gap-2.5 rounded-lg border px-4 py-3 text-[13px] ${ready ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          {ready ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
          <div>
            <p className="m-0 font-semibold">{ready ? G.ready(G.environments[initial.environment]) : initial.khaltiEnabled ? G.incomplete : G.off}</p>
            {initial.problems.length > 0 && <ul className="m-0 mt-1 pl-4">{initial.problems.map((p) => <li key={p}>{G.problems[p]}</li>)}</ul>}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:gap-8">
          <Switch id="g-khalti" label={G.enableKhalti} checked={value.khaltiEnabled} onChange={(khaltiEnabled) => set({ khaltiEnabled })} />
          <Switch id="g-cash" label={G.enableCash} checked={value.cashEnabled} onChange={(cashEnabled) => set({ cashEnabled })} />
        </div>

        <FormGrid>
          <Field label={G.environment} htmlFor="g-env" hint={G.environmentHint}>
            <Select id="g-env" value={value.environment} onChange={(e) => { set({ environment: e.target.value as Config["environment"] }); setSecretKey(""); }}>
              <option value="sandbox">{G.environments.sandbox}</option>
              <option value="production">{G.environments.production}</option>
            </Select>
          </Field>
          <Field
            label={G.secret}
            htmlFor="g-secret"
            hint={!initial.canStoreSecret ? G.secretEnvOnly : secret.masked ? `${G.secretCurrent}: ${secret.masked} (${secret.source === "server" ? G.fromServer : G.fromHere})` : G.secretNone}
          >
            <Input
              id="g-secret"
              type="password"
              autoComplete="new-password"
              value={secretKey}
              disabled={!initial.canStoreSecret}
              placeholder={secret.masked ? G.secretKeep : ""}
              onChange={(e) => setSecretKey(e.target.value)}
            />
          </Field>
          <Field label={G.website} htmlFor="g-web">
            <Input id="g-web" type="url" value={value.websiteUrl} placeholder="https://" onChange={(e) => set({ websiteUrl: e.target.value })} />
          </Field>
          <Field label={G.returnUrl} htmlFor="g-return" hint={G.returnHint}>
            <Input id="g-return" type="url" value={value.returnUrl} placeholder="https://…/payment/khalti/return" onChange={(e) => set({ returnUrl: e.target.value })} />
          </Field>
          <Field label={G.cashHold} htmlFor="g-hold" hint={G.cashHoldHint}>
            <Input id="g-hold" type="number" min={0} max={10080} value={value.cashHoldMinutes} onChange={(e) => set({ cashHoldMinutes: Math.round(Number(e.target.value)) || 0 })} />
          </Field>
        </FormGrid>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-stroke bg-canvas/50 px-5 py-3">
        <Button variant="secondary" className="mr-auto" title={dirty ? G.saveFirst : undefined} disabled={dirty || test.isPending} onClick={() => test.mutate(undefined)}>
          <PlugZap /> {test.isPending ? t.common.loading : G.test}
        </Button>
        <Button type="submit" disabled={!dirty || save.isPending}>{save.isPending ? t.common.saving : t.common.save}</Button>
      </div>
    </form>
  );
}
