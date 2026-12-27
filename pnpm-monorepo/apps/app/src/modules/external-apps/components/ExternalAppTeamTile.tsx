"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useCanChooseCitizens } from "@/modules/citizen/hooks/useCanChooseCitizens";
import { Tile } from "@/modules/common/components/Tile";
import { api } from "@/trpc/react";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { updateExternalAppTeam } from "../actions/updateExternalAppTeam";
import { EXTERNAL_APP_SECTIONS } from "../utils/externalAppSections";
import { ExternalAppForm } from "./ExternalAppForm";
import { ExternalAppTeam } from "./ExternalAppTeam";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "team">;
}

export const ExternalAppTeamTile = ({ app }: Props) => {
  const canChooseCitizens = useCanChooseCitizens();

  return (
    <Tile
      id={EXTERNAL_APP_SECTIONS.team.id}
      heading={EXTERNAL_APP_SECTIONS.team.label}
      subheading="Die Verantwortlichen können die Beschreibung und den Screenshot der App ändern."
    >
      {canChooseCitizens ? (
        <TeamForm app={app} />
      ) : (
        <ExternalAppTeam team={app.team} />
      )}
    </Tile>
  );
};

const TeamForm = ({ app }: Props) => {
  /**
   * The picker has the chosen citizens only after it loaded, thus a save
   * before that removes them
   */
  const { isSuccess: hasCitizens } = api.citizens.getAllCitizens.useQuery();

  return (
    <ExternalAppForm
      externalAppId={app.id}
      action={updateExternalAppTeam}
      isSubmitDisabled={!hasCitizens}
    >
      <CitizenInput
        name="citizenId"
        label="Citizens"
        multiple
        defaultValue={app.team.map(({ id }) => id)}
      />
    </ExternalAppForm>
  );
};
