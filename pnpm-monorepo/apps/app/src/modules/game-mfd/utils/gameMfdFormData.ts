/** The fields of a full configuration, for a create and a save */
export const parseGameMfdDashboardFormData = (formData: FormData) => ({
  name: formData.get("name"),
  accent_color: formData.get("accentColor"),
  spacing: formData.get("spacing"),
  document: JSON.parse(formData.get("document") as string) as unknown,
});
