/**
 * The shared base of the use cases of the Remote Control Program: the errors
 * and the permissions. The loaders of the effective access stay inside the
 * module: the consumers read only through its use cases.
 */
export { RemoteControlProgramErrorMessage } from "./remoteControlProgramErrors.js";
export {
  canUseRemoteControlProgram,
  requireRemoteControlProgramOn,
  requireRemoteControlProgramUse,
} from "./remoteControlProgramPermissions.js";
