"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { HiddenFields } from "@/modules/common/components/form/HiddenFields";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import {
  createDefaultWidget,
  MAXIMUM_DASHBOARD_PAGE_WIDGETS,
  MAXIMUM_DASHBOARD_PAGES,
  type DashboardDocument,
  type DashboardWidgetPlace,
  type DashboardWidgetSize,
  type DashboardWidgetType,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { FaFloppyDisk, FaPlus } from "react-icons/fa6";
import { updateGameMfdDashboard } from "../../actions/updateGameMfdDashboard";
import { SampleDashboardProvider } from "../../runtime/SampleDashboardProvider";
import { getGameMfdDashboardPath } from "../../utils/gameMfdPaths";
import { ConfirmDialog } from "./ConfirmDialog";
import { getDraftProblem, type DashboardDraft } from "./dashboardDraft";
import { DashboardSettingsPanel } from "./DashboardSettingsPanel";
import {
  addPage,
  addWidget,
  changeWidget,
  findFreePlace,
  removePage,
  removeWidget,
} from "./documentChanges";
import { EditorGrid } from "./EditorGrid";
import { PageSettingsPanel } from "./PageSettingsPanel";
import { useUnsavedChangesGuard } from "./useUnsavedChangesGuard";
import { WidgetCatalogPanel } from "./WidgetCatalogPanel";
import { WidgetSettingsPanel } from "./WidgetSettingsPanel";

enum EditorPanel {
  Widgets = "widgets",
  Page = "page",
  Dashboard = "dashboard",
}

const PANEL_ITEMS = [
  { value: EditorPanel.Widgets, label: "Widgets" },
  { value: EditorPanel.Page, label: "Seite" },
  { value: EditorPanel.Dashboard, label: "Dashboard" },
];

const NO_SPACE_TEXT =
  "Hier ist kein Platz mehr. Verkleinere ein Widget oder füge eine Seite hinzu.";

export interface DashboardEditorProps {
  readonly dashboard: GameMfdDashboardDetails;
}

