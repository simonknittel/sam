import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  DASHBOARD_PAGE_LIMITS,
  DASHBOARD_PAGE_NAME_MAXIMUM_LENGTH,
  DashboardSituation,
  type DashboardDocument,
  type DashboardPage,
} from "@sam-monorepo/domain";
import { useState } from "react";
import { FaArrowLeft, FaArrowRight, FaTrash } from "react-icons/fa6";
import { CheckboxField } from "./CheckboxField";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  changePageSettings,
  getMinimumGrid,
  isPageReachable,
  movePage,
  setPageSituation,
} from "./documentChanges";
import { SITUATION_LABELS } from "./editorTexts";

interface Props {
  readonly document: DashboardDocument;
  readonly page: DashboardPage;
  readonly onChange: (document: DashboardDocument) => void;
  readonly onRemove: () => void;
}

export const PageSettingsPanel = ({
  document,
  page,
  onChange,
  onRemove,
}: Props) => {
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const { pages } = document;
  const index = pages.findIndex(({ id }) => id === page.id);
  const minimumGrid = getMinimumGrid(page);

  return (
    <div className="flex flex-col gap-4">
      {!isPageReachable(document, page) && (
        <p className="text-sm text-amber-400">
          Zu dieser Seite führt noch kein Tab. Wähle sie auf einer anderen Seite
          im Widget PAGES aus.
        </p>
      )}

      <div>
        <TextInput
          label="Name der Seite"
          value={page.name}
          maxLength={DASHBOARD_PAGE_NAME_MAXIMUM_LENGTH}
          onChange={(event) =>
            onChange(
              changePageSettings(document, page.id, {
                name: event.target.value,
              }),
            )
          }
        />
      </div>

      <div>
        <div className="grid grid-cols-2 gap-2">
          <GridSizeInput
            label="Spalten"
            value={page.columns}
            minimum={minimumGrid.columns}
            maximum={DASHBOARD_PAGE_LIMITS.maximumColumns}
            onChange={(columns) =>
              onChange(changePageSettings(document, page.id, { columns }))
            }
          />
          <GridSizeInput
            label="Zeilen"
            value={page.rows}
            minimum={minimumGrid.rows}
            maximum={DASHBOARD_PAGE_LIMITS.maximumRows}
            onChange={(rows) =>
              onChange(changePageSettings(document, page.id, { rows }))
            }
          />
        </div>
        <p className="mt-1 text-xs text-white/40">
          Für weniger Spalten oder Zeilen musst du erst die Widgets am Rand
          verschieben.
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-white/90">Automatisch öffnen</legend>
        <p className="mb-1 text-xs text-white/40">
          Wenn AUTO an ist, wechselt das Dashboard dann von selbst auf diese
          Seite.
        </p>
        {Object.values(DashboardSituation).map((situation) => {
          const otherPage = pages.find(
            ({ id, situations }) =>
              id !== page.id && situations.includes(situation),
          );

          return (
            <CheckboxField
              key={situation}
              label={SITUATION_LABELS[situation]}
              hint={otherPage && `Öffnet bisher ${otherPage.name}`}
              isChecked={page.situations.includes(situation)}
              onChange={(isSelected) =>
                onChange(
                  setPageSituation(document, page.id, situation, isSelected),
                )
              }
            />
          );
        })}
      </fieldset>

      {pages.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {index > 0 && (
            <Button2
              type="button"
              variant={Button2Variant.Secondary}
              onClick={() => onChange(movePage(document, page.id, -1))}
            >
              <FaArrowLeft /> Nach links
            </Button2>
          )}
          {index < pages.length - 1 && (
            <Button2
              type="button"
              variant={Button2Variant.Secondary}
              onClick={() => onChange(movePage(document, page.id, 1))}
            >
              Nach rechts <FaArrowRight />
            </Button2>
          )}
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={() =>
              page.widgets.length > 0 ? setIsRemoveOpen(true) : onRemove()
            }
          >
            <FaTrash /> Seite entfernen
          </Button2>
        </div>
      )}

      <ConfirmDialog
        isOpen={isRemoveOpen}
        onClose={() => setIsRemoveOpen(false)}
        onConfirm={onRemove}
        title="Seite entfernen?"
        description={`Die Seite „${page.name}“ und ihre Widgets werden entfernt.`}
        confirmLabel="Entfernen"
      />
    </div>
  );
};

interface GridSizeInputProps {
  readonly label: string;
  readonly value: number;
  readonly minimum: number;
  readonly maximum: number;
  readonly onChange: (value: number) => void;
}

/** Keeps the typed text until it is an allowed number, for example "1" of "16" */
const GridSizeInput = ({
  label,
  value,
  minimum,
  maximum,
  onChange,
}: GridSizeInputProps) => {
  const [typedText, setTypedText] = useState<string | null>(null);

  return (
    <div>
      <NumberInput
        label={label}
        min={minimum}
        max={maximum}
        value={typedText ?? value}
        onChange={(event) => {
          const size = event.target.valueAsNumber;
          const isAllowed =
            Number.isInteger(size) && size >= minimum && size <= maximum;

          setTypedText(isAllowed ? null : event.target.value);
          if (isAllowed) onChange(size);
        }}
        onBlur={() => setTypedText(null)}
      />
    </div>
  );
};
