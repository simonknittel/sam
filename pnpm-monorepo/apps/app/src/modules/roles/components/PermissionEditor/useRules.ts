import { useState } from "react";
import { usePermissionsContext } from "../PermissionsContext";

interface Rule {
  /** For the key and the deletion: two new rules have the same string */
  readonly id: string;
  readonly ruleString: string;
}

/**
 * The stored rules of the resource (for example `note`) and the rules that
 * the user adds. A new rule starts with only the resource.
 */
export const useRules = (resource: string) => {
  const { permissionStrings } = usePermissionsContext();

  const [rules, setRules] = useState<readonly Rule[]>(() =>
    permissionStrings
      .filter((permissionString) => permissionString.startsWith(`${resource};`))
      .map((ruleString) => ({ id: crypto.randomUUID(), ruleString })),
  );

  const createRule = () => {
    setRules((currentRules) => [
      ...currentRules,
      { id: crypto.randomUUID(), ruleString: resource },
    ]);
  };

  const deleteRule = (id: string) => {
    setRules((currentRules) => currentRules.filter((rule) => rule.id !== id));
  };

  return { rules, createRule, deleteRule };
};
