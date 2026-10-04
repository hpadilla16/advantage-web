import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { BookFlow, type BookExtra } from "@/components/BookFlow";
import { Icon } from "@/components/icons";
import { pickupLine } from "@/components/LocationCard";
import { bookingEnabled } from "@/lib/booking/enabled";
import { isCounterOption } from "@/lib/booking/counter-options";
import { sellsTollPackagesAtCounter } from "@/lib/geo";
import type { OptionalService, Policy } from "@/lib/domain/types";
import { hasMessage, isLocale, messagesFor, translator } from "@/lib/i18n";
import { BOOK_MESSAGES } from "@/lib/i18n/prefixes";
import { shortLabel } from "@/lib/locations/identity";
import { policiesFor } from "@/lib/policies";
import { contextFromHeaders } from "@/lib/request";
import { searchToParams } from "@/lib/search/params";
import { parseSearch, pickupOf } from "@/lib/search/query";
import { searchResults } from "@/lib/search/results";
import { getTsd } from "@/lib/tsd";

export async function generateMetadata({ params }: PageProps<"/[lang]/book">): Promise<Metadata> {
  const { lang } = await params;
  // A transactional page: nothing here for search engines.
  return { title: translator(isLocale(lang) ? lang : "en")("title.book"), robots: { index: false, follow: false } };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Counter options → review & book → confirmation, for one car from the results page. The price
 * is searched again here, so the customer books what TSD offers now, not what the results page
 * showed minutes ago.
 */
export default async function Book({ params, searchParams }: PageProps<"/[lang]/book">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const parsed = parseSearch(sp);
  if (!parsed.success) redirect(`/${lang}#search`);
  const q = parsed.data;
  const resultsHref = `/${lang}/results?${searchToParams(q)}`;
  if (!bookingEnabled()) redirect(resultsHref);

  const t = translator(lang);
  const rateId = first(sp.rate) ?? "";
  const classCode = (first(sp.cls) ?? "").toUpperCase();
  const outcome =
    /^-?\d{1,12}$/.test(rateId) && /^[A-Z0-9]{2,6}$/.test(classCode)
      ? await searchResults(q, lang, contextFromHeaders(await headers()))
      : undefined;
  const offer = outcome?.ok ? outcome.offers.find((o) => o.rateId === rateId && o.classCode === classCode) : undefined;

  if (!outcome?.ok || !offer) {
    const reasonKey = outcome && !outcome.ok ? `err.${outcome.error}` : "book.err.gone";
    return (
      <div className="wrap" style={{ paddingBlock: "32px 60px" }}>
        <div className="panel err-panel" role="alert">
          <h1 className="panel-h1">{t("title.book")}</h1>
          <p className="err-reason">{hasMessage(reasonKey) ? t(reasonKey) : t("err.generic")}</p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-sm" href={resultsHref}>
              {t("book.back")}
            </a>
            <a className="btn btn-ghost btn-sm" href="tel:18007775500">
              <Icon.phone style={{ width: 16, height: 16 }} /> {t("misc.call")}
            </a>
          </div>
        </div>
      </div>
    );
  }

  const tsd = getTsd();
  const l = outcome.location;
  const [services, policies, cards] = await Promise.all([
    // Counter options and terms are informational: the booking still works without them.
    tsd.client.getOptionalServices(l.id, pickupOf(q)).catch((): OptionalService[] => []),
    tsd.policies(l.id).catch((): Policy[] => []),
    tsd.cards(l.id).catch(() => []),
  ]);
  const extras: BookExtra[] = services.flatMap((e) =>
    // Tiered and unrecognized calculations can't be shown as one honest price: left to the counter.
    e.amount > 0 &&
    // Only an additional driver or a child seat (lib/booking/counter-options).
    isCounterOption(e) &&
    (e.calc === "daily" || e.calc === "one-time" || e.calc === "percent") &&
    (e.classes.length === 0 || e.classes.includes(classCode))
      ? [{ code: e.code, description: e.description, amount: e.amount, calc: e.calc }]
      : [],
  );
  const shown = policiesFor(policies, lang, l.phone);

  return (
    <BookFlow
      lang={lang}
      messages={messagesFor(lang, BOOK_MESSAGES)}
      search={q}
      resultsHref={resultsHref}
      policiesHref={`/${lang}/locations/${l.slug}/policies`}
      privacyHref="https://advantage.com/privacy-policy/"
      offer={offer}
      currency={outcome.currency}
      region={outcome.region}
      rules={outcome.rules}
      sample={outcome.sample}
      location={{
        id: l.id,
        slug: l.slug,
        name: l.names[lang],
        code: l.code,
        phone: l.phone,
        pickup: pickupLine(l, t),
      }}
      returnLocation={q.returnLocation && q.returnLocation !== l.id ? shortLabel(q.returnLocation, lang) : undefined}
      flightRequired={l.requiredFields.some((f) => /^flight/i.test(f))}
      extras={extras}
      tollAtCounter={sellsTollPackagesAtCounter(l.address)}
      hasTerms={shown.length > 0}
      cards={cards.map((c) => c.name)}
    />
  );
}
