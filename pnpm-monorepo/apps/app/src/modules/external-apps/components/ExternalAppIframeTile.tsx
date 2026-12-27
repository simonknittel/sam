"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { FormSection } from "@/modules/common/components/form/FormSection";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { Tile } from "@/modules/common/components/Tile";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { EXTERNAL_APP_IFRAME_ATTRIBUTE_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { FaPowerOff } from "react-icons/fa";
import { turnOffExternalAppIframe } from "../actions/turnOffExternalAppIframe";
import { updateExternalAppIframe } from "../actions/updateExternalAppIframe";
import { EXTERNAL_APP_SECTIONS } from "../utils/externalAppSections";
import { ExternalAppForm } from "./ExternalAppForm";
import { ExternalAppPagesField } from "./ExternalAppPagesField";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "name" | "iframe">;
}

export const ExternalAppIframeTile = ({ app }: Props) => {
  const { iframe } = app;

  return (
    <Tile
      id={EXTERNAL_APP_SECTIONS.iframe.id}
      heading={EXTERNAL_APP_SECTIONS.iframe.label}
      subheading="Hier legst du fest, welche Seiten der App im SAM erscheinen. Ohne Iframe kann niemand die App öffnen."
      cta={iframe && <TurnOffButton app={app} />}
    >
      <ExternalAppForm
        externalAppId={app.id}
        action={updateExternalAppIframe}
        submitLabel={iframe ? "Speichern" : "Einschalten"}
      >
        <ExternalAppPagesField
          appName={app.name}
          initialPages={iframe?.pages ?? []}
        />

        <FormSection
          heading="Erweitert"
          summary={
            [iframe?.allow, iframe?.sandbox].filter(Boolean).join(", ") ||
            "Standard"
          }
        >
          <div>
            <TextInput
              label="allow"
              name="allow"
              defaultValue={iframe?.allow ?? undefined}
              maxLength={EXTERNAL_APP_IFRAME_ATTRIBUTE_MAXIMUM_LENGTH}
              placeholder="clipboard-write"
              hint="(Optional) Browserfunktionen, die die App verwenden darf, zum Beispiel die Zwischenablage."
            />
          </div>

          <div>
            <TextInput
              label="sandbox"
              name="sandbox"
              defaultValue={iframe?.sandbox ?? undefined}
              maxLength={EXTERNAL_APP_IFRAME_ATTRIBUTE_MAXIMUM_LENGTH}
              placeholder="allow-scripts allow-same-origin allow-forms"
              hint="(Optional) Schränkt die App auf die angegebenen Rechte ein. Leer bedeutet keine Einschränkung."
            />
          </div>
        </FormSection>
      </ExternalAppForm>
    </Tile>
  );
};

const TurnOffButton = ({ app }: Props) => (
  <ConfirmActionButton
    action={turnOffExternalAppIframe}
    hiddenFields={[{ name: "externalAppId", value: app.id }]}
    trigger={(isPending) => (
      <Button2
        type="submit"
        variant={Button2Variant.Secondary}
        disabled={isPending}
      >
        {isPending ? <AsciiSpinner /> : <FaPowerOff />}
        Ausschalten
      </Button2>
    )}
    title="Iframe ausschalten?"
    description="Danach kann niemand die App mehr öffnen. Die Seiten, die erweiterten Einstellungen und die Anmeldung gehen dabei verloren."
    confirmLabel="Ausschalten"
  />
);
