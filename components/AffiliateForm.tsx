"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AFFILIATE_MAX, affiliateFieldsFromPaths, affiliateInquirySchema, type AffiliateField } from "@/lib/affiliate/schema";
import { createT, type Messages } from "@/lib/i18n/format";
import { Icon } from "./icons";

type TextField = Exclude<AffiliateField, "consent">;

const EMPTY: Record<TextField, string> = {
  name: "", company: "", email: "", phone: "", website: "", fleetSize: "", years: "",
  address: "", state: "", country: "", airportLocations: "", localLocations: "", info: "",
};

/** A v4 UUID, also where crypto.randomUUID is missing (Safari before 15.4). */
function newKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Fields that may be left empty. */
const OPTIONAL: TextField[] = ["website", "info"];

/**
 * Advantage's affiliate inquiry. Posts to /api/affiliates, which hands it to Advantage's team and
 * keeps nothing. If it can't be sent, the person is pointed to the affiliate team's email.
 */
export function AffiliateForm({ lang, messages, privacyHref, fallbackHref }: { lang: string; messages: Messages; privacyHref: string; fallbackHref: string }) {
  const t = createT(messages);
  const [values, setValues] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState<AffiliateField[]>([]);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "limit" | "failed">("idle");
  const [sentTo, setSentTo] = useState({ name: "", email: "" });
  // One per content: resending the same inquiry can't reach Advantage twice, and an edited one
  // gets a new key (a provider refuses a reused key with different content).
  const keyRef = useRef<string | null>(null);
  // Bumped on every finished attempt, so focus moves even when the outcome repeats.
  const [attempt, setAttempt] = useState(0);
  const summary = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!attempt) return;
    if (state === "sent") done.current?.focus();
    else if (state === "failed" || state === "limit") summary.current?.focus();
  }, [attempt, state]);

  const set = (f: TextField) => (e: { target: { value: string } }) => {
    keyRef.current = null;
    setValues((v) => ({ ...v, [f]: e.target.value }));
    if (invalid.includes(f)) setInvalid((xs) => xs.filter((x) => x !== f));
  };

  const payload = () => ({
    ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, OPTIONAL.includes(k as TextField) && !v.trim() ? undefined : v])),
    consent,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = affiliateInquirySchema.safeParse(payload());
    if (!parsed.success) {
      const bad = affiliateFieldsFromPaths(parsed.error.issues.map((i) => i.path as (string | number)[]));
      setInvalid(bad);
      document.getElementById(`af-${bad[0]}`)?.focus();
      return;
    }
    setState("sending");
    try {
      const res = await fetch("/api/affiliates", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": (keyRef.current ??= newKey()), "x-lang": lang },
        body: JSON.stringify(parsed.data),
      });
      if (res.status === 201) {
        setSentTo({ name: parsed.data.name, email: parsed.data.email });
        setState("sent");
      } else if (res.status === 400) {
        const body = (await res.json().catch(() => ({}))) as { fields?: AffiliateField[] };
        const fields = body.fields ?? [];
        setInvalid(fields);
        setState(fields.length ? "idle" : "failed");
        if (fields.length) document.getElementById(`af-${fields[0]}`)?.focus();
      } else {
        setState(res.status === 429 ? "limit" : "failed");
      }
    } catch {
      setState("failed");
    }
    setAttempt((n) => n + 1);
  }

  if (state === "sent") {
    return (
      <div className="aff-done" role="status" tabIndex={-1} ref={done}>
        <Icon.check style={{ width: 22, height: 22, flex: "none" }} />
        <div>
          <b>{t("aff.doneT", { name: sentTo.name })}</b>
          <p className="muted">{t("aff.doneD", { email: sentTo.email })}</p>
        </div>
      </div>
    );
  }

  const field = (f: TextField, type: string, autoComplete: string, extra?: { full?: boolean; inputMode?: "numeric"; area?: boolean }) => {
    const bad = invalid.includes(f);
    const common = {
      id: `af-${f}`,
      value: values[f],
      onChange: set(f),
      required: !OPTIONAL.includes(f),
      autoComplete,
      "aria-invalid": bad || undefined,
      "aria-describedby": bad ? `af-${f}-err` : undefined,
    };
    return (
      <div className={`ff${extra?.full ? " full" : ""}`} key={f}>
        <label htmlFor={`af-${f}`}>
          {t(`aff.f.${f}`)}
          {OPTIONAL.includes(f) ? <span className="muted" style={{ fontWeight: 500 }}>{` (${t("aff.optional")})`}</span> : null}
        </label>
        {extra?.area ? (
          <textarea {...common} rows={4} maxLength={AFFILIATE_MAX.info} />
        ) : (
          <input {...common} type={type} inputMode={extra?.inputMode} maxLength={f in AFFILIATE_MAX ? AFFILIATE_MAX[f as keyof typeof AFFILIATE_MAX] : 12} />
        )}
        {bad ? (
          <div className="field-err" id={`af-${f}-err`}>
            {t(`aff.e.${f}`)}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <form className="aff-form" onSubmit={submit} noValidate>
      {state === "failed" || state === "limit" ? (
        <div ref={summary} tabIndex={-1} className="banner" role="alert">
          <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
          <span>
            {state === "limit" ? (
              t("aff.err.limit")
            ) : (
              <>
                {t("aff.err.send")}{" "}
                {/* The address itself, so it can be copied where no mail app opens */}
                <a href={fallbackHref}>{fallbackHref.replace(/^mailto:([^?]+).*$/, "$1")}</a>
              </>
            )}
          </span>
        </div>
      ) : null}
      <div className="form">
        {field("name", "text", "name")}
        {field("company", "text", "organization")}
        {field("email", "email", "email")}
        {field("phone", "tel", "tel")}
        {field("website", "url", "url")}
        {field("fleetSize", "text", "off", { inputMode: "numeric" })}
        {field("years", "text", "off", { inputMode: "numeric" })}
        {field("country", "text", "country-name")}
        {field("address", "text", "address-line1", { full: true })}
        {field("state", "text", "address-level1")}
        {field("airportLocations", "text", "off", { inputMode: "numeric" })}
        {field("localLocations", "text", "off", { inputMode: "numeric" })}
        {field("info", "text", "off", { full: true, area: true })}
      </div>
      <label className="check opt" style={{ marginTop: 14 }}>
        <input
          id="af-consent"
          type="checkbox"
          checked={consent}
          aria-invalid={invalid.includes("consent") || undefined}
          aria-describedby={invalid.includes("consent") ? "af-consent-err" : undefined}
          onChange={(e) => {
            keyRef.current = null;
            setConsent(e.target.checked);
            if (e.target.checked) setInvalid((xs) => xs.filter((x) => x !== "consent"));
          }}
        />
        <span>
          {t("aff.consentPre")}{" "}
          <a href={privacyHref} target="_blank" rel="noopener noreferrer">
            {t("aff.consentLink")}
            <span className="sr"> {t("misc.newTab")}</span>
          </a>
          .
        </span>
      </label>
      {invalid.includes("consent") ? (
        <div className="field-err" id="af-consent-err">
          {t("aff.e.consent")}
        </div>
      ) : null}
      {invalid.length ? (
        <p className="field-err" role="alert">
          {t("aff.err.fix")}
        </p>
      ) : null}
      <button type="submit" className="btn btn-primary aff-send" disabled={state === "sending"}>
        {state === "sending" ? t("aff.sending") : t("aff.send")}
      </button>
      <p className="muted aff-note">{t("aff.note")}</p>
    </form>
  );
}
