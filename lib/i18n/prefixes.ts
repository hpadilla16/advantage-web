/**
 * Which dictionary keys each client component needs. The server slices the dictionary with
 * these (messagesFor), so the browser only downloads the texts it shows.
 */
export const RESULTS_MESSAGES = [
  "res.", "card.", "chip.", "f.", "sort.", "rate.", "est.", "fee.", "req.", "ins.", "cmp.", "misc.",
  "home.from", "loc.deposit", "photo", "err.no_rates",
];

export const BOOK_MESSAGES = [
  "book.", "rev.", "ext.", "conf.", "step.", "sum.", "est.", "fee.", "req.", "ins.", "rate.", "err.", "pol.", "misc.",
  "card.orSimilar", "card.ourChoice", "photo", "sample.notice",
];

export const MANAGE_MESSAGES = ["man.", "sum.pickupAt", "sum.returnAt", "fee.total", "misc."];

/** The affiliate inquiry form. */
export const AFFILIATE_MESSAGES = ["aff.", "misc."];

export const WIDGET_MESSAGES = ["w.", "grp.", "loc.meta", "loc.closed", "loc.24h", "loc.hoursUnknown", "res.finding", "misc."];
