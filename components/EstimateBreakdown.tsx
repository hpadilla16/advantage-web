import { formatMoney, type Locale, type Translate } from "@/lib/i18n/format";
import type { Estimate, EstimateLine } from "@/lib/pricing/estimate";
import { sentenceCase } from "@/lib/text";

function lineLabel(l: EstimateLine, t: Translate, days: number): string {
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

/**
 * The itemized, pay-at-pickup estimate. Warnings sit above the total so they're read before
 * the number; "may apply" charges are listed apart, clearly outside the total.
 */
export function EstimateBreakdown({
  estimate,
  lang,
  t,
  showPaidNote = true,
}: {
  estimate: Estimate;
  lang: Locale;
  t: Translate;
  /** Off where the surrounding panel already says it (the expanded card's "How you pay"). */
  showPaidNote?: boolean;
}) {
  const money = (c: number) => formatMoney(c, estimate.currency, lang);
  return (
    <div className="breakdown">
      {estimate.lines.map((l, i) => (
        <div className="bl" key={`${l.kind}-${i}`}>
          <span>{lineLabel(l, t, estimate.rentalDays)}</span>
          <span className="tnum">{money(l.amount)}</span>
        </div>
      ))}
      {estimate.locationCharges === "unknown" ? <p className="est-note warn">{t("est.unknownCharges")}</p> : null}
      {!estimate.complete ? <p className="est-note warn">{t("est.incomplete")}</p> : null}
      {estimate.locationFeesExcludeTax ? <p className="est-note">{t("est.excludeTax")}</p> : null}
      <div className="bl tot">
        <span>{t("fee.total")}</span>
        <span className="tnum">{money(estimate.total)}</span>
      </div>
      {estimate.conditional.length ? (
        <>
          <p className="est-sub">{t("est.notInTotal")}</p>
          {estimate.conditional.map((c) => (
            <div className="bl maybe" key={c.name}>
              <span>
                {sentenceCase(c.name)}
                {c.appliesWhen ? ` (${c.appliesWhen})` : ""}
              </span>
              <span className="tnum">+{money(c.amount)}</span>
            </div>
          ))}
        </>
      ) : null}
      {showPaidNote ? <p className="est-note">{t("est.paidAtPickup")}</p> : null}
    </div>
  );
}

/**
 * The honest headline under a price:
 * - "complete": charges confirmed, everything priced, taxes included → "Taxes & airport fees included"
 * - "plus-tax": all charges included, but tax on the location's counter charges is added at pickup
 * - "partial": the location's charges aren't confirmed or something couldn't be priced
 */
export function estimateHeadline(e: Estimate): "complete" | "plus-tax" | "partial" {
  if (e.locationCharges !== "known" || !e.complete) return "partial";
  return e.locationFeesExcludeTax ? "plus-tax" : "complete";
}
