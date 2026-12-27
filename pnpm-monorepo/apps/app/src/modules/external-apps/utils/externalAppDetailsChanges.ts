import type { EditableExternalApp } from "@sam-monorepo/application";

const getSubmittedDetails = (formData: FormData) => ({
  name: formData.get("name"),
  slug: formData.get("slug"),
  description: formData.get("description"),
  icon: formData.get("icon"),
  tags: formData.getAll("tags[]").toSorted(),
  is_featured: formData.get("isFeatured") === "true",
  is_published: formData.get("isPublished") === "true",
});

const getSavedDetails = (
  app: EditableExternalApp,
): ReturnType<typeof getSubmittedDetails> => ({
  name: app.name,
  slug: app.slug,
  /** A textarea gives only `\n` as the line break */
  description: (app.description ?? "").replaceAll("\r\n", "\n"),
  icon: app.icon,
  tags: app.tags.toSorted(),
  is_featured: app.isFeatured,
  is_published: app.isPublished,
});

/**
 * Only the fields that the user changed: a different user can have changed the
 * other fields after the load of the page, and the save must not restore them.
 *
 * @returns The form data for `updateExternalAppDetails()`
 */
export const toDetailsChanges = (
  app: EditableExternalApp,
  formData: FormData,
): FormData => {
  const savedDetails = new Map<string, unknown>(
    Object.entries(getSavedDetails(app)),
  );
  const changes = Object.fromEntries(
    Object.entries(getSubmittedDetails(formData)).filter(
      ([field, value]) =>
        JSON.stringify(value) !== JSON.stringify(savedDetails.get(field)),
    ),
  );

  const changedFormData = new FormData();
  changedFormData.set("externalAppId", app.id);
  changedFormData.set("changes", JSON.stringify(changes));
  return changedFormData;
};
