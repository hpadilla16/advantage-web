import { describe, expect, it } from "vitest";
import { OFF_SITE_WITH_BOOKINGS } from "@/lib/locations/active";
import { manageChoices } from "./manage-choices";

describe("manageChoices: the locations Manage booking asks for", () => {
  it("offers nothing when the live list couldn't load, not only the closed offices", () => {
    expect(manageChoices([], "en")).toEqual([]);
  });

  it("adds the offices with bookings left to look up, sorted by the Advantage name", () => {
    const list = manageChoices(
      [
        { id: "MCO", name: "Advantage Orlando", code: "MCO" },
        { id: "CUN", name: "Advantage Cancún", code: "CUN" },
      ],
      "es",
    );
    const ids = list.map((l) => l.id);
    for (const id of OFF_SITE_WITH_BOOKINGS) expect(ids, id).toContain(id);
    const names = list.map((l) => l.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "es")));
    expect(names[0]).toBe("Advantage Cancún");
  });

  it("doesn't list an office twice when it's live again", () => {
    const list = manageChoices([{ id: "SMB", name: "Advantage Seven Mile Beach" }], "en");
    expect(list.filter((l) => l.id === "SMB")).toHaveLength(1);
  });
});
