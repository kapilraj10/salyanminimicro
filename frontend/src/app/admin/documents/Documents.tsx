"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarClock, CheckCircle2, FileWarning, History, Send, Bus, Settings2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage, get, post, postForm, put } from "@/lib/api";
import {
  dateFields,
  dualDate,
  kinds,
  nepaliKinds,
  stamp,
  statusLabel,
  type Doc,
  type Fleet,
  type FleetVehicle,
  type Kind,
  type Notice,
  type Revision,
} from "@/lib/renewals";
import { Card, PageHeader } from "@/components/admin/ui/card";
import { Button } from "@/components/admin/ui/button";
import { Modal } from "@/components/admin/ui/dialogs";
import { Input, Select, Textarea } from "@/components/admin/ui/form";

type Editor = { vehicle: FleetVehicle; kind: Kind; doc?: Doc; mode: "CREATE" | "RENEW" | "EDIT" | "HISTORY" };
const tone = {
  VALID: "bg-green-50 text-green-800",
  UPCOMING: "bg-amber-50 text-amber-900",
  EXPIRED: "bg-red-50 text-red-800",
};
const labels = { VALID: "Valid", UPCOMING: "Expiring soon", EXPIRED: "Expired" };
const path = "/renewals";
const formClass = "grid gap-4 text-ink-1 [&_label]:grid [&_label]:gap-1 [&_label]:font-semibold";

function FileLink({ id }: { id: string }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          const { data } = await api.get<Blob>(path + "/files/" + id, { responseType: "blob" });
          const link = document.createElement("a");
          link.download = "document." + data.type.split("/")[1];
          link.href = URL.createObjectURL(data);
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        } catch {
          toast.error("Could not download the attachment");
        }
      }}
    >
      Download file
    </Button>
  );
}

function HistoryPanel({ id }: { id: string }) {
  const history = useQuery({
    queryKey: ["renewals", "history", id],
    queryFn: () => get<Revision[]>(path + "/documents/" + id + "/history"),
  });
  if (!history.data) return <p>{history.error ? errorMessage(history.error) : "Loading history…"}</p>;
  return (
    <div className="grid gap-4">
      {history.data.map((r) => (
        <Card key={r.id} className="grid gap-2 p-4">
          <strong>
            {r.action} · {r.snapshot.number}
          </strong>
          <p>{stamp(r.createdAt)} NPT</p>
          {(Object.keys(dateFields) as (keyof typeof dateFields)[]).map((key) => (
            <div key={key}>
              {dateFields[key]} · {dualDate(r.snapshot[key])}
            </div>
          ))}
          <p className="break-words">{r.snapshot.remarks}</p>
          {r.fileId && <FileLink id={r.fileId} />}
        </Card>
      ))}
    </div>
  );
}

function DateEntry({ field, initial }: { field: keyof typeof dateFields; initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <label>
      {dateFields[field]} (AD)
      <Input
        type="date"
        name={field}
        required={field !== "lastRenewed"}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <small className="font-normal text-ink-2">{dualDate(value)}</small>
    </label>
  );
}

