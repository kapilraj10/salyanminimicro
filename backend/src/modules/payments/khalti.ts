import { z } from "zod";
import type { GatewayEnvironment, GatewayStatus } from "../../generated/prisma/client";

/** Khalti ePayment (KPG-2). https://docs.khalti.com/khalti-epayment/ */
const HOSTS: Record<GatewayEnvironment, string> = { sandbox: "https://dev.khalti.com", production: "https://khalti.com" };
export type KhaltiAccess = { environment: GatewayEnvironment; secret: string };

/** `unreachable` means the outcome is unknown; the other kinds are definite answers. */
export class KhaltiError extends Error {
  constructor(
    public kind: "unreachable" | "auth" | "not_found" | "rejected",
    message: string,
  ) {
    super(message);
  }
}

/** Errors carry Khalti's own message at most: never the key or the request. */
async function call({ environment, secret }: KhaltiAccess, path: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(HOSTS[environment] + path, {
      method: "POST",
      headers: { Authorization: `Key ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    data = await response.json();
  } catch {
    throw new KhaltiError("unreachable", "Khalti could not be reached");
  }
  if (response.status >= 500 || !data || typeof data !== "object") throw new KhaltiError("unreachable", "Khalti is not responding correctly");
  if (response.status === 401 || response.status === 403) throw new KhaltiError("auth", "Khalti rejected the secret key");
  return { status: response.status, data: data as Record<string, unknown> };
}

function rejection(data: Record<string, unknown>) {
  const first = Object.entries(data).find(([key]) => key !== "error_key" && key !== "status_code")?.[1];
  return String(Array.isArray(first) ? first[0] : (first ?? "Request rejected")).slice(0, 200);
}

const khaltiUrl = z.url().refine((value) => {
  const { protocol, hostname } = new URL(value);
  return protocol === "https:" && (hostname === "khalti.com" || hostname.endsWith(".khalti.com"));
});
const initiated = z.object({ pidx: z.string().min(1), payment_url: khaltiUrl, expires_at: z.coerce.date() });

export type InitiateInput = {
  return_url: string;
  website_url: string;
  amount: number;
  purchase_order_id: string;
  purchase_order_name: string;
  customer_info: { name: string; email?: string; phone: string };
};

export async function initiatePayment(access: KhaltiAccess, input: InitiateInput) {
  const { status, data } = await call(access, "/api/v2/epayment/initiate/", input);
  if (status >= 400) throw new KhaltiError("rejected", rejection(data));
  const parsed = initiated.safeParse(data);
  if (!parsed.success) throw new KhaltiError("rejected", "Khalti sent an unexpected answer");
  return parsed.data;
}

const STATUSES: Record<string, GatewayStatus> = {
  completed: "COMPLETED",
  pending: "PENDING",
  initiated: "INITIATED",
  expired: "EXPIRED",
  "user canceled": "CANCELED",
  "user cancelled": "CANCELED",
  canceled: "CANCELED",
  failed: "FAILED",
  refunded: "REFUNDED",
  "partially refunded": "PARTIALLY_REFUNDED",
};
const looked = z.object({ pidx: z.string(), total_amount: z.number(), status: z.string(), transaction_id: z.string().nullish() });

export type Lookup = { pidx: string; amount: number; status: GatewayStatus; rawStatus: string; transactionId: string | null };

export async function lookupPayment(access: KhaltiAccess, pidx: string): Promise<Lookup> {
  const { status, data } = await call(access, "/api/v2/epayment/lookup/", { pidx });
  // Expired and cancelled payments are answered with HTTP 400 and a normal body.
  const parsed = looked.safeParse(data);
  if (!parsed.success) throw new KhaltiError(status === 404 ? "not_found" : "rejected", rejection(data));
  const { total_amount, status: rawStatus, transaction_id } = parsed.data;
  return {
    pidx: parsed.data.pidx,
    amount: total_amount,
    status: STATUSES[rawStatus.trim().toLowerCase()] ?? "UNKNOWN",
    rawStatus: rawStatus.slice(0, 60),
    transactionId: transaction_id || null,
  };
}

/** Full refund. `mobile` is required by Khalti when the passenger paid from a bank. */
export async function refundPayment(access: KhaltiAccess, transactionId: string, mobile?: string) {
  const { status, data } = await call(access, `/api/merchant-transaction/${encodeURIComponent(transactionId)}/refund/`, mobile ? { mobile } : {});
  if (status >= 400) throw new KhaltiError("rejected", rejection(data));
}

/** Checks the key without creating a payment: a valid key gets "not found" for a made-up pidx. */
export async function testConnection(access: KhaltiAccess) {
  try {
    await lookupPayment(access, "connection-test");
  } catch (err) {
    if (err instanceof KhaltiError && (err.kind === "not_found" || err.kind === "rejected")) return;
    throw err;
  }
}
