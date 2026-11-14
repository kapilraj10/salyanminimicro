import type { Dictionary } from "@/lib/i18n/translations";

/** Translated place name if known, otherwise the stored name title-cased. */
export function placeLabel(key: string, t: Dictionary, short = false) {
  const known = (t.places as Record<string, string>)[key];
  const label = known ?? key.replace(/\b\w/g, (c) => c.toUpperCase());
  return short ? label.replace(/\s*\(.*\)$/, "") : label;
}
