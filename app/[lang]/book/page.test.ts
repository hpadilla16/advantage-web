import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
const search = vi.hoisted(() => vi.fn());
vi.mock("@/lib/search/results", () => ({ searchResults: search }));

import Book from "./page";

const sp = { location: "MCO", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00", rate: "100000", cls: "ECAR" };
const render = (lang = "en") =>
  Book({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sp) } as unknown as Parameters<typeof Book>[0]);

describe("/[lang]/book", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    search.mockReset();
  });

  it("sends the live site back to results while booking is off, without searching TSD", async () => {
    vi.stubEnv("TSD_MODE", "live");
    vi.stubEnv("BOOKING_ENABLED", "");
    await expect(render()).rejects.toMatchObject({
      url: "/en/results?location=MCO&pickupDate=2026-10-17&pickupTime=10%3A00&dropoffDate=2026-10-20&dropoffTime=10%3A00",
    });
    expect(search).not.toHaveBeenCalled();
  });

  it("sends a broken search to the search form", async () => {
    await expect(
      Book({ params: Promise.resolve({ lang: "es" }), searchParams: Promise.resolve({ location: "MCO" }) } as unknown as Parameters<typeof Book>[0]),
    ).rejects.toMatchObject({ url: "/es#search" });
  });
});
