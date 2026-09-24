import "server-only";
import { TsdClient, type TsdLogEvent } from "./client";
import { readTsdConfig } from "./config";
import { createDirectory, type CredentialDirectory } from "./directory";
import { MOCK_CHAIN_CODE, MOCK_MASTER } from "./mock/data";
import { createMockTsd, MOCK_PREFIXES } from "./mock/server";
import { httpTransport, type TsdTransport } from "./transport";

export interface Tsd {
  client: TsdClient;
  directory: CredentialDirectory;
  mode: "mock" | "live";
}

function logEvent(e: TsdLogEvent) {
  // One structured line per call: message type, location, timing, outcome. No bodies, no PII.
  console.info(JSON.stringify({ at: "tsd", ...e }));
}

/** Wires the client, transport and credential directory from the environment. */
export function createTsd(env: Record<string, string | undefined> = process.env): Tsd {
  const c = readTsdConfig(env);
  const live = c.TSD_MODE === "live";
  const transport: TsdTransport = live
    ? httpTransport({ endpoint: c.TSD_ENDPOINT, timeoutMs: c.TSD_TIMEOUT_MS })
    : createMockTsd();
  const master = live ? { customerNumber: c.TSD_CUSTOMER_NUMBER!, passcode: c.TSD_PASSCODE! } : MOCK_MASTER;
  const chainCode = live ? c.TSD_CHAIN_CODE : MOCK_CHAIN_CODE;
  const base = {
    transport,
    senderId: live ? c.TSD_SENDER_ID! : "MOCK1",
    tradingPartner: c.TSD_TRADING_PARTNER,
    chainCode,
    log: logEvent,
  };
  // The chain listing is fetched with the master account; the directory then serves
  // each location's own account to the real client.
  const bootstrap = new TsdClient({ ...base, directory: createDirectory({ master }) });
  const directory = createDirectory({
    master,
    loadChain: chainCode ? () => bootstrap.chainCredentials() : undefined,
    prefixes: live ? c.TSD_CONFIRMATION_PREFIXES : MOCK_PREFIXES,
  });
  return { client: new TsdClient({ ...base, directory }), directory, mode: live ? "live" : "mock" };
}

let instance: Tsd | undefined;

/** Process-wide instance, so the chain credential cache is shared between requests. */
export function getTsd(): Tsd {
  return (instance ??= createTsd());
}
