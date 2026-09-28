"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { affiliateFieldsFromPaths, affiliateInquirySchema, type AffiliateField } from "@/lib/affiliate/schema";
import { createT, type Messages } from "@/lib/i18n/format";
import { Icon } from "./icons";

type TextField = Exclude<AffiliateField, "consent">;

const EMPTY: Record<TextField, string> = {
  name: "", company: "", email: "", phone: "", website: "", fleetSize: "", years: "",
  address: "", state: "", country: "", airportLocations: "", localLocations: "", info: "",
};

/** Fields that may be left empty. */
const OPTIONAL: TextField[] = ["website", "info"];

/**
 * Advantage's affiliate inquiry. Posts to /api/affiliates, which hands it to Advantage's team and
 * keeps nothing. If it can't be sent, the renter is pointed to advantage.com's own form.
 */
export function AffiliateForm({ messages, privacyHref, fallbackHref }: { messages: Messages; privacyHref: string; fallbackHref: string }) {
  const t = createT(messages);
  const [values, setValues] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState<AffiliateField[]>([]);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "limit" | "failed">("idle");
  const [sentTo, setSentTo] = useState({ name: "", email: "" });
  const summary = useRef<HTMLDivElement>(null);
  // After a failed send, take the reader to the message (it appears above the form).
  useEffect(() => {
    if (state === "failed" || state === "limit") summary.current?.focus();
  }, [state]);

  const set = (f: TextField) => (e: { target: { value: string } }) => {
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
      const res = await fetch("/api/affiliates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
      if (res.status === 201) {
        setSentTo({ name: parsed.data.name, email: parsed.data.email });
        setState("sent");
        return;
      }
      if (res.status === 400) {
        const body = (await res.json().catch(() => ({}))) as { fields?: AffiliateField[] };
        setInvalid(body.fields ?? []);
        setState("idle");
        return;
      }
      setState(res.status === 429 ? "limit" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <div className="aff-done" role="status">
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
          <textarea {...common} rows={4} maxLength={2000} />
        ) : (
          <input {...common} type={type} inputMode={extra?.inputMode} maxLength={f === "website" || f === "address" ? 200 : 120} />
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
                <a href={fallbackHref} target="_blank" rel="noopener noreferrer">
                  advantage.com
                </a>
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
        {field("address", "text", "street-address", { full: true })}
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
