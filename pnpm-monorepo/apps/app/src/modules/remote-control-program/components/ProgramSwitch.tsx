import { isRemoteControlProgramTurnedOff } from "@/modules/application/isRemoteControlProgramTurnedOff";
import Note from "@/modules/common/components/Note";
import type { ReactNode } from "react";

interface Props {
  readonly children: ReactNode;
}

/** The content of a page, or a note while the program is turned off */
export const ProgramSwitch = async ({ children }: Props) =>
  (await isRemoteControlProgramTurnedOff()) ? (
    <Note
      type="info"
      message="Das Remote Control Program ist derzeit abgeschaltet."
    />
  ) : (
    children
  );
