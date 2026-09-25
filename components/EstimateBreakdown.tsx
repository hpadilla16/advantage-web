import { formatMoney, translator, type Locale } from "@/lib/i18n";
import type { Estimate, EstimateLine } from "@/lib/pricing/estimate";
import { sentenceCase } from "@/lib/text";

function lineLabel(l: EstimateLine, t: ReturnType<typeof translator>, days: number): string {
  switch (l.kind) {
    case "rate":
      return `${t("est.base")} (${days} ${t(days === 1 ? "misc.day" : "misc.days")})`;
    case "discount":
      return t("est.discount");
    case "late":
      return t("est.late");
    case "mileage":
      return t("est.mileage");
    case "surcharge":
      return t("est.surcharge");
    case "adjustment":
      return t("est.other");
    default:
      return sentenceCase(l.label);
  }
}

/** The itemized, pay-at-pickup estimate, with every caveat the data carries. */
export function EstimateBreakdown({ estimate, lang }: { estimate: Estimate; lang: Locale }) {
  const t = translator(lang);
  const money = (c: number) => formatMoney(c, estimate.currency, lang);
  return (
    <div className="breakdown">
      {estimate.lines.map((l, i) => (
        <div className="bl" key={`${l.kind}-${i}`}>
          <span>{lineLabel(l, t, estimate.rentalDays)}</span>
          <span className="tnum">{money(l.amount)}</span>
        </div>
      ))}
      <div className="bl tot">
        <span>{t("fee.total")}</span>
        <span className="tnum">{money(estimate.total)}</span>
      </div>
      {estimate.conditional.map((c) => (
        <div className="bl maybe" key={c.name}>
          <span>
            {t("est.mayApply")}: {sentenceCase(c.name)}
            {c.appliesWhen ? ` (${c.appliesWhen})` : ""}
          </span>
          <span className="tnum">{money(c.amount)}</span>
        </div>
      ))}
      <p className="est-note">{t("est.paidAtPickup")}</p>
      {estimate.locationFeesExcludeTax ? <p className="est-note">{t("est.excludeTax")}</p> : null}
      {estimate.locationCharges === "unknown" ? <p className="est-note warn">{t("est.unknownCharges")}</p> : null}
      {!estimate.complete ? <p className="est-note warn">{t("est.incomplete")}</p> : null}
    </div>
  );
}
