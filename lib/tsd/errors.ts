/** What went wrong, in terms the UI can act on. Mapped from TSD's reject reasons
 * (spec "Errors" tab) so pages never show raw vendor text. */
export type TsdErrorKind =
  | "closed" // location closed at the pickup or return time
  | "lead_time" // booking too close to pickup
  | "too_far" // too far in the future
  | "pickup_passed"
  | "invalid_dates"
  | "min_max_days"
  | "one_way_not_allowed"
  | "no_rates"
  | "class_unavailable"
  | "invalid_code" // discount, rate or company code
  | "location_unavailable"
  | "card_required"
  | "flight_required"
  | "duplicate"
  | "already_cancelled"
  | "opened_into_agreement"
  | "card_declined"
  | "not_found" // reservation doesn't exist
  | "auth" // our account/passcode was refused: an operations problem, never the customer's
  | "unknown";

const RULES: [RegExp, TsdErrorKind][] = [
  [/^CLOSED ON (PICKUP|RETURN) DATE OR TIME/, "closed"],
  // Live TSD (2026-09-25): "ERROR: PICKUP DATE HOURS: CLOSED." (prefix stripped below)
  [/^(PICKUP|RETURN) DATE HOURS: CLOSED/, "closed"],
  [/^BOOKING MUST BE MADE \d+ HOURS IN ADVANCE/, "lead_time"],
  [/^TOO FAR INTO THE FUTURE/, "too_far"],
  [/^PICKUP TIME HAS PASSED/, "pickup_passed"],
  [/^INVALID DATES/, "invalid_dates"],
  [/^MIN\/MAX DAYS VIOLATION/, "min_max_days"],
  [/^ONE WAY NOT ALLOWED/, "one_way_not_allowed"],
  // Also live TSD's "REQRAT - No rates found." once the prefix is stripped.
  [/^(NO RATES|NO RATE CODES|NO GOV RATES|NO RULES QUALIFY|RATES BLOCKED)/, "no_rates"],
  [/^(CLASS BLOCKED|CLASS NOT VALID)/, "class_unavailable"],
  [/^(RATE CODE INVALID|CID IS NOT VALID|CID NOT ACTIVE|COMPANY NOT ACTIVE)/, "invalid_code"],
  // Live TSD, for a CompanyNumber the location doesn't have set up.
  [/^COMPANY NOT FOUND/, "invalid_code"],
  [/^(BRANCH (CURRENTLY|TEMPORARILY) UNAVAILABLE|CAR COMPANY NOT AT LOCATION)/, "location_unavailable"],
  // Ours, not TSD's: the location isn't open in TSD's hours.
  [/^LOCATION NOT OFFERED/, "location_unavailable"],
  [/^CREDIT CARD REQUIRED/, "card_required"],
  [/^FLIGHT INFORMATION REQUIRED/, "flight_required"],
  [/^DUPLICATE BOOKING FOUND/, "duplicate"],
  [/^THE RESERVATION IS ALREADY CANCELLED/, "already_cancelled"],
  [/OPENED INTO AN AGREEMENT/, "opened_into_agreement"],
  [/^(0\w\w|\d{3}) - |DECLINE|EXPIRED CARD|INVALID CARD|TOKEN ERROR|CC EXPIRES/, "card_declined"],
  // Live TSD (2026-09-26, REQREZ at MCO): "REQREZ- No Match Found". The others are from the spec's era.
  [/^NO MATCH FOUND|(RESERVATION|CONFIRMATION).*NOT FOUND|NO RESERVATION|INVALID CONFIRMATION/, "not_found"],
  // "Cannot Validate Sender Profile" is live TSD's answer to an unknown Sender ID (2026-09-25).
  [/CUSTOMER NUMBER|PASSCODE|NOT AUTHORI[SZ]ED|INVALID SENDER|SENDER PROFILE|ACCESS DENIED/, "auth"],
];

/**
 * Live TSD puts "ERROR: ", "ERROR - " or "<message> - " in front of the spec's phrases ("REQRAT -
 * No rates found.", "ERROR: PICKUP DATE HOURS: CLOSED.", "ERROR - One way not allowed."). Strip it
 * once so every rule stays anchored. Only these words: card processors' "051 - DECLINE" codes keep
 * their prefix.
 */
const PREFIX = /^(?:ERROR\s*[:-]\s*|(?:REQ[A-Z]{3}|ADDREZ)\s*-\s*)+/;

/** TSD's reject text in capitals, without its "ERROR: " / "<message> - " prefix. */
export function rejectText(description: string): string {
  return description.trim().toUpperCase().replace(PREFIX, "");
}

export function classifyReject(description: string): TsdErrorKind {
  const d = rejectText(description);
  for (const [re, kind] of RULES) if (re.test(d)) return kind;
  return "unknown";
}

/** TSD answered with RSPERR. `description` is vendor text: log it, don't show it. */
export class TsdError extends Error {
  readonly kind: TsdErrorKind;
  constructor(
    readonly messageId: string,
    readonly description: string,
  ) {
    super(`TSD ${messageId} rejected: ${description}`);
    this.name = "TsdError";
    const kind = classifyReject(description);
    // "No Match Found" means "no such reservation" only from a lookup or cancel; elsewhere (a rate
    // or booking call) it's unexplained, so it stays ours.
    this.kind = kind === "not_found" && /^NO MATCH FOUND/.test(rejectText(description)) && !["REQREZ", "REQCAN"].includes(messageId) ? "unknown" : kind;
  }
}

/** We could not get a usable answer: network, timeout, HTTP status or malformed XML. */
export class TsdTransportError extends Error {
  constructor(message: string, options?: { cause?: unknown; status?: number }) {
    super(message, options);
    this.name = "TsdTransportError";
    this.status = options?.status;
  }
  readonly status?: number;
}

export class TsdProtocolError extends TsdTransportError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "TsdProtocolError";
  }
}

export class TsdConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TsdConfigError";
  }
}
