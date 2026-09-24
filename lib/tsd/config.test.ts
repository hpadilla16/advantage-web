import { describe, expect, it } from "vitest";
import { readTsdConfig } from "./config";
import { TsdConfigError } from "./errors";

describe("readTsdConfig", () => {
  it("defaults to mock mode outside production", () => {
    const c = readTsdConfig({});
    expect(c.TSD_MODE).toBe("mock");
    expect(c.TSD_TRADING_PARTNER).toBe("WEB01");
    expect(readTsdConfig({ VERCEL_ENV: "preview" }).TSD_MODE).toBe("mock");
  });

  it("requires an explicit mode in production", () => {
    expect(() => readTsdConfig({ VERCEL_ENV: "production" })).toThrow(/TSD_MODE must be set/);
    expect(readTsdConfig({ VERCEL_ENV: "production", TSD_MODE: "mock" }).TSD_MODE).toBe("mock");
  });

  it("refuses live mode without credentials", () => {
    expect(() => readTsdConfig({ TSD_MODE: "live", TSD_SENDER_ID: "ADV01" })).toThrow(TsdConfigError);
    expect(() => readTsdConfig({ TSD_MODE: "live", TSD_SENDER_ID: "ADV01" })).toThrow(/TSD_CUSTOMER_NUMBER, TSD_PASSCODE/);
  });

  it("requires a chain code in live mode unless single-account is explicit", () => {
    const live = { TSD_MODE: "live", TSD_SENDER_ID: "S", TSD_CUSTOMER_NUMBER: "C", TSD_PASSCODE: "P" };
    expect(() => readTsdConfig(live)).toThrow(/TSD_CHAIN_CODE/);
    expect(readTsdConfig({ ...live, TSD_CHAIN_CODE: "ADV" }).TSD_MODE).toBe("live");
    expect(readTsdConfig({ ...live, TSD_SINGLE_ACCOUNT: "true" }).TSD_MODE).toBe("live");
  });

  it("only allows an https endpoint", () => {
    expect(() => readTsdConfig({ TSD_ENDPOINT: "http://weblink.tsdasp.net/requests/service.svc/" })).toThrow(/TSD_ENDPOINT/);
  });

  it("never echoes secret values in errors", () => {
    const env = { TSD_MODE: "live", TSD_PASSCODE: "s3cret", TSD_TIMEOUT_MS: "5" };
    expect(() => readTsdConfig(env)).toThrow(TsdConfigError);
    try {
      readTsdConfig(env);
    } catch (e) {
      expect(String(e)).not.toContain("s3cret");
    }
  });
});
