import { Fragment } from "react";

/** After these characters, a long name may break */
const BREAK_AFTER = /(?<=[._])/;

interface Props {
  readonly name: string;
}

/**
 * A technical name, for example `vehicle.flight_settings.g_safe.is_active`: a long
 * name breaks only after a dot or an underscore, not inside a word
 */
export const BreakableName = ({ name }: Props) =>
  name.split(BREAK_AFTER).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
