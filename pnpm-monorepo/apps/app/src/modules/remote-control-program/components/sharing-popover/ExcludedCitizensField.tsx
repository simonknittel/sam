"use client";

import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { HiddenFields } from "@/modules/common/components/form/HiddenFields";
import { api } from "@/trpc/react";
import type { CitizenReference } from "@sam-monorepo/application";
import {
  EXCLUDED_CITIZEN_IDS_FIELD_NAME,
  ShareGrantFormField,
} from "../../utils/shareGrantFormFields";
import { ExcludedCitizensText } from "./ExcludedCitizensText";
import { FieldError } from "./FieldError";

interface Props {
  /** The exceptions of the grant that the owner changes */
  readonly currentCitizens: readonly CitizenReference[];
  /** The citizen picker reads all citizens, which needs `citizen;read` */
  readonly canChooseCitizen: boolean;
  /** When the form has too many exceptions */
  readonly error: string | null;
}

/**
 * The citizens who get no access from a grant with more than one grantee. An
 * owner who cannot choose citizens keeps the current ones.
 */
export const ExcludedCitizensField = ({
  currentCitizens,
  canChooseCitizen,
  error,
}: Props) => {
  const authentication = useAuthentication();
  const ownCitizenId = authentication && authentication.session.entity?.id;
  const currentCitizenIds = currentCitizens.map(({ id }) => id);
  const { data: selectableCitizens } = api.citizens.getAllCitizens.useQuery(
    undefined,
    { enabled: canChooseCitizen },
  );

  if (!canChooseCitizen && currentCitizens.length <= 0) return null;

  return (
    <div>
      {/*
       * The form sends all exceptions. The picker has the current ones only
       * after it loaded. Without them, a save would share with these citizens.
       */}
      {!selectableCitizens && (
        <HiddenFields
          fields={currentCitizenIds.map((value) => ({
            name: EXCLUDED_CITIZEN_IDS_FIELD_NAME,
            value,
          }))}
        />
      )}

      {canChooseCitizen ? (
        <>
          <CitizenInput
            multiple
            name={ShareGrantFormField.ExcludedCitizenIds}
            label="Ausnahmen (optional)"
            defaultValue={currentCitizenIds}
            excludedCitizenIds={ownCitizenId ? [ownCitizenId] : []}
          />
          <p className="mt-1 text-xs text-white/40">
            Diese Citizens bekommen durch diese Freigabe keinen Zugriff. Deine
            anderen Freigaben gelten für sie weiterhin.
          </p>
          <FieldError message={error} />
        </>
      ) : (
        <ExcludedCitizensText citizens={currentCitizens} />
      )}
    </div>
  );
};
