import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import type { Policy } from "@/lib/domain/types";
import { hasMessage, isLocale, translator } from "@/lib/i18n";
import { activeLocations } from "@/lib/search/locations";
import { sentenceCase } from "@/lib/text";
import { getTsd } from "@/lib/tsd";

// Policies come from TSD live; render per request so they're always current.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations/[code]/policies">): Promise<Metadata> {
  const { lang, code } = await params;
  const l = (await activeLocations()).find((x) => x.id === code.toUpperCase());
  const t = translator(isLocale(lang) ? lang : "en");
  return { title: l ? `${t("title.policies")} — ${l.name}` : t("title.policies"), robots: { index: false, follow: false } };
}

// Most-read terms first; everything else keeps TSD's order after these.
const ORDER = [
  "CANCELLATION", "AGE", "DEPOSIT RULES", "DEPOSIT", "PAYMENT", "DEBIT CARDS", "INSURANCE", "CDW",
  "OPTIONAL PROTECTION PRODUCTS", "ADDITIONAL DRIVERS", "DRIVERS LICENSE", "LOCAL RENTERS",
  "FUEL", "GAS", "MILEAGE", "KILOMETERS", "TOLL ROADS AND FEES", "AFTER HOURS", "NO-SHOWS",
  "HONOR RESERVATIONS", "GEOGRAPHIC", "CROSS BORDER", "ONE-WAY", "SHUTTLE", "AIRPORT PICKUP",
];

export default async function LocationPolicies({ params }: PageProps<"/[lang]/locations/[code]/policies">) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const l = (await activeLocations()).find((x) => x.id === code.toUpperCase());
  if (!l) notFound();

  const all = await getTsd()
    .policies(l.id)
    .catch((): Policy[] => []);
  const wanted = lang === "es" ? "SPANISH" : "ENGLISH";
  const shown = all.some((p) => p.language === wanted) ? all.filter((p) => p.language === wanted) : all.filter((p) => p.language === "ENGLISH");
  // De-dupe by category (some feeds repeat), keep first, then order.
  const seen = new Set<string>();
  const unique = shown.filter((p) => {
    const k = p.type.toUpperCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const rank = (type: string) => {
    const i = ORDER.indexOf(type.toUpperCase());
    return i === -1 ? ORDER.length : i;
  };
  const policies = unique.sort((a, b) => rank(a.type) - rank(b.type));
  const label = (type: string) => {
    const key = `pol.${type.toUpperCase()}`;
    return hasMessage(key) ? t(key) : sentenceCase(type);
  };

  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <div className="eyebrow">{t("pol.ey")}</div>
          <h1>{t("pol.title")}</h1>
          <p>{t("pol.sub", { loc: l.name })}</p>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingBlock: "24px 60px", maxWidth: 820 }}>
        <div className="banner info" role="note">
          <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
          <span>{t("pol.counterNote")}</span>
        </div>

        {policies.length ? (
          <div className="panel">
            {policies.map((p, i) => (
              <section key={`${p.type}-${i}`} style={i ? { borderTop: "1px solid var(--line)", marginTop: 16, paddingTop: 16 } : undefined}>
                <h2 style={{ fontSize: 18 }}>{label(p.type)}</h2>
                <p className="muted" style={{ fontSize: 14.5, marginTop: 6, whiteSpace: "pre-line" }}>
                  {p.text}
                </p>
              </section>
            ))}
          </div>
        ) : (
          <div className="panel">
            <p className="muted">{t("pol.none")}</p>
          </div>
        )}

        <div className="hero-actions no-print">
          <Link className="btn btn-ghost btn-sm" href={`/${lang}/locations/${l.id}`}>
            ← {t("pol.back", { loc: l.id })}
          </Link>
          <a className="btn btn-ghost btn-sm" href={`tel:${(l.phone ?? "18007775500").replace(/[^\d+]/g, "")}`}>
            <Icon.phone style={{ width: 16, height: 16 }} /> {l.phone ?? "1-800-777-5500"}
          </a>
        </div>
      </div>
    </>
  );
}
