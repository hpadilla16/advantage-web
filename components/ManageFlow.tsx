"use client";

import { useRef, useState, type FormEvent } from "react";
import type { CancelResponse, LookupResponse, ReservationView } from "@/lib/booking/manage-schema";
import { createT, formatDate, formatMoney, formatTime, type Locale, type Messages } from "@/lib/i18n/format";
import { shortLabel } from "@/lib/locations/identity";
import { Icon } from "./icons";

export interface ManageProps {
  lang: Locale;
  /** MANAGE_MESSAGES, sliced on the server. */
  messages: Messages;
  /**
   * Asked with the confirmation number from the start (Advantage, 2026-10-03). Empty when the
   * location list couldn't be loaded: then only a known confirmation prefix can find a booking.
   */
  locations: { id: string; name: string; code?: string }[];
  /** Mock builds: offer the demo booking. */
  sample: boolean;
}

type Found = { reservation: ReservationView; confirmation: string; lastName: string; location?: string };

const PHONE = "tel:18007775500";

/** The API's error codes, in the customer's terms. */
function errorKey(status: number): string {
  if (status === 429) return "man.err.limit";
  if (status === 403) return "man.err.bot";
  return "man.err.failed";
}

export function ManageFlow(p: ManageProps) {
  const t = createT(p.messages);
  const [confirmation, setConfirmation] = useState("");
  const [lastName, setLastName] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState<CancelResponse["status"] | null>(null);
  const inFlight = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const messageBox = useRef<HTMLDivElement>(null);
  const keepBtn = useRef<HTMLButtonElement>(null);
  const cancelBtn = useRef<HTMLButtonElement>(null);
  const outcomeText = useRef<HTMLParagraphElement>(null);
  const [missing, setMissing] = useState<{ ref: boolean; last: boolean; loc: boolean }>({ ref: false, last: false, loc: false });
  const askLocation = p.locations.length > 0;
  // By the Advantage name, the way customers know it, with the code after it: "Advantage Orlando (MCO)".
  const byName = [...p.locations].sort((a, b) => a.name.localeCompare(b.name, p.lang));
  const clear = (k: keyof typeof missing) => missing[k] && setMissing((m) => ({ ...m, [k]: false }));
  const focusLater = (el: { current: HTMLElement | null }) => requestAnimationFrame(() => el.current?.focus());

  async function post<T>(path: string, body: unknown): Promise<{ status: number; data: T | null }> {
    try {
      const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, data: (await res.json().catch(() => null)) as T | null };
    } catch {
      return { status: 0, data: null };
    }
  }

  /** `focus: false` when focus already sits on the field the message is about. */
  const show = (key: string, focus = true) => {
    setMessage(key);
    if (focus) requestAnimationFrame(() => messageBox.current?.focus());
  };

  async function lookup(ev: FormEvent) {
    ev.preventDefault();
    if (inFlight.current) return;
    setMessage(null);
    const c = confirmation.trim().toUpperCase();
    const l = lastName.trim();
    const bad = { ref: !/^[A-Z0-9-]{4,20}$/.test(c), last: !l, loc: askLocation && !location };
    setMissing(bad);
    if (bad.ref || bad.last || bad.loc) {
      document.getElementById(bad.ref ? "mf-ref" : bad.last ? "mf-last" : "mf-loc")?.focus();
      return show("man.enterBoth", false);
    }
    inFlight.current = true;
    setBusy(true);
    const { status, data } = await post<LookupResponse>("/api/manage/lookup", {
      confirmation: c,
      lastName: l,
      location: location || undefined,
    });
    inFlight.current = false;
    setBusy(false);
    if (status !== 200 || !data) return show(status === 400 ? "man.notFound" : errorKey(status));
    if (data.status === "need-location") {
      // Without a list there's nothing to choose: "not found" comes with the phone number.
      if (!askLocation) return show("man.notFound");
      setMissing({ ref: false, last: false, loc: true });
      document.getElementById("mf-loc")?.focus();
      return show("man.needLocation", false);
    }
    if (data.status === "not-found") return show("man.notFound");
    setFound({ reservation: data.reservation, confirmation: c, lastName: l, location: location || undefined });
    setConfirming(false);
    setOutcome(null);
    requestAnimationFrame(() => resultHeading.current?.focus());
  }

  async function cancel() {
    if (!found || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    const { status, data } = await post<CancelResponse>("/api/manage/cancel", {
      confirmation: found.confirmation,
      lastName: found.lastName,
      location: found.location,
    });
    inFlight.current = false;
    setBusy(false);
    setConfirming(false);
    // A failed cancel may still have gone through: looking it up again shows the real status.
    if (status !== 200 || !data) return show(status === 429 || status === 403 ? errorKey(status) : "man.err.cancelFailed");
    setOutcome(data.status);
    focusLater(outcomeText);
    if (data.status === "cancelled" || data.status === "already-cancelled") {
      setFound({ ...found, reservation: { ...found.reservation, status: "cancelled" } });
    }
  }

  const reset = () => {
    setFound(null);
    setOutcome(null);
    setMessage(null);
    setConfirming(false);
  };

  // A return location from the list this page already has; otherwise the table's short label.
  const returnLabel = (id: string) => {
    const x = p.locations.find((l) => l.id === id);
    return x ? (x.code ?? x.name) : shortLabel(id, p.lang);
  };
  const when = (v?: { date: string; time: string }) => (v ? `${formatDate(v.date, p.lang)} ${formatTime(v.time, p.lang)}` : "—");
  const r = found?.reservation;
  const statusBadge =
    r?.status === "active"
      ? { cls: "ok", key: "man.status" }
      : r?.status === "cancelled"
        ? { cls: "warn", key: "man.statusCancelled" }
        : { cls: "", key: "man.statusOther" };
  const outcomeKey: Partial<Record<CancelResponse["status"], string>> = {
    cancelled: "man.cancelled",
    "already-cancelled": "man.alreadyCancelled",
    "in-progress": "man.inProgress",
    "contact-location": "man.contactLocation",
    "third-party": "man.otaD",
    "not-found": "man.notFound",
    "need-location": "man.needLocation",
  };

  const messageBanner = message ? (
    <div ref={messageBox} id="mf-msg" tabIndex={-1} className="banner" role="alert" style={{ marginTop: 12 }}>
      <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
      <span>
        {t(message)}
        {message !== "man.needLocation" && message !== "man.enterBoth" ? (
          <>
            <br />
            <a className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} href={PHONE}>
              <Icon.phone style={{ width: 16, height: 16 }} /> {t("man.callUs")}
            </a>
          </>
        ) : null}
      </span>
    </div>
  ) : null;

  const otaPanel = (
    <div className="panel">
      <h3>{t("man.ota")}</h3>
      <p className="muted" style={{ fontSize: 14 }}>
        {t("man.otaD")}
      </p>
    </div>
  );

  if (!found || !r) {
    return (
      <div className="two">
        <div className="panel">
          <form className="man-form" onSubmit={lookup} noValidate>
            <div className="form">
              <div className="ff">
                <label htmlFor="mf-ref">{t("man.ref")}</label>
                <input
                  id="mf-ref"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={20}
                  required
                  aria-invalid={missing.ref || undefined}
                  aria-describedby={missing.ref && message ? "mf-msg" : undefined}
                  value={confirmation}
                  onChange={(e) => {
                    setConfirmation(e.target.value);
                    clear("ref");
                  }}
                />
              </div>
              <div className="ff">
                <label htmlFor="mf-last">{t("man.last")}</label>
                <input
                  id="mf-last"
                  autoComplete="family-name"
                  maxLength={40}
                  required
                  aria-invalid={missing.last || undefined}
                  aria-describedby={missing.last && message ? "mf-msg" : undefined}
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    clear("last");
                  }}
                />
              </div>
              {askLocation ? (
                <div className="ff full">
                  <label htmlFor="mf-loc">{t("man.location")}</label>
                  <select
                    id="mf-loc"
                    required
                    aria-invalid={missing.loc || undefined}
                    aria-describedby={missing.loc && message ? "mf-msg" : undefined}
                    value={location}
                    onChange={(e) => {
                      setLocation(e.target.value);
                      clear("loc");
                    }}
                  >
                    <option value="">{t("man.chooseLocation")}</option>
                    {byName.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code ? `${l.name} (${l.code})` : l.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
            {messageBanner}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
              <button className="btn btn-primary" type="submit" disabled={busy} aria-busy={busy || undefined}>
                {busy ? t("man.finding") : t("man.find")}
              </button>
              {p.sample ? (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() => {
                    setConfirmation("WMC0000001");
                    setLastName("Rivera");
                    setLocation(byName[0]?.id ?? "");
                  }}
                >
                  {t("man.demo")}
                </button>
              ) : null}
            </div>
          </form>
        </div>
        {otaPanel}
      </div>
    );
  }

  // Any answer from a cancel attempt ends the offer: a refusal says why, a success is final.
  const canCancel = r.cancellable && !outcome;
  // One column (Advantage, 2026-10-01): no location contact box or "call to change" line. The lookup
  // page already says where third-party bookings are changed.
  return (
    <div className="man-result">
      <div>
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <h2 ref={resultHeading} tabIndex={-1}>
              {r.confirmation}
            </h2>
            <span className={`badge ${statusBadge.cls}`}>{t(statusBadge.key)}</span>
          </div>
          <dl className="kv" style={{ marginTop: 12 }}>
            <dt>{t("sum.pickupAt")}</dt>
            <dd>
              {r.locationId ? `${shortLabel(r.locationId, p.lang, r.operator.city)} · ` : ""}
              {when(r.pickup)}
            </dd>
            <dt>{t("sum.returnAt")}</dt>
            <dd>
              {r.returnLocationId && r.returnLocationId !== r.locationId ? `${returnLabel(r.returnLocationId)} · ` : ""}
              {when(r.dropoff)}
            </dd>
            {r.car || r.classCode ? (
              <>
                <dt>{t("man.vehicle")}</dt>
                <dd>{[r.car, r.classCode].filter(Boolean).join(" · ")}</dd>
              </>
            ) : null}
            {r.driver ? (
              <>
                <dt>{t("man.driver")}</dt>
                <dd>{r.driver}</dd>
              </>
            ) : null}
            {r.flight ? (
              <>
                <dt>{t("man.flight")}</dt>
                <dd>{r.flight}</dd>
              </>
            ) : null}
            {r.total !== undefined ? (
              <>
                <dt>{t("fee.total")}</dt>
                <dd className="tnum">{formatMoney(r.total, r.currency ?? "USD", p.lang)}</dd>
              </>
            ) : null}
          </dl>

          {outcome && outcomeKey[outcome] ? (
            <p ref={outcomeText} tabIndex={-1} role="status" style={{ marginTop: 14, fontWeight: 600, color: outcome === "cancelled" ? "var(--ok)" : undefined }}>
              {t(outcomeKey[outcome]!)}
            </p>
          ) : null}
          {messageBanner}

          {canCancel ? (
            confirming ? (
              <div className="proof" style={{ marginTop: 14 }}>
                <b>{t("man.cancelQ")}</b>
                <p style={{ marginTop: 6 }}>{t("man.refundLater")}</p>
                <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                  <button className="btn btn-dark btn-sm" type="button" onClick={cancel} disabled={busy} aria-busy={busy || undefined}>
                    {busy ? t("man.cancelling") : t("man.confirmCancel")}
                  </button>
                  <button
                    ref={keepBtn}
                    className="btn btn-ghost btn-sm"
                    type="button"
                    onClick={() => {
                      setConfirming(false);
                      focusLater(cancelBtn);
                    }}
                    disabled={busy}
                  >
                    {t("man.keep")}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                <button
                  ref={cancelBtn}
                  className="btn btn-ghost btn-sm"
                  type="button"
                  style={{ color: "var(--bad)" }}
                  onClick={() => {
                    setConfirming(true);
                    // The safe choice gets focus.
                    focusLater(keepBtn);
                  }}
                >
                  {t("man.cancel")}
                </button>
              </div>
            )
          ) : null}
          {r.thirdParty && r.status === "active" ? (
            <p className="muted" style={{ fontSize: 13.5, marginTop: 12 }}>
              {t("man.otaD")}
            </p>
          ) : null}
          {r.status === "active" && !r.thirdParty && !r.cancellable && !outcome ? (
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              {t("man.contactLocation")}
            </p>
          ) : null}
        </div>
        <button type="button" className="btn-link" onClick={reset}>
          {t("man.again")}
        </button>
      </div>
    </div>
  );
}
