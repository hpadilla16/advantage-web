import { describe, expect, it, vi } from "vitest";
import { TsdClient } from "./client";
import { createDirectory } from "./directory";
import { TsdTransportError } from "./errors";
import { httpTransport, type TsdTransport } from "./transport";

const OK = '<TRNXML><Message><MessageID>RSPLOC</MessageID></Message><Payload></Payload></TRNXML>';

describe("httpTransport", () => {
  it("POSTs XML and returns the body", async () => {
    const fetchImpl = vi.fn(async () => new Response(OK, { status: 200 }));
    const t = httpTransport({ endpoint: "https://tsd.example/svc", timeoutMs: 1000, fetchImpl });
    await expect(t.send("<TRNXML/>", { messageId: "REQLOC" })).resolves.toBe(OK);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://tsd.example/svc");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toContain("text/xml");
  });

  it("turns HTTP errors and timeouts into TsdTransportError", async () => {
    const bad = httpTransport({ endpoint: "https://x", timeoutMs: 1000, fetchImpl: async () => new Response("no", { status: 503 }) });
    await expect(bad.send("x", { messageId: "REQRAT" })).rejects.toMatchObject({ name: "TsdTransportError", status: 503 });

    const hang = httpTransport({
      endpoint: "https://x",
      timeoutMs: 1000,
      fetchImpl: (_u, init) =>
        new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" })))),
    });
    await expect(hang.send("x", { messageId: "REQRAT" })).rejects.toThrow(/timed out/);
  });

  it("turns a body that fails mid-read into TsdTransportError", async () => {
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode("<TRNXML>"));
        c.error(Object.assign(new Error("socket hang up"), { name: "TypeError" }));
      },
    });
    const dropped = httpTransport({ endpoint: "https://x", timeoutMs: 1000, fetchImpl: async () => new Response(body, { status: 200 }) });
    await expect(dropped.send("x", { messageId: "ADDREZ" })).rejects.toMatchObject({ name: "TsdTransportError" });
  });
});

describe("retries", () => {
  const master = { customerNumber: "C", passcode: "P" };

  function flaky(failures: number): TsdTransport & { calls: number } {
    return {
      calls: 0,
      async send() {
        this.calls++;
        if (this.calls <= failures) throw new TsdTransportError("network down");
        return '<TRNXML><Message><MessageID>OK</MessageID></Message><Payload><ConfirmNum>W1</ConfirmNum></Payload></TRNXML>';
      },
    };
  }

  it("retries a read once after a network failure", async () => {
    const t = flaky(1);
    const c = new TsdClient({ transport: t, senderId: "S", tradingPartner: "WEB01", directory: createDirectory({ master }) });
    await c.listLocations();
    expect(t.calls).toBe(2);
  });

  it("does not retry a 4xx or an oversized reply", async () => {
    for (const make of [
      () => new Response("bad request", { status: 400 }),
      () => new Response("x".repeat(20), { status: 200 }),
    ]) {
      const fetchImpl = vi.fn(async () => make());
      const t = httpTransport({ endpoint: "https://x", timeoutMs: 1000, fetchImpl, maxBytes: 10 });
      const c = new TsdClient({ transport: t, senderId: "S", tradingPartner: "WEB01", directory: createDirectory({ master }) });
      await expect(c.listLocations()).rejects.toBeInstanceOf(TsdTransportError);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it("doesn't retry an attempt that failed slowly (would double the wait)", async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const slow: TsdTransport = {
        async send() {
          calls++;
          vi.advanceTimersByTime(6000);
          throw new TsdTransportError("timed out");
        },
      };
      const c = new TsdClient({ transport: slow, senderId: "S", tradingPartner: "WEB01", directory: createDirectory({ master }) });
      await expect(c.listLocations()).rejects.toBeInstanceOf(TsdTransportError);
      expect(calls).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never retries a booking (could double-book)", async () => {
    const t = flaky(1);
    const c = new TsdClient({ transport: t, senderId: "S", tradingPartner: "WEB01", directory: createDirectory({ master }) });
    await expect(
      c.createReservation({
        locationId: "MCO",
        pickup: { date: "2026-10-17", time: "10:00" },
        dropoff: { date: "2026-10-20", time: "10:00" },
        rateId: "1",
        classCode: "ECAR",
        renter: { firstName: "A", lastName: "B", email: "a@b.c", phone: "1" },
        termsAccepted: true,
      }),
    ).rejects.toBeInstanceOf(TsdTransportError);
    expect(t.calls).toBe(1);
  });
});
