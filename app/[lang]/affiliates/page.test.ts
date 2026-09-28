import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Location } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
const loc = (id: string, country: string) => ({ id, name: id, address: { country } }) as unknown as Location;
vi.mock("@/lib/search/locations", () => ({ activeLocations: async () => [loc("MCO", "US"), loc("MIA", "US"), loc("CUN", "MX")] }));

import Affiliates from "./page";

const render = async (lang = "en") =>
  renderToStaticMarkup((await Affiliates({ params: Promise.resolve({ lang }) } as unknown as Parameters<typeof Affiliates>[0])) as React.ReactElement);

describe("/[lang]/affiliates", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("until the form is on, sends people to advantage.com's inquiry form", async () => {
    const html = await render();
    expect(html).toContain('href="https://advantage.com/become-an-affiliate/"');
    expect(html).not.toContain('id="af-name"');
  });

  it("shows our form once it's switched on", async () => {
    vi.stubEnv("AFFILIATE_FORM", "on");
    const html = await render();
    expect(html).toContain('id="af-name"');
    expect(html).toContain('id="af-consent"');
  });

  it("counts locations and countries live", async () => {
    const html = await render();
    expect(html).toMatch(/<dd>3<\/dd>/);
    expect(html).toMatch(/<dd>2<\/dd>/);
  });

  it("speaks Spanish", async () => {
    expect(await render("es")).toMatch(/Crece con Advantage/);
  });
});
