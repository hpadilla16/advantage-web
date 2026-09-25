import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ResultsView } from "@/components/ResultsView";
import { SearchWidget } from "@/components/SearchWidget";
import type { Location } from "@/lib/domain/types";
import { formatDate, formatTime, isLocale, translator } from "@/lib/i18n";
import { parseSearch } from "@/lib/search/query";
import { searchResults } from "@/lib/search/results";
import { defaultSearch, todayInOrlando, toWidgetLocation } from "@/lib/search/widget";
import { getTsd } from "@/lib/tsd";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Cars" };

function region(l: Location): "FL" | "MX" | "CR" | "other" {
  const c = l.address.country;
  if ((c === "US" || c === "USA") && l.address.state === "FL") return "FL";
  if (c === "MX" || c === "MEX") return "MX";
  if (c === "CR" || c === "CRI") return "CR";
  return "other";
}

export default async function Results({ params, searchParams }: PageProps<"/[lang]/results">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const today = todayInOrlando();
  const parsed = parseSearch(await searchParams);

  let locations: Location[] = [];
  try {
    locations = (await getTsd().locations()).filter((l) => l.status === "active");
  } catch {
    /* handled below as "unavailable" */
  }
  const widgetLocations = locations.map((l) => toWidgetLocation(l, lang));

  const editor = (defaults = defaultSearch(today, locations[0]?.id ?? "")) => (
    <div className="widget" style={{ marginTop: 0 }}>
      <SearchWidget lang={lang} today={today} locations={widgetLocations} defaults={defaults} />
    </div>
  );

  if (!parsed.success) {
    return (
      <div className="wrap" style={{ paddingBlock: "32px 60px" }}>
        <div className="panel err-panel">
          <h2>{t("err.title")}</h2>
          <p className="consequence">{t("err.invalid")}</p>
        </div>
        {editor()}
      </div>
    );
  }

  const q = parsed.data;
  const h = await headers();
  const ip = h.get("x-real-ip")?.trim();
  const outcome = await searchResults(q, { remoteAddress: ip && /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : undefined });
  const defaults = { ...q, returnLocation: q.returnLocation };

  const trip = (
    <div className="sumbar">
      <div className="wrap">
        <div className="trip">
          <span>
            {q.location}
            {q.returnLocation && q.returnLocation !== q.location ? ` → ${q.returnLocation}` : ""}
          </span>
          <span className="sep">·</span>
          <span>
            {formatDate(q.pickupDate, lang)} {formatTime(q.pickupTime, lang)} → {formatDate(q.dropoffDate, lang)}{" "}
            {formatTime(q.dropoffTime, lang)}
          </span>
          <span className="sep">·</span>
          <span>
            {t("w.age")} {q.age === "30" ? "30+" : q.age}
          </span>
        </div>
        <span className="spacer" />
        <a className="btn btn-ghost btn-sm" href="#edit">
          {t("res.edit")}
        </a>
      </div>
    </div>
  );

  const steps = (
    <ol className="steps">
      {[t("step.search"), t("step.vehicle"), t("step.extras"), t("step.review")].map((s, i) => (
        <li key={s} aria-current={i === 1 ? "step" : undefined} className={i === 0 ? "done" : undefined}>
          <span className="n">{i === 0 ? "✓" : i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );

  if (!outcome.ok) {
    return (
      <>
        {trip}
        <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
          <div className="panel err-panel" role="alert">
            <h2>{t("err.title")}</h2>
            <p className="consequence">{t(`err.${outcome.error}`) === `err.${outcome.error}` ? t("err.generic") : t(`err.${outcome.error}`)}</p>
            <p className="muted" style={{ fontSize: 14 }}>
              {t("err.again")} ↓
            </p>
          </div>
          <div id="edit">{editor(defaults)}</div>
        </div>
      </>
    );
  }

  const pickupType = outcome.location.airport === "in" ? "terminal" : "shuttle";

  return (
    <>
      {trip}
      <div className="wrap">
        {steps}
        <ResultsView
          lang={lang}
          offers={outcome.offers}
          currency={outcome.currency}
          region={region(outcome.location)}
          pickupType={pickupType}
          rules={outcome.rules}
          locationCode={outcome.location.id}
        />
        <section id="edit" style={{ paddingBlock: "32px 60px" }}>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t("res.edit")}</h2>
          {editor(defaults)}
        </section>
      </div>
    </>
  );
}
