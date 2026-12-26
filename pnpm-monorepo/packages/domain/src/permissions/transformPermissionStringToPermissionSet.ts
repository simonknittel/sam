import type { PermissionSet } from "./PermissionSet.js";

export const transformPermissionStringToPermissionSet = (
  permissionString: string,
) => {
  const [resource, operation, ...attributeStrings] =
    permissionString.split(";");

  if (!resource || !operation) throw new Error("Invalid permissionString");

  const attributes = attributeStrings.map((attributeString) => {
    const [key, value] = attributeString.split("=");
    if (!key || !value) throw new Error("Invalid attributeString");
    return { key, value };
  });

  // Nothing checks the text: the resource, the operation and the attributes can
  // have unknown values
  return {
    resource,
    operation,
    ...(attributes.length > 0 ? { attributes } : {}),
  } as PermissionSet;
};
