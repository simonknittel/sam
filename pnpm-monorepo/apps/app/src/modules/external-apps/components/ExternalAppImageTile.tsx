import { AttachedImageUpload } from "@/modules/common/components/ImageUpload";
import { Tile } from "@/modules/common/components/Tile";
import {
  ExternalAppUploadAttribute,
  UploadTargetType,
} from "@/modules/common/utils/uploadTarget";
import type { EditableExternalApp } from "@sam-monorepo/application";
import clsx from "clsx";

interface Props {
  readonly app: Pick<EditableExternalApp, "id" | "image">;
}

export const ExternalAppImageTile = ({ app }: Props) => (
  <Tile heading="Screenshot">
    <AttachedImageUpload
      label="Screenshot"
      target={{
        resourceType: UploadTargetType.ExternalApp,
        resourceId: app.id,
        resourceAttribute: ExternalAppUploadAttribute.Image,
      }}
      imageId={app.image?.id}
      imageMimeType={app.image?.mimeType}
      width={640}
      height={360}
      className={clsx(
        "aspect-video max-w-md rounded-secondary border border-neutral-700 text-neutral-500 transition-colors hover:border-neutral-500 hover:text-neutral-300",
        {
          "flex items-center justify-center after:content-['Bild_hochladen']":
            !app.image,
        },
      )}
      imageClassName="size-full"
      pendingClassName="size-full"
      removeLabel="Screenshot entfernen"
    >
      <p className="mt-1 text-sm text-neutral-500">
        Am besten im Format 16:9. Von einem höheren Bild zeigt die Kachel nur
        den oberen Teil.
      </p>
    </AttachedImageUpload>
  </Tile>
);
