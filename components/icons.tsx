import Image from "next/image";
import type { SVGProps } from "react";
import type { ClassPhoto } from "@/lib/fleet/photos";

type P = SVGProps<SVGSVGElement>;

function Svg({ children, ...p }: P) {
  return (
    <svg
      viewBox="0 0 24 24"
      // Icon-sized unless the CSS sizes it: an unsized icon fills its box (the "big gray clock").
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...p}
    >
      {children}
    </svg>
  );
}

export const Icon = {
  seat: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="7" r="3.2" />
      <path d="M5.5 20a6.5 6.5 0 0113 0" />
    </Svg>
  ),
  bag: (p: P) => (
    <Svg {...p}>
      <rect x="6" y="8" width="12" height="12" rx="2" />
      <path d="M9 8V6a3 3 0 016 0v2" />
    </Svg>
  ),
  gear: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.6v3M12 18.4v3M4.3 7l2.6 1.5M17.1 15.5l2.6 1.5M4.3 17l2.6-1.5M17.1 8.5l2.6-1.5" />
    </Svg>
  ),
  fuel: (p: P) => (
    <Svg {...p}>
      <path d="M4 20V5a2 2 0 012-2h7a2 2 0 012 2v15" />
      <path d="M3 20h13M15 9h2a2 2 0 012 2v5a1.5 1.5 0 003 0V8l-3-3" />
      <path d="M7 7h5" />
    </Svg>
  ),
  user: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0114 0" />
    </Svg>
  ),
  bus: (p: P) => (
    <Svg {...p}>
      <rect x="4" y="3" width="16" height="15" rx="2" />
      <path d="M4 11h16M8 21v-3M16 21v-3M7.5 14.5h.01M16.5 14.5h.01" />
    </Svg>
  ),
  card: (p: P) => (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </Svg>
  ),
  check: (p: P) => (
    <Svg {...p}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  ),
  lock: (p: P) => (
    <Svg {...p}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" />
    </Svg>
  ),
  pin: (p: P) => (
    <Svg {...p}>
      <path d="M12 21c4.5-4.2 7-7.6 7-11a7 7 0 10-14 0c0 3.4 2.5 6.8 7 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </Svg>
  ),
  info: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </Svg>
  ),
  clock: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Svg>
  ),
  phone: (p: P) => (
    <Svg {...p}>
      <path d="M6 3.5h3.2l1.6 4.2-2 1.3a11 11 0 004.7 4.7l1.3-2 4.2 1.6V17a2.5 2.5 0 01-2.7 2.5A15.5 15.5 0 013.5 6.2 2.5 2.5 0 016 3.5z" />
    </Svg>
  ),
  shield: (p: P) => (
    <Svg {...p}>
      <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    </Svg>
  ),
  refresh: (p: P) => (
    <Svg {...p}>
      <path d="M20 11a8 8 0 10-2 5.3" />
      <path d="M20 4v6h-6" />
    </Svg>
  ),
  help: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2" />
      <path d="M12 17h.01" />
    </Svg>
  ),
  moon: (p: P) => (
    <Svg {...p}>
      <path d="M20 13.5A8 8 0 1110.5 4 6.2 6.2 0 0020 13.5z" />
    </Svg>
  ),
  sun: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
    </Svg>
  ),
  menu: (p: P) => (
    <Svg {...p}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Svg>
  ),
  close: (p: P) => (
    <Svg {...p}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  ),
};

/**
 * The class's photo on a light plate, or a neutral car silhouette on a dark frame when there
 * is none. Photos carry no visible caption; `caption` is the frame's accessible name (unless
 * decorative) and the visible label under the drawing.
 */
export function CarFrame({
  group,
  caption,
  tag,
  photo,
  eager = false,
  decorative = false,
}: {
  group: string;
  caption: string;
  tag?: string;
  photo?: ClassPhoto;
  /** Above the fold: load now, not lazily (it is often the largest paint on phones). */
  eager?: boolean;
  /** Next to the car's name: hide the frame from screen readers. */
  decorative?: boolean;
}) {
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": caption };
  if (photo) {
    return (
      <div className={`frame photo ${photo.kind}`} {...a11y}>
        <Image
          src={photo.src}
          alt=""
          fill
          sizes="(max-width: 760px) 100vw, (max-width: 1060px) 220px, 260px"
          {...(eager ? ({ loading: "eager", fetchPriority: "high" } as const) : {})}
        />
        {tag ? <span className="tag">{tag}</span> : null}
      </div>
    );
  }
  const path =
    group === "suvs"
      ? "M14 40 L20 40 M100 40 L106 40 M20 40 Q18 28 30 27 L44 27 L54 15 L86 15 L96 27 L100 27 Q102 27 102 32 L102 40 M20 40 L102 40"
      : group === "vans"
        ? "M14 40 L20 40 M100 40 L106 40 M20 40 Q18 26 28 25 L52 25 L58 13 L92 13 L98 25 L100 25 Q102 26 102 32 L102 40 M20 40 L102 40"
        : "M12 41 L20 41 M100 41 L108 41 M20 41 Q18 32 34 30 L48 30 L58 19 L82 19 L92 30 L104 31 Q106 32 106 38 L106 41 M20 41 L106 41";
  return (
    <div className="frame" {...a11y}>
      <svg viewBox="0 0 120 56" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
        <circle cx="38" cy="44" r="8" />
        <circle cx="84" cy="44" r="8" />
      </svg>
      <span className="cap">{caption}</span>
      {tag ? <span className="tag">{tag}</span> : null}
    </div>
  );
}
