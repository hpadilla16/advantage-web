import type { OptionalService } from "@/lib/domain/types";

/**
 * The only counter options shown while booking (Advantage, 2026-09-30): an additional driver, a
 * child seat and a toll pass. Protection is the counter's conversation, GPS is rarely stocked, and
 * TSD also lists mandatory fees (energy recovery, licence) as "extras" although they're already in
 * the estimate, so everything else is left out. Unknown items stay hidden.
 */
const ALLOWED: RegExp[] = [
  /\bADD(ITIONA)?(\.|'?L\.?|TL\.?)?\s*DRIVER|\bEXTRA\s+DRIVER|\bCONDUCTOR(ES)?\s+ADICIONAL/i,
  /\bCHILD|\bBABY|\bINFANT|\bBOOSTER|\bCAR\s*SEAT|\bYOUTH\s+SEAT|\bSILLA|\bASIENTO/i,
  /\bTOLL|\bSUN\s*PASS|\bE-?Z?-?\s*PASS|\bPLATE\s*PASS|\bPEAJE/i,
];

/** A fee or charge named like an option ("Toll Admin Fee") is never offered as one. */
const DENIED = /\b(ADMIN|SERVICE|CONVENIENCE|PROCESSING|VIOLATION|RECOVERY|SURCHARGE|TAX|CONCESSION|CARGO|IMPUESTO|TASA)\b/i;

export function isCounterOption(e: Pick<OptionalService, "code" | "description" | "category">): boolean {
  if (e.category === "additional-driver") return true;
  if (e.category !== "other") return false; // protection, liability, underage
  const text = `${e.description} ${e.code}`;
  return ALLOWED.some((re) => re.test(text)) && !DENIED.test(text);
}
