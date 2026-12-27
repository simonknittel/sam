"use client";

import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { Tile } from "@/modules/common/components/Tile";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { useState } from "react";
import { FaGlobe, FaLock } from "react-icons/fa";
import { updateExternalAppVisibility } from "../actions/updateExternalAppVisibility";
import { EXTERNAL_APP_SECTIONS } from "../utils/externalAppSections";
import { ExternalAppVisibilityChoice } from "../utils/externalAppVisibilityChoice";
import { ExternalAppForm } from "./ExternalAppForm";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "visibility">;
}

export const ExternalAppVisibilityTile = ({ app }: Props) => {
  const { isEveryone, roleIds, hiddenRoleCount } = app.visibility;
  const [choice, setChoice] = useState(
    isEveryone
      ? ExternalAppVisibilityChoice.Everyone
      : ExternalAppVisibilityChoice.Roles,
  );

  return (
    <Tile
      id={EXTERNAL_APP_SECTIONS.visibility.id}
      heading={EXTERNAL_APP_SECTIONS.visibility.label}
    >
      <ExternalAppForm
        externalAppId={app.id}
        action={updateExternalAppVisibility}
      >
        <div>
          <RadioGroup
            label="Sichtbarkeit"
            name="visibility"
            items={[
              {
                value: ExternalAppVisibilityChoice.Everyone,
                label: "Alle",
                icon: <FaGlobe />,
                hint: "Alle im SAM können die App öffnen.",
              },
              {
                value: ExternalAppVisibilityChoice.Roles,
                label: "Eingeschränkt",
                icon: <FaLock />,
                hint: "Nur ausgewählte Rollen und die Verantwortlichen können die App öffnen. Alle anderen sehen eine unkenntliche Kachel.",
              },
            ]}
            value={choice}
            onChange={setChoice}
          />
        </div>

        {choice === ExternalAppVisibilityChoice.Roles && (
          <RolePicker
            mode={ItemPickerMode.Multiple}
            name="roleId[]"
            label="Rollen"
            defaultValue={roleIds}
          />
        )}

        {choice === ExternalAppVisibilityChoice.Roles &&
          hiddenRoleCount > 0 && (
            <p className="text-sm text-neutral-500">
              Außerdem haben Rollen Zugriff, die du nicht sehen kannst. Ihr
              Zugriff bleibt bestehen.
            </p>
          )}
      </ExternalAppForm>
    </Tile>
  );
};
