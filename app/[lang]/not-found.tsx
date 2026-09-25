"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TEXT = {
  en: { title: "Page not found", body: "That page doesn’t exist or has moved.", home: "Go to the home page", call: "Call 1-800-777-5500" },
  es: { title: "Página no encontrada", body: "Esa página no existe o se movió.", home: "Ir al inicio", call: "Llama al 1-800-777-5500" },
};

/** Branded 404 inside the site (unknown location code, etc.). */
export default function NotFound() {
  const lang = usePathname()?.startsWith("/es") ? "es" : "en";
  const t = TEXT[lang];
  return (
    <div className="wrap" style={{ paddingBlock: "48px 72px" }}>
      <div className="panel err-panel">
        <h1 className="panel-h1">{t.title}</h1>
        <p className="err-reason">{t.body}</p>
        <div className="hero-actions">
          <Link className="btn btn-primary btn-sm" href={`/${lang}`}>
            {t.home}
          </Link>
          <a className="btn btn-ghost btn-sm" href="tel:18007775500">
            {t.call}
          </a>
        </div>
      </div>
    </div>
  );
}
