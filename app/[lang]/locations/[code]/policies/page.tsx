import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Icon } from "@/components/icons";
import type { Policy } from "@/lib/domain/types";
import { hasMessage, isLocale, translator } from "@/lib/i18n";
import { policiesFor } from "@/lib/policies";
import { findLocation } from "@/lib/locations/find";
import { activeLocations } from "@/lib/search/locations";
import { sentenceCase } from "@/lib/text";
import { getTsd } from "@/lib/tsd";

// Rendered per request from TSD (through the reference-data cache), so edits show up within its TTL.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/locations/[code]/policies">): Promise<Metadata> {
  const { lang, code } = await params;
  const l = findLocation(await activeLocations(isLocale(lang) ? lang : "en"), code)?.location;
  const t = translator(isLocale(lang) ? lang : "en");
  return { title: l ? `${t("title.policies")} · ${l.name}` : t("title.policies"), robots: { index: false, follow: false } };
}

export default async function LocationPolicies({ params }: PageProps<"/[lang]/locations/[code]/policies">) {
  const { lang, code } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const locations = await activeLocations(lang);
  // TSD down: a 500 (retry), not a 404 (see the location page).
  if (!locations.length) throw new Error("locations unavailable");
  const found = findLocation(locations, code);
  if (!found) notFound();
  // Old links used TSD's ID (/locations/MIAADV, /locations/MCO): send them, and search engines,
  // to the one URL (/locations/mia). A 308 only while nothing above this page suspends (a
  // loading.tsx or <Suspense> would turn it into a 200 with a client redirect).
  if (code !== found.location.slug) permanentRedirect(`/${lang}/locations/${found.location.slug}/policies`);
  const l = found.location;

  // A failed load is not the same as a location with no written terms: say so, and give the phone.
  const all = await getTsd()
    .policies(l.id)
    .catch((): Policy[] | null => null);
  const policies = all ? policiesFor(all, lang, l.phone) : [];
  const label = (type: string) => {
    const key = `pol.${type.toUpperCase()}`;
    return hasMessage(key) ? t(key) : sentenceCase(type);
  };

  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <h1>{t("pol.title")}</h1>
          <p>{t("pol.sub", { loc: l.name })}</p>
        </div>
      </section>

      <div className="wrap stack" style={{ paddingBlock: "24px 60px", maxWidth: 820 }}>
        <p className="muted">{t("pol.counterNote")}</p>

        {policies.length ? (
          <div className="panel pol-panel">
            {policies.map((p, i) => (
              <section className="pol-sec" key={`${p.type}-${i}`}>
                <h2>{label(p.type)}</h2>
                <p>{p.text}</p>
              </section>
            ))}
          </div>
        ) : all === null ? (
          <div className="banner" role="alert">
            <Icon.info style={{ width: 18, height: 18, flex: "none" }} />
            <span>{t("pol.loadFail", { phone: l.phone ?? "1-800-777-5500" })}</span>
          </div>
        ) : (
          <div className="panel">
            <p className="muted">{t("pol.none")}</p>
          </div>
        )}

        <div className="hero-actions no-print">
          <Link className="btn btn-ghost btn-sm" href={`/${lang}/locations/${l.slug}`}>
            {t("pol.back", { loc: l.name })}
          </Link>
          <a className="btn btn-ghost btn-sm btn-call" href={`tel:${(l.phone ?? "18007775500").replace(/[^\d+]/g, "")}`}>
            <Icon.phone style={{ width: 16, height: 16 }} /> {l.phone ?? "1-800-777-5500"}
          </a>
        </div>
      </div>
    </>
  );
}
