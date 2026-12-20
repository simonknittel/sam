"use client";

import { DateTimeInput } from "@/modules/common/components/form/DateTimeInput";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { formatDate } from "@/modules/common/utils/formatDate";
import {
  getLiveWindowStart,
  GrantValidityPreset,
  instantToWallTime,
  LIVE_WINDOW_HOURS,
  ORGANIZATION_TIMEZONE,
  type GrantValidity,
} from "@sam-monorepo/domain";
import { useNow } from "next-intl";
import { useState } from "react";
import {
  ShareGrantFormField,
  ValidityChoice,
  type ShareGrantValidityChoice,
} from "../../utils/shareGrantFormFields";

interface ValidityItem {
  readonly value: ShareGrantValidityChoice;
  readonly label: string;
  readonly hint: string;
}

const SHORT_ITEMS: ValidityItem[] = [
  {
    value: GrantValidityPreset.OneHour,
    label: "1 Stunde",
    hint: "Ab jetzt für 1 Stunde.",
  },
  {
    value: GrantValidityPreset.TwoHours,
    label: "2 Stunden",
    hint: "Ab jetzt für 2 Stunden.",
  },
];

/** Only for the grantee kind "Event-Teilnehmer" */
const EVENT_END_ITEM: ValidityItem = {
  value: GrantValidityPreset.EventEnd,
  label: "Bis zum Ende des Events",
  hint: "Ab jetzt bis zum Ende des Events.",
};

const OTHER_ITEMS: ValidityItem[] = [
  {
    value: GrantValidityPreset.NoEnd,
    label: "Ohne Ende",
    hint: "Ab jetzt, bis du die Freigabe widerrufst.",
  },
  {
    value: ValidityChoice.Custom,
    label: "Zeitraum",
    hint: "Start und Ende selbst festlegen.",
  },
];

/** Only for the change of a grant. The other choices replace its validity. */
const createUnchangedItem = ({
  startsAt,
  endsAt,
}: GrantValidity): ValidityItem => ({
  value: ValidityChoice.Unchanged,
  label: "Unverändert",
  hint: `Start am ${formatDate(startsAt)}, ${endsAt ? `Ende am ${formatDate(endsAt)}` : "ohne Ende"}.`,
});

const VALIDITY_LABEL = "Wie lange?";

const MINUTE_MILLISECONDS = 60_000;

const toWallTime = (time: Date) =>
  instantToWallTime(time, ORGANIZATION_TIMEZONE);

/**
 * The earliest custom start, as a wall time. The input has no seconds, thus
 * the time rounds up to the next minute: then the earliest start is inside
 * the live window (see `findGrantValidityProblem()`). An earlier start of the
 * current grant stays possible.
 */
const getEarliestStart = (now: Date, currentStartsAt: Date | undefined) => {
  const liveWindowStart = new Date(
    Math.ceil(getLiveWindowStart(now).getTime() / MINUTE_MILLISECONDS) *
      MINUTE_MILLISECONDS,
  );

  return toWallTime(
    currentStartsAt && currentStartsAt < liveWindowStart
      ? currentStartsAt
      : liveWindowStart,
  );
};

interface Props {
  /** The validity of the grant that the owner changes. Null for a new grant. */
  readonly currentValidity: GrantValidity | null;
  /**
   * The grantee kind "Event-Teilnehmer": the form offers the end of the
   * event, and selects it for a new grant. The form gives the fields a new key when this
   * changes, thus the choice starts again.
   */
  readonly isEventGrantee: boolean;
}

/** The end of the event, else the shortest preset is the default of a new grant */
const getDefaultChoice = ({
  currentValidity,
  isEventGrantee,
}: Props): ShareGrantValidityChoice => {
  if (currentValidity) return ValidityChoice.Unchanged;

  return isEventGrantee
    ? GrantValidityPreset.EventEnd
    : GrantValidityPreset.OneHour;
};

/**
 * The validity of a live grant or a grant for actions: a preset, or a custom
 * start and end
 */
export const ValidityFields = (props: Props) => {
  const { currentValidity, isEventGrantee } = props;
  const now = useNow({ updateInterval: MINUTE_MILLISECONDS });
  const items = [
    ...(currentValidity ? [createUnchangedItem(currentValidity)] : []),
    ...SHORT_ITEMS,
    ...(isEventGrantee ? [EVENT_END_ITEM] : []),
    ...OTHER_ITEMS,
  ];
  const [choice, setChoice] = useState(() => getDefaultChoice(props));
  const [startsAt, setStartsAt] = useState(() =>
    currentValidity ? toWallTime(currentValidity.startsAt) : "",
  );
  const [endsAt, setEndsAt] = useState(() =>
    currentValidity?.endsAt ? toWallTime(currentValidity.endsAt) : "",
  );

  const changeChoice = (nextChoice: ShareGrantValidityChoice) => {
    setChoice(nextChoice);

    if (nextChoice === ValidityChoice.Custom && !startsAt)
      setStartsAt(toWallTime(new Date()));
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1">{VALIDITY_LABEL}</p>

        <RadioGroup
          name={ShareGrantFormField.Validity}
          label={VALIDITY_LABEL}
          items={items}
          value={choice}
          onChange={changeChoice}
          className="flex-wrap"
        />
      </div>

      {choice === ValidityChoice.Custom && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <DateTimeInput
                label="Start"
                name={ShareGrantFormField.StartsAt}
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                min={getEarliestStart(now, currentValidity?.startsAt)}
                hint={`Höchstens ${LIVE_WINDOW_HOURS} Stunden in der Vergangenheit.`}
                required
              />
            </div>

            <div className="min-w-0">
              <DateTimeInput
                label="Ende"
                name={ShareGrantFormField.EndsAt}
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
                min={startsAt || undefined}
                hint="Leer lassen für kein Ende."
              />
            </div>
          </div>

          <p className="text-xs text-white/40">
            Zeitzone: {ORGANIZATION_TIMEZONE}. Liegt der Start in der
            Vergangenheit, gilt die Freigabe auch für deine Daten seit dem
            Start.
          </p>
        </>
      )}
    </div>
  );
};
