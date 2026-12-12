"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import { TextInput } from "@/modules/common/components/form/TextInput";
import type { SettingInput, SettingInputType } from "@sam-monorepo/domain";
import { useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaTrash } from "react-icons/fa";
import { SettingInputName } from "../../utils/settingFormData";
import { SettingSaveForm } from "../SettingSaveForm";

interface Props {
  readonly settingKey: string;
  readonly input: Extract<SettingInput, { type: SettingInputType.TextList }>;
  readonly value: readonly string[];
  readonly extra?: ReactNode;
}

/** A sorted list of lowercase entries without duplicates */
export const TextListSettingField = ({
  settingKey,
  input,
  value,
  extra,
}: Props) => {
  const [entries, setEntries] = useState<string[]>([...value]);
  const [newEntry, setNewEntry] = useState("");

  const addEntry = () => {
    const entry = newEntry.trim().toLowerCase();
    if (!input.entryPattern.test(entry)) {
      toast.error(input.invalidEntryText);
      return;
    }
    if (!entries.includes(entry)) setEntries([...entries, entry].toSorted());
    setNewEntry("");
  };

  return (
    <div>
      {entries.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => (
            <li
              key={entry}
              className="flex items-center justify-between gap-2 rounded-secondary border border-neutral-800 px-3 py-2"
            >
              <span className="overflow-hidden text-ellipsis" title={entry}>
                {entry}
              </span>
              <Button2
                type="button"
                variant={Button2Variant.Secondary}
                onClick={() =>
                  setEntries(entries.filter((candidate) => candidate !== entry))
                }
                title={`"${entry}" entfernen`}
              >
                <FaTrash />
              </Button2>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-neutral-400">{input.emptyText}</p>
      )}

      <form
        className="mt-4 flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          addEntry();
        }}
      >
        <div className="flex-1">
          <TextInput
            label={input.addLabel}
            placeholder={input.placeholder}
            value={newEntry}
            onChange={(event) => setNewEntry(event.target.value)}
            required
          />
        </div>
        <Button2 type="submit" variant={Button2Variant.Secondary}>
          Hinzufügen
        </Button2>
      </form>

      <SettingSaveForm settingKey={settingKey} className="mt-4">
        {entries.map((entry) => (
          <input
            key={entry}
            type="hidden"
            name={SettingInputName.Value}
            value={entry}
          />
        ))}

        <Note type="info" className="mt-4" message={input.note} />

        {extra}
      </SettingSaveForm>
    </div>
  );
};
