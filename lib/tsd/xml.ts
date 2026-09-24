import { XMLParser } from "fast-xml-parser";
import { TsdProtocolError } from "./errors";

/** A value we can serialize into a TSD payload. `undefined`, `null` and "" are omitted,
 * as the spec recommends sending no element rather than an empty one. */
export type XmlValue = string | number | boolean | null | undefined | XmlValue[] | XmlNode;
export interface XmlNode {
  [tag: string]: XmlValue;
}

const TAG = /^[A-Za-z][A-Za-z0-9]*$/;
// XML 1.0 forbids most C0 control characters even when escaped.
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function escapeXml(value: string): string {
  return value.replace(INVALID_XML_CHARS, "").replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&apos;",
  );
}

/** Serializes a node in key order. Tag names are ours, never user input, but are still
 * checked so a mistake can't produce malformed XML. */
export function toXml(node: XmlNode): string {
  let out = "";
  for (const [tag, value] of Object.entries(node)) {
    if (!TAG.test(tag)) throw new Error(`Invalid XML tag name: ${tag}`);
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item === undefined || item === null || item === "") continue;
      if (Array.isArray(item)) throw new Error(`Nested arrays are not supported (${tag})`);
      const inner = typeof item === "object" ? toXml(item) : escapeXml(String(item));
      out += `<${tag}>${inner}</${tag}>`;
    }
  }
  return out;
}

/** Elements that can repeat. Listing them makes the parser always return arrays,
 * so a response with a single item has the same shape as one with many. */
const REPEATING = new Set([
  "RentalLocation",
  "ForeignLocation",
  "BusinessHours",
  "DiscountCode",
  "RateProduct",
  "DailyExtra",
  "Policy",
  "VehicleClass",
  "CreditCard",
  "PaymentDetail",
]);

const parser = new XMLParser({
  ignoreAttributes: true,
  // Keep every value as a string: codes like "0101", confirmation numbers and money
  // must not be coerced. Numbers are parsed deliberately where needed.
  parseTagValue: false,
  trimValues: true,
  // The spec and its samples mix <Payload> and <PayLoad>.
  transformTagName: (name) => (name.toLowerCase() === "payload" ? "Payload" : name),
  isArray: (name, jpath) =>
    REPEATING.has(name) || String(jpath) === "TRNXML.Payload.Message",
});

export interface TsdResponse {
  messageId: string;
  description: string;
  message: Record<string, unknown>;
  payload: Record<string, unknown>;
  /** The whole TRNXML element, for values the spec shows outside <Payload>. */
  root: Record<string, unknown>;
}

/** Parses a REZ Central response. Some responses arrive wrapped in <PRE>; everything
 * outside the TRNXML element is ignored. */
export function parseResponse(xml: string): TsdResponse {
  const start = xml.indexOf("<TRNXML");
  const end = xml.lastIndexOf("</TRNXML>");
  if (start < 0 || end < start) throw new TsdProtocolError("Response has no TRNXML element");
  let doc: unknown;
  try {
    doc = parser.parse(xml.slice(start, end + "</TRNXML>".length));
  } catch (err) {
    throw new TsdProtocolError("Response is not valid XML", { cause: err });
  }
  const root = asRecord(asRecord(doc).TRNXML);
  const message = asRecord(root.Message);
  const messageId = str(message.MessageID);
  if (!messageId) throw new TsdProtocolError("Response has no MessageID");
  return {
    messageId,
    description: str(message.MessageDescription) ?? "",
    message,
    payload: asRecord(root.Payload),
    root,
  };
}

// ---- small readers for parsed nodes -------------------------------------------------

export function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function asArray(v: unknown): Record<string, unknown>[] {
  if (Array.isArray(v)) return v.map(asRecord);
  return v === undefined || v === null || v === "" ? [] : [asRecord(v)];
}

/** Text content, or undefined when the element is missing or empty. */
export function str(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "object") return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
}

export function int(v: unknown): number | undefined {
  const s = str(v);
  if (s === undefined || !/^-?\d+$/.test(s)) return undefined;
  return Number(s);
}

export function num(v: unknown): number | undefined {
  const s = str(v);
  if (s === undefined || !/^-?\d+(\.\d+)?$/.test(s)) return undefined;
  return Number(s);
}

/** Money as integer cents, parsed from the decimal string so no float rounding creeps in.
 * TSD sends amounts like "263.58", "5.8900" or "-5.50". */
export function cents(v: unknown): number | undefined {
  const s = str(v);
  const m = s?.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) return undefined;
  const frac = (m[3] ?? "").padEnd(3, "0");
  // Round half away from zero on the third decimal.
  let c = Number(m[2]) * 100 + Number(frac.slice(0, 2)) + (Number(frac[2]) >= 5 ? 1 : 0);
  if (m[1] === "-") c = -c;
  return c;
}

/** TSD booleans come as True/False, TRUE/FALSE, YES/NO, Y/N or 1/0. */
export function bool(v: unknown): boolean | undefined {
  const s = str(v)?.toUpperCase();
  if (s === undefined) return undefined;
  if (["TRUE", "YES", "Y", "1"].includes(s)) return true;
  if (["FALSE", "NO", "N", "0"].includes(s)) return false;
  return undefined;
}
