import { TsdProtocolError, TsdTransportError } from "./errors";

export interface TransportMeta {
  messageId: string;
  locationId?: string;
}

/** Sends one request document and returns the raw response text. */
export interface TsdTransport {
  send(requestXml: string, meta: TransportMeta): Promise<string>;
}

export interface HttpTransportOptions {
  endpoint: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
  /** Largest response we'll accept. A full chain REQLOC is far below this. */
  maxBytes?: number;
}

/**
 * POSTs the XML to REZ Central. No retries here: ADDREZ and REQCAN are not idempotent,
 * so retrying is the client's decision per message type.
 */
export function httpTransport({
  endpoint,
  timeoutMs,
  fetchImpl = fetch,
  maxBytes = 5_000_000,
}: HttpTransportOptions): TsdTransport {
  return {
    async send(requestXml, meta) {
      let res: Response;
      try {
        res = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "text/xml; charset=utf-8", Accept: "text/xml, application/xml, */*" },
          body: requestXml,
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        });
      } catch (err) {
        const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
        throw new TsdTransportError(
          timedOut ? `TSD ${meta.messageId} timed out after ${timeoutMs} ms` : `TSD ${meta.messageId} request failed`,
          { cause: err },
        );
      }
      if (!res.ok) {
        throw new TsdTransportError(`TSD ${meta.messageId} returned HTTP ${res.status}`, { status: res.status });
      }
      const tooLarge = () => new TsdProtocolError(`TSD ${meta.messageId} response exceeds ${maxBytes} bytes`);
      if (Number(res.headers.get("content-length")) > maxBytes) throw tooLarge();
      let text: string;
      try {
        text = await res.text();
      } catch (err) {
        // The timeout also covers reading the body: a slow or dropped reply lands here.
        throw new TsdTransportError(`TSD ${meta.messageId} response could not be read`, { cause: err });
      }
      if (text.length > maxBytes) throw tooLarge();
      return text;
    },
  };
}
