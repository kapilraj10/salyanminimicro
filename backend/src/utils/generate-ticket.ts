import { randomBytes } from "node:crypto";

// Unambiguous characters only (no 0/O, 1/I/L) so codes are easy to read out at a counter.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateTicketCode() {
  const bytes = randomBytes(8);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return `SMM-${code}`;
}
