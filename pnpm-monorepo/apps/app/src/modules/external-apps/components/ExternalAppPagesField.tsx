"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useSortableList } from "@/modules/common/utils/useSortableList";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { createId } from "@paralleldrive/cuid2";
import type { ExternalAppPage } from "@sam-monorepo/application";
import {
  EXTERNAL_APP_MAXIMUM_PAGES,
  EXTERNAL_APP_START_PAGE_SLUG,
} from "@sam-monorepo/domain";
import { useState } from "react";
import { FaPlus } from "react-icons/fa";
import { ExternalAppPageRow } from "./ExternalAppPageRow";

export interface EditedPage extends ExternalAppPage {
  readonly id: string;
}

const createPage = (title = ""): EditedPage => ({
  id: createId(),
  slug: "",
  title,
  url: "",
  isInCreateMenu: false,
});

/** The accessible name of a page whose title is still empty */
export const NEW_PAGE_TITLE = "Neue Seite";

/** The first page is the start page, also after a new page moved there */
const toPagesInput = (pages: readonly EditedPage[]) =>
  pages.map((page, index) => ({
    slug: index === 0 ? EXTERNAL_APP_START_PAGE_SLUG : page.slug,
    title: page.title,
    url: page.url,
    is_in_create_menu: page.isInCreateMenu,
  }));

interface Props {
  readonly appName: string;
  /** Empty while the iframe is off */
  readonly initialPages: readonly ExternalAppPage[];
}

export const ExternalAppPagesField = ({ appName, initialPages }: Props) => {
  const [pages, setPages] = useState<readonly EditedPage[]>(() =>
    initialPages.length > 0
      ? initialPages.map((page) => ({ ...page, id: createId() }))
      : [createPage(appName)],
  );

  const getPageTitle = (id: UniqueIdentifier) =>
    pages.find((page) => page.id === id)?.title || NEW_PAGE_TITLE;
  const { sensors, accessibility, autoScroll } = useSortableList(getPageTitle);

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    setPages((previousPages) =>
      arrayMove(
        [...previousPages],
        previousPages.findIndex((page) => page.id === active.id),
        previousPages.findIndex((page) => page.id === over.id),
      ),
    );
  };

  const changePage = (id: string, changes: Partial<ExternalAppPage>) =>
    setPages((previousPages) =>
      previousPages.map((page) =>
        page.id === id ? { ...page, ...changes } : page,
      ),
    );

  const removePage = (id: string) =>
    setPages((previousPages) => previousPages.filter((page) => page.id !== id));

  return (
    <fieldset className="min-w-0">
      <legend className="text-white/90">Seiten</legend>
      <p className="mt-1 text-xs text-white/40">
        Die erste Seite ist die Startseite. Bei mehreren Seiten bekommt jede
        einen eigenen Tab.
      </p>

      <input
        type="hidden"
        name="pages"
        value={JSON.stringify(toPagesInput(pages))}
      />

      {/* For the `id`, see `FlowsTableClient` */}
      <DndContext
        id="external-app-pages"
        sensors={sensors}
        accessibility={accessibility}
        autoScroll={autoScroll}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={pages.map((page) => page.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="mt-2 flex flex-col gap-2">
            {pages.map((page, index) => (
              <ExternalAppPageRow
                key={page.id}
                page={page}
                isStartPage={index === 0}
                isOnlyPage={pages.length === 1}
                usedSlugs={pages
                  .slice(1)
                  .filter((otherPage) => otherPage.id !== page.id)
                  .map((otherPage) => otherPage.slug)}
                onChange={(changes) => changePage(page.id, changes)}
                onRemove={() => removePage(page.id)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {pages.length < EXTERNAL_APP_MAXIMUM_PAGES && (
        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={() =>
            setPages((previousPages) => [...previousPages, createPage()])
          }
          className="mt-2"
        >
          <FaPlus />
          Seite hinzufügen
        </Button2>
      )}
    </fieldset>
  );
};
