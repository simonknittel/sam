import { CitizenLink } from "@/modules/common/components/CitizenLink";
import type { CitizenReference } from "@sam-monorepo/application";
import { Fragment } from "react";

interface Props {
  readonly citizens: readonly CitizenReference[];
}

/** The exceptions of a grant, below its grantee: "außer …" */
export const ExcludedCitizensText = ({ citizens }: Props) => {
  if (citizens.length <= 0) return null;

  return (
    <p className="text-sm break-words text-neutral-400">
      außer{" "}
      {citizens.map((citizen, index) => (
        <Fragment key={citizen.id}>
          {index > 0 && ", "}
          <CitizenLink citizen={citizen} />
        </Fragment>
      ))}
    </p>
  );
};
