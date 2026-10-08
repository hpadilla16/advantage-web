import { describe, expect, it } from "vitest";
import { cancellationEmail, confirmationEmail, type ConfirmationData } from "./templates";

const base: ConfirmationData = {
  lang: "en",
  confirmation: "WMC0000001",
  firstName: "Ana",
  location: { name: "Advantage Orlando (MCO)", address: "5601 Butler National Drive, Orlando, FL 32812", phone: "1-800-777-5500", pickup: "shuttle" },
  pickup: { date: "2026-10-11", time: "10:00" },
  dropoff: { date: "2026-10-14", time: "10:00" },
  car: { name: "Nissan Versa", className: "Economy", classCode: "ECAR", seats: 5, automatic: true, photoUrl: "https://site.test/fleet/classes/ecar.jpg" },
  total: { amount: 5743, currency: "USD" },
  links: { manage: "https://site.test/en/manage", terms: "https://site.test/en/locations/mco/policies", site: "https://site.test", privacy: "https://advantage.com/privacy-policy/" },
  logoUrl: "https://site.test/brand/email-logo.png",
};

describe("booking confirmation email", () => {
  it("has the approved content: number, trip, estimate, deposit with a terms link (no amount), next steps", () => {
    const m = confirmationEmail(base);
    expect(m.subject).toBe("Your Advantage booking is confirmed – WMC0000001");
    for (const s of ["WMC0000001", "You’re all set, Ana.", "Economy · ECAR · 5 seats · Automatic", "Sun, Oct 11", "10:00 AM", "5601 Butler National Drive", "Nissan Versa or similar", "$57.43", "Pay at pickup", "Deposit at pickup", "See terms and conditions", "Next steps", "Manage booking"]) {
      expect(m.html, s).toContain(s);
    }
    expect(m.html).toContain('href="https://site.test/en/locations/mco/policies"');
    // Advantage (2026-10-07): no deposit amount, no "1 year", no counter-options line, no "news" footer line.
    expect(m.html).not.toMatch(/\$500|1 year|toll passes|subscribe/);
    expect(m.text).toContain("WMC0000001");
    expect(m.text).toContain("https://site.test/en/manage");
  });

  it("is in Spanish for a Spanish booking", () => {
    const m = confirmationEmail({ ...base, lang: "es" });
    expect(m.subject).toBe("Tu reserva de Advantage está confirmada – WMC0000001");
    expect(m.html).toContain("¡Todo listo, Ana!");
    expect(m.html).toContain("Pagas al recoger");
    expect(m.html).toContain('lang="es"');
    // Advantage's Spanish review (Miriam, 2026-10-08)
    for (const s of [
      "Tu auto está reservado. No se te ha cobrado nada; pagarás al recogerlo.",
      "Depósito al momento de recoger el vehículo",
      "Se realizará una retención en la tarjeta del conductor, que se liberará al devolver el vehículo.",
      "Verifica que tu licencia de conducir esté vigente y lleve una tarjeta de crédito o débito a nombre del conductor.",
    ]) {
      expect(m.html, s).toContain(s);
      expect(m.text, s).toContain(s);
    }
  });

  it("escapes what comes from the customer or TSD", () => {
    const m = confirmationEmail({ ...base, firstName: '<img src=x onerror="alert(1)">', car: { name: "A&B <Car>" } });
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(m.html).toContain("A&amp;B &lt;Car&gt;");
  });

  it("uses the location's own directions when it has them, else a generic line with the phone", () => {
    expect(confirmationEmail(base).html).toContain("Take the shuttle from the terminal to our office. Need help finding us? Call 1-800-777-5500.");
    expect(confirmationEmail({ ...base, location: { ...base.location, directions: "Go to door 5." } }).html).toContain("Go to door 5.");
  });

  it("leaves out the estimate when TSD gave none, but keeps the deposit and its terms link", () => {
    const m = confirmationEmail({ ...base, total: undefined });
    expect(m.html).not.toContain("Estimated total");
    expect(m.html).toContain("Deposit at pickup");
    expect(m.html).toContain("See terms and conditions");
  });

  it("holds in Outlook and reads well as text", () => {
    const m = confirmationEmail(base);
    expect(m.html).toContain("<!--[if mso]>");
    expect(m.html).toContain("mso-padding-alt:12px 22px");
    expect(m.html).toMatch(/<h1[^>]*>You’re all set, Ana\.<\/h1>/);
    expect(m.text).toContain("4. Plans changed? Change or cancel online");
    expect(m.text).toContain("Manage booking: https://site.test/en/manage");
    expect(m.text).not.toContain("?:");
  });
});

describe("cancellation email", () => {
  const c = { lang: "en" as const, confirmation: "WMC0000001", locationName: "Advantage Orlando", phone: "1-800-777-5500", links: { book: "https://site.test/en", site: "https://site.test", privacy: "https://advantage.com/privacy-policy/" }, logoUrl: "https://site.test/brand/email-logo.png" };

  it("has Advantage's text, the number and location, Book again and Questions, and no trip details", () => {
    const m = cancellationEmail(c);
    expect(m.subject).toBe("Your Advantage reservation WMC0000001 is cancelled");
    for (const s of ["Your reservation is cancelled.", "We’re sorry your plans changed", "Thank you for choosing Advantage.", "WMC0000001", "Advantage Orlando – <b", "Cancelled", "Book again", "Questions? Call us at"]) {
      expect(m.html, s).toContain(s);
    }
    expect(m.html).not.toMatch(/line-through|What happens now|Pick-up/);
  });

  it("is in Spanish for a Spanish page", () => {
    const m = cancellationEmail({ ...c, lang: "es" });
    expect(m.subject).toBe("Tu reserva de Advantage WMC0000001 está cancelada");
    expect(m.html).toContain("Tu reserva está cancelada.");
    const sub = "Tu reserva con Advantage ha sido cancelada. Lamentamos que tus planes hayan cambiado y que en esta ocasión no podamos atenderte.";
    expect(m.html).toContain(sub);
    expect(m.text).toContain(sub);
  });
});
