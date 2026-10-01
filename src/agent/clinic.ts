export type DayKey =
  | "hetfo"
  | "kedd"
  | "szerda"
  | "csutortok"
  | "pentek"
  | "szombat"
  | "vasarnap";

export interface OpeningSlot {
  open: string;
  close: string;
}

export const DAY_LABELS: Record<DayKey, string> = {
  hetfo: "hétfő",
  kedd: "kedd",
  szerda: "szerda",
  csutortok: "csütörtök",
  pentek: "péntek",
  szombat: "szombat",
  vasarnap: "vasárnap",
};

/** Index matches `Date#getDay()` (0 = Sunday). */
export const DAY_ORDER: DayKey[] = [
  "vasarnap",
  "hetfo",
  "kedd",
  "szerda",
  "csutortok",
  "pentek",
  "szombat",
];

export const CLINIC = {
  name: "Mosoly Dent Fogászat",
  shortName: "Mosoly Dent",
  city: "Budapest",
  address: "1117 Budapest, Dummy u. 1.",
  agentName: "Anna",
  timeZone: "Europe/Budapest",
  hours: {
    hetfo: { open: "08:00", close: "18:00" },
    kedd: { open: "08:00", close: "18:00" },
    szerda: { open: "08:00", close: "18:00" },
    csutortok: { open: "08:00", close: "18:00" },
    pentek: { open: "08:00", close: "18:00" },
    szombat: { open: "09:00", close: "13:00" },
    vasarnap: null,
  } satisfies Record<DayKey, OpeningSlot | null>,
  hoursSummary: "hétfőtől péntekig 8 és 18 óra között, szombaton 9 és 13 óra között",
  services: [
    "fogkőlevétel",
    "tömések",
    "fogfehérítés",
    "fogszabályozás konzultáció",
  ],
  faq: {
    parking:
      "A rendelő előtt fizetős utcai parkolás van, az udvarban pedig két vendégparkolót tudunk biztosítani előzetes jelzés alapján.",
    tb: "Magánrendelő vagyunk, TB-finanszírozott ellátást nem nyújtunk, minden kezelés térítéses.",
    payment: "Készpénzzel és bankkártyával is lehet fizetni a rendelőben.",
    address: "A rendelő címe: 1117 Budapest, Dummy utca 1.",
  },
} as const;

export type ClinicHours = typeof CLINIC.hours;
