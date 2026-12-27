"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DragHandle } from "@/modules/common/components/DragHandle";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { SORTABLE_HANDLE_ATTRIBUTES } from "@/modules/common/utils/dragAndDrop";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ExternalAppPage } from "@sam-monorepo/application";
import {
  EXTERNAL_APP_ABOUT_PAGE_SLUG,
  EXTERNAL_APP_NAME_MAXIMUM_LENGTH,
  EXTERNAL_APP_URL_MAXIMUM_LENGTH,
  SLUG_MAX_LENGTH,
  SLUG_PATTERN,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useEffect, useRef } from "react";
import { FaTrash } from "react-icons/fa";
import { NEW_PAGE_TITLE, type EditedPage } from "./ExternalAppPagesField";

const getSlugProblem = (slug: string, usedSlugs: readonly string[]) => {
  if (slug === EXTERNAL_APP_ABOUT_PAGE_SLUG)
    return "Diese Adresse ist für die Seite „Über diese App“ reserviert.";
  if (slug && usedSlugs.includes(slug))
    return "Eine andere Seite hat diese Adresse bereits.";

  return "";
};

interface Props {
  readonly page: EditedPage;
  readonly isStartPage: boolean;
  readonly isOnlyPage: boolean;
  readonly usedSlugs: readonly string[];
  readonly onChange: (changes: Partial<ExternalAppPage>) => void;
  readonly onRemove: () => void;
}

export const ExternalAppPageRow = ({
  page,
  isStartPage,
  isOnlyPage,
  usedSlugs,
  onChange,
  onRemove,
}: Props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: page.id,
    disabled: isOnlyPage,
    attributes: SORTABLE_HANDLE_ATTRIBUTES,
  });

  /** The browser shows the problem at the field and stops the submission */
  const slugInputRef = useRef<HTMLInputElement>(null);
  const slugProblem = getSlugProblem(page.slug, usedSlugs);
  useEffect(() => {
    slugInputRef.current?.setCustomValidity(slugProblem);
  }, [slugProblem, isStartPage]);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx(
        "flex items-start gap-2 rounded-secondary border border-white/10 bg-neutral-800 p-3",
        { "relative z-10": isDragging },
      )}
    >
      {!isOnlyPage && (
        <DragHandle
          label={`"${page.title || NEW_PAGE_TITLE}" verschieben`}
          className="size-8 flex-none"
          {...attributes}
          {...listeners}
        />
      )}

      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
        <div>
          <TextInput
            label="Titel"
            value={page.title}
            onChange={(event) => onChange({ title: event.target.value })}
            required
            maxLength={EXTERNAL_APP_NAME_MAXIMUM_LENGTH}
          />
        </div>

        <div>
          {isStartPage ? (
            <>
              <p className="text-white/90">Adresse</p>
              <p className="mt-2 p-2 text-neutral-500">Startseite</p>
            </>
          ) : (
            <TextInput
              ref={slugInputRef}
              label="Adresse"
              value={page.slug}
              onChange={(event) => onChange({ slug: event.target.value })}
              required
              maxLength={SLUG_MAX_LENGTH}
              pattern={SLUG_PATTERN.source}
              title="Kleinbuchstaben, Ziffern und einzelne Bindestriche"
            />
          )}
        </div>

        <div className="sm:col-span-2">
          <TextInput
            type="url"
            label="URL der App"
            value={page.url}
            onChange={(event) => onChange({ url: event.target.value })}
            required
            maxLength={EXTERNAL_APP_URL_MAXIMUM_LENGTH}
            pattern="https://.+"
            title="Die URL beginnt mit https://"
            placeholder="https://"
          />
        </div>

        <YesNoCheckbox
          checked={page.isInCreateMenu}
          onChange={(event) =>
            onChange({ isInCreateMenu: event.target.checked })
          }
          yesLabel="Im Menü „Neu“ anzeigen"
          noLabel="Im Menü „Neu“ anzeigen"
          labelClassName="w-auto!"
          className="justify-self-start sm:col-span-2"
        />
      </div>

      {!isOnlyPage && (
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          tooltip="Seite entfernen"
          onClick={onRemove}
          className="flex-none"
        >
          <FaTrash />
        </Button2>
      )}
    </li>
  );
};
