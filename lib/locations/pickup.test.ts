import { describe, expect, it } from "vitest";
import { pickupKind } from "./pickup";

describe("pickupKind", () => {
  it("a counter in the terminal, a city office, or else a shuttle from the terminal", () => {
    expect(pickupKind({ airport: "in" })).toBe("terminal");
    expect(pickupKind({ airport: "city" })).toBe("city");
    expect(pickupKind({ airport: "none" })).toBe("city");
    for (const a of ["off", "on", "north"] as const) expect(pickupKind({ airport: a })).toBe("shuttle");
  });
});
