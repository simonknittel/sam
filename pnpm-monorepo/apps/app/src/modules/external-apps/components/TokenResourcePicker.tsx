"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { HiddenFields } from "@/modules/common/components/form/HiddenFields";
import { ItemPickerChip } from "@/modules/common/components/ItemPicker/ItemPickerChip";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { ItemPickerPanel } from "@/modules/common/components/ItemPicker/ItemPickerPanel";
import { ItemPickerPopover } from "@/modules/common/components/ItemPicker/ItemPickerPopover";
import { searchItems } from "@/modules/common/components/ItemPicker/searchItems";
import { EXTERNAL_APP_TOKEN_RESOURCES } from "@sam-monorepo/domain";
import { useState } from "react";
import { FaKey } from "react-icons/fa";

const ITEMS = EXTERNAL_APP_TOKEN_RESOURCES.map((resource) => ({
  id: resource,
  name: resource,
}));

interface Props {
  readonly defaultValue: readonly string[];
}

/**
 * The names are the first part of the permission strings, because the
 * developer of the app reads these in the token
 */
export const TokenResourcePicker = ({ defaultValue }: Props) => {
  const [selectedResources, setSelectedResources] = useState(defaultValue);
  const [query, setQuery] = useState("");
  const search = searchItems(ITEMS, query);

  const toggleResource = (resource: string) =>
    setSelectedResources((previousResources) =>
      previousResources.includes(resource)
        ? previousResources.filter(
            (previousResource) => previousResource !== resource,
          )
        : [...previousResources, resource].toSorted(),
    );

  return (
    <div>
      <p className="mb-2 text-white/90">Berechtigungen</p>

      <HiddenFields
        fields={selectedResources.map((resource) => ({
          name: "permissionResources[]",
          value: resource,
        }))}
      />

      <ItemPickerPopover
        title="Berechtigungen auswählen"
        trigger={
          <>
            <FaKey /> Berechtigungen auswählen
          </>
        }
        triggerRender={
          <Button2 type="button" variant={Button2Variant.Secondary} />
        }
      >
        <ItemPickerPanel
          mode={ItemPickerMode.Multiple}
          label="Berechtigungen"
          searchPlaceholder="Berechtigung suchen …"
          query={query}
          onQueryChange={setQuery}
          items={ITEMS.filter((item) => search.isListed(item.id)).map(
            (item) => ({ ...item, nameContent: search.getNameContent(item) }),
          )}
          bestMatchId={search.matchedIds[0]}
          selectedIds={selectedResources}
          onSelect={toggleResource}
          emptyText="Keine Berechtigung gefunden"
        />
      </ItemPickerPopover>

      {selectedResources.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {selectedResources.map((resource) => (
            <ItemPickerChip
              key={resource}
              title="Berechtigung entfernen"
              onRemove={() => toggleResource(resource)}
            >
              <span className="flex h-8 items-center px-2 font-mono text-sm">
                {resource}
              </span>
            </ItemPickerChip>
          ))}
        </div>
      )}
    </div>
  );
};
