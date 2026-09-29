import { describe, expect, it } from "vitest";
import { VALID } from "./fixtures";
import { affiliateFieldsFromPaths, affiliateInquirySchema } from "./schema";


describe("affiliate inquiry", () => {
  it("accepts their form's fields, with numbers typed as text", () => {
    const r = affiliateInquirySchema.safeParse(VALID);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ fleetSize: 45, years: 8, airportLocations: 1, localLocations: 2 });
  });

  it("lets website and additional information be left out", () => {
    const { website, ...rest } = VALID;
    void website;
    expect(affiliateInquirySchema.safeParse(rest).success).toBe(true);
  });

  it("names every field that needs fixing, in form order", () => {
    const r = affiliateInquirySchema.safeParse({ ...VALID, email: "nope", fleetSize: "0", website: "not a site", consent: false });
    expect(r.success).toBe(false);
    expect(affiliateFieldsFromPaths(r.error!.issues.map((i) => i.path as (string | number)[]))).toEqual(["email", "website", "fleetSize", "consent"]);
  });

  it("doesn't read an empty number box as 0", () => {
    const r = affiliateInquirySchema.safeParse({ ...VALID, years: "", airportLocations: " " });
    expect(affiliateFieldsFromPaths(r.error!.issues.map((i) => i.path as (string | number)[]))).toEqual(["years", "airportLocations"]);
  });

  it("reads counts like people type them, and nothing else", () => {
    expect(affiliateInquirySchema.safeParse({ ...VALID, fleetSize: "1,200" }).data?.fleetSize).toBe(1200);
    expect(affiliateInquirySchema.safeParse({ ...VALID, fleetSize: "1.200" }).data?.fleetSize).toBe(1200);
    expect(affiliateInquirySchema.safeParse({ ...VALID, fleetSize: "1.2345" }).success).toBe(false);
    for (const decimal of ["2,5", "12,00", "1,5"]) {
      expect(affiliateInquirySchema.safeParse({ ...VALID, years: decimal }).success, decimal).toBe(false);
    }
    for (const bad of ["1e2", "0x10", null, true, "12.5"]) {
      expect(affiliateInquirySchema.safeParse({ ...VALID, years: bad }).success, String(bad)).toBe(false);
    }
  });

  it("keeps newlines out of single-line fields and accepts real web addresses", () => {
    expect(affiliateInquirySchema.safeParse({ ...VALID, company: "Isla\r\nBcc: x" }).success).toBe(false);
    for (const ok of ["site.com", "www.site.com/about", "https://site.com:8080?a=1", "http://xn--caf-dma.com"]) {
      expect(affiliateInquirySchema.safeParse({ ...VALID, website: ok }).success, ok).toBe(true);
    }
    for (const bad of ["not a site", "localhost", "ftp://site.com"]) {
      expect(affiliateInquirySchema.safeParse({ ...VALID, website: bad }).success, bad).toBe(false);
    }
  });

  it("rejects oversized text", () => {
    expect(affiliateInquirySchema.safeParse({ ...VALID, info: "x".repeat(2001) }).success).toBe(false);
  });
});
