/** Canonical Mehy specialist list. Floor, assessment and brain share this order. */
export const MEHY_SPECIALISTS = [
  "SCOUT",
  "FUNDAMENTAL",
  "MACRO",
  "SHILL",
  "WHALE",
  "RUG",
  "CHIEF",
  "SIGNAL",
  "SNIPER",
  "EXIT",
  "RISK",
  "SKEPTIC",
  "JOURNAL"
] as const;

export type MehySpecialist = (typeof MEHY_SPECIALISTS)[number];
