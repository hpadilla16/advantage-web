import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { bookingRequestSchema } from "@/lib/booking/schema";
import { getTsd } from "@/lib/tsd";
import { sendBookingConfirmation, sendCancellationNotice } from "./booking-emails";

// The mock TSD's demo booking: WMC0000001 at MCO, renter Rivera.
const request = (lang: "en" | "es" = "en") =>
  bookingRequestSchema.parse({
    search: { location: "MCO", pickupDate: "2026-10-17", pickupTime: "10:00", dropoffDate: "2026-10-20", dropoffTime: "10:00" },
    rateId: "100000",
    classCode: "ECAR",
    renter: { firstName: "Ana", lastName: "Rivera", email: "ana@example.com", phone: "+1 407 555 0100" },
    termsAccepted: true,
    lang,
  });

let fetchSpy: MockInstance<typeof fetch>;
const sent = () =>
  fetchSpy.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)) as { to: string[]; subject: string; html: string });

describe("booking emails", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (String(url).startsWith("https://api.resend.com/")) return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
      throw new Error(`unexpected fetch ${String(url)}`);
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends nothing until Resend is configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    await sendBookingConfirmation(getTsd(), request(), "WMC0000001");
    await sendCancellationNotice(getTsd(), { confirmation: "WMC0000001", email: "ana@example.com", locationId: "MCO", lang: "en" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  describe("configured", () => {
    beforeEach(() => {
      vi.stubEnv("RESEND_API_KEY", "re_test_key");
      vi.stubEnv("EMAIL_FROM", "Advantage Rent A Car <reservations@mail.example.com>");
      vi.stubEnv("EMAIL_IN_MOCK", "on");
    });

    it("stays off on the mock TSD (previews) unless EMAIL_IN_MOCK=on", async () => {
      vi.stubEnv("EMAIL_IN_MOCK", "");
      await sendBookingConfirmation(getTsd(), request(), "WMC0000001");
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("confirms a booking to the customer, from TSD's record of it, in their language", async () => {
      await sendBookingConfirmation(getTsd(), request("es"), "WMC0000001");
      const [m] = sent();
      expect(m.to).toEqual(["ana@example.com"]);
      expect(m.subject).toBe("Tu reserva de Advantage está confirmada – WMC0000001");
      expect(m.html).toContain("Advantage Orlando (MCO)");
      expect(m.html).toContain("/es/manage");
      expect(m.html).toContain("/brand/email-logo.png");
      expect(fetchSpy.mock.calls[0][1]?.headers).toMatchObject({ "Idempotency-Key": "booking-confirmation:WMC0000001" });
    });

    it("tells the customer how to find the location from its own Shuttle policy in TSD", async () => {
      const tsd = getTsd();
      vi.spyOn(tsd, "policies").mockResolvedValue([
        { language: "ENGLISH", type: "SHUTTLE", text: "After baggage claim, go to Ground Transportation.\nCall 833-469-3946 for pick up." },
      ]);
      // MIA has no content sheet (MCO's sample one would come first).
      const atMia = { ...request(), search: { ...request().search, location: "MIA" } };
      await sendBookingConfirmation(tsd, atMia, "WMC0000001");
      expect(sent()[0].html).toContain("After baggage claim, go to Ground Transportation.<br>Call 833-469-3946 for pick up.");
    });

    it("still confirms, from the request, if TSD's record can't be read", async () => {
      const tsd = getTsd();
      vi.spyOn(tsd.client, "getReservation").mockRejectedValue(new Error("down"));
      await sendBookingConfirmation(tsd, request(), "WMC0000001");
      const [m] = sent();
      expect(m.subject).toContain("WMC0000001");
      expect(m.html).toContain("Sat, Oct 17");
    });

    it("never throws, even when sending fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      fetchSpy.mockRejectedValue(new TypeError("fetch failed"));
      await expect(sendBookingConfirmation(getTsd(), request(), "WMC0000001")).resolves.toBeUndefined();
      await expect(sendCancellationNotice(getTsd(), { confirmation: "WMC0000001", email: "ana@example.com", locationId: "MCO", lang: "en" })).resolves.toBeUndefined();
    });

    it("sends the cancellation notice to the booking's address", async () => {
      await sendCancellationNotice(getTsd(), { confirmation: "WMC0000001", email: "ana@example.com", locationId: "MCO", lang: "en" });
      const [m] = sent();
      expect(m.to).toEqual(["ana@example.com"]);
      expect(m.subject).toBe("Your Advantage reservation WMC0000001 is cancelled");
      expect(m.html).toContain("Advantage Orlando – <b");
    });
  });
});
