"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import Note from "@/modules/common/components/Note";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { WikiPageSidebarMode } from "@sam-monorepo/database/browser";
import { useState } from "react";
import { FaRegEyeSlash } from "react-icons/fa";
import { updateWikiPageSidebarMode } from "../actions/updateWikiPageSidebarMode";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly sidebarMode: WikiPageSidebarMode;
}

export const WikiPageSidebarModeButton = ({
  className,
  pageId,
  sidebarMode,
}: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        className={className}
        tooltip="Sichtbarkeit in der Seitenleiste"
      >
        <FaRegEyeSlash />
      </Button2>
    }
    heading="Sichtbarkeit in der Seitenleiste"
    action={updateWikiPageSidebarMode}
    hiddenFields={[{ name: "id", value: pageId }]}
  >
    <SidebarModeFields sidebarMode={sidebarMode} />
  </DialogForm>
);

interface SidebarModeFieldsProps {
  readonly sidebarMode: WikiPageSidebarMode;
}

const SidebarModeFields = ({ sidebarMode }: SidebarModeFieldsProps) => {
  const [selectedMode, setSelectedMode] = useState<string>(sidebarMode);

  return (
    <>
      <RadioGroup
        label="Sichtbarkeit in der Seitenleiste"
        name="sidebarMode"
        value={selectedMode}
        onChange={setSelectedMode}
        items={[
          {
            value: WikiPageSidebarMode.VISIBLE,
            label: "Sichtbar",
            hint: "Die Seite und ihre Unterseiten erscheinen in der Seitenleiste.",
          },
          {
            value: WikiPageSidebarMode.HIDDEN,
            label: "Ausgeblendet",
            hint: "Die Seite und alle ihre Unterseiten erscheinen nicht in der Seitenleiste.",
          },
          {
            value: WikiPageSidebarMode.CHILDREN_HIDDEN,
            label: "Nur Unterseiten ausgeblendet",
            hint: "Die Seite bleibt in der Seitenleiste sichtbar, alle ihre Unterseiten erscheinen dort nicht — auch zukünftige. Praktisch für Datensätze mit vielen Unterseiten.",
          },
        ]}
      />

      <Note
        type="info"
        className="mt-4"
        message="Hat keinen Einfluss auf Berechtigungen: Ausgeblendete Seiten bleiben über Links, Suche, Favoriten, Tags und Seitenverzeichnisse erreichbar."
      />
    </>
  );
};
