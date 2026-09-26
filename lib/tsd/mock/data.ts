/**
 * Sample data for the mock TSD. Fictional values shaped like REZ Central responses, loosely
 * based on what advantage.com showed for MCO on 2026-09-24. Not Advantage's real setup.
 */

export interface MockLocation {
  id: string;
  name: string;
  type: 0 | 1;
  city: string;
  state?: string;
  stateName?: string;
  zip?: string;
  country: string;
  countryName: string;
  lat: string;
  lng: string;
  phone: string;
  email: string;
  currency: string;
  airport: number;
  shuttleMinutes: number;
  shuttleDistance: number;
  /** HHMM-HHMM, every day. Empty: closed, sent without business hours (how live TSD shows it). */
  hours: string;
  /** This location's own TSD account (returned by REQLOC with ChainCode). */
  customerNumber: string;
  passcode: string;
  /** Confirmation prefix this location issues. */
  prefix: string;
  region: "FL" | "MX";
}

export const MOCK_MASTER = { customerNumber: "MOCK00", passcode: "mock-master" };
export const MOCK_CHAIN_CODE = "ADVMOCK";

export const MOCK_LOCATIONS: MockLocation[] = [
  {
    id: "MCO",
    name: "Orlando International Airport",
    type: 0,
    city: "Orlando",
    state: "FL",
    stateName: "Florida",
    zip: "32822",
    country: "US",
    countryName: "UNITED STATES",
    lat: "28.4312",
    lng: "-81.3081",
    phone: "1-800-777-5500",
    email: "mco@example.com",
    currency: "USD",
    airport: 3,
    shuttleMinutes: 8,
    shuttleDistance: 2,
    hours: "0800-2200",
    customerNumber: "41001",
    passcode: "mock-mco",
    prefix: "WMC",
    region: "FL",
  },
  {
    id: "MIA",
    name: "Miami International Airport",
    type: 1,
    city: "Miami",
    state: "FL",
    stateName: "Florida",
    zip: "33142",
    country: "US",
    countryName: "UNITED STATES",
    lat: "25.7959",
    lng: "-80.2870",
    phone: "1-800-777-5500",
    email: "mia@example.com",
    currency: "USD",
    airport: 3,
    shuttleMinutes: 10,
    shuttleDistance: 3,
    hours: "0700-2300",
    customerNumber: "41002",
    passcode: "mock-mia",
    prefix: "WMI",
    region: "FL",
  },
  {
    id: "CUN",
    name: "Cancun International Airport",
    type: 1,
    city: "Cancun",
    state: "QR",
    stateName: "Quintana Roo",
    zip: "77565",
    country: "MX",
    countryName: "MEXICO",
    lat: "21.0365",
    lng: "-86.8771",
    phone: "1-800-777-5500",
    email: "cun@example.com",
    currency: "USD",
    airport: 3,
    shuttleMinutes: 5,
    shuttleDistance: 1,
    hours: "0700-2300",
    customerNumber: "41003",
    passcode: "mock-cun",
    prefix: "WCU",
    region: "MX",
  },
  {
    // Closed: still Active in the chain, but no business hours (like live TPAADV).
    id: "TPA",
    name: "Tampa International Airport",
    type: 1,
    city: "Tampa",
    state: "FL",
    stateName: "Florida",
    zip: "33607",
    country: "US",
    countryName: "UNITED STATES",
    lat: "27.9755",
    lng: "-82.5332",
    phone: "1-800-777-5500",
    email: "tpa@example.com",
    currency: "USD",
    airport: 3,
    shuttleMinutes: 10,
    shuttleDistance: 2,
    hours: "",
    customerNumber: "41004",
    passcode: "mock-tpa",
    prefix: "WTP",
    region: "FL",
  },
];

/** Company numbers the mock knows per location (live: ADWEB exists at most, not all). */
export const MOCK_COMPANIES: Record<string, string[]> = { MCO: ["ADWEB", "ACME01"], MIA: ["ADWEB"], CUN: [], TPA: ["ADWEB"] };

export interface MockClass {
  code: string;
  desc: string;
  model: string;
  passengers: number;
  luggage: number;
  mpgCity: number;
  mpgHighway: number;
  /** Daily rate per location, in cents. */
  daily: Record<string, number>;
}

