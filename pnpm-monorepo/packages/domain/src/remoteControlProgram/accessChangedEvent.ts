/**
 * The realtime event that tells a viewer that an owner that the viewer
 * watches created, changed or revoked a grant for the viewer (see "Delivery to
 * the consumers" of `docs/architecture/remote-control-program/README.md`). The use
 * cases of the grants send it to the private Remote Control Program channel
 * (`getRemoteControlProgramChannelName()`) of each grantee whose consumer of
 * the states watches the owner. The consumer client reads a new snapshot at
 * once.
 *
 * The event has no data: it must not tell the viewer about the grants and the
 * owners that the viewer cannot see.
 */
export const ACCESS_CHANGED_EVENT_NAME =
  "remote_control_program_access_changed";
