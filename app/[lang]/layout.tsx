import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HelpButton } from "@/components/HelpButton";
import { HelpDrawer } from "@/components/HelpDrawer";
import { Logo } from "@/components/Logo";
import { SiteHeader } from "@/components/SiteHeader";
import { faqFor, isLocale, LOCALES, translator } from "@/lib/i18n";
import { indexingEnabled, NO_INDEX, SITE_URL } from "@/lib/seo";
import "../site.css";

const archivo = Archivo({ subsets: ["latin"], weight: ["600", "700", "800", "900"], variable: "--font-archivo" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const t = translator(isLocale(lang) ? lang : "en");
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t("seo.homeTitle"), template: "%s · Advantage Rent A Car" },
    description: t("seo.homeDesc"),
    // One switch for search engines (lib/seo.ts): off until the site is on Advantage's domain.
    robots: indexingEnabled() ? { index: true, follow: true } : NO_INDEX,
    openGraph: { siteName: "Advantage Rent A Car", type: "website", locale: lang === "es" ? "es_US" : "en_US" },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// Only /en and /es exist: any other first segment (e.g. /fr) is a 404 without running the layout.
export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

// Light by default (not the device setting); a saved choice is applied before first paint (no flash).
const THEME_SCRIPT = `try{var t=localStorage.getItem("adv-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function LangLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);

  return (
    <html lang={lang} className={`${archivo.variable} ${inter.variable}`} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a className="skip" href="#main">
          {t("misc.skip")}
        </a>
        <SiteHeader
          lang={lang}
          text={{
            rent: t("nav.rent"),
            locations: t("nav.locations"),
            manage: t("nav.manage"),
            affiliates: t("nav.affiliates"),
            help: t("nav.help"),
            book: t("nav.book"),
            theme: t("misc.theme"),
            menu: t("misc.menu"),
            home: t("misc.home"),
            language: t("misc.language"),
            mainNav: t("misc.mainNav"),
          }}
        />
        <main id="main">{children}</main>
        <footer className="foot">
          <div className="wrap">
            {/* Advantage (2026-09-30): a larger logo, no tagline, then Rent / Company / Support. */}
            <div className="foot-brand">
              <Link className="foot-logo" href={`/${lang}`} aria-label={t("misc.home")}>
                <Logo />
              </Link>
              <a className="foot-tel" href="tel:18007775500">
                1-800-777-5500
              </a>
            </div>
            <div>
              <h2 className="foot-h">{t("foot.rent")}</h2>
              <ul>
                <li>
                  <Link href={`/${lang}`}>{t("nav.rent")}</Link>
                </li>
                <li>
                  <Link href={`/${lang}/locations`}>{t("nav.locations")}</Link>
                </li>
                <li>
                  <Link href={`/${lang}/manage`}>{t("nav.manage")}</Link>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="foot-h">{t("foot.company")}</h2>
              <ul>
                <li>
                  <Link href={`/${lang}/affiliates`}>{t("affil.cta")}</Link>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="foot-h">{t("foot.support")}</h2>
              <ul>
                <li>
                  <HelpButton label={t("nav.help")} />
                </li>
                <li>
                  <Link href={`/${lang}/locations`}>{t("foot.terms")}</Link>
                </li>
                <li>
                  <a href="https://advantage.com/privacy-policy/" target="_blank" rel="noopener noreferrer">
                    {t("foot.privacy")}
                  </a>
                </li>
              </ul>
            </div>
            <p className="foot-fine">
              <span>© {new Date().getFullYear()} Advantage Rent A Car</span>
              <span>
                <Link href="/en" hrefLang="en" lang="en">
                  English
                </Link>
                {" · "}
                <Link href="/es" hrefLang="es" lang="es">
                  Español
                </Link>
              </span>
            </p>
          </div>
        </footer>
        <HelpDrawer
          lang={lang}
          faq={faqFor(lang)}
          text={{
            title: t("help.title"),
            search: t("help.search"),
            none: t("help.none"),
            more: t("help.more"),
            callSub: t("help.callSub"),
            close: t("misc.close"),
            open: t("help.open"),
            loc: t("help.loc"),
            locPick: t("help.locPick"),
            locHint: t("help.locHint"),
            call: t("help.call"),
            allTerms: t("help.allTerms"),
            general: t("help.general"),
            loading: t("help.loading"),
            loadFail: t("help.loadFail"),
            source: t("help.source"),
            moreLoc: t("help.moreLoc"),
            forLocation: t("help.forLocation"),
            newTab: t("misc.newTab"),
          }}
        />
      </body>
    </html>
  );
}