export const MOCK_CLASSES: MockClass[] = [
  { code: "ECAR", desc: "Economy 4 Door Automatic With AC", model: "Nissan Versa", passengers: 5, luggage: 2, mpgCity: 32, mpgHighway: 40, daily: { MCO: 960, MIA: 1050, CUN: 700 } },
  { code: "CCAR", desc: "Compact 4 Door Automatic With AC", model: "Toyota Corolla", passengers: 5, luggage: 2, mpgCity: 32, mpgHighway: 41, daily: { MCO: 960, MIA: 1050, CUN: 954 } },
  { code: "ICAR", desc: "Intermediate 4 Door Automatic With AC", model: "Nissan Altima", passengers: 5, luggage: 3, mpgCity: 27, mpgHighway: 37, daily: { MCO: 985, MIA: 1100 } },
  { code: "SCAR", desc: "Standard 4 Door Automatic With AC", model: "Volkswagen Jetta", passengers: 5, luggage: 3, mpgCity: 29, mpgHighway: 40, daily: { MCO: 1000, MIA: 1150 } },
  { code: "CFAR", desc: "Compact SUV Automatic With AC", model: "Nissan Kicks", passengers: 5, luggage: 3, mpgCity: 31, mpgHighway: 36, daily: { MCO: 1200, MIA: 1300, CUN: 954 } },
  { code: "IFAR", desc: "Intermediate SUV Automatic With AC", model: "Toyota RAV4", passengers: 5, luggage: 4, mpgCity: 27, mpgHighway: 35, daily: { MCO: 1350, MIA: 1500 } },
  { code: "FFAR", desc: "Full Size SUV Automatic With AC", model: "Toyota Highlander", passengers: 7, luggage: 4, mpgCity: 22, mpgHighway: 29, daily: { MCO: 1657, MIA: 1800 } },
  { code: "SFAR", desc: "Standard SUV Automatic With AC", model: "Nissan Rogue", passengers: 5, luggage: 4, mpgCity: 28, mpgHighway: 35, daily: { MCO: 1809 } },
  { code: "MVAR", desc: "Minivan Automatic With AC", model: "Chrysler Voyager", passengers: 7, luggage: 5, mpgCity: 19, mpgHighway: 28, daily: { MCO: 3439, MIA: 3600 } },
];

export interface MockExtra {
  code: string;
  desc: string;
  /** Cents per day, or per rental when oneTime. */
  amount: number;
  oneTime?: boolean;
  chargeType: string;
  /** Added to every rate at this location (fees), vs. only when requested. */
  auto: boolean;
}

export const MOCK_EXTRAS: Record<MockLocation["region"], MockExtra[]> = {
  FL: [
    { code: "FLSCHG", desc: "FLORIDA SURCHARGE", amount: 200, chargeType: "CUSTOM", auto: true },
    { code: "VLF", desc: "VEHICLE LICENSE FEE", amount: 117, chargeType: "CUSTOM", auto: true },
    { code: "TIRE", desc: "TIRE AND BATTERY FEE", amount: 2, chargeType: "CUSTOM", auto: true },
    { code: "CDW", desc: "COLLISION DAMAGE WAIVER", amount: 2499, chargeType: "DAMAGE WAIVER", auto: false },
    { code: "SLI", desc: "SUPPLEMENTAL LIABILITY", amount: 1499, chargeType: "SLI", auto: false },
    { code: "ADF", desc: "ADDITIONAL DRIVER", amount: 1300, chargeType: "ADDL DRIVER", auto: false },
    { code: "UNDER", desc: "UNDERAGE DRIVER 21-24", amount: 2500, chargeType: "UNDERAGE", auto: false },
    { code: "BABY", desc: "CHILD SEAT", amount: 1200, chargeType: "CUSTOM", auto: false },
  ],
  MX: [
    { code: "CDW", desc: "COLLISION DAMAGE WAIVER", amount: 2200, chargeType: "DAMAGE WAIVER", auto: false },
    // Set up the way live TSD has it (YYZ, LIR): code UAGE, a plain CUSTOM extra.
    { code: "UAGE", desc: "Underage", amount: 1000, chargeType: "CUSTOM", auto: false },
    { code: "ADF", desc: "ADDITIONAL DRIVER", amount: 800, chargeType: "ADDL DRIVER", auto: false },
  ],
};

/** Percent taxes per region, applied in this order (later ones on the running subtotal). */
export const MOCK_TAXES: Record<MockLocation["region"], { desc: string; rate: number; base: "rate" | "subtotal" }[]> = {
  FL: [
    { desc: "CONCESSION FEE", rate: 0.1, base: "rate" },
    { desc: "STATE TAX", rate: 0.065, base: "subtotal" },
  ],
  MX: [{ desc: "IVA", rate: 0.16, base: "subtotal" }],
};

export const MOCK_POLICIES = [
  { lang: "ENGLISH", type: "AGE", text: "Renters must be at least 21. Renters aged 21-24 pay an underage fee." },
  { lang: "ENGLISH", type: "DEPOSIT", text: "A security deposit of up to $500 is held on the renter's credit card." },
  { lang: "SPANISH", type: "AGE", text: "La edad mínima es 21 años. De 21 a 24 años se paga un cargo por conductor joven." },
];

export const MOCK_CARDS = [
  ["AX", "American Express"],
  ["DS", "Discover"],
  ["MC", "Mastercard"],
  ["VI", "Visa"],
] as const;
