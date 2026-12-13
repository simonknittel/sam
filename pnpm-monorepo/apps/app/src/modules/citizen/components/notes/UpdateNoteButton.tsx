"use client";

import Button from "@/modules/common/components/Button";
import {
  DialogForm,
  type DialogFormRenderForm,
} from "@/modules/common/components/DialogForm";
import { Select } from "@/modules/common/components/form/Select";
import type { CitizenNoteRow } from "@sam-monorepo/application";
import {
  type ClassificationLevel,
  type NoteType,
} from "@sam-monorepo/database/browser";
import { useId, useState } from "react";
import { FaPen } from "react-icons/fa";
import { updateNote } from "../../actions/updateNote";

type ClassificationLevelsByNoteType = Readonly<
  Partial<Record<NoteType["id"], readonly ClassificationLevel[]>>
>;

interface Props {
  readonly className?: string;
  readonly note: Pick<
    CitizenNoteRow,
    "id" | "noteTypeId" | "classificationLevelId"
  >;
  readonly noteTypes: readonly NoteType[];
  readonly classificationLevels: ClassificationLevelsByNoteType;
}

export const UpdateNoteButton = ({
  className,
  note,
  noteTypes,
  classificationLevels,
}: Props) => (
  <DialogForm
    trigger={
      <Button type="button" className={className} variant="tertiary">
        <FaPen /> Bearbeiten
      </Button>
    }
    heading="Bearbeiten"
    action={updateNote}
    hiddenFields={[{ name: "id", value: note.id }]}
  >
    {(renderForm) => (
      <UpdateNoteFields
        note={note}
        noteTypes={noteTypes}
        classificationLevels={classificationLevels}
        renderForm={renderForm}
      />
    )}
  </DialogForm>
);

interface UpdateNoteFieldsProps {
  readonly note: Pick<
    CitizenNoteRow,
    "id" | "noteTypeId" | "classificationLevelId"
  >;
  readonly noteTypes: readonly NoteType[];
  readonly classificationLevels: ClassificationLevelsByNoteType;
  readonly renderForm: DialogFormRenderForm;
}

/**
 * A value that the select does not offer (for example after a change of the
 * note type) becomes the first option, as the browser shows it.
 */
const getOfferedValue = (
  options: readonly { readonly id: string }[],
  value: string,
) =>
  options.some((option) => option.id === value)
    ? value
    : (options.at(0)?.id ?? "");

/**
 * The closed dialog does not render the fields, thus each open starts with the
 * current values of the note
 */
const UpdateNoteFields = ({
  note,
  noteTypes,
  classificationLevels,
  renderForm,
}: UpdateNoteFieldsProps) => {
  const noteTypeSelectId = useId();
  const classificationLevelSelectId = useId();

  /**
   * Controlled, because the selected note type sets the options of the
   * classification level
   */
  const [noteTypeId, setNoteTypeId] = useState(note.noteTypeId ?? "");
  const [classificationLevelId, setClassificationLevelId] = useState(
    note.classificationLevelId ?? "",
  );
  const selectedNoteTypeId = getOfferedValue(noteTypes, noteTypeId);
  const classificationLevelOptions =
    classificationLevels[selectedNoteTypeId] ?? [];
  const selectedClassificationLevelId = getOfferedValue(
    classificationLevelOptions,
    classificationLevelId,
  );
  /**
   * A save without a change does not change the note, and a save without a
   * classification level fails
   */
  const isSaveDisabled =
    !selectedClassificationLevelId ||
    (selectedNoteTypeId === note.noteTypeId &&
      selectedClassificationLevelId === note.classificationLevelId);

  return renderForm(
    <>
      <label className="block" htmlFor={noteTypeSelectId}>
        Notizart
      </label>

      <Select
        className="mt-2"
        id={noteTypeSelectId}
        name="noteTypeId"
        value={selectedNoteTypeId}
        onChange={(event) => setNoteTypeId(event.target.value)}
      >
        {noteTypes.map((noteType) => (
          <option key={noteType.id} value={noteType.id}>
            {noteType.name}
          </option>
        ))}
      </Select>

      <label className="mt-4 block" htmlFor={classificationLevelSelectId}>
        Geheimhaltungsstufe
      </label>

      <Select
        className="mt-2"
        id={classificationLevelSelectId}
        name="classificationLevelId"
        value={selectedClassificationLevelId}
        onChange={(event) => setClassificationLevelId(event.target.value)}
      >
        {classificationLevelOptions.map((classificationLevel) => (
          <option key={classificationLevel.id} value={classificationLevel.id}>
            {classificationLevel.name}
          </option>
        ))}
      </Select>
    </>,
    { submitDisabled: isSaveDisabled },
  );
};