export const DashboardEditor = ({ dashboard }: DashboardEditorProps) => {
  const router = useRouter();

  /**
   * The state of the first render: after a conflict, the page gets the newer
   * dashboard, but the draft and its base stay. Thus a second save does not
   * overwrite the change of the other person.
   */
  const [base] = useState(dashboard);
  const [draft, setDraft] = useState<DashboardDraft>({
    name: base.name,
    accentColor: base.accentColor,
    spacing: base.spacing,
    document: base.document,
  });
  const { pages } = draft.document;

  const [pageId, setPageId] = useQueryState("page", parseAsString);
  const page = pages.find(({ id }) => id === pageId) ?? pages[0];
  const [panel, setPanel] = useState(EditorPanel.Widgets);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const selectedWidget = page?.widgets.find(
    ({ id }) => id === selectedWidgetId,
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [leavePath, setLeavePath] = useState<string | null>(null);
  const hasChanges =
    draft.name !== base.name ||
    draft.accentColor !== base.accentColor ||
    draft.spacing !== base.spacing ||
    JSON.stringify(draft.document) !== JSON.stringify(base.document);
  useUnsavedChangesGuard(hasChanges && !isSaved, setLeavePath);

  const viewUrl = new URLSearchParams(page ? { page: page.id } : {});
  const viewPath = `${getGameMfdDashboardPath(dashboard.id)}?${viewUrl.toString()}`;
  const { isPending, submitWithoutReset } = useAction(updateGameMfdDashboard, {
    onSuccess: () => {
      setIsSaved(true);
      router.push(viewPath);
    },
  });

  // The schema needs at least one page
  if (!page) return null;

  const changeDocument = (
    change: (document: DashboardDocument) => DashboardDocument,
  ) =>
    setDraft((current) => ({ ...current, document: change(current.document) }));

  const openPage = (newPageId: string) => {
    void setPageId(newPageId);
    setSelectedWidgetId(null);
  };

  /** `size`: the wanted size, else the default size of the type */
  const addNewWidget = (
    type: DashboardWidgetType,
    createWidget: (
      position: DashboardWidgetPlace & { readonly id: string },
    ) => StoredDashboardWidget,
    size?: DashboardWidgetSize,
  ) => {
    const place = findFreePlace(page, type, size);
    if (!place || page.widgets.length >= MAXIMUM_DASHBOARD_PAGE_WIDGETS) {
      toast.error(NO_SPACE_TEXT);
      return;
    }

    const widget = createWidget({ ...place, id: crypto.randomUUID() });
    changeDocument((document) => addWidget(document, page.id, widget));
    setSelectedWidgetId(widget.id);
  };

  const handleAddWidget = (type: DashboardWidgetType) =>
    addNewWidget(type, (position) =>
      createDefaultWidget(
        type,
        position,
        pages.map(({ id }) => id),
      ),
    );

  const handleDuplicateWidget = () => {
    if (!selectedWidget) return;

    addNewWidget(
      selectedWidget.type as DashboardWidgetType,
      (position) => ({ ...selectedWidget, ...position }),
      selectedWidget,
    );
  };

  const handleRemoveWidget = (widgetId: string) => {
    // The focused element goes away with the widget
    gridRef.current?.focus();
    changeDocument((document) => removeWidget(document, page.id, widgetId));
    setSelectedWidgetId(null);
  };

  const handleAddPage = () => {
    const { document, pageId: newPageId } = addPage(
      draft.document,
      `PAGE ${pages.length + 1}`,
    );
    changeDocument(() => document);
    openPage(newPageId);
    setPanel(EditorPanel.Page);
  };

  return (
    <div className="flex flex-col bg-black lg:h-[calc(100dvh-112px)]">
      <div className="flex items-center gap-2 border-b border-neutral-800 bg-black p-2 max-lg:sticky max-lg:top-12 max-lg:z-10">
        <h1
          className="min-w-0 flex-1 truncate font-mono text-base font-bold uppercase"
          title={draft.name}
        >
          {draft.name}
        </h1>

        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={() =>
            hasChanges ? setLeavePath(viewPath) : router.push(viewPath)
          }
        >
          Abbrechen
        </Button2>
        <form
          onSubmit={(event) => {
            const problem = getDraftProblem(draft);
            if (problem) {
              event.preventDefault();
              toast.error(problem);
              return;
            }

            submitWithoutReset(event);
          }}
        >
          <HiddenFields
            fields={[
              { name: "dashboardId", value: base.id },
              {
                name: "expectedUpdatedAt",
                value: base.updatedAt.toISOString(),
              },
              { name: "name", value: draft.name },
              { name: "accentColor", value: draft.accentColor },
              { name: "spacing", value: draft.spacing },
              { name: "document", value: JSON.stringify(draft.document) },
            ]}
          />
          <Button2 type="submit" disabled={isPending || isSaved}>
            {isPending ? <AsciiSpinner /> : <FaFloppyDisk />}
            Speichern
          </Button2>
        </form>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-2 p-2">
          <div
            role="group"
            aria-label="Seiten"
            className="flex flex-none gap-1 overflow-x-auto p-1"
          >
            {pages.map(({ id, name }) => (
              <button
                key={id}
                type="button"
                aria-current={id === page.id ? "page" : undefined}
                onClick={() => openPage(id)}
                className={clsx(
                  "min-h-8 flex-none cursor-pointer rounded-secondary px-3 font-mono text-sm uppercase outline-offset-2 outline-interaction-700 transition-colors focus-visible:outline-2 active:bg-neutral-700",
                  id === page.id
                    ? "bg-neutral-700"
                    : "bg-neutral-900 text-neutral-400 hover:bg-neutral-800",
                )}
              >
                {name || "Ohne Namen"}
              </button>
            ))}
            {pages.length < MAXIMUM_DASHBOARD_PAGES && (
              <Button2
                type="button"
                variant={Button2Variant.IconOnly}
                tooltip="Seite hinzufügen"
                onClick={handleAddPage}
              >
                <FaPlus />
              </Button2>
            )}
          </div>

          <SampleDashboardProvider pages={pages} currentPageId={page.id}>
            <div
              ref={gridRef}
              tabIndex={-1}
              className="max-h-[60dvh] w-full outline-hidden lg:aspect-auto! lg:max-h-none lg:min-h-0 lg:flex-1"
              style={{ aspectRatio: `${page.columns} / ${page.rows}` }}
            >
              <EditorGrid
                // react-grid-layout keeps its own layout for each page
                key={page.id}
                page={page}
                accentColor={draft.accentColor}
                spacing={draft.spacing}
                selectedWidgetId={selectedWidgetId}
                onSelect={setSelectedWidgetId}
                onChange={(widget) =>
                  changeDocument((document) =>
                    changeWidget(document, page.id, widget),
                  )
                }
                onRemove={handleRemoveWidget}
              />
            </div>
          </SampleDashboardProvider>
        </div>

        <aside
          aria-label="Einstellungen"
          className="flex flex-col gap-4 border-neutral-800 p-4 max-lg:border-t lg:w-80 lg:flex-none lg:overflow-y-auto lg:border-l"
        >
          {selectedWidget ? (
            <WidgetSettingsPanel
              key={selectedWidget.id}
              widget={selectedWidget}
              pages={pages}
              onChange={(widget) =>
                changeDocument((document) =>
                  changeWidget(document, page.id, widget),
                )
              }
              onDuplicate={handleDuplicateWidget}
              onRemove={() => handleRemoveWidget(selectedWidget.id)}
              onClose={() => setSelectedWidgetId(null)}
            />
          ) : (
            <>
              <RadioGroup
                name="editorPanel"
                label="Was möchtest du einstellen?"
                items={PANEL_ITEMS}
                value={panel}
                onChange={setPanel}
                equalWidth
              />

              {panel === EditorPanel.Widgets && (
                <SampleDashboardProvider pages={pages} currentPageId={page.id}>
                  <WidgetCatalogPanel
                    accentColor={draft.accentColor}
                    pageIds={pages.map(({ id }) => id)}
                    onAdd={handleAddWidget}
                  />
                </SampleDashboardProvider>
              )}
              {panel === EditorPanel.Page && (
                <PageSettingsPanel
                  key={page.id}
                  document={draft.document}
                  page={page}
                  onChange={(document) => changeDocument(() => document)}
                  onRemove={() => {
                    const otherPage = pages.find(({ id }) => id !== page.id);
                    if (!otherPage) return;

                    changeDocument((document) => removePage(document, page.id));
                    openPage(otherPage.id);
                  }}
                />
              )}
              {panel === EditorPanel.Dashboard && (
                <DashboardSettingsPanel draft={draft} onChange={setDraft} />
              )}
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog
        isOpen={leavePath !== null}
        onClose={() => setLeavePath(null)}
        onConfirm={() => {
          if (leavePath) router.push(leavePath);
        }}
        title="Änderungen verwerfen?"
        description="Du hast noch nicht gespeichert."
        confirmLabel="Verwerfen"
      />
    </div>
  );
};
