import { getRequestActor } from "@/modules/application";
import { cache } from "react";
import { getUploadAuthors } from "./getUploadAuthors";

/**
 * For the sidebar and the table of the uploads. Without `upload;manage`, the
 * list has only the own uploads and no author choices.
 */
export const getUploadFilterChoices = cache(async () => {
  const actor = await getRequestActor();
  const authors = actor.authorize("upload", "manage")
    ? await getUploadAuthors()
    : [];

  return {
    createdById: authors.map((author) => ({
      value: author.id,
      label: author.handle || author.id,
    })),
  };
});
