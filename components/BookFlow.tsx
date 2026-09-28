"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { classInfo } from "@/lib/fleet/acriss";
import type { Region } from "@/lib/geo";
import { createT, formatDate, formatMoney, formatTime, type Locale, type Messages } from "@/lib/i18n/format";
import { fieldsFromPaths, flightSchema, renterSchema, type RenterField } from "@/lib/booking/schema";
import type { SearchQuery } from "@/lib/search/query";
import type { DriverRules, OfferView } from "@/lib/search/results";
import { sentenceCase } from "@/lib/text";
import { EstimateBreakdown } from "./EstimateBreakdown";
import { CarFrame, Icon } from "./icons";

export interface BookExtra {
  code: string;
  description: string;
  amount: number;
  calc: "daily" | "one-time" | "percent";
}

export interface BookProps {
  lang: Locale;
  /** BOOK_MESSAGES, sliced on the server. */
  messages: Messages;
  search: SearchQuery;
  resultsHref: string;
  /** Per-location rental terms page (the terms accepted here) and Advantage's privacy policy. */
  policiesHref: string;
  privacyHref: string;
  offer: OfferView;
  currency: string;
  region: Region;
  rules: DriverRules;
  sample: boolean;
  location: { id: string; name: string; phone?: string; email?: string; operator?: string; pickup: string };
  returnLocation?: string;
  flightRequired: boolean;
  extras: BookExtra[];
  policies: { type: string; text: string }[];
  cards: string[];
}

type Step = "extras" | "review" | "done";
type Field = RenterField;

/** The server's own schema (lib/booking/schema.ts), so the page can't accept what the API refuses. */
function validate(v: Record<Field, string>, flightRequired: boolean): Field[] {
  const r = renterSchema.safeParse({ firstName: v.firstName, lastName: v.lastName, email: v.email, phone: v.phone });
  const bad = r.success ? [] : fieldsFromPaths(r.error.issues.map((x) => `renter.${x.path.join(".")}`));
  const f = v.flight.trim();
  if ((flightRequired && f.length < 2) || !flightSchema.safeParse(f).success) bad.push("flight");
  const order: Field[] = ["firstName", "lastName", "email", "phone", "flight"];
  return order.filter((x) => bad.includes(x));
}

/** What the API's error codes mean for the customer. */
function errorKey(status: number, code: string | undefined, has: (k: string) => boolean): string {
  if (status === 409) return "book.err.duplicate";
  if (status === 504) return "book.err.unconfirmed";
  if (status === 400 || status === 413) return "book.err.fields";
  if (status === 403) return "book.err.bot";
  if (status === 429) return "book.err.limit";
  if (status === 422 && code) {
    if (code === "no_rates" || code === "class_unavailable") return "book.err.gone";
    if (has(`err.${code}`)) return `err.${code}`;
  }
  return "book.err.failed";
}

