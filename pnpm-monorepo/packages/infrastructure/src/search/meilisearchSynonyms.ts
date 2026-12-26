/**
 * The words that the exact search also finds for a word of the search. The
 * content mixes German and English, and the ships have only their full names.
 *
 * - A synonym works in one direction. For both directions, add two entries.
 * - Write "ss" and not "ß" on the left side, because the search replaces it.
 * - Do not add a word that has a second meaning in the content. For example,
 *   "HH" is a Hammerhead and a Heavy Hitter, and the Headhunters are a faction
 *   and not bounty hunters.
 */
export const CONTENT_SYNONYMS = {
  // Ships
  connie: ["constellation"],
  cutty: ["cutlass"],
  msr: ["mercury"],
  "star runner": ["mercury"],
  bmm: ["merchantman"],
  tali: ["retaliator"],
  "890j": ["890 jump"],
  rsi: ["roberts space industries"],

  // Abbreviations
  roe: ["rules of engagement", "rule of engagement"],
  coc: ["code of conduct"],
  ecm: ["e-war"],
  df: ["dogfight"],
  cz: ["contested zone", "contested zones"],
  ts: ["teamspeak"],
  qed: ["snare"],
  qd: ["dampener"],

  // Combat
  tarnung: ["stealth"],
  luftkampf: ["dogfight"],
  raumkampf: ["dogfight"],
  dogfighting: ["dogfight"],
  täuschkörper: ["countermeasures"],
  gegenmassnahmen: ["countermeasures"],
  aufklärung: ["recon"],
  geschütz: ["turret"],
  turm: ["turret"],
  rakete: ["missile", "missiles"],
  raketen: ["missile", "missiles"],
  entern: ["boarding"],
  staffel: ["squadron"],
  trupp: ["squad"],
  einsatzregeln: ["rules of engagement", "rule of engagement"],
  sandwurm: ["valakkar", "wurm"],

  // Economy
  bergbau: ["mining"],
  bergung: ["salvage"],
  blaupause: ["blueprint", "blueprints"],
  blaupausen: ["blueprint", "blueprints"],
  händler: ["trader", "trading"],
  handel: ["trade", "trading"],
  refinery: ["raffinerie"],
  wirtschaft: ["economics", "eco"],
  schwarzmarkt: ["black market"],
  "black market": ["schwarzmarkt"],

  // Other
  arzt: ["medic", "medics", "medical"],
  sanitäter: ["medic", "medics", "medical"],
  medbett: ["medbed"],
  sprungtor: ["jumpgate"],
  sprungpunkt: ["jumpgate"],
  "jump point": ["jumpgate"],
  kapitän: ["captain"],
  ingenieur: ["engineer", "engineering"],
  urlaub: ["inaktivität"],
  abwesenheit: ["inaktivität"],
  verhaltenskodex: ["code of conduct"],
  instructor: ["ausbilder"],
  leitfaden: ["guide"],
  tastenbelegung: ["keybinds"],
  keybinds: ["tastenbelegung"],
} as const;
