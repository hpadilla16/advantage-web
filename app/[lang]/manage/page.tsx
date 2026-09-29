import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { ManageFlow } from "@/components/ManageFlow";
import { bookingEnabled } from "@/lib/booking/enabled";
import { isLocale, messagesFor, translator } from "@/lib/i18n";
import { MANAGE_MESSAGES } from "@/lib/i18n/prefixes";
import { activeLocations } from "@/lib/search/locations";
import { getTsd } from "@/lib/tsd";

export async function generateMetadata({ params }: PageProps<"/[lang]/manage">): Promise<Metadata> {
  const { lang } = await params;
  return { title: translator(isLocale(lang) ? lang : "en")("title.manage") };
}

// Reads the switch and the location list per request.
export const dynamic = "force-dynamic";

/**
 * Look up a reservation by confirmation number + last name and cancel it, straight in TSD
 * (lib/booking/manage.ts). Off like online booking until Advantage signs off: then the page
 * sends customers to the phone line, as before.
 */
export default async function Manage({ params }: PageProps<"/[lang]/manage">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  if (bookingEnabled()) {
    const locations = await activeLocations(lang).catch(() => []);
    return (
      <>
        <section className="hero-min">
          <div className="wrap">
            <div className="eyebrow">{t("man.ey")}</div>
            <h1>{t("man.title")}</h1>
            <p>{t("man.sub")}</p>
          </div>
        </section>
        <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
          <ManageFlow
            lang={lang}
            messages={messagesFor(lang, MANAGE_MESSAGES)}
            locations={locations.map((l) => ({ id: l.id, name: l.name, code: l.code }))}
            sample={getTsd().mode === "mock"}
          />
        </div>
      </>
    );
  }
  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <div className="eyebrow">
            {t("man.ey")}
          </div>
          <h1>{t("man.title")}</h1>
          <p>{t("man.sub")}</p>
        </div>
      </section>
      <div className="wrap" style={{ paddingBlock: "24px 60px" }}>
        <div className="two">
          <div className="panel">
            <h2>{t("man.soonT")}</h2>
            <p className="consequence">{t("man.soonD")}</p>
            <a className="call" href="tel:18007775500">
              <span className="ic">
                <Icon.phone />
              </span>
              <span>
                <b>1-800-777-5500</b>
                <br />
                <span className="muted" style={{ fontSize: 13 }}>
                  {t("help.callSub")}
                </span>
              </span>
            </a>
          </div>
          <div className="panel">
            <h3>{t("man.ota")}</h3>
            <p className="muted" style={{ fontSize: 14 }}>
              {t("man.otaD")}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