export function BookFlow(p: BookProps) {
  const t = createT(p.messages);
  const has = (k: string) => k in p.messages;
  const money = (c: number, whole = false) => formatMoney(c, p.currency, p.lang, whole);
  const [step, setStep] = useState<Step>(p.extras.length ? "extras" : "review");
  const [values, setValues] = useState<Record<Field, string>>({ firstName: "", lastName: "", email: "", phone: "", flight: "" });
  const [invalid, setInvalid] = useState<Field[]>([]);
  const [emailOffers, setEmailOffers] = useState(false);
  const [agree, setAgree] = useState({ terms: false, privacy: false });
  const [textUpdates, setTextUpdates] = useState(false);
  const [agreeMissing, setAgreeMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After an unconfirmed attempt the button stays off: a second ADDREZ could double-book.
  const [locked, setLocked] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorBox = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);
  // Set before the request goes out: a double tap can't send a second ADDREZ between renders.
  const inFlight = useRef(false);

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    heading.current?.focus();
  }, [step]);

  const o = p.offer;
  const e = o.estimate;
  const info = classInfo(o.classCode);
  const carName = o.special ? t("card.ourChoice") : (o.model ?? info.label[p.lang]);
  const q = p.search;
  const when = (d: string, tm: string) => `${formatDate(d, p.lang)} ${formatTime(tm, p.lang)}`;
  const insuranceKey = p.region === "FL" ? "ins.FL" : p.region === "MX" ? "ins.MX" : p.region === "CR" ? "ins.CR" : "ins.none";

  const set = (f: Field) => (ev: { target: { value: string } }) => {
    const value = ev.target.value;
    setValues((v) => ({ ...v, [f]: value }));
    if (invalid.includes(f)) setInvalid((xs) => xs.filter((x) => x !== f));
  };

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (inFlight.current || locked) return;
    setError(null);
    const bad = validate(values, p.flightRequired);
    setInvalid(bad);
    const allAgreed = agree.terms && agree.privacy;
    setAgreeMissing(!allAgreed);
    if (bad.length) {
      document.getElementById(`bk-${bad[0]}`)?.focus();
      return;
    }
    if (!allAgreed) {
      const first = (["terms", "privacy"] as const).find((k) => !agree[k])!;
      document.getElementById(`bk-agree-${first}`)?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    let status = 0;
    let body: { confirmation?: string; error?: string; fields?: unknown } = {};
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          search: q,
          rateId: o.rateId,
          classCode: o.classCode,
          renter: {
            firstName: values.firstName.trim(),
            lastName: values.lastName.trim(),
            email: values.email.trim(),
            phone: values.phone.trim(),
          },
          flight: values.flight.trim() || undefined,
          termsAccepted: true,
          textUpdates,
          emailOffers,
        }),
      });
      status = res.status;
      body = await res.json().catch(() => ({}));
    } catch {
      // The request may have reached TSD before the connection dropped.
      status = 504;
    }
    inFlight.current = false;
    setBusy(false);
    if (status === 201 && body.confirmation) {
      setConfirmation(body.confirmation);
      setStep("done");
      return;
    }
    if (status === 504) setLocked(true);
    if (status === 400) {
      // The server names the fields it refused: point at them instead of a general message.
      const bad = fieldsFromPaths(Array.isArray(body.fields) ? body.fields.map(String) : []);
      if (bad.length) {
        setInvalid(bad);
        document.getElementById(`bk-${bad[0]}`)?.focus();
        return;
      }
    }
    setError(errorKey(status, body.error, has));
    requestAnimationFrame(() => errorBox.current?.focus());
  }

  const steps = (
    <ol className="steps">
      {(["search", "vehicle", "extras", "review"] as const).map((s, i) => {
        const idx = step === "extras" ? 2 : 3;
        // No counter options at this location: that step was never shown, so it isn't "done".
        const done = i < idx && !(s === "extras" && p.extras.length === 0);
        return (
          <li key={s} aria-current={i === idx ? "step" : undefined} className={done ? "done" : undefined}>
            <span className="n">{done ? "✓" : i + 1}</span>
            {t(`step.${s}`)}
          </li>
        );
      })}
    </ol>
  );

  const aside = (
    <aside className="aside">
      <div className="panel">
        <h3>{t("sum.title")}</h3>
        <div className="sum-car">
          <CarFrame group={o.group} photo={o.photo} caption={t(o.photo ? "photo.sample" : "photo")} decorative />
          <div>
            <b>{carName}</b>
            <div className="muted" style={{ fontSize: 13 }}>
              {info.label[p.lang]} · {o.classCode}
              {o.special ? "" : ` · ${t("card.orSimilar")}`}
            </div>
          </div>
        </div>
        <dl className="kv" style={{ fontSize: 13.5 }}>
          <dt>{t("sum.pickupAt")}</dt>
          <dd>
            {p.location.id} · {when(q.pickupDate, q.pickupTime)}
          </dd>
          <dt>{t("sum.returnAt")}</dt>
          <dd>
            {p.returnLocation ?? p.location.id} · {when(q.dropoffDate, q.dropoffTime)}
          </dd>
        </dl>
        {p.location.operator ? (
          <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
            {t("sum.operated", { o: p.location.operator })}
          </p>
        ) : null}
        {e ? (
          <div className="ledger">
            <EstimateBreakdown estimate={e} lang={p.lang} t={t} showPaidNote={false} />
          </div>
        ) : null}
        <div className="ledger">
          <div className="bl">
            <span>{t("sum.today")}</span>
            <b className="tnum">{money(0)}</b>
          </div>
          {e ? (
            <div className="bl">
              <span>{t("sum.pickup")}</span>
              <b className="tnum">{money(e.total)}</b>
            </div>
          ) : null}
          {p.rules.deposit ? (
            <div className="bl">
              <span>{t("sum.deposit")}</span>
              <b className="tnum">{money(p.rules.deposit, true)}</b>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );

  const sumbar = (
    <div className="sumbar">
      <div className="wrap">
        <p className="trip">
          <span>
            {p.location.id}
            {p.returnLocation ? ` → ${p.returnLocation}` : ""}
          </span>
          <span className="sep"> · </span>
          <span>
            {when(q.pickupDate, q.pickupTime)} → {when(q.dropoffDate, q.dropoffTime)}
          </span>
          <span className="sep trip-car"> · </span>
          <span className="trip-car">{carName}</span>
        </p>
        <span className="spacer" />
        <a className="btn btn-ghost btn-sm" href={p.resultsHref}>
          {t("book.back")}
        </a>
      </div>
    </div>
  );

  const sampleBanner = p.sample ? (
    <div className="banner sample" style={{ marginTop: 16 }}>
      <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
      <span>{t("sample.notice")}</span>
    </div>
  ) : null;

  /** Phones: the summary stacks under the form, so the total and next action stay pinned here. */
  const mbar = (action: ReactNode) => (
    <div className="mbar">
      <div className="t">
        {carName}
        {e ? <b className="tnum">{money(e.total)}</b> : null}
      </div>
      {action}
    </div>
  );

  if (step === "done" && confirmation) {
    return (
      <>
        <section className="hero-min">
          <div className="wrap">
            <div className="eyebrow">
              {t("conf.ey")}
            </div>
            <h1 ref={heading} tabIndex={-1}>
              {t("conf.title")}
            </h1>
            <p>{t("book.bookedFor", { name: `${values.firstName.trim()} ${values.lastName.trim()}`, email: values.email.trim() })}</p>
            <p>{t("book.confSub")}</p>
            <div className="refbox">
              <div>
                <small>{t("conf.ref")}</small>
                <b>{confirmation}</b>
              </div>
            </div>
          </div>
        </section>
        <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
          <div className="two">
            <div>
              <div className="panel">
                <h2>{t("conf.next")}</h2>
                <ul style={{ paddingLeft: 18, margin: "8px 0 0", display: "grid", gap: 8 }}>
                  <li>{t("conf.n1")}</li>
                  <li>{t("book.confNext2", { loc: p.location.name, how: p.location.pickup })}</li>
                  <li>{t("book.confNext3")}</li>
                </ul>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                  <a className="btn btn-primary" href={`/${p.lang}/manage`}>
                    {t("conf.manage")}
                  </a>
                  <a className="btn btn-ghost" href="tel:18007775500">
                    <Icon.phone style={{ width: 18, height: 18 }} /> {t("misc.call")}
                  </a>
                  <a className="btn btn-ghost" href={`/${p.lang}/locations/${p.location.id}`}>
                    {t("conf.location")}
                  </a>
                  <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
                    {t("book.confPrint")}
                  </button>
                </div>
              </div>
              <div className="panel">
                <h3>{t("book.contact")}</h3>
                <p style={{ fontWeight: 600 }}>{p.location.operator ?? p.location.name}</p>
                {p.location.operator ? <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>{p.location.name}</p> : null}
                {p.location.phone ? (
                  <a className="call" style={{ marginTop: 10 }} href={`tel:${p.location.phone.replace(/[^\d+]/g, "")}`}>
                    <span className="ic">
                      <Icon.phone />
                    </span>
                    <b>{p.location.phone}</b>
                  </a>
                ) : null}
                {p.location.email ? (
                  <p style={{ fontSize: 14, marginTop: 10 }}>
                    <a href={`mailto:${p.location.email}`}>{p.location.email}</a>
                  </p>
                ) : null}
              </div>
            </div>
            {aside}
          </div>
        </div>
      </>
    );
  }

  if (step === "extras") {
    return (
      <>
        {sumbar}
        <div className="wrap">
          {sampleBanner}
          {steps}
          <div className="two">
            <div>
              <div className="panel">
                <h1 className="panel-h1" ref={heading} tabIndex={-1}>
                  {t("ext.title")}
                </h1>
                <p className="consequence">{t("book.counterIntro")}</p>
                <p className="muted" style={{ fontSize: 13.5, marginTop: 8 }}>
                  <Icon.shield style={{ width: 14, height: 14, verticalAlign: -2, color: "var(--teal-text)" }} /> {t(insuranceKey)}
                </p>
                <div style={{ marginTop: 10 }}>
                  {p.extras.map((x) => (
                    <div className="addon" key={x.code}>
                      <span>
                        <span className="t">{sentenceCase(x.description)}</span>
                      </span>
                      <span className="p tnum">
                        {x.calc === "percent" ? (
                          t("book.pctOfRate", { n: x.amount / 100 })
                        ) : (
                          <>
                            {money(x.amount)}
                            <br />
                            <span className="muted" style={{ fontWeight: 500, fontSize: 12 }}>
                              {x.calc === "daily" ? t("ext.perDay") : t("ext.oneTime")}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-primary" onClick={() => setStep("review")}>
                  {t("ext.continue")}
                </button>
              </div>
            </div>
            {aside}
          </div>
        </div>
        {mbar(
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setStep("review")}>
            {t("ext.continue")}
          </button>,
        )}
      </>
    );
  }

  const field = (f: Field, label: string, type: string, autoComplete: string, required = true, extra?: { hint?: string; placeholder?: string; full?: boolean }) => {
    const bad = invalid.includes(f);
    return (
      <div className={`ff${extra?.full ? " full" : ""}`}>
        <label htmlFor={`bk-${f}`}>
          {label}
          {required ? (
            <span className="muted" style={{ fontWeight: 500 }}>
              {" "}
              ({t("rev.required")})
            </span>
          ) : null}
        </label>
        <input
          id={`bk-${f}`}
          type={type}
          autoComplete={autoComplete}
          value={values[f]}
          onChange={set(f)}
          required={required}
          placeholder={extra?.placeholder}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `bk-${f}-err` : extra?.hint ? `bk-${f}-hint` : undefined}
          maxLength={f === "email" ? 50 : f === "flight" ? 20 : 40}
        />
        {bad ? (
          <div className="field-err" id={`bk-${f}-err`}>
            {t(`book.field.${f === "firstName" ? "first" : f === "lastName" ? "last" : f}`)}
          </div>
        ) : extra?.hint ? (
          <div className="hint" id={`bk-${f}-hint`}>
            {extra.hint}
          </div>
        ) : null}
      </div>
    );
  };

  const ruleNotes = p.rules.notes.map((r) => {
    if (r === "florida-local") return t("req.creditOnly");
    if (r === "no-debit") return t("req.noDebit");
    if (r === "young-fee") return t("req.youngFee");
    if (r === "min-age") return t("req.minAge", { n: p.rules.locationMinAge ?? 21 });
    return t("req.intl");
  });

  return (
    <>
      {sumbar}
      <div className="wrap">
        {sampleBanner}
        {steps}
        <div className="two">
          <form id="bk-form" onSubmit={submit} noValidate>
            <h1 className="sr" ref={heading} tabIndex={-1}>
              {t("step.review")}
            </h1>
            <div className="panel">
              <h2>{t("rev.driver")}</h2>
              <div className="form" style={{ marginTop: 12 }}>
                {field("firstName", t("rev.first"), "text", "given-name")}
                {field("lastName", t("rev.last"), "text", "family-name")}
                {field("email", t("rev.email"), "email", "email")}
                {field("phone", t("rev.phone"), "tel", "tel")}
                {field("flight", p.flightRequired ? t("book.flightReq") : t("rev.flight"), "text", "off", p.flightRequired, {
                  hint: t("rev.flightD"),
                  placeholder: "AA 1234",
                  full: true,
                })}
              </div>
            </div>

            <div className="panel">
              <h2>{t("rev.payment")}</h2>
              <div className="rate" style={{ cursor: "default", borderColor: "var(--teal)", marginTop: 12 }}>
                <span className="ic" style={{ flex: "none" }}>
                  <Icon.card />
                </span>
                <span>
                  <span className="t">{t("rev.payLater")}</span>
                  <span className="d">{t("rev.payLaterD")}</span>
                </span>
                {e ? <span className="p tnum">{money(e.total)}</span> : null}
              </div>
              {p.cards.length ? (
                <>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {t("rev.cardsAccepted")}
                  </div>
                  <div className="wallets">
                    {p.cards.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                </>
              ) : null}
            </div>

            <div className="panel">
              <h2>{t("rev.termsT")}</h2>
              <ul className="terms-sum">
                {ruleNotes.map((x) => (
                  <li key={x}>
                    <b>{x}</b>
                  </li>
                ))}
                <li>{t("rate.laterD")}</li>
                <li>{t(insuranceKey)}</li>
              </ul>
              {p.policies.length ? (
                <>
                  <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>
                    {t("book.termsIntro")}{" "}
                    <a href={p.policiesHref} target="_blank" rel="noopener noreferrer">
                      {t("book.viewTerms", { loc: p.location.name })}
                    </a>
                  </p>
                  {p.policies.map((pol, i) => (
                    <details key={`${pol.type}-${i}`}>
                      <summary>{has(`pol.${pol.type}`) ? t(`pol.${pol.type}`) : sentenceCase(pol.type)}</summary>
                      <p className="muted" style={{ fontSize: 13.5, marginTop: 6, whiteSpace: "pre-line" }}>
                        {pol.text}
                      </p>
                    </details>
                  ))}
                </>
              ) : (
                <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>
                  {t("book.termsNone")}
                </p>
              )}
            </div>

            <div className="panel">
              <h2>{t("rev.agreeT")}</h2>
              <fieldset className="agree">
                <legend>{t("book.agreeLegend")}</legend>
                <label className="check">
                  <input
                    id="bk-agree-terms"
                    type="checkbox"
                    checked={agree.terms}
                    aria-invalid={agreeMissing && !agree.terms ? true : undefined}
                    aria-describedby={agreeMissing && !agree.terms ? "bk-agree-err" : undefined}
                    onChange={(ev) => setAgree((a) => ({ ...a, terms: ev.target.checked }))}
                  />
                  <span>
                    {t("book.agreeTermsPre")}{" "}
                    <a href={p.policiesHref} target="_blank" rel="noopener noreferrer">
                      {t("book.agreeTermsLink")}
                      <span className="sr"> {t("misc.newTab")}</span>
                    </a>{" "}
                    {t("book.agreeTermsPost", { loc: p.location.name })}
                  </span>
                </label>
                <label className="check">
                  <input
                    id="bk-agree-privacy"
                    type="checkbox"
                    checked={agree.privacy}
                    aria-invalid={agreeMissing && !agree.privacy ? true : undefined}
                    aria-describedby={agreeMissing && !agree.privacy ? "bk-agree-err" : undefined}
                    onChange={(ev) => setAgree((a) => ({ ...a, privacy: ev.target.checked }))}
                  />
                  <span>
                    {t("book.agreePrivacyPre")}{" "}
                    <a href={p.privacyHref} target="_blank" rel="noopener noreferrer">
                      {t("book.agreePrivacyLink")}
                      <span className="sr"> {t("book.privacyLinkSr")}</span>
                    </a>
                    .
                  </span>
                </label>
                {agreeMissing && !(agree.terms && agree.privacy) ? (
                  <div className="field-err" id="bk-agree-err">
                    {t("book.agreeNeeded")}
                  </div>
                ) : null}
              </fieldset>
              <p className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>
                {t("book.emailNotice")}
              </p>
              <hr style={{ border: "none", borderTop: "1px solid var(--line)", margin: "14px 0" }} />
              <label className="check opt">
                <input type="checkbox" checked={textUpdates} onChange={(ev) => setTextUpdates(ev.target.checked)} />
                <span>
                  {t("book.smsOpt")}{" "}
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    {t("book.smsFine")}{" "}
                    <a href={p.privacyHref} target="_blank" rel="noopener noreferrer">
                      {t("book.smsPrivacy")}
                      <span className="sr"> {t("misc.newTab")}</span>
                    </a>
                  </span>
                </span>
              </label>
              <label className="check opt">
                <input type="checkbox" checked={emailOffers} onChange={(ev) => setEmailOffers(ev.target.checked)} />
                <span>{t("rev.optEmail")}</span>
              </label>

              {error ? (
                <div ref={errorBox} tabIndex={-1} className="banner" role="alert" style={{ marginTop: 14 }}>
                  <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
                  <span>
                    {t(error)}
                    {error === "book.err.gone" ? (
                      <>
                        {" "}
                        <a href={p.resultsHref}>{t("book.back")}</a>
                      </>
                    ) : null}
                    {t(error).includes("1-800-777-5500") ? (
                      <>
                        <br />
                        <a className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} href="tel:18007775500">
                          <Icon.phone style={{ width: 16, height: 16 }} /> {t("misc.call")}
                        </a>
                      </>
                    ) : null}
                  </span>
                </div>
              ) : null}

              <div style={{ marginTop: 16, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                {p.extras.length ? (
                  <button type="button" className="btn btn-ghost" onClick={() => setStep("extras")} disabled={busy}>
                    {t("book.backStep")}
                  </button>
                ) : (
                  <span />
                )}
                <button type="submit" className="btn btn-primary" disabled={busy || locked} aria-busy={busy || undefined}>
                  {busy ? t("book.booking") : t("rev.bookLater")}
                </button>
              </div>
            </div>
          </form>
          {aside}
        </div>
      </div>
      {mbar(
        <button type="submit" form="bk-form" className="btn btn-primary btn-sm" disabled={busy || locked} aria-busy={busy || undefined}>
          {busy ? t("book.booking") : t("rev.bookLater")}
        </button>,
      )}
    </>
  );
}
