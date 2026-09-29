import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AffiliateForm } from "@/components/AffiliateForm";
import { Icon } from "@/components/icons";
import { ADVANTAGE_AFFILIATE_FORM, affiliateFormEnabled } from "@/lib/affiliate/delivery";
import { isLocale, messagesFor, translator } from "@/lib/i18n";
import { alternates } from "@/lib/seo";
import { AFFILIATE_MESSAGES } from "@/lib/i18n/prefixes";

const PRIVACY = "https://advantage.com/privacy-policy/";

export async function generateMetadata({ params }: PageProps<"/[lang]/affiliates">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = translator(lang);
  return { title: t("title.affiliates"), description: t("aff.lead"), alternates: alternates(lang, "/affiliates") };
}

/** Our version of advantage.com/become-an-affiliate: why join, and the inquiry. */
export default async function Affiliates({ params }: PageProps<"/[lang]/affiliates">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  const formOn = affiliateFormEnabled();

  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <h1>{t("aff.h1")}</h1>
          <p style={{ maxWidth: "62ch" }}>{t("aff.lead")}</p>
        </div>
      </section>

      <div className="wrap aff-body">
        <section aria-labelledby="aff-why">
          <h2 id="aff-why" className="aff-h">
            {t("aff.whyT")}
          </h2>
          {[1, 2, 3].map((n) => (
            <div className="aff-pt" key={n}>
              <b>{t(`aff.w${n}t`)}</b>
              <p className="muted">{t(`aff.w${n}d`)}</p>
            </div>
          ))}
        </section>

        <section className="panel aff-panel" aria-labelledby="aff-form">
          <h2 id="aff-form" className="aff-h">
            {t("aff.formT")}
          </h2>
          {formOn ? (
            <AffiliateForm lang={lang} messages={messagesFor(lang, AFFILIATE_MESSAGES)} privacyHref={PRIVACY} fallbackHref={ADVANTAGE_AFFILIATE_FORM} />
          ) : (
            // Until an email service is chosen, inquiries go through advantage.com's form, so
            // nothing is collected here that can't be delivered.
            <>
              <p>{t("aff.fallbackD")}</p>
              <div className="aff-ask">
                {t("aff.fallbackAsk")}
                <ul>
                  {t("aff.fallbackList")
                    .split(" · ")
                    .map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                </ul>
              </div>
              <a className="btn btn-primary aff-send" href={ADVANTAGE_AFFILIATE_FORM} target="_blank" rel="noopener noreferrer">
                {t("aff.fallbackCta")} <span aria-hidden="true">↗</span>
                <span className="sr"> {t("misc.newTab")}</span>
              </a>
            </>
          )}
          <p className="muted aff-note">
            {t("aff.questions")}{" "}
            <a href="tel:18007775500">
              <Icon.phone style={{ width: 14, height: 14, verticalAlign: "-2px" }} /> 1-800-777-5500
            </a>
          </p>
        </section>
      </div>
    </>
  );
}
