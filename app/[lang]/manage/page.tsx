import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { isLocale, translator } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/manage">): Promise<Metadata> {
  const { lang } = await params;
  return { title: translator(isLocale(lang) ? lang : "en")("title.manage") };
}

/**
 * Placeholder until the manage-booking release (lookup, change, cancel), which ships with
 * rate limiting and bot protection. Until then, changes go through the phone line.
 */
export default async function Manage({ params }: PageProps<"/[lang]/manage">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <div className="eyebrow" style={{ color: "var(--teal)" }}>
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
