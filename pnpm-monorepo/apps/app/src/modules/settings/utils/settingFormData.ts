import {
  resolveSettingKey,
  type ResolvedSettingKey,
} from "@sam-monorepo/domain";

/** The input names of the forms of the settings */
export enum SettingInputName {
  Key = "setting_key",
  Value = "setting_value",
  OAuthGrantId = "oauth_grant_id",
  /**
   * A hidden input with the key of each switch of a form of switches. The
   * checkbox of the switch has the key as its name.
   */
  Switch = "setting_switch",
}

/**
 * The form gives the value in the shape of the default of the key: a checkbox
 * with the value "true" for a switch, one input for a number, one input for
 * each entry of a list, and one input for a single id, where an empty value
 * removes the id
 */
const parseSettingValue = (
  { definition }: ResolvedSettingKey,
  formData: FormData,
) => {
  const { defaultValue } = definition;
  if (typeof defaultValue === "boolean")
    return formData.get(SettingInputName.Value) === "true";
  if (typeof defaultValue === "number")
    return Number(formData.get(SettingInputName.Value));
  if (Array.isArray(defaultValue))
    return formData.getAll(SettingInputName.Value);

  return formData.get(SettingInputName.Value) || null;
};

/** For `saveSettingInputSchema`. The schema refuses an unknown key. */
export const parseSettingFormData = (formData: FormData) => {
  const key = formData.get(SettingInputName.Key);
  const resolved = typeof key === "string" ? resolveSettingKey(key) : null;

  return {
    key,
    value: resolved ? parseSettingValue(resolved, formData) : null,
    oauth_grant_id: formData.get(SettingInputName.OAuthGrantId) || null,
  };
};

/**
 * For `saveSettingSwitchesInputSchema`. The browser sends a checkbox only when
 * it is checked.
 */
export const parseSettingSwitchesFormData = (formData: FormData) => ({
  switches: formData.getAll(SettingInputName.Switch).map((key) => ({
    key,
    enabled: typeof key === "string" && formData.has(key),
  })),
  oauth_grant_id: formData.get(SettingInputName.OAuthGrantId) || null,
});
