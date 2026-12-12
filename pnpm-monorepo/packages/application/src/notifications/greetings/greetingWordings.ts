import { BIRTHDAY_FALLBACK_WORDING, getInGameYear } from "@sam-monorepo/domain";

/**
 * The greetings pick one of their wordings for each citizen, so that a citizen
 * does not read the same sentence every year. A greeting keeps no memory of
 * the previous year, thus the same wording can occur twice in sequence. The
 * payload carries the picked wording, so that the on-site row shows the same
 * text as the web push notification.
 */
export const BIRTHDAY_WORDINGS = [
  BIRTHDAY_FALLBACK_WORDING,
  {
    title: "Herzlichen Glückwunsch zum Geburtstag!",
    body: "Wir wünschen dir alles Gute und ein weiteres Jahr voller sanfter Landungen.",
  },
  {
    title: "Alles Gute!",
    body: "Lass dich feiern. Das Verse kommt heute auch mal ohne dich aus.",
  },
  {
    title: "Ein Hoch auf dich!",
    body: "Zum Geburtstag wünschen wir dir nur das Beste und immer volle Tanks.",
  },
  {
    title: "Die Crew gratuliert!",
    body: "Alles Gute zum Geburtstag. Schön, dass du an Bord bist.",
  },
  {
    title: "o7, Citizen!",
    body: "Alles Gute zum Geburtstag. Die ganze Org salutiert dir heute.",
  },
  {
    title: "Auf dein neues Jahr!",
    body: "Möge dein Quantum-Antrieb immer kalibriert und dein Kurs immer frei sein.",
  },
  {
    title: "Feiertag im Stanton-System!",
    body: "Heute ist dein Ehrentag. Lass es dir gut gehen, Citizen.",
  },
  {
    title: "Herzlichen Glückwunsch!",
    body: "Wir wünschen dir ein Jahr ohne 30k und mit immer freier Landeplattform.",
  },
  {
    title: "Happy Birthday, Citizen!",
    body: "Mögen all deine Claims sofort durchgehen und deine Fracht heil ankommen.",
  },
  {
    title: "Ein Toast auf dich!",
    body: "Die erste Runde geht heute aufs Haus, irgendwo zwischen New Babbage und Area18.",
  },
  {
    title: "Glückwunsch, Pilot!",
    body: "Wir wünschen dir einen großartigen Tag und freie Bahn bis nach Terra.",
  },
  {
    title: "Alles Gute, Commander!",
    body: "Mögen deine Aufzüge heute immer kommen und deine Türen sich öffnen.",
  },
  {
    title: "Dein Hangar ist reserviert!",
    body: "Herzlichen Glückwunsch zum Geburtstag. Wir wünschen dir einen großartigen Tag.",
  },
  {
    title: "Ein Jahr weiter!",
    body: "Möge dein Med-Bed heute unbenutzt bleiben und dein Schiff ohne Kratzer.",
  },
  {
    title: "Ruhige Sprünge!",
    body: "Alles Gute zum Geburtstag. Wir wünschen dir eine sichere Reise durch den Aaron Halo.",
  },
  {
    title: "Party auf Daymar!",
    body: "Heute ist dein Tag. Wir wünschen dir einen unvergesslichen Geburtstag.",
  },
  {
    title: "Salut, Citizen!",
    body: "Alles Gute zum Geburtstag. Heute gehört dir das ganze System.",
  },
  {
    title: "Grüße aus Pyro!",
    body: "Sogar im gefährlichsten System wird heute für dich gefeiert.",
  },
  {
    title: "Volle Kraft voraus!",
    body: "Wir wünschen dir ein neues Lebensjahr mit gutem Kurs und stabilen Servern.",
  },
] as const;

export const WELCOME_WORDINGS = [
  {
    title: "Willkommen an Bord!",
    body: "Schön, dass du da bist. Im SAM findest du Events, Flotte und mehr. Mit „Erste Schritte“ lernst du es kennen.",
  },
  {
    title: "o7, Citizen!",
    body: "Willkommen in der Org. Unter „Erste Schritte“ zeigen dir kurze Touren, wie das SAM funktioniert.",
  },
  {
    title: "Schön, dass du da bist!",
    body: "Dein Hangar im SAM ist bereit. Starte mit „Erste Schritte“ und lerne Events und Flotte kennen.",
  },
  {
    title: "Willkommen in der Crew!",
    body: "Ab heute fliegst du mit uns. „Erste Schritte“ bringt dich schnell auf Kurs.",
  },
  {
    title: "Andockerlaubnis erteilt!",
    body: "Willkommen im SAM. Mit „Erste Schritte“ findest du dich hier schnell zurecht.",
  },
  {
    title: "Neuer Pilot an Bord!",
    body: "Willkommen in der Org. Ein kurzer Rundflug mit „Erste Schritte“ zeigt dir Events, Flotte und dein Profil.",
  },
  {
    title: "Quantum-Sprung geglückt!",
    body: "Du bist angekommen. Willkommen im SAM! Mit „Erste Schritte“ lernst du die wichtigsten Bereiche kennen.",
  },
  {
    title: "Kurs gesetzt!",
    body: "Willkommen in der Org. Dein erstes Ziel: „Erste Schritte“. Dort lernst du das SAM in wenigen Minuten kennen.",
  },
  {
    title: "Die Crew begrüßt dich!",
    body: "Willkommen an Bord. Trag deine Schiffe ein, melde dich zu Events an und schau bei „Erste Schritte“ vorbei.",
  },
  {
    title: "Startfreigabe erteilt!",
    body: "Willkommen im SAM. Mit „Erste Schritte“ machst du dich in wenigen Minuten startklar.",
  },
] as const;

