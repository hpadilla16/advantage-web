import { describe, expect, it } from "vitest";
import { readTsdConfig } from "./config";
import { TsdConfigError } from "./errors";

describe("readTsdConfig", () => {
  it("defaults to mock mode", () => {
    const c = readTsdConfig({});
    expect(c.TSD_MODE).toBe("mock");
    expect(c.TSD_TRADING_PARTNER).toBe("WEB01");
    expect(c.TSD_CONFIRMATION_PREFIXES).toEqual({});
  });

  it("refuses live mode without credentials", () => {
    expect(() => readTsdConfig({ TSD_MODE: "live", TSD_SENDER_ID: "ADV01" })).toThrow(TsdConfigError);
    expect(() => readTsdConfig({ TSD_MODE: "live", TSD_SENDER_ID: "ADV01" })).toThrow(/TSD_CUSTOMER_NUMBER, TSD_PASSCODE/);
  });

  it("parses the confirmation prefix map", () => {
    const c = readTsdConfig({ TSD_CONFIRMATION_PREFIXES: '{"WFL":"FLL","WMC":"MCO"}' });
    expect(c.TSD_CONFIRMATION_PREFIXES).toEqual({ WFL: "FLL", WMC: "MCO" });
    expect(() => readTsdConfig({ TSD_CONFIRMATION_PREFIXES: "not json" })).toThrow(/TSD_CONFIRMATION_PREFIXES/);
  });

  it("never echoes secret values in errors", () => {
    try {
      readTsdConfig({ TSD_MODE: "live", TSD_PASSCODE: "s3cret", TSD_TIMEOUT_MS: "5" });
    } catch (e) {
      expect(String(e)).not.toContain("s3cret");
    }
  });
});
