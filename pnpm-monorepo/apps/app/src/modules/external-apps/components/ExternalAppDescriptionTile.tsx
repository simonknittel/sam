"use client";

import { Tile } from "@/modules/common/components/Tile";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { updateExternalAppDescription } from "../actions/updateExternalAppDescription";
import { ExternalAppDescriptionField } from "./ExternalAppDescriptionField";
import { ExternalAppForm } from "./ExternalAppForm";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "description">;
}

/** For the team, which cannot change the other details */
export const ExternalAppDescriptionTile = ({ app }: Props) => (
  <Tile heading="Allgemein">
    <ExternalAppForm
      externalAppId={app.id}
      action={updateExternalAppDescription}
    >
      <ExternalAppDescriptionField defaultValue={app.description} />
    </ExternalAppForm>
  </Tile>
);