export const NEW_YEAR_WORDINGS = [
  (inGameYear: number) => ({
    title: "Frohes neues Jahr, Citizen!",
    body: `Willkommen in ${inGameYear}. Wir wünschen dir ein Jahr voller sanfter Landungen.`,
  }),
  (inGameYear: number) => ({
    title: `Willkommen in ${inGameYear}!`,
    body: "Ein neues Jahr, ein neues Verse. Auf viele gemeinsame Flüge.",
  }),
  (inGameYear: number) => ({
    title: "o7 zum Jahreswechsel!",
    body: `Die ganze Org salutiert dir. Auf ein großartiges ${inGameYear}.`,
  }),
  (inGameYear: number) => ({
    title: "Ein neues Jahr im Stanton-System!",
    body: `Frohes neues Jahr ${inGameYear}. Möge dein Kurs immer frei sein.`,
  }),
  (inGameYear: number) => ({
    title: `Auf ${inGameYear}!`,
    body: "Wir wünschen dir ein Jahr ohne 30k und mit immer freier Landeplattform.",
  }),
  (inGameYear: number) => ({
    title: "Prost Neujahr, Pilot!",
    body: `${inGameYear} ist da. Möge dein Quantum-Antrieb kalibriert und dein Tank voll sein.`,
  }),
  (inGameYear: number) => ({
    title: "Die Crew wünscht ein frohes neues Jahr!",
    body: `Schön, dass du auch ${inGameYear} an Bord bist.`,
  }),
  (inGameYear: number) => ({
    title: "Frohes neues Jahr!",
    body: `Möge ${inGameYear} dir volle Frachträume und Claims bringen, die sofort durchgehen.`,
  }),
  (inGameYear: number) => ({
    title: "Ein neues Jahr, ein neuer Kurs!",
    body: `Wir wünschen dir für ${inGameYear} freie Bahn bis nach Terra.`,
  }),
  (_inGameYear: number) => ({
    title: "Feuerwerk über Orison!",
    body: "Frohes neues Jahr. Heute leuchtet das ganze Verse für dich.",
  }),
  (inGameYear: number) => ({
    title: "Grüße aus Pyro!",
    body: `Auch im gefährlichsten System wird ${inGameYear} gefeiert. Frohes neues Jahr!`,
  }),
  (inGameYear: number) => ({
    title: `${inGameYear} ist gelandet!`,
    body: "Wir wünschen dir ein Jahr mit stabilen Servern und ruhigen Sprüngen.",
  }),
  (inGameYear: number) => ({
    title: "Der Countdown ist vorbei!",
    body: `Willkommen in ${inGameYear}. Auf ein Jahr ohne Kratzer am Schiff.`,
  }),
  (inGameYear: number) => ({
    title: "Frohes neues Jahr, Commander!",
    body: `Mögen deine Aufzüge in ${inGameYear} immer kommen und deine Türen sich öffnen.`,
  }),
  (inGameYear: number) => ({
    title: "Auf ein neues Jahr voller Sprünge!",
    body: `Frohes neues Jahr ${inGameYear}. Ruhige Reise durch den Aaron Halo.`,
  }),
  (inGameYear: number) => ({
    title: "Party auf Daymar!",
    body: `Das neue Jahr ist da. Wir wünschen dir ein unvergessliches ${inGameYear}.`,
  }),
  (inGameYear: number) => ({
    title: `Die erste Runde in ${inGameYear} geht aufs Haus!`,
    body: "Irgendwo zwischen New Babbage und Area18. Frohes neues Jahr!",
  }),
  (inGameYear: number) => ({
    title: `Volle Kraft voraus in ${inGameYear}!`,
    body: "Wir wünschen dir ein neues Jahr mit gutem Kurs und guter Crew.",
  }),
  (inGameYear: number) => ({
    title: "Frohes neues Jahr, Citizen!",
    body: `Möge dein Med-Bed in ${inGameYear} unbenutzt bleiben.`,
  }),
  (inGameYear: number) => ({
    title: `Ein Hoch auf ${inGameYear}!`,
    body: "Frohes neues Jahr. Schön, dass du Teil der Org bist.",
  }),
] as const;

export const buildNewYearWording = (realYear: number, index: number) =>
  (NEW_YEAR_WORDINGS[index] ?? NEW_YEAR_WORDINGS[0])(getInGameYear(realYear));

const pickIndex = (length: number) => Math.floor(Math.random() * length);

export const pickNewYearWording = (realYear: number) =>
  buildNewYearWording(realYear, pickIndex(NEW_YEAR_WORDINGS.length));

export const pickBirthdayWording = () =>
  BIRTHDAY_WORDINGS[pickIndex(BIRTHDAY_WORDINGS.length)] ??
  BIRTHDAY_FALLBACK_WORDING;

export const pickWelcomeWording = () =>
  WELCOME_WORDINGS[pickIndex(WELCOME_WORDINGS.length)] ?? WELCOME_WORDINGS[0];
