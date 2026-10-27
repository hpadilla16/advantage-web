import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { resetRateLimits } from "@/lib/api/rate-limit";
import { POST as book } from "../bookings/route";
import { POST as cancel } from "./cancel/route";

vi.mock("@/lib/api/bot", () => ({ botCheck: async () => "human" }));

const req = (url: string, body: unknown) =>
  new NextRequest(url, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": "198.51.100.40" }, body: JSON.stringify(body) });

// A month out: a fixed date went into the past and the cancel turned into "contact the location".
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const search = { location: "MCO", pickupDate: inDays(30), pickupTime: "10:00", dropoffDate: inDays(33), dropoffTime: "10:00" };
let n = 0;

let fetchSpy: MockInstance<typeof fetch>;
let resendStatus = 200;
const resendCalls = () =>
  fetchSpy.mock.calls
    .filter(([url]) => String(url).startsWith("https://api.resend.com/"))
    .map((call) => JSON.parse(String((call[1] as RequestInit).body)) as { to: string[]; subject: string });

// The booking emails, end to end through the API routes, on the mock TSD.
describe("booking emails through the API", () => {
  beforeEach(() => {
    resetRateLimits();
    resendStatus = 200;
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("EMAIL_FROM", "Advantage Rent A Car <reservations@mail.example.com>");
    vi.stubEnv("EMAIL_IN_MOCK", "on");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const real = globalThis.fetch;
    fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      if (String(url).startsWith("https://api.resend.com/")) return new Response(JSON.stringify({ id: "em_1" }), { status: resendStatus });
      return real(url, init);
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("a booking still answers 201 when the email service fails, and the email went to the renter", async () => {
    resendStatus = 500;
    const email = `ana${++n}@example.com`;
    const res = await book(
      req("http://localhost/api/bookings", {
        search,
        rateId: "100001",
        classCode: "CCAR",
        renter: { firstName: "Ana", lastName: "Rivera", email, phone: "407-555-0100" },
        termsAccepted: true,
        lang: "en",
      }),
    );
    expect(res.status).toBe(201);
    await vi.waitFor(() => expect(resendCalls().length).toBe(2)); // one retry on a 5xx
    expect(resendCalls()[0].to).toEqual([email]);
  });

  it("a cancel answers only its status, and the notice goes to the address on the booking", async () => {
    const email = `ana${++n}@example.com`;
    const booked = await book(
      req("http://localhost/api/bookings", {
        search,
        rateId: "100001",
        classCode: "CCAR",
        renter: { firstName: "Ana", lastName: "Rivera", email, phone: "407-555-0100" },
        termsAccepted: true,
      }),
    );
    const { confirmation } = (await booked.json()) as { confirmation: string };
    await vi.waitFor(() => expect(resendCalls().length).toBe(1)); // the confirmation
    const res = await cancel(req("http://localhost/api/manage/cancel", { confirmation, lastName: "Rivera", location: "MCO", lang: "es" }));
    expect(await res.json()).toEqual({ status: "cancelled" });
    await vi.waitFor(() => expect(resendCalls().length).toBe(2));
    const notice = resendCalls()[1];
    expect(notice.to).toEqual([email]);
    expect(notice.subject).toBe(`Tu reserva de Advantage ${confirmation} está cancelada`);
  });
});
