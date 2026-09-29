/** What the Help drawer gets from /api/help. Shared by the route and the client drawer. */
export interface HelpLocationOption {
  id: string;
  /** "San Juan Airport (SJU)" */
  label: string;
}

export interface HelpAnswer {
  /** TSD policy category, e.g. "CANCELLATION". */
  k: string;
  question: string;
  answer: string;
  /** The category's name on the rental-terms page, for "From SJU's rental terms · Cancellation". */
  source: string;
}

export interface HelpLocation {
  id: string;
  name: string;
  /** IATA code for an airport location. */
  code?: string;
  phone?: string;
  /** "Shuttle from the terminal · Open 8:00 AM – 8:00 PM today" */
  meta: string;
  termsHref: string;
}

export interface HelpPayload {
  locations: HelpLocationOption[];
  location?: HelpLocation;
  /** null when the location's terms couldn't be loaded (say so, give the phone). */
  answers?: HelpAnswer[] | null;
}
