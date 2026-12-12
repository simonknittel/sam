import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { log } from "@/modules/logging";
import ClassificationLevelsTile from "@/modules/spynet/components/classification-level/ClassificationLevelsTile";
import NoteTypesTile from "@/modules/spynet/components/note-type/NoteTypesTile";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "Einstellungen",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/settings",
  );
  const [showNoteTypes, showClassificationLevels] = await Promise.all([
    authentication.authorize("noteType", "manage"),
    authentication.authorize("classificationLevel", "manage"),
  ]);

  if (!showNoteTypes && !showClassificationLevels) {
    log.info("Forbidden request to page", {
      requestPath: "/app/spynet/settings",
      userId: authentication.session.user.id,
      reason: "Insufficient permissions",
    });

    forbidden();
  }

  return (
    <MaxWidthContent className="flex flex-col gap-2">
      {showNoteTypes && <NoteTypesTile />}
      {showClassificationLevels && <ClassificationLevelsTile />}
    </MaxWidthContent>
  );
}
