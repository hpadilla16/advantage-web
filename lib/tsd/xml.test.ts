import { describe, expect, it } from "vitest";
import { TsdProtocolError } from "./errors";
import { bool, cents, escapeXml, parseResponse, toXml } from "./xml";

describe("toXml", () => {
  it("escapes values so user input cannot add elements", () => {
    const xml = toXml({ RenterLast: "Smith</RenterLast><Prepaid>Y</Prepaid><RenterLast>" });
    expect(xml).toBe("<RenterLast>Smith&lt;/RenterLast&gt;&lt;Prepaid&gt;Y&lt;/Prepaid&gt;&lt;RenterLast&gt;</RenterLast>");
    const parsed = parseResponse(`<TRNXML><Message><MessageID>X</MessageID></Message><Payload>${xml}</Payload></TRNXML>`);
    expect(Object.keys(parsed.payload)).toEqual(["RenterLast"]);
    expect(parsed.payload.RenterLast).toBe("Smith</RenterLast><Prepaid>Y</Prepaid><RenterLast>");
  });

  it("strips characters XML 1.0 cannot carry", () => {
    expect(escapeXml("a\u0000b\u0008c\td")).toBe("abc\td");
  });

  it("omits empty values and repeats arrays", () => {
    expect(toXml({ A: "", B: undefined, C: null, ExtraCode: ["CDW", "", "SLI"], D: 0 })).toBe(
      "<ExtraCode>CDW</ExtraCode><ExtraCode>SLI</ExtraCode><D>0</D>",
    );
  });

  it("rejects invalid tag names", () => {
    expect(() => toXml({ "bad tag": "x" })).toThrow(/Invalid XML tag/);
  });
});

describe("parseResponse", () => {
  it("reads responses wrapped in <PRE> and normalizes PayLoad casing", () => {
    const r = parseResponse(
      "<PRE><TRNXML Version=\"1.0.0\"><Message><MessageID>RSPREZ</MessageID></Message><PayLoad><ConfirmNum>WFL0000916</ConfirmNum></PayLoad></TRNXML></PRE>",
    );
    expect(r.messageId).toBe("RSPREZ");
    expect(r.payload.ConfirmNum).toBe("WFL0000916");
  });

  it("keeps codes as strings (no numeric coercion)", () => {
    const r = parseResponse(
      "<TRNXML><Message><MessageID>RSPLOC</MessageID></Message><Payload><RentalLocation><RentalLocationID>001</RentalLocationID></RentalLocation></Payload></TRNXML>",
    );
    expect((r.payload.RentalLocation as Record<string, unknown>[])[0].RentalLocationID).toBe("001");
  });

  it("returns repeating elements as arrays even when there is one", () => {
    const r = parseResponse(
      "<TRNXML><Message><MessageID>RSPRAT</MessageID></Message><Payload><RateProduct><RateID>1</RateID></RateProduct></Payload></TRNXML>",
    );
    expect(Array.isArray(r.payload.RateProduct)).toBe(true);
  });

  it("fails clearly on garbage", () => {
    expect(() => parseResponse("<html>502 Bad Gateway</html>")).toThrow(TsdProtocolError);
    expect(() => parseResponse("<TRNXML><Message></Message></TRNXML>")).toThrow(/MessageID/);
  });
});

describe("value readers", () => {
  it("parses money to exact cents", () => {
    expect(cents("263.58")).toBe(26358);
    expect(cents("5.8900")).toBe(589);
    expect(cents("-5.50")).toBe(-550);
    expect(cents("0.125")).toBe(13);
    expect(cents("179")).toBe(17900);
    expect(cents("abc")).toBeUndefined();
    expect(cents("")).toBeUndefined();
  });

  it("reads TSD's many boolean spellings", () => {
    for (const t of ["True", "TRUE", "YES", "Y", "1"]) expect(bool(t)).toBe(true);
    for (const f of ["False", "NO", "N", "0"]) expect(bool(f)).toBe(false);
    expect(bool("maybe")).toBeUndefined();
  });
});
