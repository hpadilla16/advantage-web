import type { OptionalService } from "@/lib/domain/types";

/**
 * The only counter options shown while booking (Advantage, 2026-09-30): an additional driver and a
 * child seat. Protection is the counter's conversation, GPS is rarely stocked, toll packages are
 * one line instead of a priced row (Advantage, 2026-10-03: ext.toll), and TSD also lists mandatory
 * fees (energy recovery, licence) as "extras" although they're already in the estimate, so
 * everything else is left out. Unknown items stay hidden.
 */
const DRIVER = /\bADD(ITIONA)?(\.|'?L\.?|TL\.?)?\s*DRIVER|\bEXTRA\s+DRIVER|\bCONDUCTOR(ES)?\s+ADICIONAL/i;
const SEAT = /\bCHILD|\bBABY|\bINFANT|\bBOOSTER|\bCAR\s*SEAT|\bYOUTH\s+SEAT|\bSILLA|\bASIENTO/i;
/** Toll passes and toll charges alike: checked first, since "Toll Pass Fee" isn't a driver or a seat. */
const TOLL = /\bTOLL|\bSUN\s*PASS|\bE-?Z?-?\s*PASS|\bPLATE\s*PASS|\bPEAJE/i;

export function isCounterOption(e: Pick<OptionalService, "code" | "description" | "category">): boolean {
  if (e.category === "additional-driver") return true;
  if (e.category !== "other") return false; // protection, liability, underage
  const text = `${e.description} ${e.code}`;
  if (TOLL.test(text)) return false;
  return DRIVER.test(text) || SEAT.test(text);
}
