import "server-only";
import { tsdTimestamp } from "./dates";
import { escapeXml, toXml, type XmlNode } from "./xml";

/** A TSD account: the Customer Number and Passcode TSD issues per location or chain. */
export interface TsdCustomer {
  customerNumber: string;
  passcode: string;
}

/** Per-request context TSD uses for its own fraud and duplicate checks. */
export interface RequestContext {
  /** Our session id for the renter (not a TSD login). */
  sessionId?: string;
  /** The renter's IP address. */
  remoteAddress?: string;
}

export interface EnvelopeInput {
  senderId: string;
  tradingPartner: string;
  customer: TsdCustomer;
  messageId: string;
  payload: XmlNode;
  context?: RequestContext;
  now?: Date;
}

/**
 * The spec writes <PayLoad> (capital L) for these messages and says REQBIL requires it;
 * the others are shown with <Payload>. We follow each message's own spec page.
 * TODO(tsd): confirm casing on the first live call and simplify if the server ignores it.
 */
const CAPITAL_L = new Set(["REQBIL", "ADDREZ", "REQREZ", "REQCAN", "REQCLS", "REQCRD"]);

/** Builds a <TRNXML> request per the spec's Participant section. */
export function buildEnvelope(input: EnvelopeInput): string {
  const { customer, context } = input;
  const payloadTag = CAPITAL_L.has(input.messageId) ? "PayLoad" : "Payload";
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<TRNXML Version="1.0.0">' +
    `<Dategmtime TimeZone="ET">${escapeXml(tsdTimestamp(input.now ?? new Date()))}</Dategmtime>` +
    toXml({
      Sender: { SenderID: input.senderId },
      Recipient: { RecipientID: "TRN" },
      TradingPartner: { TradingPartnerCode: input.tradingPartner },
      Customer: {
        CustomerNumber: customer.customerNumber,
        Passcode: customer.passcode,
        SID: context?.sessionId,
        RemoteAddress: context?.remoteAddress,
      },
      Message: { MessageID: input.messageId },
    }) +
    // An empty payload (REQLOC "all locations") is still sent as an element.
    `<${payloadTag}>${toXml(input.payload)}</${payloadTag}>` +
    "</TRNXML>"
  );
}
