"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { DragHandle } from "@/modules/common/components/DragHandle";
import { Link } from "@/modules/common/components/Link";
import { TRow } from "@/modules/common/components/Table";
import { SORTABLE_HANDLE_ATTRIBUTES } from "@/modules/common/utils/dragAndDrop";
import { formatDate } from "@/modules/common/utils/formatDate";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ManageableFlowRow } from "@sam-monorepo/application";
import { getCitizenDisplayName } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaRegCopy } from "react-icons/fa";
import { RestoreFlowButton } from "./RestoreFlowButton";

interface Props {
  readonly flow: ManageableFlowRow;
  readonly isSortable: boolean;
  readonly onDuplicate: (flow: ManageableFlowRow) => void;
}

export const FlowRow = ({ flow, isSortable, onDuplicate }: Props) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: flow.id,
    disabled: !isSortable,
    attributes: SORTABLE_HANDLE_ATTRIBUTES,
  });

  return (
    <TRow
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={clsx("py-2", { "relative z-10 bg-neutral-800": isDragging })}
    >
      {isSortable && (
        <td>
          <DragHandle
            label={`${flow.name} verschieben`}
            className="size-8"
            {...attributes}
            {...listeners}
          />
        </td>
      )}

      <td className="min-w-0">
        <Link
          href={`/app/career/settings/${flow.id}`}
          title={flow.name}
          className="block truncate text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
        >
          {flow.name}
        </Link>

        {flow.deletedAt && (
          <span className="text-xs text-neutral-500">
            Gelöscht am {formatDate(flow.deletedAt)} von{" "}
            {flow.deletedBy
              ? getCitizenDisplayName(flow.deletedBy)
              : "Unbekannt"}
          </span>
        )}
      </td>

      <td className="min-w-0">
        {flow.deletedAt ? (
          <span
            className="block truncate font-mono text-sm text-neutral-500"
            title={flow.slug}
          >
            {flow.slug}
          </span>
        ) : (
          <Link
            href={`/app/career/${flow.slug}`}
            title={`/app/career/${flow.slug}`}
            className="block truncate font-mono text-sm text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
          >
            {flow.slug}
          </Link>
        )}
      </td>

      <td className="min-w-0 text-sm">
        <span className="block">{formatDate(flow.createdAt)}</span>
        <CitizenLink citizen={flow.createdBy} className="truncate" />
      </td>

      <td className="min-w-0 text-sm">
        <span className="block">{formatDate(flow.updatedAt)}</span>
        <CitizenLink citizen={flow.updatedBy} className="truncate" />
      </td>

      <td>
        {flow.deletedAt ? (
          <RestoreFlowButton
            flowId={flow.id}
            name={flow.name}
            slug={flow.slug}
          />
        ) : (
          <Button2
            type="button"
            variant={Button2Variant.IconOnly}
            tooltip="Duplizieren"
            onClick={() => onDuplicate(flow)}
          >
            <FaRegCopy />
          </Button2>
        )}
      </td>
    </TRow>
  );
};