export function Documents() {
  const client = useQueryClient();
  const fleet = useQuery({ queryKey: ["renewals", "fleet"], queryFn: () => get<Fleet>(path), refetchInterval: 60000 });
  const notices = useQuery({
    queryKey: ["renewals", "notices"],
    queryFn: () => get<Notice[]>(path + "/notifications"),
    refetchInterval: 30000,
  });
  const [editing, edit] = useState<Editor | null>(null);
  const [assign, setAssign] = useState<FleetVehicle | null>(null);
  const [dialog, show] = useState<"policy" | "send" | null>(null);
  const [selected, select] = useState<string[]>([]);
  const [requestId, setRequestId] = useState("");
  const [tab, setTab] = useState("Documents");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  function close() {
    edit(null);
    show(null);
    setAssign(null);
  }
  async function save(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(dialog === "send" ? "Reminders queued" : "Saved");
      close();
      select([]);
      await client.invalidateQueries({ queryKey: ["renewals"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (!fleet.data)
    return (
      <p>
        {fleet.error ? errorMessage(fleet.error) : "Loading vehicle documents…"}{" "}
        <Button onClick={() => fleet.refetch()}>Retry</Button>
      </p>
    );
  const { vehicles, drivers, policy, today } = fleet.data;
  const docs = vehicles.flatMap((v) => v.documents);
  const stats = [
    { label: "Vehicles", value: vehicles.length, icon: Bus, color: "text-brand" },
    {
      label: "Valid",
      value: docs.filter((d) => d.status === "VALID").length,
      icon: CheckCircle2,
      color: "text-green-700",
    },
    {
      label: "Expiring soon",
      value: docs.filter((d) => d.status === "UPCOMING").length,
      icon: CalendarClock,
      color: "text-amber-700",
    },
    ...(["BILL_BOOK", "ROAD_PERMIT"] as Kind[]).map((k) => ({
      label: "Expired " + kinds[k].toLowerCase() + "s",
      value: docs.filter((d) => d.kind === k && d.status === "EXPIRED").length,
      icon: FileWarning,
      color: "text-red-700",
    })),
  ];
  const rows = vehicles.flatMap((vehicle) =>
    (Object.keys(kinds) as Kind[]).map((kind) => ({
      vehicle,
      kind,
      doc: vehicle.documents.find((d) => d.kind === kind),
    })),
  );
  const visible = rows.filter(
    ({ vehicle, kind, doc }) =>
      (filter === "All" || filter === (doc?.status ?? "MISSING")) &&
      [vehicle.plateNumber, vehicle.assignment?.driver.name, kinds[kind], doc?.number]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const recipients = rows.filter((r) => r.doc && selected.includes(r.doc.id) && r.vehicle.assignment);
  const submit = (
    <Button disabled={busy} type="submit">
      {busy ? "Saving…" : dialog === "send" ? "Send reminders" : "Save changes"}
    </Button>
  );
  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader
        title="Vehicle documents"
        description={"Renewal register · " + dualDate(today) + " · Nepal time"}
        actions={
          <>
            <Button variant="secondary" onClick={() => show("policy")}>
              <Settings2 /> Schedule
            </Button>
            <Button
              disabled={!recipients.length}
              onClick={() => {
                setRequestId(crypto.randomUUID());
                show("send");
              }}
            >
              <Bell /> Remind ({recipients.length})
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {stats.map(({ label, value, color, icon: Icon }) => (
          <Card key={label} className="p-4">
            <div className={"flex items-center justify-between " + color}>
              <b className="text-3xl">{value}</b>
              <Icon />
            </div>
            <div className="mt-1 font-semibold">{label}</div>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-stroke p-4">
          {["Documents", "Delivery history"].map((t) => (
            <Button key={t} variant={tab === t ? "primary" : "ghost"} onClick={() => setTab(t)}>
              {t}
            </Button>
          ))}
          {tab === "Documents" && (
            <>
              <Input
                aria-label="Find vehicle, driver or document"
                placeholder="Plate, driver or number"
                className="ml-auto max-w-60"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                aria-label="Renewal status"
                className="max-w-44"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option>All</option>
                {Object.entries({ ...labels, MISSING: "Missing" }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </>
          )}
        </div>
        {tab === "Documents" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left [&_td]:p-3 [&_th]:p-3">
              <thead className="bg-canvas text-ink-2">
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select visible assigned documents"
                      checked={
                        !!visible.some((r) => r.doc && r.vehicle.assignment) &&
                        visible.every((r) => !r.doc || !r.vehicle.assignment || selected.includes(r.doc.id))
                      }
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? visible.flatMap((r) => (r.doc && r.vehicle.assignment ? [r.doc.id] : []))
                            : [],
                        )
                      }
                    />
                  </th>
                  <th>Vehicle / driver</th>
                  <th>Document</th>
                  <th>Expiry · AD / BS</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ vehicle: v, kind, doc: d }) => (
                  <tr className="border-t border-stroke-soft" key={v.id + kind}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={v.plateNumber + " " + kinds[kind]}
                        disabled={!d || !v.assignment}
                        checked={!!d && selected.includes(d.id)}
                        onChange={(e) =>
                          d && select(e.target.checked ? [...selected, d.id] : selected.filter((id) => id !== d.id))
                        }
                      />
                    </td>
                    <td>
                      <b>{v.plateNumber}</b>
                      {!v.isActive && " (inactive)"}
                      <button
                        className="flex cursor-pointer items-center gap-1 text-brand underline"
                        onClick={() => setAssign(v)}
                      >
                        <UserRound size={15} />
                        {v.assignment?.driver.name || "Assign driver"}
                      </button>
                    </td>
                    <td>
                      <strong>{kinds[kind]}</strong>
                      <div className="max-w-40 break-words text-ink-2">{d?.number || nepaliKinds[kind]}</div>
                    </td>
                    <td>
                      {d && (
                        <>
                          {dualDate(d.expiry)}
                          <div className="text-ink-2">{statusLabel(d)}</div>
                        </>
                      )}
                    </td>
                    <td>
                      <span
                        className={
                          "inline-block whitespace-nowrap rounded-full px-3 py-1 font-semibold " +
                          (d ? tone[d.status] : "bg-canvas text-ink-2")
                        }
                      >
                        {d ? labels[d.status] : "Missing"}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {d ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => edit({ vehicle: v, kind, doc: d, mode: "RENEW" })}
                            >
                              Renew
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => edit({ vehicle: v, kind, doc: d, mode: "EDIT" })}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Renewal history"
                              onClick={() => edit({ vehicle: v, kind, doc: d, mode: "HISTORY" })}
                            >
                              <History />
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => edit({ vehicle: v, kind, mode: "CREATE" })}
                          >
                            Add record
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && <p className="p-6">No matching vehicles.</p>}
          </div>
        ) : (
          <div className="divide-y divide-stroke">
            {!notices.data?.length && (
              <p className="p-6">{notices.error ? errorMessage(notices.error) : "No reminders yet."}</p>
            )}
            {notices.data?.map((n) => (
              <div key={n.id} className="grid gap-2 p-4 lg:grid-cols-[1fr_2fr_1fr]">
                <div>
                  <b>
                    {n.document.vehicle.plateNumber} · {n.driver.name}
                  </b>
                  <div>
                    {n.source} · {stamp(n.createdAt)}
                  </div>
                </div>
                <div className="break-words">
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                </div>
                <div>
                  {n.cancelledAt ? "Superseded" : n.readAt ? "Read " + stamp(n.readAt) : "In-app · unread"}
                  {!n.deliveries.length && <p className="text-ink-2">No registered device</p>}
                  {n.deliveries.map((d, i) => (
                    <p key={i}>
                      {d.state.replaceAll("_", " ")} · {stamp(d.updatedAt)} {d.detail}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Modal
        open={!!assign}
        onOpenChange={(open) => !open && close()}
        title={"Assign driver · " + (assign?.plateNumber ?? "")}
      >
        {assign && (
          <form
            className={formClass}
            onSubmit={(e) => {
              e.preventDefault();
              const driverId = new FormData(e.currentTarget).get("driverId") || null;
              void save(() => put(path + "/vehicles/" + assign.id + "/driver", { driverId }));
            }}
          >
            <label>
              Driver account
              <Select name="driverId" defaultValue={assign.assignment?.driver.id || ""}>
                <option value="">Unassigned</option>
                {drivers.map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.name} · {d.phone}
                  </option>
                ))}
              </Select>
            </label>
            <p>
              Changes document access and reminders for this vehicle. Existing ticket contact details stay unchanged.
            </p>
            {submit}
          </form>
        )}
      </Modal>
      <Modal
        open={!!editing}
        onOpenChange={(open) => !open && close()}
        size="lg"
        title={
          editing ? editing.vehicle.plateNumber + " · " + kinds[editing.kind] + " · " + nepaliKinds[editing.kind] : ""
        }
      >
        {editing &&
          (editing.mode === "HISTORY" ? (
            <HistoryPanel id={editing.doc!.id} />
          ) : (
            <form
              className={formClass}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                for (const [k, v] of Object.entries({
                  action: editing.mode,
                  vehicleId: editing.vehicle.id,
                  version: String(editing.doc?.version ?? 0),
                  kind: editing.kind,
                }))
                  form.set(k, v);
                if (!form.get("lastRenewed")) form.delete("lastRenewed");
                void save(() => postForm(path + "/documents", form));
              }}
            >
              <p>
                {editing.mode === "RENEW" ? "Record completed renewal" : "Document details"} ·{" "}
                {editing.vehicle.assignment?.driver.name || "Unassigned"}
              </p>
              <label>
                Document number
                <Input name="number" required maxLength={120} defaultValue={editing.doc?.number} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(dateFields) as (keyof typeof dateFields)[]).map((field) => (
                  <DateEntry
                    key={field}
                    field={field}
                    initial={
                      editing.mode === "RENEW"
                        ? field === "lastRenewed"
                          ? today
                          : field === "issued"
                            ? editing.doc!.issued.slice(0, 10)
                            : ""
                        : editing.doc?.[field]?.slice(0, 10) || ""
                    }
                  />
                ))}
              </div>
              <label>
                Photo or PDF · up to 5 MB
                <Input name="file" type="file" accept="image/jpeg,image/png,application/pdf" />
              </label>
              {editing.doc?.fileId && <FileLink id={editing.doc.fileId} />}
              <label>
                Remarks
                <Textarea name="remarks" defaultValue={editing.mode === "RENEW" ? "" : editing.doc?.remarks} />
              </label>
              {submit}
            </form>
          ))}
      </Modal>
      <Modal
        open={!!dialog}
        onOpenChange={(open) => !open && close()}
        title={dialog === "send" ? "Send reminders" : "Reminder schedule"}
      >
        {dialog && (
          <form
            className={formClass}
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              if (dialog === "send")
                void save(() =>
                  post(path + "/reminders", {
                    ...data,
                    documentIds: recipients.map((r) => r.doc!.id),
                    expectedDrivers: Object.fromEntries(
                      recipients.map((r) => [r.doc!.id, r.vehicle.assignment!.driver.id]),
                    ),
                    requestId,
                  }),
                );
              else
                void save(() =>
                  put(path + "/policy", {
                    ...data,
                    offsets: String(data.offsets)
                      .split(",")
                      .map((v) => (v.trim() ? Number(v) : null)),
                    repeatDays: Number(data.repeatDays),
                  }),
                );
            }}
          >
            {dialog === "policy" ? (
              <>
                <label>
                  Days before expiry (0 is the expiry date)
                  <Input required name="offsets" defaultValue={policy.offsets.join(", ")} />
                </label>
                <label>
                  Repeat every N days from the day after expiry
                  <Input required name="repeatDays" type="number" min={1} max={365} defaultValue={policy.repeatDays} />
                </label>
              </>
            ) : (
              <div className="max-h-36 overflow-auto">
                {recipients.map((r) => (
                  <p key={r.doc!.id}>
                    {r.vehicle.assignment?.driver.name} · {r.vehicle.plateNumber} · {kinds[r.kind]}
                  </p>
                ))}
              </div>
            )}
            <label>
              Title
              <Input required name="title" maxLength={100} defaultValue={policy.title} />
            </label>
            <label>
              Message
              <Textarea required name="message" maxLength={500} defaultValue={policy.message} />
            </label>
            <p className="text-ink-2">{"Fields: {plate}, {kind}, {expiry}, {status}"}</p>
            {dialog === "send" ? (
              <Button type="submit" disabled={busy || !recipients.length}>
                <Send /> Send reminders
              </Button>
            ) : (
              submit
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
