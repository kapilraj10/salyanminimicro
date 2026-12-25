import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env";
import { prisma } from "../../config/database";
import type { GatewayEnvironment, Prisma } from "../../generated/prisma/client";
import { ApiError } from "../../utils/response";

/** Kept out of settings.routes.ts: GET /settings is public. */
const KEY = "paymentGateway";

const storedSchema = z.object({
  khaltiEnabled: z.boolean().optional(),
  cashEnabled: z.boolean().default(true),
  environment: z.enum(["sandbox", "production"]).optional(),
  websiteUrl: z.string().optional(),
  returnUrl: z.string().optional(),
  /** Minutes before an unpaid passenger cash booking is released; 0 keeps it. */
  cashHoldMinutes: z.number().int().default(0),
  /** One encrypted key per environment, so sandbox and production can never be mixed up. */
  secrets: z.object({ sandbox: z.string().optional(), production: z.string().optional() }).default({}),
});
type Stored = z.infer<typeof storedSchema>;

const cipherKey = () => createHash("sha256").update(env.PAYMENT_ENCRYPTION_KEY).digest();

function encrypt(plain: string) {
  if (!env.PAYMENT_ENCRYPTION_KEY) {
    throw new ApiError(400, "Set PAYMENT_ENCRYPTION_KEY on the server before saving a secret key here, or use KHALTI_SECRET_KEY instead.");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

function decrypt(value: string) {
  try {
    const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", cipherKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    // PAYMENT_ENCRYPTION_KEY was changed or removed: the key has to be entered again.
    return "";
  }
}

export type ConfigProblem = "SECRET_MISSING" | "RETURN_URL_INVALID" | "WEBSITE_URL_INVALID" | "HTTPS_REQUIRED";

const isUrl = (value: string) => URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);

function resolve(stored: Stored) {
  const environment: GatewayEnvironment = stored.environment ?? env.KHALTI_ENV;
  const websiteUrl = stored.websiteUrl || env.KHALTI_WEBSITE_URL;
  const returnUrl = stored.returnUrl || env.KHALTI_RETURN_URL;
  /** Key for one environment. The .env key only ever counts for KHALTI_ENV. */
  const secretFor = (target: GatewayEnvironment) => {
    const saved = stored.secrets[target];
    if (saved) return { value: decrypt(saved), source: "database" as const };
    return { value: target === env.KHALTI_ENV ? env.KHALTI_SECRET_KEY : "", source: "server" as const };
  };
  const problems: ConfigProblem[] = [];
  if (!secretFor(environment).value) problems.push("SECRET_MISSING");
  if (!isUrl(returnUrl)) problems.push("RETURN_URL_INVALID");
  if (!isUrl(websiteUrl)) problems.push("WEBSITE_URL_INVALID");
  if (environment === "production" && [returnUrl, websiteUrl].some((u) => isUrl(u) && !u.startsWith("https://"))) problems.push("HTTPS_REQUIRED");
  return {
    khaltiEnabled: stored.khaltiEnabled ?? env.KHALTI_ENABLED,
    cashEnabled: stored.cashEnabled,
    cashHoldMinutes: stored.cashHoldMinutes,
    environment,
    websiteUrl,
    returnUrl,
    secretFor,
    problems,
  };
}

async function readStored(): Promise<Stored> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  return storedSchema.parse(row?.value ?? {});
}

export const loadPaymentConfig = async () => resolve(await readStored());

/** What passengers may know: which of the two methods can be used now. */
export async function paymentOptions() {
  const config = await loadPaymentConfig();
  const khalti = config.khaltiEnabled && !config.problems.length;
  return { cash: config.cashEnabled, khalti, sandbox: khalti && config.environment === "sandbox", cashHoldMinutes: config.cashHoldMinutes };
}

const mask = (secret: string) => (secret ? `••••••••${secret.slice(-4)}` : null);

/** Settings as shown to a super admin. Secret keys only ever leave the server masked. */
export async function adminPaymentConfig() {
  const { secretFor, ...config } = await loadPaymentConfig();
  const describe = (target: GatewayEnvironment) => {
    const { value, source } = secretFor(target);
    return { masked: mask(value), source: value ? source : null };
  };
  return { ...config, secrets: { sandbox: describe("sandbox"), production: describe("production") }, canStoreSecret: !!env.PAYMENT_ENCRYPTION_KEY };
}

export const paymentConfigSchema = z.object({
  khaltiEnabled: z.boolean(),
  cashEnabled: z.boolean(),
  environment: z.enum(["sandbox", "production"]),
  websiteUrl: z.string().trim().max(300),
  returnUrl: z.string().trim().max(300),
  cashHoldMinutes: z.number().int().min(0).max(10080),
  /** New key for the chosen environment; leave out to keep the current one. */
  secretKey: z.string().trim().min(8, "That key is too short").max(200).optional(),
});

const PROBLEM_TEXT: Record<ConfigProblem, string> = {
  SECRET_MISSING: "Add the secret key for this environment",
  RETURN_URL_INVALID: "Enter a valid return URL",
  WEBSITE_URL_INVALID: "Enter a valid website URL",
  HTTPS_REQUIRED: "Production needs https:// addresses",
};

export async function savePaymentConfig(input: z.infer<typeof paymentConfigSchema>, actorId: string) {
  const { secretKey, ...values } = input;
  if (!values.khaltiEnabled && !values.cashEnabled) throw new ApiError(400, "Keep at least one payment method enabled");
  const before = await readStored();
  const next: Stored = { ...values, secrets: { ...before.secrets, ...(secretKey && { [values.environment]: encrypt(secretKey) }) } };
  const { problems } = resolve(next);
  if (values.khaltiEnabled && problems.length) throw new ApiError(400, problems.map((p) => PROBLEM_TEXT[p]).join(". "));
  await prisma.$transaction([
    prisma.setting.upsert({ where: { key: KEY }, update: { value: next }, create: { key: KEY, value: next } }),
    prisma.paymentEvent.create({
      data: { action: "SETTINGS_CHANGED", actorId, detail: { ...values, secretKeyReplaced: !!secretKey } as Prisma.InputJsonValue },
    }),
  ]);
  return adminPaymentConfig();
}
