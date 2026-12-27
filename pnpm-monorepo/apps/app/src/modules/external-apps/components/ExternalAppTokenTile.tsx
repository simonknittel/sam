"use client";

import { TextInput } from "@/modules/common/components/form/TextInput";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { Tile } from "@/modules/common/components/Tile";
import type { ExternalAppToken } from "@sam-monorepo/application";
import { EXTERNAL_APP_TOKEN_AUDIENCE_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { useId, useState } from "react";
import { updateExternalAppToken } from "../actions/updateExternalAppToken";
import { EXTERNAL_APP_SECTIONS } from "../utils/externalAppSections";
import { ExternalAppForm } from "./ExternalAppForm";
import { TokenResourcePicker } from "./TokenResourcePicker";

interface Props {
  readonly externalAppId: string;
  readonly token: ExternalAppToken | null;
}

export const ExternalAppTokenTile = ({ externalAppId, token }: Props) => {
  const hasTokenId = useId();
  const [hasToken, setHasToken] = useState(token !== null);

  return (
    <Tile
      id={EXTERNAL_APP_SECTIONS.token.id}
      heading={EXTERNAL_APP_SECTIONS.token.label}
      subheading="Damit erfährt die App, wer sie öffnet und welche der ausgewählten Berechtigungen die Person hat."
    >
      <ExternalAppForm
        externalAppId={externalAppId}
        action={updateExternalAppToken}
        confirmation={
          hasToken && token === null
            ? {
                title: "Anmeldung einschalten?",
                description:
                  "Die App erfährt danach von allen, die sie öffnen, den Citizen und die ausgewählten Berechtigungen. Schalte die Anmeldung nur für Apps ein, die wir selbst kontrollieren.",
                confirmLabel: "Einschalten",
              }
            : null
        }
      >
        <div>
          <label htmlFor={hasTokenId} className="mb-1 block">
            Eingeschaltet
          </label>
          <YesNoCheckbox
            id={hasTokenId}
            name="hasToken"
            value="true"
            checked={hasToken}
            onChange={(event) => setHasToken(event.target.checked)}
          />
        </div>

        {hasToken && (
          <>
            <div>
              <TextInput
                label="Audience"
                name="audience"
                defaultValue={token?.audience}
                required
                maxLength={EXTERNAL_APP_TOKEN_AUDIENCE_MAXIMUM_LENGTH}
                placeholder="https://app.example.org"
                hint="Diesen Wert erwartet die App. Meistens ist es ihre URL ohne Pfad."
              />
            </div>

            <TokenResourcePicker
              defaultValue={token?.permissionResources ?? []}
            />
          </>
        )}
      </ExternalAppForm>
    </Tile>
  );
};
