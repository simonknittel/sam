import Note from "@/modules/common/components/Note";
import type { ComponentProps } from "react";
import { ConsumerProblem } from "../consumer/consumerProblem";
import { getConsumerProblemText } from "../utils/remoteControlProgramTexts";

/** A warning while the data still arrive later, an error while the viewer cannot read them */
const NOTE_TYPES: Readonly<
  Record<ConsumerProblem, NonNullable<ComponentProps<typeof Note>["type"]>>
> = {
  [ConsumerProblem.RequestFailed]: "warning",
  [ConsumerProblem.TooManyConsumers]: "warning",
  [ConsumerProblem.Forbidden]: "error",
  [ConsumerProblem.SessionExpired]: "error",
};

interface Props {
  readonly problem: ConsumerProblem;
  /** See `getConsumerProblemText()` */
  readonly data: string;
}

/** Tells why a control UI cannot read the data of the relay now */
export const ConsumerProblemNote = ({ problem, data }: Props) => (
  <Note
    type={NOTE_TYPES[problem]}
    message={getConsumerProblemText(problem, data)}
  />
);
