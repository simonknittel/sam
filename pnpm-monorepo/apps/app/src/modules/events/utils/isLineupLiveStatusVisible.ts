import { getRequestActor } from "@/modules/application";
import { isRemoteControlProgramTurnedOff } from "@/modules/application/isRemoteControlProgramTurnedOff";
import { canUseRemoteControlProgram } from "@sam-monorepo/application";

/**
 * The lineup status is a control UI of the Remote Control Program (see
 * "Lineup status" of `docs/architecture/remote-control-program/README.md`). It shows when
 * the Unleash flag permits the program and the viewer can use the program
 * (`remoteControlProgram;use` or admin mode). The check also refuses an
 * admin who assumes the user (decision 4).
 */
export const isLineupLiveStatusVisible = async () =>
  canUseRemoteControlProgram(await getRequestActor()) &&
  !(await isRemoteControlProgramTurnedOff());
