"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import Note from "@/modules/common/components/Note";
import { FaFolderOpen } from "react-icons/fa";
import { moveWikiPage } from "../actions/moveWikiPage";
import { WikiPageSelect } from "./WikiPageSelect";
import {
  useReloadWikiPageTargetsAfterError,
  WikiPageTargetsLoader,
} from "./WikiPageTargetsLoader";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly allowTopLevel: boolean;
  readonly currentParentId: string | null;
}

export const MoveWikiPageButton = ({
  className,
  pageId,
  allowTopLevel,
  currentParentId,
}: Props) => {
  const action = useReloadWikiPageTargetsAfterError(moveWikiPage);

  return (
    <DialogForm
      trigger={
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          className={className}
          tooltip="Seite verschieben"
        >
          <FaFolderOpen />
        </Button2>
      }
      heading="Seite verschieben"
      action={action}
      hiddenFields={[{ name: "id", value: pageId }]}
      submitLabel="Verschieben"
    >
      {(renderForm) => (
        <WikiPageTargetsLoader excludeSubtreeOf={pageId}>
          {(targets) =>
            !allowTopLevel && targets.length === 0 ? (
              <Note
                type="info"
                message="Verschieben kannst du diese Seite nur in Seiten, die du verwaltest. Derzeit verwaltest du keine andere Seite."
              />
            ) : (
              renderForm(
                <>
                  <label className="mb-1 block">Neuer Ort</label>
                  <WikiPageSelect
                    name="newParentId"
                    defaultValue={currentParentId ?? ""}
                    required={!allowTopLevel}
                    targets={targets}
                    emptyOptionLabel={
                      allowTopLevel ? "Oberste Ebene" : undefined
                    }
                  />

                  <Note
                    type="info"
                    className="mt-4"
                    message='Unterseiten und Einstellungen mit "Geerbt" übernehmen am neuen Ort die Berechtigungen der neuen übergeordneten Seiten. Dadurch kann sich die effektive Sichtbarkeit dieser Seite und ihrer Unterseiten ändern.'
                  />
                </>,
              )
            )
          }
        </WikiPageTargetsLoader>
      )}
    </DialogForm>
  );
};
