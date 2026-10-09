import { formatDate, formatMoney, formatTime } from "@/lib/i18n/format";

/**
 * The booking confirmation and cancellation emails, as Advantage approved them (2026-10-07,
 * advantagexride/mockup/emails): email HTML (tables, inline styles, 600px) plus a plain-text part.
 * Every value from TSD or the customer is escaped.
 */

export type EmailLang = "en" | "es";

export interface EmailLocation {
  name: string;
  address?: string;
  phone: string;
  pickup: "terminal" | "shuttle" | "city";
  /** The location's own directions, when its content sheet has them. */
  directions?: string;
}

export interface ConfirmationData {
  lang: EmailLang;
  confirmation: string;
  firstName?: string;
  location: EmailLocation;
  pickup?: { date: string; time: string };
  dropoff?: { date: string; time: string };
  car?: { name?: string; className?: string; classCode?: string; seats?: number; automatic?: boolean; photoUrl?: string };
  /** TSD's estimate, in cents. */
  total?: { amount: number; currency: string };
  links: { manage: string; terms: string; site: string; privacy: string };
  logoUrl: string;
}

export interface CancellationData {
  lang: EmailLang;
  confirmation: string;
  locationName: string;
  phone: string;
  links: { book: string; site: string; privacy: string };
  logoUrl: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const BLUE = "#0033A0";
const INK = "#0B0D13";
const MUTED = "#5A6275";
const LINE = "#E3E6EE";
const BG = "#F4F6FA";
const TINT = "#E6ECF8";
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const DISPLAY = "Archivo,'Arial Black','Segoe UI',Helvetica,Arial,sans-serif";

const COPY = {
  en: {
    subjectConfirm: (c: string) => `Your Advantage booking is confirmed – ${c}`,
    subjectCancel: (c: string) => `Your Advantage reservation ${c} is cancelled`,
    preConfirm: (when: string) => `Your booking is confirmed${when ? `. Pick-up ${when}` : ""}. Pay at pickup.`,
    preCancel: (c: string) => `Your reservation ${c} is cancelled.`,
    kicker: "Booking confirmed",
    hello: (n?: string) => (n ? `You’re all set, ${n}.` : "You’re all set."),
    sub: "Your car is reserved. Nothing has been charged: you pay at pickup.",
    confNo: "Confirmation number",
    pickupH: "Pick-up",
    returnH: "Return",
    pickupKind: { terminal: "Counter in terminal", shuttle: "Shuttle from terminal", city: "City location" },
    orSimilar: "or similar",
    seats: (n: number) => `${n} seats`,
    auto: "Automatic",
    manual: "Manual",
    total: "Estimated total",
    payAt: "Pay at pickup",
    taxNote: "Taxes on the location’s charges are added at the counter.",
    dep: "Deposit at pickup",
    depD: "A hold on the driver’s card, released after you return the car.",
    depLink: "See terms and conditions",
    next: "Next steps",
    s1t: "Before you travel",
    s1: "Make sure your driver’s license is valid and bring a credit or debit card in the driver’s name.",
    s2t: { terminal: "When you land", shuttle: "When you land", city: "Getting there" },
    s2: {
      terminal: "Our counter is in the terminal.",
      shuttle: "Take the shuttle from the terminal to our office.",
      city: "Our office is at the address above.",
    },
    findUs: (p: string) => `Need help finding us? Call ${p}.`,
    s3t: "At the counter",
    s3: "Show your license, your card and this confirmation number.",
    s4t: "Plans changed?",
    s4: "Change or cancel online any time before pick-up.",
    manage: "Manage booking",
    terms: "Rental terms",
    help: "Questions? Call us at",
    helpTail: "We’re happy to help.",
    foot: "You’re receiving this email because you booked a car at advantage.com.",
    privacy: "Privacy",
    xH1: "Your reservation is cancelled.",
    xSub: "Your Advantage reservation has been canceled. We’re sorry your plans changed and that we won’t be seeing you this time.",
    xSub2: "Thank you for choosing Advantage. We hope to welcome you back in the near future and look forward to being part of your next journey!",
    xStatus: "Cancelled",
    xAgain: "Ready for your next trip?",
    bookAgain: "Book again",
  },
  es: {
    subjectConfirm: (c: string) => `Tu reserva de Advantage está confirmada – ${c}`,
    subjectCancel: (c: string) => `Tu reserva de Advantage ${c} está cancelada`,
    preConfirm: (when: string) => `Tu reserva está confirmada${when ? `. Recogida: ${when}` : ""}. Pagas al recoger.`,
    preCancel: (c: string) => `Tu reserva ${c} está cancelada.`,
    kicker: "Reserva confirmada",
    hello: (n?: string) => (n ? `¡Todo listo, ${n}!` : "¡Todo listo!"),
    sub: "Tu auto está reservado. No se te ha cobrado nada; pagarás al recogerlo.",
    confNo: "Número de confirmación",
    pickupH: "Recogida",
    returnH: "Devolución",
    pickupKind: { terminal: "Mostrador en la terminal", shuttle: "Servicio de transporte desde la terminal", city: "Oficina en la ciudad" },
    orSimilar: "o similar",
    seats: (n: number) => `${n} asientos`,
    auto: "Automático",
    manual: "Manual",
    total: "Total estimado",
    payAt: "Pagas al recoger",
    taxNote: "Los impuestos sobre los cargos de la ubicación se suman en el mostrador.",
    dep: "Depósito al momento de recoger el vehículo",
    depD: "Se realizará una retención en la tarjeta del conductor, que se liberará al devolver el vehículo.",
    depLink: "Ver términos y condiciones",
    next: "Próximos pasos",
    s1t: "Antes de viajar",
    s1: "Verifica que tu licencia de conducir esté vigente y lleve una tarjeta de crédito o débito a nombre del conductor.",
    s2t: { terminal: "Al aterrizar", shuttle: "Al aterrizar", city: "Cómo llegar" },
    s2: {
      terminal: "Nuestro mostrador está en la terminal.",
      shuttle: "Toma el servicio de transporte desde la terminal hasta nuestra oficina.",
      city: "Nuestra oficina está en la dirección de arriba.",
    },
    findUs: (p: string) => `¿Necesitas ayuda para encontrarnos? Llama al ${p}.`,
    s3t: "En el mostrador",
    s3: "Muestra tu licencia, tu tarjeta y este número de confirmación.",
    s4t: "¿Cambiaron tus planes?",
    s4: "Cambia o cancela en línea cuando quieras antes de la recogida.",
    manage: "Gestionar reserva",
    terms: "Términos de renta",
    help: "¿Preguntas? Llámanos al",
    helpTail: "Con gusto te ayudamos.",
    foot: "Recibes este correo porque reservaste un auto en advantage.com.",
    privacy: "Privacidad",
    xH1: "Tu reserva está cancelada.",
    xSub: "Tu reserva con Advantage ha sido cancelada. Lamentamos que tus planes hayan cambiado y que en esta ocasión no podamos atenderte.",
    xSub2: "Gracias por elegir Advantage. Esperamos darte la bienvenida muy pronto y ser parte de tu próximo viaje.",
    xStatus: "Cancelada",
    xAgain: "¿Listo para tu próximo viaje?",
    bookAgain: "Reservar de nuevo",
  },
} as const;

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const e = escapeHtml;

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** A button that holds in Outlook: colour and (mso) padding on the cell, padding on the link elsewhere. */
function button(label: string, href: string, primary = true): string {
  const [bg, fg, border] = primary ? [BLUE, "#FFFFFF", BLUE] : ["#FFFFFF", BLUE, LINE];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td bgcolor="${bg}" style="background:${bg};border:1px solid ${border};border-radius:10px;mso-padding-alt:12px 22px"><a href="${e(href)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:${fg};text-decoration:none;border-radius:10px">${e(label)}</a></td></tr></table>`;
}

function step(n: number, title: string, bodyHtml: string, extra = ""): string {
  return `<tr><td style="padding:0 0 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="40" valign="top"><div style="width:28px;height:28px;border-radius:14px;background:${TINT};color:${BLUE};font:700 14px/28px ${FONT};text-align:center">${n}</div></td>
<td valign="top" style="font:15px/1.55 ${FONT};color:${INK}"><div style="font:700 15px ${FONT};margin:3px 0 3px">${e(title)}</div><div style="color:${MUTED}">${bodyHtml}</div>${extra}</td>
</tr></table></td></tr>`;
}

function phoneLink(phone: string): string {
  return `<a href="${e(telHref(phone))}" style="color:${BLUE};font-weight:600;text-decoration:none;white-space:nowrap">${e(phone)}</a>`;
}

function shell(lang: EmailLang, preheader: string, logoUrl: string, rows: string, foot: { site: string; privacy: string; phone: string }): string {
  const t = COPY[lang];
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>Advantage Rent A Car</title>
<style>
body{margin:0;padding:0;background:${BG}}
@media (max-width:620px){
.px{padding-left:20px!important;padding-right:20px!important}
.col{display:block!important;width:100%!important;padding:0 0 14px!important}
.h1{font-size:26px!important}
.conf{font-size:24px!important}
.btn a{display:block!important;text-align:center}
.btn td{display:block!important;padding:0 0 10px!important}
.carcell{width:96px!important}.carimg{width:86px!important;height:auto!important}
}
</style></head>
<body style="margin:0;padding:0;background:${BG}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(preheader)}${"&zwnj;&nbsp;".repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${BG}" style="background:${BG}"><tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid ${LINE}">
<tr><td class="px" style="padding:22px 32px;border-bottom:1px solid ${LINE}"><img src="${e(logoUrl)}" width="150" height="38" alt="Advantage Car Rental" style="display:block;border:0"></td></tr>
${rows}
<tr><td class="px" bgcolor="${BG}" style="padding:20px 32px;background:${BG};border-top:1px solid ${LINE};font:13px/1.6 ${FONT};color:${MUTED}">
${e(t.foot)}<br><br>
<b style="color:${INK}">Advantage Rent A Car</b> · <a href="${e(foot.site)}" style="color:${BLUE}">advantage.com</a> · <a href="${e(foot.privacy)}" style="color:${BLUE}">${e(t.privacy)}</a> · <a href="${e(telHref(foot.phone))}" style="color:${MUTED};text-decoration:none">${e(foot.phone)}</a>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

/** "Before you travel:" but "Plans changed?" (no colon after a question). */
const label = (title: string) => (/[?!]$/.test(title) ? title : `${title}:`);

function when(v: { date: string; time: string } | undefined, lang: EmailLang): string {
  return v ? `${formatDate(v.date, lang)} · ${formatTime(v.time, lang)}` : "—";
}

export function confirmationEmail(d: ConfirmationData): RenderedEmail {
  const t = COPY[d.lang];
  const pickupWhen = d.pickup ? when(d.pickup, d.lang) : "";
  const hero = `<tr><td class="px" bgcolor="${BLUE}" style="padding:30px 32px 28px;background:${BLUE};color:#FFFFFF">
<div style="font:600 12px ${FONT};letter-spacing:.08em;text-transform:uppercase;color:#C9D6F5">${e(t.kicker)}</div>
<h1 class="h1" style="font:800 30px/1.15 ${DISPLAY};margin:8px 0 8px;color:#FFFFFF">${e(t.hello(d.firstName))}</h1>
<div style="font:15px/1.55 ${FONT};color:#E6ECF8">${e(t.sub)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td style="background:#FFFFFF;border-radius:12px;padding:12px 18px">
<div style="font:600 11px ${FONT};letter-spacing:.08em;text-transform:uppercase;color:${MUTED}">${e(t.confNo)}</div>
<div class="conf" style="font:800 28px/1.2 ${DISPLAY};color:${BLUE};letter-spacing:.04em">${e(d.confirmation)}</div>
</td></tr></table>
</td></tr>`;
  const classLabel =
    [
      d.car?.className,
      d.car?.classCode,
      d.car?.seats ? t.seats(d.car.seats) : undefined,
      d.car?.automatic === undefined ? undefined : d.car.automatic ? t.auto : t.manual,
    ]
      .filter(Boolean)
      .join(" · ") || undefined;
  const carName = d.car?.name ? `${d.car.name} ${t.orSimilar}` : classLabel;
  const carRow = carName
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr>
${d.car?.photoUrl ? `<td class="carcell" width="150" valign="middle"><img class="carimg" src="${e(d.car.photoUrl)}" width="140" alt="" style="display:block;border:0;border-radius:8px"></td>` : ""}
<td valign="middle" style="font:15px/1.5 ${FONT};color:${INK}"><b style="font-size:16px">${e(carName)}</b>${d.car?.name && classLabel ? `<br><span style="color:${MUTED};font-size:14px">${e(classLabel)}</span>` : ""}</td>
</tr></table>`
    : "";
  const trip = `<tr><td class="px" style="padding:26px 32px 6px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="col" width="50%" valign="top" style="padding-right:12px;font:15px/1.5 ${FONT};color:${INK}"><div style="font:600 12px ${FONT};letter-spacing:.06em;text-transform:uppercase;color:${MUTED}">${e(t.pickupH)}</div><div style="font:700 17px ${FONT};margin-top:4px">${e(when(d.pickup, d.lang))}</div></td>
<td class="col" width="50%" valign="top" style="padding-left:12px;font:15px/1.5 ${FONT};color:${INK}"><div style="font:600 12px ${FONT};letter-spacing:.06em;text-transform:uppercase;color:${MUTED}">${e(t.returnH)}</div><div style="font:700 17px ${FONT};margin-top:4px">${e(when(d.dropoff, d.lang))}</div></td>
</tr></table>
<div style="margin-top:14px;padding:14px 16px;border:1px solid ${LINE};border-radius:12px;font:14px/1.55 ${FONT};color:${INK}">
<b>${e(d.location.name)}</b><br>
<span style="color:${MUTED}">${d.location.address ? `${e(d.location.address)}<br>` : ""}${e(t.pickupKind[d.location.pickup])} · </span>${phoneLink(d.location.phone)}
</div>
${carRow}
</td></tr>`;
  // The deposit and its terms link always show; the total only when TSD gave one.
  const totalRows = d.total
    ? `<tr><td style="font:700 16px ${FONT}">${e(t.total)}</td><td align="right" style="font:800 22px ${DISPLAY};color:${BLUE}">${e(formatMoney(d.total.amount, d.total.currency, d.lang))}</td></tr>
<tr><td colspan="2" style="color:${MUTED};padding-top:2px;padding-bottom:12px;border-bottom:1px solid ${LINE}"><b style="color:#0F7B4C">${e(t.payAt)}</b> · ${e(t.taxNote)}</td></tr>`
    : "";
  const price = `<tr><td class="px" style="padding:14px 32px 4px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${BG}" style="background:${BG};border-radius:12px"><tr><td style="padding:16px 18px;font:14px/1.5 ${FONT};color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${totalRows}
<tr><td colspan="2" style="padding-top:${d.total ? 12 : 0}px;font-weight:600">${e(t.dep)}</td></tr>
<tr><td colspan="2" style="color:${MUTED}">${e(t.depD)} <a href="${e(d.links.terms)}" style="color:${BLUE};font-weight:600">${e(t.depLink)}</a></td></tr>
</table>
</td></tr></table>
</td></tr>`;
  const findUs = d.location.directions?.trim() || `${t.s2[d.location.pickup]} ${t.findUs(d.location.phone)}`;
  const findUsHtml = e(findUs).replace(/\n+/g, "<br>");
  const buttons = `<table role="presentation" class="btn" cellpadding="0" cellspacing="0" style="margin-top:10px"><tr>
<td style="padding-right:10px">${button(t.manage, d.links.manage)}</td><td>${button(t.terms, d.links.terms, false)}</td></tr></table>`;
  const next = `<tr><td class="px" style="padding:26px 32px 8px">
<h2 style="font:800 20px ${DISPLAY};color:${INK};margin:0 0 16px">${e(t.next)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${step(1, t.s1t, e(t.s1))}
${step(2, t.s2t[d.location.pickup], findUsHtml)}
${step(3, t.s3t, e(t.s3))}
${step(4, t.s4t, e(t.s4), buttons)}
</table>
</td></tr>
<tr><td class="px" style="padding:4px 32px 26px;font:14px/1.6 ${FONT};color:${MUTED}">${e(t.help)} ${phoneLink(d.location.phone)}. ${e(t.helpTail)}</td></tr>`;

  const html = shell(d.lang, t.preConfirm(pickupWhen), d.logoUrl, hero + trip + price + next, { site: d.links.site, privacy: d.links.privacy, phone: d.location.phone });
  const text = [
    t.hello(d.firstName),
    t.sub,
    "",
    `${t.confNo}: ${d.confirmation}`,
    `${t.pickupH}: ${when(d.pickup, d.lang)}`,
    `${t.returnH}: ${when(d.dropoff, d.lang)}`,
    [d.location.name, d.location.address, `${t.pickupKind[d.location.pickup]} · ${d.location.phone}`].filter(Boolean).join("\n"),
    [carName, d.car?.name ? classLabel : undefined].filter(Boolean).join("\n"),
    d.total ? `${t.total}: ${formatMoney(d.total.amount, d.total.currency, d.lang)} (${t.payAt})` : "",
    `${t.dep}: ${t.depD}`,
    `${t.depLink}: ${d.links.terms}`,
    "",
    `${t.next}`,
    `1. ${label(t.s1t)} ${t.s1}`,
    `2. ${label(t.s2t[d.location.pickup])} ${findUs}`,
    `3. ${label(t.s3t)} ${t.s3}`,
    `4. ${label(t.s4t)} ${t.s4}`,
    `${t.manage}: ${d.links.manage}`,
    "",
    `${t.help} ${d.location.phone}. ${t.helpTail}`,
    "",
    t.foot,
    `${d.links.site} · ${t.privacy}: ${d.links.privacy}`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");
  return { subject: t.subjectConfirm(d.confirmation), html, text };
}

export function cancellationEmail(d: CancellationData): RenderedEmail {
  const t = COPY[d.lang];
  const hero = `<tr><td class="px" bgcolor="${TINT}" style="padding:32px 32px 28px;background:${TINT};color:${INK}">
<h1 class="h1" style="font:800 30px/1.15 ${DISPLAY};margin:0 0 12px;color:${INK}">${e(t.xH1)}</h1>
<div style="font:15px/1.6 ${FONT};color:#3A4256">${e(t.xSub)}</div>
<div style="font:15px/1.6 ${FONT};color:#3A4256;margin-top:10px">${e(t.xSub2)}</div>
</td></tr>`;
  const body = `<tr><td class="px" style="padding:24px 32px 6px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:12px"><tr><td style="padding:16px 18px;font:15px/1.6 ${FONT};color:${INK}">
<div style="font:600 12px ${FONT};letter-spacing:.06em;text-transform:uppercase;color:${MUTED}">${e(t.confNo)}</div>
<div style="font:800 22px/1.3 ${DISPLAY};color:${INK};letter-spacing:.03em">${e(d.confirmation)}</div>
<div style="margin-top:6px">${e(d.locationName)} – <b style="color:#B42318">${e(t.xStatus)}</b></div>
</td></tr></table>
</td></tr>
<tr><td class="px" style="padding:22px 32px 6px;font:15px/1.5 ${FONT};color:${INK}">
<div style="font:700 16px ${FONT};margin-bottom:12px">${e(t.xAgain)}</div>
<table role="presentation" class="btn" cellpadding="0" cellspacing="0"><tr><td>${button(t.bookAgain, d.links.book)}</td></tr></table>
</td></tr>
<tr><td class="px" style="padding:18px 32px 26px;font:14px/1.6 ${FONT};color:${MUTED}">${e(t.help)} ${phoneLink(d.phone)}. ${e(t.helpTail)}</td></tr>`;
  const html = shell(d.lang, t.preCancel(d.confirmation), d.logoUrl, hero + body, { site: d.links.site, privacy: d.links.privacy, phone: d.phone });
  const text = [
    t.xH1,
    t.xSub,
    t.xSub2,
    "",
    `${t.confNo}: ${d.confirmation}`,
    `${d.locationName} – ${t.xStatus}`,
    "",
    `${t.xAgain} ${d.links.book}`,
    `${t.help} ${d.phone}. ${t.helpTail}`,
    "",
    t.foot,
    `${d.links.site} · ${t.privacy}: ${d.links.privacy}`,
  ].join("\n");
  return { subject: t.subjectCancel(d.confirmation), html, text };
}
