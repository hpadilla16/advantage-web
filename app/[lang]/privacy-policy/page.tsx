import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, translator } from "@/lib/i18n";
import { alternates } from "@/lib/seo";

/**
 * Advantage's privacy policy, moved from WordPress when advantage.com came to this site
 * (2026-10-07). The text is theirs, as published at advantage.com/privacy-policy/ (last changed
 * 2024-03-07), cleaned of WordPress markup at import (content/legal/privacy-policy.html: headings,
 * paragraphs, lists, links only). It's in English on both language versions.
 */
const POLICY = readFileSync(path.join(process.cwd(), "content", "legal", "privacy-policy.html"), "utf8");

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy-policy">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: translator(lang)("legal.privacyTitle"), alternates: alternates(lang, "/privacy-policy") };
}

export default async function PrivacyPolicy({ params }: PageProps<"/[lang]/privacy-policy">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = translator(lang);
  return (
    <>
      <section className="hero-min">
        <div className="wrap">
          <h1>{t("legal.privacyTitle")}</h1>
          {/* The policy says its date is "at the top": WordPress's last change to it. */}
          <p>{t("legal.updated")}</p>
          {lang === "es" ? <p>{t("legal.englishOnly")}</p> : null}
        </div>
      </section>
      <div className="wrap" style={{ paddingBlock: "24px 60px", maxWidth: 860 }}>
        <article className="panel legal" lang="en" dangerouslySetInnerHTML={{ __html: POLICY }} />
      </div>
    </>
  );
}
