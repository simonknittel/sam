"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { Tile, TileVariant } from "@/modules/common/components/Tile";
import type { EditableExternalApp } from "@sam-monorepo/application";
import { FaTrash } from "react-icons/fa";
import { deleteExternalApp } from "../actions/deleteExternalApp";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "name">;
}

export const DeleteExternalAppTile = ({ app }: Props) => (
  <Tile heading="Danger Zone" variant={TileVariant.Danger}>
    <ConfirmActionButton
      action={deleteExternalApp}
      hiddenFields={[{ name: "externalAppId", value: app.id }]}
      trigger={(isPending) => (
        <Button2 type="submit" disabled={isPending}>
          {isPending ? <AsciiSpinner /> : <FaTrash />}
          Löschen
        </Button2>
      )}
      title="App löschen?"
      description={
        <>
          Willst du die App <span className="font-bold">{app.name}</span>{" "}
          wirklich löschen? Du kannst sie danach nicht wiederherstellen.
        </>
      }
      confirmLabel="Löschen"
    />
  </Tile>
);
