"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TEXT = {
  en: {
    title: "Something went wrong",
    body: "Please try again. If it keeps happening, call us and we’ll book it with you.",
    retry: "Try again",
    call: "Call 1-800-777-5500",
  },
  es: {
    title: "Algo salió mal",
    body: "Intenta de nuevo. Si sigue pasando, llámanos y reservamos contigo.",
    retry: "Intentar de nuevo",
    call: "Llama al 1-800-777-5500",
  },
};

/** Branded error page for anything a page didn't handle itself. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const lang = usePathname()?.startsWith("/es") ? "es" : "en";
  const t = TEXT[lang];
  useEffect(() => {
    console.error(error.digest ?? error.message);
  }, [error]);
  return (
    <div className="wrap" style={{ paddingBlock: "48px 72px" }}>
      <div className="panel err-panel" role="alert">
        <h1 className="panel-h1">{t.title}</h1>
        <p className="err-reason">{t.body}</p>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={reset}>
            {t.retry}
          </button>
          <a className="btn btn-ghost btn-sm" href="tel:18007775500">
            {t.call}
          </a>
        </div>
      </div>
    </div>
  );
}
