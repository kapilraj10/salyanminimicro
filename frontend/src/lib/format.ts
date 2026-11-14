import type { Language } from "@/lib/i18n/translations";

const NEPALI_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];

/** Convert Latin digits in a string to Devanagari digits. */
export function toNepaliDigits(value: string | number) {
  return String(value).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)]);
}

/** Format digits for the active language. */
export function localizeDigits(value: string | number, lang: Language) {
  return lang === "ne" ? toNepaliDigits(value) : String(value);
}

/** 9857822922 -> 985-7822922 */
export function formatPhone(phone: string) {
  return phone.length === 10 ? `${phone.slice(0, 3)}-${phone.slice(3)}` : phone;
}
