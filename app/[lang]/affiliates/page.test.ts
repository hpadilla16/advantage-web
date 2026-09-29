import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
const form = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/affiliate/delivery", async (orig) => ({
  ...(await orig<typeof import("@/lib/affiliate/delivery")>()),
  affiliateFormEnabled: () => form.on,
}));

import Affiliates from "./page";

const render = async (lang = "en") =>
  renderToStaticMarkup((await Affiliates({ params: Promise.resolve({ lang }) } as unknown as Parameters<typeof Affiliates>[0])) as React.ReactElement);

describe("/[lang]/affiliates", () => {
  afterEach(() => {
    form.on = false;
  });

  it("until the form is on, sends people to advantage.com's inquiry form", async () => {
    const html = await render();
    expect(html).toContain('href="https://advantage.com/become-an-affiliate/"');
    expect(html).not.toContain('id="af-name"');
  });

  it("shows our form once it's switched on and delivery is set up", async () => {
    form.on = true;
    const html = await render();
    expect(html).toContain('id="af-name"');
    expect(html).toContain('id="af-consent"');
  });

  it("keeps it plain: no big-number stats row (declutter pass, 2026-09-29)", async () => {
    expect(await render()).not.toContain("<dl");
  });

  it("speaks Spanish", async () => {
    expect(await render("es")).toMatch(/Hazte afiliado de Advantage/);
  });
});
