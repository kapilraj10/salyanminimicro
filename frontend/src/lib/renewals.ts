import NepaliDate from "nepali-date-converter";

export const kinds = { BILL_BOOK: "Bill book", ROAD_PERMIT: "Road permit" };
export const nepaliKinds = { BILL_BOOK: "ब्लुबुक नवीकरण", ROAD_PERMIT: "रुट परमिट नवीकरण" };
export type Kind = keyof typeof kinds;
export const dateFields = {
  issued: "Issue date",
  expiry: "Expiry date",
  lastRenewed: "Last renewal",
  nextRenewal: "Next renewal",
};
export type Doc = {
  id: string;
  kind: Kind;
  number: string;
  remarks: string;
  fileId: string | null;
  version: number;
  issued: string;
  expiry: string;
  lastRenewed: string | null;
  nextRenewal: string;
  days: number;
  status: "VALID" | "UPCOMING" | "EXPIRED";
};
type Driver = { id: string; name: string; phone: string };
export type FleetVehicle = {
  id: string;
  plateNumber: string;
  isActive: boolean;
  assignment: { driver: Driver } | null;
  documents: Doc[];
};
export type Fleet = {
  vehicles: FleetVehicle[];
  drivers: Driver[];
  today: string;
  policy: { offsets: number[]; repeatDays: number; title: string; message: string };
};
export type Notice = {
  id: string;
  documentId: string;
  source: string;
  driver: { name: string };
  document: { kind: Kind; vehicle: { plateNumber: string } };
  title: string;
  message: string;
  createdAt: string;
  cancelledAt: string | null;
  readAt: string | null;
  deliveries: { state: string; detail: string | null; updatedAt: string; attempts: number }[];
};
export type Revision = {
  id: string;
  version: number;
  action: string;
  createdAt: string;
  fileId: string | null;
  snapshot: Pick<Doc, "issued" | "expiry" | "lastRenewed" | "nextRenewal" | "number" | "remarks">;
};
export const statusLabel = (doc: Doc) =>
  doc.days < 0
    ? `${-doc.days} ${doc.days === -1 ? "day" : "days"} overdue`
    : doc.days === 0
      ? "Due today"
      : `${doc.days} ${doc.days === 1 ? "day" : "days"} left`;
export function dualDate(iso?: string | null) {
  if (!iso) return "—";
  const day = iso.slice(0, 10);
  const ad = new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  try {
    return ad + " · " + new NepaliDate(new Date(day + "T12:00:00")).format("DD MMMM YYYY", "np");
  } catch {
    return ad;
  }
}
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kathmandu", dateStyle: "medium", timeStyle: "short" });
