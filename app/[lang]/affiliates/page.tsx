import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AffiliateForm } from "@/components/AffiliateForm";
import { ADVANTAGE_AFFILIATE_FORM, affiliateFormEnabled } from "@/lib/affiliate/delivery";
import { isLocale, messagesFor, translator } from "@/lib/i18n";
import { alternates } from "@/lib/seo";
import { AFFILIATE_MESSAGES } from "@/lib/i18n/prefixes";

const PRIVACY = "https://advantage.com/privacy-policy/";
/** Advantage's affiliate inbox, for questions (Hector, 2026-09-30). */
const AFFILIATES_EMAIL = "affiliates1@advantage.com";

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
          <p className="aff-tag">{t("aff.tag")}</p>
        </div>
      </section>

      <div className="wrap aff-body">
        <section aria-labelledby="aff-why">
          <p className="aff-lede">{t("aff.lede")}</p>
          <p className="aff-intro">{t("aff.lead")}</p>
          <h2 id="aff-why" className="aff-h">
            {t("aff.whyT")}
          </h2>
          <div className="aff-why">
            {[1, 2, 3, 4].map((n) => (
              <div className="aff-pt" key={n}>
                <b>{t(`aff.w${n}t`)}</b>
                <p className="muted">{t(`aff.w${n}d`)}</p>
              </div>
            ))}
          </div>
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
            {t("aff.questions")} <a href={`mailto:${AFFILIATES_EMAIL}`}>{AFFILIATES_EMAIL}</a>
          </p>
        </section>
      </div>

      <div className="wrap aff-close-wrap">
        <section className="aff-close" aria-labelledby="aff-close">
          <div>
            <h2 id="aff-close">{t("aff.closeT")}</h2>
            <p>{t("aff.closeD")}</p>
          </div>
          {formOn ? (
            <a className="btn btn-primary" href="#aff-form">
              {t("aff.closeCta")}
            </a>
          ) : (
            <a className="btn btn-primary" href={ADVANTAGE_AFFILIATE_FORM} target="_blank" rel="noopener noreferrer">
              {t("aff.closeCta")} <span aria-hidden="true">↗</span>
              <span className="sr"> {t("misc.newTab")}</span>
            </a>
          )}
        </section>
      </div>
    </>
  );
}
